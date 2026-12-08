"""painel de monitoramento

Três tabelas para o painel da administração (ver
docs/especificacoes/painel-de-monitoramento.md):
requisicao_log (uma linha por requisição, guardada 14 dias), ip_bloqueado e
web_vital. Sem chave estrangeira para o vendedor: apagar uma conta não pode
falhar por causa do histórico de acessos.

Revision ID: 53911bdb7d89
Revises: b7c4e1f90a32
Create Date: 2026-11-12 00:10:58.458149
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# identificadores da revisão, usados pelo Alembic.
revision: str = '53911bdb7d89'
down_revision: Union[str, None] = 'b7c4e1f90a32'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('ip_bloqueado',
    sa.Column('ip', sa.String(length=64), nullable=False),
    sa.Column('motivo', sa.String(length=200), nullable=True),
    sa.Column('bloqueado_em', sa.DateTime(timezone=True), nullable=False),
    sa.Column('bloqueado_por', sa.String(), nullable=True),
    sa.PrimaryKeyConstraint('ip')
    )
    op.create_table('requisicao_log',
    sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
    sa.Column('instante', sa.DateTime(timezone=True), nullable=False),
    sa.Column('rota', sa.String(length=200), nullable=False),
    sa.Column('metodo', sa.String(length=10), nullable=False),
    sa.Column('status', sa.Integer(), nullable=False),
    sa.Column('duracao_ms', sa.Integer(), nullable=False),
    sa.Column('ip', sa.String(length=64), nullable=False),
    sa.Column('vendedor_id', sa.UUID(), nullable=True),
    sa.Column('eh_erro', sa.Boolean(), nullable=False),
    sa.Column('eh_lenta', sa.Boolean(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_requisicao_log_instante', 'requisicao_log', ['instante'], unique=False)
    op.create_index('ix_requisicao_log_ip', 'requisicao_log', ['ip', 'instante'], unique=False)
    op.create_index('ix_requisicao_log_vendedor', 'requisicao_log', ['vendedor_id', 'instante'], unique=False)
    op.create_table('web_vital',
    sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
    sa.Column('instante', sa.DateTime(timezone=True), nullable=False),
    sa.Column('nome', sa.String(length=8), nullable=False),
    sa.Column('valor', sa.Float(), nullable=False),
    sa.Column('nota', sa.String(length=24), nullable=False),
    sa.Column('pagina', sa.String(length=120), nullable=False),
    sa.Column('vendedor_id', sa.UUID(), nullable=True),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_web_vital_instante', 'web_vital', ['instante'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_web_vital_instante', table_name='web_vital')
    op.drop_table('web_vital')
    op.drop_index('ix_requisicao_log_vendedor', table_name='requisicao_log')
    op.drop_index('ix_requisicao_log_ip', table_name='requisicao_log')
    op.drop_index('ix_requisicao_log_instante', table_name='requisicao_log')
    op.drop_table('requisicao_log')
    op.drop_table('ip_bloqueado')
