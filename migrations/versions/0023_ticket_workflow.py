"""Independent support ticket workflow, controlled exclusively by the team."""
import sqlalchemy as sa
from alembic import op

revision = "0023_ticket_workflow"
down_revision = "0022_orders"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("conversations", sa.Column("priority", sa.String(10), nullable=False, server_default="normal"))
    op.add_column("conversations", sa.Column("ticket_status", sa.String(10), nullable=False, server_default="open"))
    op.add_column("conversations", sa.Column("resolved_at", sa.TIMESTAMP(timezone=True)))
    op.create_check_constraint("conversations_priority_check", "conversations", "priority IN ('normal', 'urgent')")
    op.create_check_constraint("conversations_ticket_status_check", "conversations", "ticket_status IN ('open', 'pending', 'resolved')")
    op.create_check_constraint("conversations_resolution_check", "conversations",
                               "(ticket_status = 'resolved') = (resolved_at IS NOT NULL)")


def downgrade():
    for name in ("conversations_resolution_check", "conversations_ticket_status_check", "conversations_priority_check"):
        op.drop_constraint(name, "conversations", type_="check")
    for name in ("resolved_at", "ticket_status", "priority"):
        op.drop_column("conversations", name)
