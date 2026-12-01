import logging
from datetime import datetime
from typing import Any
from uuid import NAMESPACE_URL, UUID, uuid5

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from depth.core.exceptions import PaymentError
from depth.database.base import utcnow
from depth.integrations.email import EmailUnavailable, SmtpMailer
from depth.repositories.human_reviews import HUMAN_REVIEW_PRODUCT, HumanReviewRepository
from depth.schemas.human_review import HumanReviewDetails, HumanReviewItem
from depth.services.human_review_emails import owner_email, reference, student_email

logger = logging.getLogger(__name__)

HUMAN_REVIEW_PRICE_CENTS = 24900
_NOTICES = ("owner", "user")


def order_id_for(owner_id: UUID, request_id: UUID) -> UUID:
    """Bind the client's retry key to its owner, so one user's key can never reach another user's row."""
    return uuid5(NAMESPACE_URL, f"{HUMAN_REVIEW_PRODUCT}/{owner_id}/{request_id}")


def _item(data: dict[str, Any]) -> HumanReviewItem:
    payment = data.get("payment") or {}
    status = "refunded" if data.get("refunded") else "paid" if data.get("paid") else "awaiting_payment"
    return HumanReviewItem(
        request_id=data["request_id"], reference=reference(data["order_id"]), status=status,
        details=HumanReviewDetails.model_validate(data["details"]), email=data["account_email"],
        amount_cents=payment.get("amount_cents"), currency=payment.get("currency"),
        submitted_at=data["submitted_at"], paid_at=payment.get("paid_at"),
        confirmation_sent_at=(data.get("notifications") or {}).get("user_sent_at"),
    )


class HumanReviewService:
    def __init__(
        self, db: Session, repository: HumanReviewRepository, mailer: SmtpMailer,
        *, frontend_url: str = "http://localhost:5173",
    ):
        self.db = db
        self.repository = repository
        self.mailer = mailer
        self.frontend_url = frontend_url

    def _transaction(self, work):
        try:
            result = work()
            self.db.commit()
            return result
        except BaseException:
            self.db.rollback()
            raise

    def list(self, owner_id: UUID) -> list[HumanReviewItem]:
        return [_item(row.data) for row in self.repository.list_for_user(owner_id)]

    def save_details(self, request_id: UUID, owner_id: UUID, account_email: str, details: HumanReviewDetails) -> UUID:
        """Create the order document with `paid: false`, or replace its details while it is unpaid."""
        order_id = order_id_for(owner_id, request_id)
        submitted = details.model_dump(mode="json")

        def work() -> None:
            row = self.repository.get_for_update(order_id, owner_id)
            if row is None:
                self.repository.add(order_id, owner_id, {
                    "request_id": str(request_id), "order_id": str(order_id), "user_id": str(owner_id),
                    "account_email": account_email, "details": submitted,
                    "paid": False, "refunded": False, "payment": None,
                    "notifications": {"owner_sent_at": None, "user_sent_at": None},
                    "submitted_at": utcnow().isoformat(),
                })
                return
            if row.data.get("paid") or row.data.get("payment") or row.data.get("refunded"):
                raise PaymentError("review_paid")
            self.repository.save(row, {**row.data, "account_email": account_email, "details": submitted})

        self._transaction(work)
        return order_id

    def record_payment(
        self, order_id: UUID, owner_id: UUID, session_id: str, amount_cents: int, paid_at: datetime, *, refunded: bool,
    ) -> None:
        """Mark the order paid exactly once and add it to Payment History."""

        def work() -> None:
            row = self.repository.get_for_update(order_id, owner_id)
            if row is None:
                raise PaymentError("invalid_webhook")
            if row.data.get("payment"):
                return
            # A refund delivered ahead of the paid event has already flagged the order.
            is_refunded = refunded or bool(row.data.get("refunded"))
            self.repository.add_purchase(order_id, owner_id, session_id, amount_cents, paid_at, refunded=is_refunded)
            self.repository.save(row, {
                **row.data, "paid": not is_refunded, "refunded": is_refunded,
                "payment": {
                    "provider": "stripe", "checkout_session_id": session_id, "amount_cents": amount_cents,
                    "currency": "USD", "paid_at": paid_at.isoformat(),
                },
            })

        self._transaction(work)

    def record_refund(self, order_id: UUID, owner_id: UUID) -> None:
        def work() -> None:
            row = self.repository.get_for_update(order_id, owner_id)
            if row is None:
                return
            self.repository.refund_purchase(order_id, owner_id)
            self.repository.save(row, {**row.data, "paid": False, "refunded": True})

        self._transaction(work)

    def send_notifications(self, order_id: UUID, owner_id: UUID) -> None:
        """Email the owner the details and the student an acknowledgement, each at most once.

        SMTP failures raise `notification_failed` so Stripe retries the webhook; the retry
        only sends what has not been delivered yet.
        """
        if not self.mailer.configured:
            logger.warning("Human review emails skipped: SMTP settings and OWNER_EMAIL are not configured")
            return
        failed = False
        for notice in _NOTICES:
            key = f"{notice}_sent_at"
            try:
                # Keep the row locked while sending so concurrent webhook deliveries cannot send twice.
                row = self.repository.get_for_update(order_id, owner_id)
                if row is None or not row.data.get("paid") or (row.data.get("notifications") or {}).get(key):
                    self.db.rollback()
                    continue
                if notice == "owner":
                    mail = owner_email(row.data, today=utcnow().date())
                    to, reply_to = self.mailer.owner_email, row.data.get("account_email")
                else:
                    mail = student_email(row.data, frontend_url=self.frontend_url, reply_address=self.mailer.owner_email)
                    to, reply_to = row.data["account_email"], self.mailer.owner_email
                self.mailer.send(to, mail.subject, mail.text, html=mail.html, reply_to=reply_to)
                notifications = {**(row.data.get("notifications") or {}), key: utcnow().isoformat()}
                self.repository.save(row, {**row.data, "notifications": notifications})
                self.db.commit()
            except EmailUnavailable:
                self.db.rollback()
                logger.warning("Human review notification failed for recipient role %s", notice)
                failed = True
            except SQLAlchemyError:
                self.db.rollback()
                raise
        if failed:
            raise PaymentError("notification_failed")
