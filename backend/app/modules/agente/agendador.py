"""Agendador de tarefas em segundo plano (APScheduler). RFC 5.3.5.

Dois jobs:
  (a) varredura de parcelas para envio automático, de hora em hora dentro do
      horário comercial;
  (b) envio do resumo analítico diário, no horário configurado por cada vendedor.
"""
import logging

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger

from app.db.session import SessionLocal
from app.modules.agente.service import AgenteService
from app.modules.assinatura.deps import eh_administrador
from app.modules.assinatura.repository import AssinaturaRepository
from app.modules.assinatura.service import AssinaturaService
from app.modules.cobrancas.regras import agora_brasilia, dentro_horario_comercial
from app.modules.cobrancas.repository import (
    CobrancaLogRepository,
    CobrancaParcelaRepository,
    RespostaRepository,
)
from app.modules.cobrancas.service import CobrancaService
from app.modules.configuracoes.repository import ConfiguracaoRepository
from app.modules.conta.repository import ContaRepository
from app.modules.conta.service import ContaService
from app.modules.configuracoes.service import ConfiguracaoService
from app.modules.relatorios.resumo import numero_do_resumo
from app.modules.templates.repository import TemplateRepository
from app.modules.vendedores.models import Vendedor
from app.modules.monitoramento.repository import MonitoramentoRepository
from app.modules.monitoramento.service import MonitoramentoService
from app.modules.correio.client import get_email_client
from app.modules.whatsapp.client import get_whatsapp_client

logger = logging.getLogger(__name__)


def _vendedores_ativos(db):
    """Contas que cobram: nem bloqueadas, nem excluídas pela pessoa (RN-E04)."""
    return (db.query(Vendedor)
            .filter(Vendedor.ativo.is_(True), Vendedor.excluida_em.is_(None))
            .all())


def _pode_cobrar(db, vendedor_id) -> bool:
    """Assinatura em dia, ou administração. A mesma regra do "Cobrar agora".

    Sem isto, o "Cobrar agora" respondia 402 para quem estava vencido, mas o
    robô continuava cobrando os clientes dele de hora em hora.
    """
    if eh_administrador(db, vendedor_id):
        return True
    return AssinaturaService(AssinaturaRepository(db)).pode_escrever(vendedor_id)


def job_varredura_cobrancas() -> None:
    """Varre as parcelas e envia as cobranças automáticas de cada vendedor."""
    if not dentro_horario_comercial():
        return
    db = SessionLocal()
    try:
        config_service = ConfiguracaoService(ConfiguracaoRepository(db))
        for vendedor in _vendedores_ativos(db):
            config = config_service.obter(vendedor.id)
            if not config.envio_auto_global:
                continue
            if not _pode_cobrar(db, vendedor.id):
                continue
            # Cada vendedor cobra pelo próprio WhatsApp (um número por vendedor).
            servico = CobrancaService(
                CobrancaLogRepository(db), CobrancaParcelaRepository(db),
                TemplateRepository(db), get_whatsapp_client(vendedor.id),
            )
            # Primeiro a fila do que falhou (FE01), depois a varredura. Na
            # ordem inversa, a varredura veria a parcela como já cobrada (a
            # mensagem está na fila) e a fila só andaria na rodada seguinte.
            reenviadas = servico.reenviar_pendentes(vendedor.id)
            if reenviadas:
                logger.info("Reenvio: %s mensagens da fila para %s", reenviadas, vendedor.google_email)
            enviados = servico.varrer_e_cobrar(
                vendedor.id, config.dias_antecedencia_lembrete
            )
            if enviados:
                logger.info("Varredura: %s cobranças enviadas para %s", len(enviados), vendedor.google_email)
    except Exception:  # o agendador nunca deve derrubar a aplicação
        logger.exception("Falha na varredura de cobranças")
    finally:
        db.close()


def job_resumo_diario() -> None:
    """Envia o resumo do dia aos vendedores cujo horário configurado chegou."""
    agora = agora_brasilia()
    db = SessionLocal()
    try:
        config_service = ConfiguracaoService(ConfiguracaoRepository(db))
        for vendedor in _vendedores_ativos(db):
            config = config_service.obter(vendedor.id)
            if not config.resumo_ativo:
                continue
            # Envia quando a hora e o minuto configurados chegam (job roda a cada 15 min).
            if config.horario_resumo.hour != agora.hour:
                continue
            if abs(config.horario_resumo.minute - agora.minute) > 7:
                continue
            # O resumo sai do WhatsApp do próprio vendedor, e o e-mail pela
            # conta do projeto.
            agente = AgenteService(
                CobrancaParcelaRepository(db), RespostaRepository(db),
                CobrancaLogRepository(db), get_whatsapp_client(vendedor.id),
                correio=get_email_client(),
            )
            canal = config.canal_resumo or "whatsapp"
            if canal in ("whatsapp", "ambos"):
                # O resumo pode ir para outro número (RN-R03).
                numero = numero_do_resumo(config.whatsapp_resumo, vendedor.whatsapp_numero)
                if numero and agente.enviar_resumo(vendedor.id, numero, agora.date()):
                    logger.info("Resumo diário enviado por WhatsApp para %s", vendedor.google_email)
            if canal in ("email", "ambos") and config.email_resumo:
                if agente.enviar_resumo_por_email(vendedor.id, config.email_resumo,
                                                  agora.date(), vendedor.nome):
                    logger.info("Resumo diário enviado por e-mail para %s", vendedor.google_email)
    except Exception:
        logger.exception("Falha no envio do resumo diário")
    finally:
        db.close()


def job_limpar_monitoramento() -> None:
    """Apaga o histórico de acessos com mais de 14 dias (LGPD: guardar só o
    tempo necessário). Ver docs/especificacoes/painel-de-monitoramento.md."""
    db = SessionLocal()
    try:
        apagadas = MonitoramentoService(MonitoramentoRepository(db)).limpar_antigos()
        if apagadas:
            logger.info("Monitoramento: %s requisições antigas apagadas", apagadas)
    except Exception:
        logger.exception("Falha na limpeza do monitoramento")
    finally:
        db.close()


def job_apagar_contas_vencidas() -> None:
    """Apaga de vez as contas excluídas cujo prazo de guarda passou (RN-E02).
    Ver docs/especificacoes/exclusao-de-conta.md."""
    db = SessionLocal()
    try:
        apagadas = ContaService(ContaRepository(db)).apagar_vencidas()
        if apagadas:
            logger.info("Exclusão de conta: %s contas apagadas de vez", apagadas)
    except Exception:
        logger.exception("Falha ao apagar contas excluídas")
    finally:
        db.close()


_scheduler: BackgroundScheduler | None = None


def iniciar_agendador() -> BackgroundScheduler:
    """Liga o agendador (chamado no startup da API)."""
    global _scheduler
    if _scheduler is not None:
        return _scheduler
    sched = BackgroundScheduler(timezone="America/Sao_Paulo")
    # (a) varredura de hora em hora, no minuto 5, das 08h às 20h.
    sched.add_job(
        job_varredura_cobrancas, CronTrigger(hour="8-20", minute=5),
        id="varredura_cobrancas", replace_existing=True,
    )
    # (b) resumo diário: verifica a cada 15 minutos quem já atingiu o horário.
    sched.add_job(
        job_resumo_diario, CronTrigger(minute="0,15,30,45"),
        id="resumo_diario", replace_existing=True,
    )
    # (c) limpeza do monitoramento, de madrugada.
    sched.add_job(
        job_limpar_monitoramento, CronTrigger(hour=3, minute=30),
        id="limpeza_monitoramento", replace_existing=True,
    )
    # (d) contas excluídas cujo prazo passou, também de madrugada.
    sched.add_job(
        job_apagar_contas_vencidas, CronTrigger(hour=3, minute=45),
        id="apagar_contas_vencidas", replace_existing=True,
    )
    sched.start()
    _scheduler = sched
    logger.info("Agendador iniciado (varredura horária + resumo diário).")
    return sched


def parar_agendador() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
