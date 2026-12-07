"""Add industry, company_size and headquarters to organizations

Revision ID: b7d4e2a9c1f3
Revises: 26a3bb194065
Create Date: 2026-12-08 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b7d4e2a9c1f3'
down_revision: Union[str, Sequence[str], None] = '26a3bb194065'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('organizations', schema=None) as batch_op:
        batch_op.add_column(sa.Column('industry', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('company_size', sa.String(), nullable=True))
        batch_op.add_column(sa.Column('headquarters', sa.String(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('organizations', schema=None) as batch_op:
        batch_op.drop_column('headquarters')
        batch_op.drop_column('company_size')
        batch_op.drop_column('industry')
