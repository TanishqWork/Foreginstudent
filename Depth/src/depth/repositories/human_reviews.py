from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from depth.models.human_review_request import HumanReviewRequest
from depth.models.purchase import Purchase

HUMAN_REVIEW_PRODUCT = "human_review"


class HumanReviewRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_for_update(self, order_id: UUID, user_id: UUID) -> HumanReviewRequest | None:
        return self.db.scalar(
            select(HumanReviewRequest)
            .where(HumanReviewRequest.id == order_id, HumanReviewRequest.user_id == user_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )

    def list_for_user(self, user_id: UUID, limit: int = 50) -> list[HumanReviewRequest]:
        return list(self.db.scalars(
            select(HumanReviewRequest)
            .where(HumanReviewRequest.user_id == user_id)
            .order_by(HumanReviewRequest.created_at.desc(), HumanReviewRequest.id.desc())
            .limit(limit)
        ))

    def add(self, order_id: UUID, user_id: UUID, data: dict[str, Any]) -> HumanReviewRequest:
        row = HumanReviewRequest(id=order_id, user_id=user_id, data=data)
        self.db.add(row)
        self.db.flush()
        return row

    def save(self, row: HumanReviewRequest, data: dict[str, Any]) -> None:
        # JSONB is not mutation-tracked, so always assign a new document.
        row.data = data
        self.db.flush()

    def add_purchase(
        self, order_id: UUID, user_id: UUID, session_id: str, amount_cents: int, paid_at: datetime, *, refunded: bool,
    ) -> bool:
        """Record the payment for Payment History. False when this Checkout Session is already recorded."""
        existing = self.db.scalar(select(Purchase.id).where(
            Purchase.provider == "stripe", Purchase.provider_payment_id == session_id,
        ))
        if existing is not None:
            return False
        self.db.add(Purchase(
            id=order_id, user_id=user_id, product_type=HUMAN_REVIEW_PRODUCT,
            status="refunded" if refunded else "paid", amount_cents=amount_cents, currency="USD",
            provider="stripe", provider_payment_id=session_id, paid_at=paid_at,
        ))
        self.db.flush()
        return True

    def refund_purchase(self, order_id: UUID, user_id: UUID) -> None:
        self.db.execute(update(Purchase).where(
            Purchase.id == order_id, Purchase.user_id == user_id,
            Purchase.product_type == HUMAN_REVIEW_PRODUCT, Purchase.provider == "stripe", Purchase.status == "paid",
        ).values(status="refunded"))
