"""Merchant chat branding settings."""
import sqlalchemy as sa
from alembic import op

revision = "0025_brand_settings"
down_revision = "0024_document_versions"
branch_labels = None
depends_on = None

DEFAULTS = [("logo_url", "ui", ""), ("primary_color", "ui", "#6934ce")]
settings = sa.table("settings", sa.column("key", sa.String), sa.column("kind", sa.String), sa.column("value", sa.Text))

def upgrade():
    op.bulk_insert(settings, [{"key":key,"kind":kind,"value":value} for key,kind,value in DEFAULTS])

def downgrade():
    op.execute(settings.delete().where(settings.c.key.in_([r[0] for r in DEFAULTS])))
