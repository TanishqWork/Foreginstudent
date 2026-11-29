from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import DateTime, ForeignKey, Index, Uuid
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from depth.database.base import Base, utcnow


class HumanReviewRequest(Base):
    """One $249 human review order.

    `data` is a single JSON document: the student's submitted details, the `paid` flag,
    payment facts, and email delivery timestamps. It holds personal details, so treat rows as private.
    """

    __tablename__ = "human_review_requests"
    __table_args__ = (
        Index("ix_human_review_requests_user_id_created_at", "user_id", "created_at", postgresql_ops={"created_at": "DESC"}),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    data: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
