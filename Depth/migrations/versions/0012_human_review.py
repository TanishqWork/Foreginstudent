"""Store $249 human review requests as one JSON document per order.

Row-level security is enabled with no policies, matching 0003_backend_rls:
FastAPI connects as the table owner, browser roles get no row access.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0012_human_review"
down_revision = "0011_cycle_access"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "human_review_requests",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("data", postgresql.JSONB(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index(
        "ix_human_review_requests_user_id_created_at", "human_review_requests",
        ["user_id", sa.text("created_at DESC")],
    )
    op.execute("ALTER TABLE public.human_review_requests ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_index("ix_human_review_requests_user_id_created_at", table_name="human_review_requests")
    op.drop_table("human_review_requests")
