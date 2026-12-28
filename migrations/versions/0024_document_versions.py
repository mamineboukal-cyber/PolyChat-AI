"""Keep a bounded archive of prior document revisions and protect restored versions.

Revision ID: 0024_document_versions
Revises: 0023_ticket_workflow
"""
import sqlalchemy as sa
from alembic import op

revision = "0024_document_versions"
down_revision = "0023_ticket_workflow"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("documents", sa.Column("seed_protected", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.create_table(
        "document_versions",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("source_name", sa.Text(), nullable=False),
        sa.Column("title", sa.String(50), nullable=False),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("content_hash", sa.Text(), nullable=False),
        sa.Column("origin", sa.Text(), nullable=False),
        sa.Column("seed_protected", sa.Boolean(), nullable=False),
        sa.Column("document_updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("archived_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("origin IN ('seed','upload')", name="document_versions_origin_check"),
    )
    op.create_index("document_versions_document_idx", "document_versions", ["document_id", "id"])


def downgrade():
    op.drop_table("document_versions")
    op.drop_column("documents", "seed_protected")
