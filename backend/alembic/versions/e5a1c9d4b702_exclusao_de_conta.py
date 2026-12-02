"""exclusão de conta pela própria pessoa (RN-E01 a RN-E04)

Revision ID: e5a1c9d4b702
Revises: 53911bdb7d89
Create Date: 2026-12-02 10:00:00
"""
import hashlib
from datetime import datetime, timezone
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# identificadores da revisão, usados pelo Alembic.
revision: str = 'e5a1c9d4b702'
down_revision: Union[str, None] = '53911bdb7d89'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('vendedor', sa.Column('excluida_em', sa.DateTime(), nullable=True))
    tabela = op.create_table(
        'email_com_teste',
        sa.Column('impressao', sa.String(length=64), primary_key=True),
        sa.Column('criado_em', sa.DateTime(), nullable=True),
    )
    # Toda conta que já existe ganhou os dias de teste ao nascer (RN-A01).
    # Sem isto, quem já está aqui poderia apagar a conta e testar de novo.
    # A impressão é calculada aqui, igual a conta/regras.impressao_do_email.
    emails = op.get_bind().execute(sa.text("SELECT google_email FROM vendedor")).scalars()
    linhas = {hashlib.sha256(e.strip().lower().encode()).hexdigest() for e in emails if e}
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    if linhas:
        op.bulk_insert(tabela, [{'impressao': h, 'criado_em': agora} for h in linhas])


def downgrade() -> None:
    op.drop_table('email_com_teste')
    op.drop_column('vendedor', 'excluida_em')
