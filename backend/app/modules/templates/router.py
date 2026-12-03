"""Endpoints dos templates de mensagem de cobrança."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.modules.assinatura.deps import exigir_assinatura_ativa
from app.modules.auth.deps import get_current_vendedor_id
from app.modules.templates.repository import TemplateRepository
from app.modules.templates.schemas import (
    PreviewIn, PreviewOut, TemplateCreate, TemplateOut, TemplateUpdate,
)
from app.modules.templates.service import (
    LimiteDeModelosError,
    TemplateNaoEncontradoError,
    TemplateProtegidoError,
    TemplateService,
    VARIAVEIS,
)

router = APIRouter(prefix="/templates", tags=["templates"])


def get_service(db: Session = Depends(get_db)) -> TemplateService:
    return TemplateService(TemplateRepository(db))


@router.get("", response_model=list[TemplateOut])
def listar_templates(
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
):
    """Lista os templates do vendedor. Na primeira vez, cria os 3 padrão."""
    return service.listar(vendedor_id)


@router.get("/variaveis", response_model=list[str])
def variaveis_disponiveis():
    """Lista as variáveis dinâmicas que podem ser usadas nos templates."""
    return VARIAVEIS


@router.post("/preview", response_model=PreviewOut)
def preview(
    dados: PreviewIn,
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
):
    """Mostra como a mensagem fica com dados de exemplo."""
    return PreviewOut(resultado=service.preview(dados.corpo))


@router.patch("/{template_id}", response_model=TemplateOut)
def editar_template(
    template_id: uuid.UUID,
    dados: TemplateUpdate,
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa),
):
    try:
        return service.editar(vendedor_id, template_id, dados)
    except TemplateNaoEncontradoError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template não encontrado.")


@router.post("", response_model=TemplateOut, status_code=status.HTTP_201_CREATED)
def criar_template(
    dados: TemplateCreate,
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa),
):
    """Cria um texto próprio para um tipo de mensagem (RF21)."""
    try:
        return service.criar(vendedor_id, dados)
    except LimiteDeModelosError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este tipo já tem textos demais. Exclua um que não usa e tente de novo.",
        )


@router.post("/{template_id}/usar", response_model=TemplateOut)
def usar_template(
    template_id: uuid.UUID,
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa),
):
    """Passa a mandar este texto nas cobranças do tipo dele."""
    try:
        return service.usar(vendedor_id, template_id)
    except TemplateNaoEncontradoError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template não encontrado.")


@router.delete("/{template_id}", status_code=status.HTTP_204_NO_CONTENT)
def excluir_template(
    template_id: uuid.UUID,
    service: TemplateService = Depends(get_service),
    vendedor_id: uuid.UUID = Depends(exigir_assinatura_ativa),
):
    try:
        service.excluir(vendedor_id, template_id)
    except TemplateNaoEncontradoError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Template não encontrado.")
    except TemplateProtegidoError:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este texto não pode ser excluído: ele é um padrão ou está em uso.",
        )
