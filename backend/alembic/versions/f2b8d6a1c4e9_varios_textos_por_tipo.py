"""vários textos por tipo de mensagem, um em uso (RF21)

Revision ID: f2b8d6a1c4e9
Revises: e5a1c9d4b702
Create Date: 2026-12-02 22:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# identificadores da revisão, usados pelo Alembic.
revision: str = 'f2b8d6a1c4e9'
down_revision: Union[str, None] = 'e5a1c9d4b702'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Os textos que já existem são um por tipo: todos viram os "em uso", e
    # nada muda para quem já usa o sistema.
    op.add_column('template_mensagem', sa.Column(
        'em_uso', sa.Boolean(), server_default=sa.text('true'), nullable=False))
    op.drop_constraint('uq_template_vendedor_tipo', 'template_mensagem', type_='unique')
    op.create_index(
        'uq_template_em_uso_por_tipo', 'template_mensagem', ['vendedor_id', 'tipo'],
        unique=True, postgresql_where=sa.text('em_uso'),
    )


def downgrade() -> None:
    # Voltar exige um texto por tipo: os que não estão em uso são apagados.
    op.execute("DELETE FROM template_mensagem WHERE NOT em_uso")
    op.drop_index('uq_template_em_uso_por_tipo', table_name='template_mensagem')
    op.create_unique_constraint('uq_template_vendedor_tipo', 'template_mensagem',
                                ['vendedor_id', 'tipo'])
    op.drop_column('template_mensagem', 'em_uso')
