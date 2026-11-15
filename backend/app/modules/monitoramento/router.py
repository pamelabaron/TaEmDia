"""Endpoints do painel de monitoramento (só administração) e da coleta de Web Vitals.

Ver docs/especificacoes/painel-de-monitoramento.md.
"""
import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.assinatura.deps import eh_administrador, exigir_admin
from app.modules.auth.deps import get_current_vendedor_id
from app.modules.monitoramento.repository import MonitoramentoRepository
from app.modules.monitoramento.service import (
    ContaNaoEncontradaError,
    ContaProtegidaError,
    MonitoramentoService,
    ip_valido,
)

router = APIRouter(prefix="/admin/monitoramento", tags=["monitoramento"])
router_coleta = APIRouter(tags=["monitoramento"])

Periodo = Literal["1h", "24h", "7d", "14d"]


def get_service(db: Session = Depends(get_db)) -> MonitoramentoService:
    return MonitoramentoService(MonitoramentoRepository(db))


class BloqueioIpIn(BaseModel):
    ip: str = Field(max_length=64)
    motivo: str | None = Field(default=None, max_length=200)

    @field_validator("ip")
    @classmethod
    def conferir_ip(cls, valor: str) -> str:
        try:
            return ip_valido(valor)
        except ValueError:
            raise ValueError("Isso não é um endereço IP.")


class IpBloqueadoOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    ip: str
    motivo: str | None
    bloqueado_em: datetime
    bloqueado_por: str | None


class WebVitalIn(BaseModel):
    nome: Literal["LCP", "INP", "CLS", "FCP", "TTFB"]
    valor: float = Field(ge=0, le=600_000)
    nota: Literal["good", "needs-improvement", "poor"]
    pagina: str = Field(default="", max_length=120)


# ------------------------------------------------------------------ leitura
@router.get("/visao-geral")
def visao_geral(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
                _admin: uuid.UUID = Depends(exigir_admin)):
    return s.visao_geral(periodo)


@router.get("/linha-do-tempo")
def linha_do_tempo(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
                   _admin: uuid.UUID = Depends(exigir_admin)):
    return s.linha_do_tempo(periodo)


@router.get("/rotas")
def rotas(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
          _admin: uuid.UUID = Depends(exigir_admin)):
    return s.rotas(periodo)


@router.get("/erros")
def erros(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
          _admin: uuid.UUID = Depends(exigir_admin)):
    return s.erros(periodo)


@router.get("/lentas")
def lentas(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
           _admin: uuid.UUID = Depends(exigir_admin)):
    return s.lentas(periodo)


@router.get("/atores")
def atores(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
           _admin: uuid.UUID = Depends(exigir_admin)):
    return s.atores(periodo)


@router.get("/ator")
def ator(periodo: Periodo = "24h", vendedor_id: uuid.UUID | None = None,
         ip: str | None = Query(default=None, max_length=64),
         s: MonitoramentoService = Depends(get_service),
         _admin: uuid.UUID = Depends(exigir_admin)):
    """Os passos de uma conta (ou de um IP anônimo), do mais recente para trás."""
    if vendedor_id is None and not ip:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Informe a conta ou o IP.")
    return s.ator(periodo, vendedor_id, ip)


@router.get("/web-vitals")
def web_vitals(periodo: Periodo = "24h", s: MonitoramentoService = Depends(get_service),
               _admin: uuid.UUID = Depends(exigir_admin)):
    return s.web_vitals(periodo)


# ---------------------------------------------------------------- bloqueios
@router.get("/ips-bloqueados", response_model=list[IpBloqueadoOut])
def ips_bloqueados(s: MonitoramentoService = Depends(get_service),
                   _admin: uuid.UUID = Depends(exigir_admin)):
    return s.ips_bloqueados()


@router.post("/ips-bloqueados", response_model=IpBloqueadoOut, status_code=status.HTTP_201_CREATED)
def bloquear_ip(dados: BloqueioIpIn, s: MonitoramentoService = Depends(get_service),
                admin_id: uuid.UUID = Depends(exigir_admin)):
    return s.bloquear_ip(dados.ip, dados.motivo, s.email_de(admin_id))


@router.delete("/ips-bloqueados/{ip}", status_code=status.HTTP_204_NO_CONTENT)
def desbloquear_ip(ip: str, s: MonitoramentoService = Depends(get_service),
                   _admin: uuid.UUID = Depends(exigir_admin)):
    s.desbloquear_ip(ip)


def _marcar_conta(vendedor_id: uuid.UUID, ativa: bool, s: MonitoramentoService, db: Session) -> None:
    try:
        s.marcar_conta(vendedor_id, ativa, lambda vid: eh_administrador(db, vid))
    except ContaNaoEncontradaError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conta não encontrada.")
    except ContaProtegidaError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Conta da administração não pode ser bloqueada.")


@router.post("/contas/{vendedor_id}/bloquear", status_code=status.HTTP_204_NO_CONTENT)
def bloquear_conta(vendedor_id: uuid.UUID, s: MonitoramentoService = Depends(get_service),
                   db: Session = Depends(get_db), _admin: uuid.UUID = Depends(exigir_admin)):
    """Desativa a conta. O porteiro corta inclusive a sessão que já estava aberta."""
    _marcar_conta(vendedor_id, False, s, db)


@router.post("/contas/{vendedor_id}/desbloquear", status_code=status.HTTP_204_NO_CONTENT)
def desbloquear_conta(vendedor_id: uuid.UUID, s: MonitoramentoService = Depends(get_service),
                      db: Session = Depends(get_db), _admin: uuid.UUID = Depends(exigir_admin)):
    _marcar_conta(vendedor_id, True, s, db)


# ------------------------------------------------------------- coleta
@router_coleta.post("/web-vitals", status_code=status.HTTP_204_NO_CONTENT)
def registrar_web_vital(dados: WebVitalIn, s: MonitoramentoService = Depends(get_service),
                        vendedor_id: uuid.UUID = Depends(get_current_vendedor_id)):
    """Velocidade de uma tela, medida no navegador de quem está usando."""
    s.registrar_web_vital(dados.nome, dados.valor, dados.nota, dados.pagina, vendedor_id)
