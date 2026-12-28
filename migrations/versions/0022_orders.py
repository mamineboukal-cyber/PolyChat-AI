"""Manually maintained orders with hashed customer tracking credentials."""
import sqlalchemy as sa
from alembic import op

revision = "0022_orders"
down_revision = "0021_catalog_management"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "merchant_orders",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True),
        sa.Column("reference", sa.String(40), unique=True, nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("token_hash", sa.String(64), unique=True, nullable=False),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("status IN ('received','processing','shipped','delivered','cancelled')",
                           name="merchant_orders_status_check"),
    )


def downgrade():
    op.drop_table("merchant_orders")
