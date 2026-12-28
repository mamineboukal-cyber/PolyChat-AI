"""Merchant catalog URLs and initialization marker.

Revision ID: 0021_catalog_management
Revises: 0020_document_origin
"""
import sqlalchemy as sa
from alembic import op

revision = "0021_catalog_management"
down_revision = "0020_document_origin"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("products", sa.Column("image_url", sa.Text(), nullable=True))
    op.add_column("products", sa.Column("product_url", sa.Text(), nullable=True))
    op.create_table("catalog_state",
        sa.Column("singleton", sa.Boolean(), primary_key=True, server_default=sa.true()),
        sa.Column("initialized", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("revision", sa.BigInteger(), nullable=False, server_default="0"),
        sa.CheckConstraint("singleton", name="catalog_state_singleton"))
    op.execute("INSERT INTO catalog_state (singleton, initialized) VALUES (true, EXISTS (SELECT 1 FROM products))")

def downgrade():
    op.drop_table("catalog_state")
    op.drop_column("products", "product_url")
    op.drop_column("products", "image_url")
