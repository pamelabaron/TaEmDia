"""Acesso ao banco para templates de mensagem. Sempre filtra por vendedor_id."""
import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.templates.models import TemplateMensagem


class TemplateRepository:
    def __init__(self, db: Session):
        self.db = db

    def listar(self, vendedor_id: uuid.UUID) -> list[TemplateMensagem]:
        """Por tipo; dentro do tipo, o texto em uso primeiro, depois por data."""
        stmt = (
            select(TemplateMensagem)
            .where(TemplateMensagem.vendedor_id == vendedor_id)
            .order_by(TemplateMensagem.tipo, TemplateMensagem.em_uso.desc(),
                      TemplateMensagem.criado_em)
        )
        return list(self.db.scalars(stmt))

    def buscar_por_id(self, vendedor_id: uuid.UUID, template_id: uuid.UUID) -> TemplateMensagem | None:
        stmt = select(TemplateMensagem).where(
            TemplateMensagem.id == template_id,
            TemplateMensagem.vendedor_id == vendedor_id,
        )
        return self.db.scalar(stmt)

    def buscar_por_tipo(self, vendedor_id: uuid.UUID, tipo: str) -> TemplateMensagem | None:
        """O texto EM USO do tipo: é o que a cobrança manda (RF21)."""
        stmt = select(TemplateMensagem).where(
            TemplateMensagem.vendedor_id == vendedor_id,
            TemplateMensagem.tipo == tipo,
            TemplateMensagem.em_uso.is_(True),
        )
        return self.db.scalar(stmt)

    def do_tipo(self, vendedor_id: uuid.UUID, tipo: str) -> list[TemplateMensagem]:
        stmt = select(TemplateMensagem).where(
            TemplateMensagem.vendedor_id == vendedor_id,
            TemplateMensagem.tipo == tipo,
        )
        return list(self.db.scalars(stmt))

    def contar_proprios(self, vendedor_id: uuid.UUID, tipo: str) -> int:
        stmt = select(func.count(TemplateMensagem.id)).where(
            TemplateMensagem.vendedor_id == vendedor_id,
            TemplateMensagem.tipo == tipo,
            TemplateMensagem.is_padrao.is_(False),
        )
        return self.db.scalar(stmt) or 0

    def criar_varios(self, templates: list[TemplateMensagem]) -> None:
        self.db.add_all(templates)
        self.db.commit()

    def adicionar(self, template: TemplateMensagem) -> None:
        self.db.add(template)
        self.db.flush()

    def excluir(self, template: TemplateMensagem) -> None:
        self.db.delete(template)
        self.db.commit()

    def salvar(self) -> None:
        self.db.commit()
