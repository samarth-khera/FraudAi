"""Add immutable case investigation snapshots.

Revision ID: 13f8dace1a20
Revises: 8419249d8380
"""
from alembic import op
import sqlalchemy as sa

revision = "13f8dace1a20"
down_revision = "8419249d8380"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "case_investigation_snapshots",
        sa.Column("case_id", sa.String(50), sa.ForeignKey("fraud_cases.case_id", ondelete="RESTRICT"), primary_key=True),
        sa.Column("request_fingerprint", sa.String(64), nullable=False),
        sa.Column("investigation_digest", sa.String(64), nullable=False),
        sa.Column("dataset_id", sa.String(50), nullable=False),
        sa.Column("report_json", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )


def downgrade():
    # A downgrade must not silently destroy investigator evidence.
    if op.get_bind().execute(sa.text("SELECT COUNT(*) FROM case_investigation_snapshots")).scalar():
        raise RuntimeError("Export and preserve saved investigation snapshots before downgrading.")
    op.drop_table("case_investigation_snapshots")
