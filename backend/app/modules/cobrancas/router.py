"""Endpoints de cobranças, conexão do WhatsApp e recebimento de respostas."""
import uuid
from datetime import date, timedelta

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.modules.agente.service import AgenteService
from app.modules.assinatura.deps import exigir_assinatura_ativa
from app.modules.auth.deps import get_current_vendedor_id
from app.modules.cobrancas.repository import (
    CobrancaLogRepository,
    CobrancaParcelaRepository,
    RespostaRepository,
)
from app.modules.cobrancas.schemas import (
    CobrancaLogOut,
    ResultadoRespostaOut,
    StatusWhatsAppOut,
)
from app.modules.cobrancas.service import (
    CobrancaIndevidaError,
    CobrancaService,
    ParcelaNaoEncontradaError,
)
from app.modules.templates.repository import TemplateRepository
from app.modules.whatsapp.client import get_whatsapp_client
from app.modules.whatsapp.evolution_webhook import ler_mensagem
from app.modules.whatsapp.instancias import vendedor_da_instancia
from app.modules.whatsapp.webhook_auth import validar_token_webhook
from app.modules.cobrancas.regras import hoje_brasilia

router = APIRouter(tags=["cobrancas"])


def get_cobranca_service(
    db: Session = Depends(get_db),
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
) -> CobrancaService:
    """Cobrança enviada pelo WhatsApp de quem está logado (um número por vendedor)."""
    return CobrancaService(
        CobrancaLogRepository(db),
        CobrancaParcelaRepository(db),
        TemplateRepository(db),
        get_whatsapp_client(vendedor_id),
    )


def _agente_do_vendedor(db: Session, vendedor_id: uuid.UUID) -> AgenteService:
    return AgenteService(
        CobrancaParcelaRepository(db),
        RespostaRepository(db),
        CobrancaLogRepository(db),
        get_whatsapp_client(vendedor_id),
    )


def get_agente_service(
    db: Session = Depends(get_db),
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
) -> AgenteService:
    """Agente do vendedor logado (usado pelas telas de relatório)."""
    return _agente_do_vendedor(db, vendedor_id)


@router.get("/cobrancas", response_model=list[CobrancaLogOut])
def listar_cobrancas(
    periodo: str = "mes",  # hoje | semana | mes
    service: CobrancaService = Depends(get_cobranca_service),
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
):
    """Log das mensagens enviadas, filtrado por período (RF: filtro de cobranças)."""
    hoje = hoje_brasilia()
    inicio = {
        "hoje": hoje,
        "semana": hoje - timedelta(days=7),
        "mes": hoje - timedelta(days=30),
    }.get(periodo)
    return service.listar_log(vendedor_id, desde=inicio)


@router.post("/cobrancas/{parcela_id}/disparar", response_model=CobrancaLogOut)
def disparar_cobranca(
    parcela_id: uuid.UUID,
    service: CobrancaService = Depends(get_cobranca_service),
    vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa),
):
    """Disparo manual de cobrança pelo vendedor ('Cobrar agora')."""
    try:
        log = service.disparar_manual(vendedor_id, parcela_id)
    except ParcelaNaoEncontradaError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parcela não encontrada.")
    except CobrancaIndevidaError as erro:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=erro.mensagem)
    if log.status != "enviado":
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Não deu para enviar agora. A mensagem ficou na fila e sai sozinha quando o WhatsApp voltar.",
        )
    return CobrancaLogOut(
        id=log.id, cliente_id=log.cliente_id, cliente_nome="",
        parcela_id=log.parcela_id, tipo=log.tipo, conteudo=log.conteudo,
        status=log.status, simulada=log.detalhe == "simulado", criado_em=log.criado_em,
    )


@router.get("/whatsapp/conectado")
def situacao_whatsapp(vendedor_id: uuid.UUID = Depends(get_current_vendedor_id)) -> dict:
    """O WhatsApp deste vendedor está conectado? Para o aviso do painel (RF28).

    Só lê: não cria a conexão nem pede QR Code (isso é da tela do WhatsApp).
    Sem trava de assinatura: quem deixou vencer também precisa saber que as
    cobranças pararam. Responde "conectado", "desconectado", "indisponivel"
    ou "simulador".
    """
    return {"situacao": get_whatsapp_client(vendedor_id).situacao()}


@router.get("/whatsapp/status", response_model=StatusWhatsAppOut)
def status_whatsapp(vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa)):
    """Estado do WhatsApp **deste vendedor**; traz o QR Code quando desconectado.

    Cada vendedor só vê e só desconecta o próprio número.
    """
    cliente = get_whatsapp_client(vendedor_id)
    s = cliente.status()
    return StatusWhatsAppOut(
        conectado=s.conectado, numero=s.numero, qrcode=s.qrcode, detalhe=s.detalhe,
        modo_simulador=not bool(settings.EVOLUTION_API_KEY),
    )


@router.post("/whatsapp/desconectar", status_code=status.HTTP_204_NO_CONTENT)
def desconectar_whatsapp(vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa)):
    get_whatsapp_client(vendedor_id).desconectar()


@router.post("/whatsapp/webhook", response_model=ResultadoRespostaOut,
             dependencies=[Depends(validar_token_webhook)])
def webhook_whatsapp(
    corpo: dict = Body(default_factory=dict),
    db: Session = Depends(get_db),
):
    """Recebe as mensagens dos devedores (chamado pela Evolution API, UC09).

    Não exige JWT: quem chama é o serviço de WhatsApp, não o navegador. O
    vendedor sai do nome da instância (o WhatsApp dele que recebeu) e o
    devedor, do número do remetente.

    Tudo o que não é resposta de devedor (conexão caiu, QR Code novo, mensagem
    que o próprio vendedor mandou) recebe 200 e é ignorado. Responder com erro
    faria a Evolution tentar de novo, sem fim.
    """
    mensagem = ler_mensagem(corpo)
    vendedor_id = vendedor_da_instancia(mensagem.instancia) if mensagem else None
    if mensagem is None or vendedor_id is None:
        return ResultadoRespostaOut(processada=False, motivo="evento_ignorado")

    agente = _agente_do_vendedor(db, vendedor_id)
    resultado = agente.processar_resposta(vendedor_id, mensagem.numero, mensagem.texto)
    return ResultadoRespostaOut(
        processada=resultado.processada, motivo=resultado.motivo, opcao=resultado.opcao
    )
