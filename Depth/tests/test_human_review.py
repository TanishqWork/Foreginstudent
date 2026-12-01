import json
from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

from depth.core.exceptions import PaymentError
from depth.integrations.email import EmailUnavailable
from depth.schemas.human_review import HumanReviewCheckoutRequest, HumanReviewDetails
from depth.services import payment_service
from depth.services.human_review_service import HUMAN_REVIEW_PRICE_CENTS, HumanReviewService, order_id_for
from depth.services.payment_service import create_human_review_checkout, fulfill_stripe_webhook, human_review_history
from test_payments import settings as stripe_settings, signature

OWNER = UUID("7d9e8f2a-1111-4c3b-9a55-0123456789ab")
OTHER = UUID("7d9e8f2a-2222-4c3b-9a55-0123456789ab")
PAID_AT = datetime(2026, 11, 26, 14, 3, tzinfo=timezone.utc)
DETAILS = HumanReviewDetails(full_name="  Priya Sharma ", target_program="MSc Data Science", application_deadline="2027-01-15")


def settings(**overrides):
    return stripe_settings().model_copy(update={"stripe_human_review_price_id": "price_human_review", **overrides})


class MemoryDb:
    def __init__(self):
        self.commits = 0
        self.rollbacks = 0

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


class MemoryRepository:
    def __init__(self):
        self.rows: dict[UUID, SimpleNamespace] = {}
        self.purchases: dict[str, dict] = {}

    def get_for_update(self, order_id, user_id):
        row = self.rows.get(order_id)
        return row if row is not None and row.user_id == user_id else None

    def list_for_user(self, user_id, limit=50):
        return [row for row in reversed(self.rows.values()) if row.user_id == user_id][:limit]

    def add(self, order_id, user_id, data):
        assert order_id not in self.rows
        self.rows[order_id] = SimpleNamespace(id=order_id, user_id=user_id, data=json.loads(json.dumps(data)))
        return self.rows[order_id]

    def save(self, row, data):
        row.data = json.loads(json.dumps(data))

    def add_purchase(self, order_id, user_id, session_id, amount_cents, paid_at, *, refunded):
        if session_id in self.purchases:
            return False
        self.purchases[session_id] = {
            "id": order_id, "user_id": user_id, "amount_cents": amount_cents,
            "status": "refunded" if refunded else "paid", "product_type": "human_review",
        }
        return True

    def refund_purchase(self, order_id, user_id):
        for purchase in self.purchases.values():
            if purchase["id"] == order_id and purchase["user_id"] == user_id and purchase["status"] == "paid":
                purchase["status"] = "refunded"


class FakeMailer:
    owner_email = "reviews@example.com"

    def __init__(self, configured=True, fail_for: set[str] | None = None):
        self.configured = configured
        self.fail_for = fail_for or set()
        self.sent: list[dict] = []

    def send(self, to, subject, body, *, html=None, reply_to=None):
        if to in self.fail_for:
            raise EmailUnavailable()
        self.sent.append({"to": to, "subject": subject, "body": body, "html": html, "reply_to": reply_to})


class ReviewStripe:
    def __init__(self):
        self.calls = []
        self.session = None

    def create_checkout_session(self, **kwargs):
        self.calls.append(kwargs)
        return "https://checkout.stripe.com/c/pay/cs_test_review"

    def get_checkout_session(self, session_id):
        assert session_id == self.session["id"]
        return self.session

    def paid_event(self, *, amount=HUMAN_REVIEW_PRICE_CENTS, price=None, currency="usd", livemode=False, refunded=False):
        order = self.calls[-1]
        metadata = {field: order[field] for field in ("product", "user_id", "purchase_id")}
        self.session = {
            "id": "cs_test_review1", "object": "checkout.session", "mode": "payment", "livemode": livemode,
            "payment_status": "paid", "amount_total": amount, "currency": currency, "metadata": metadata,
            "client_reference_id": f"{order['user_id']}:{order['purchase_id']}",
            "line_items": {"data": [{"quantity": 1, "price": {"id": price or order["price_id"]}}], "has_more": False},
            "payment_intent": {"latest_charge": {"refunded": refunded}},
        }
        return {"type": "checkout.session.completed", "created": int(PAID_AT.timestamp()),
                "data": {"object": {**self.session}}}

    def refund_event(self):
        return {"type": "charge.refunded", "data": {"object": {
            "object": "charge", "livemode": False, "refunded": True, "metadata": self.session["metadata"],
        }}}


def service(mailer=None):
    return HumanReviewService(
        MemoryDb(), MemoryRepository(), mailer or FakeMailer(), frontend_url="https://app.example.test",
    )


def deliver(event, reviews, config=None, stripe=None):
    payload = json.dumps(event).encode()
    return fulfill_stripe_webhook(payload, signature(payload), None, config or settings(), stripe, reviews=reviews)


def checkout(reviews, stripe, request_id=None, details=DETAILS, owner=OWNER, config=None):
    body = HumanReviewCheckoutRequest(request_id=request_id or uuid4(), details=details)
    return create_human_review_checkout(body, owner, "student@example.com", reviews, config or settings(), stripe)


def only_row(reviews):
    (row,) = reviews.repository.rows.values()
    return row.data


def test_checkout_saves_details_as_unpaid_json_and_sends_only_ids_to_stripe():
    reviews, stripe = service(), ReviewStripe()
    request_id = uuid4()
    response = checkout(reviews, stripe, request_id)
    assert str(response.url) == "https://checkout.stripe.com/c/pay/cs_test_review"
    data = only_row(reviews)
    assert data["paid"] is False and data["payment"] is None and data["refunded"] is False
    assert data["user_id"] == str(OWNER) and data["account_email"] == "student@example.com"
    assert data["details"]["full_name"] == "Priya Sharma" and data["details"]["application_deadline"] == "2027-01-15"
    assert data["notifications"] == {"owner_sent_at": None, "user_sent_at": None}
    call = stripe.calls[0]
    assert call["price_id"] == "price_human_review" and call["product"] == "human_review"
    assert call["purchase_id"] == str(order_id_for(OWNER, request_id)) == data["order_id"]
    assert call["success_url"].endswith("/dashboard/human-review?review=success")
    assert call["cancel_url"].endswith("/dashboard/human-review?review=cancelled")
    assert "Priya" not in json.dumps(call)


def test_retry_reuses_one_order_and_can_edit_details_until_paid():
    reviews, stripe = service(), ReviewStripe()
    request_id = uuid4()
    checkout(reviews, stripe, request_id)
    edited = DETAILS.model_copy(update={"target_program": "MPP"})
    checkout(reviews, stripe, request_id, details=edited)
    assert len(reviews.repository.rows) == 1
    assert only_row(reviews)["details"]["target_program"] == "MPP"
    assert stripe.calls[0]["purchase_id"] == stripe.calls[1]["purchase_id"]


def test_same_request_id_from_another_user_creates_a_separate_order():
    reviews, stripe = service(), ReviewStripe()
    request_id = uuid4()
    checkout(reviews, stripe, request_id)
    checkout(reviews, stripe, request_id, owner=OTHER)
    assert {row.user_id for row in reviews.repository.rows.values()} == {OWNER, OTHER}
    assert len(reviews.list(OWNER)) == 1 and len(reviews.list(OTHER)) == 1


def test_checkout_requires_configured_price():
    with pytest.raises(PaymentError, match="not_configured"):
        checkout(service(), ReviewStripe(), config=settings(stripe_human_review_price_id=None))
    assert human_review_history(OWNER, service(), settings(stripe_human_review_price_id=None)).price_cents is None
    assert human_review_history(OWNER, service(), settings()).price_cents == 24900


def test_paid_webhook_marks_paid_once_records_purchase_and_sends_both_emails():
    mailer = FakeMailer()
    reviews, stripe = service(mailer), ReviewStripe()
    request_id = uuid4()
    checkout(reviews, stripe, request_id)
    event = stripe.paid_event()
    assert deliver(event, reviews, stripe=stripe).received is True
    data = only_row(reviews)
    assert data["paid"] is True and data["refunded"] is False
    assert data["payment"] == {
        "provider": "stripe", "checkout_session_id": "cs_test_review1", "amount_cents": 24900,
        "currency": "USD", "paid_at": PAID_AT.isoformat(),
    }
    assert data["notifications"]["owner_sent_at"] and data["notifications"]["user_sent_at"]
    assert [m["to"] for m in mailer.sent] == ["reviews@example.com", "student@example.com"]
    owner_mail, student_mail = mailer.sent
    assert owner_mail["reply_to"] == "student@example.com" and student_mail["reply_to"] == "reviews@example.com"
    for text in ("Name: Priya Sharma", "Email: student@example.com", "MSc Data Science", "Deadline: 15 January 2027"):
        assert text in owner_mail["body"] and text in student_mail["body"]
    assert "$249.00 USD" in student_mail["body"]
    assert owner_mail["subject"] == "New paid review: Priya Sharma · MSc Data Science"
    assert student_mail["subject"] == "You're all set, Priya. Dr Banda will be in touch"
    assert "Dr Banda will be in touch" in student_mail["html"] and "Priya Sharma" in owner_mail["html"]
    assert "https://app.example.test/dashboard/human-review" in student_mail["html"]
    assert list(reviews.repository.purchases.values())[0]["status"] == "paid"

    # Stripe retries and async events must not pay, record, or email twice.
    deliver(event, reviews, stripe=stripe)
    deliver({**event, "type": "checkout.session.async_payment_succeeded"}, reviews, stripe=stripe)
    assert len(mailer.sent) == 2 and len(reviews.repository.purchases) == 1

    (item,) = reviews.list(OWNER)
    assert item.status == "paid" and item.amount_cents == 24900 and item.request_id == request_id
    assert item.email == "student@example.com"
    assert item.confirmation_sent_at is not None and item.paid_at == PAID_AT


@pytest.mark.parametrize("change", [
    {"amount": 2900}, {"price": "price_other"}, {"currency": "eur"}, {"livemode": True},
])
def test_webhook_rejects_sessions_that_do_not_match_the_order(change):
    reviews, stripe = service(), ReviewStripe()
    checkout(reviews, stripe)
    with pytest.raises(PaymentError, match="invalid_webhook"):
        deliver(stripe.paid_event(**change), reviews, stripe=stripe)
    assert only_row(reviews)["paid"] is False and reviews.repository.purchases == {}


def test_unpaid_session_and_bad_signature_change_nothing():
    reviews, stripe = service(), ReviewStripe()
    checkout(reviews, stripe)
    event = stripe.paid_event()
    unpaid = {**event, "data": {"object": {**event["data"]["object"], "payment_status": "unpaid"}}}
    deliver(unpaid, reviews, stripe=stripe)
    with pytest.raises(PaymentError, match="invalid_webhook"):
        fulfill_stripe_webhook(json.dumps(event).encode(), "t=1,v1=bad", None, settings(), stripe, reviews=reviews)
    assert only_row(reviews)["paid"] is False


@pytest.mark.parametrize("failed_recipient, successful_recipient, missing_stamp, sent_stamp", [
    ("student@example.com", "reviews@example.com", "user_sent_at", "owner_sent_at"),
    ("reviews@example.com", "student@example.com", "owner_sent_at", "user_sent_at"),
])
def test_smtp_failure_keeps_payment_and_retry_sends_only_missing_email(
    failed_recipient, successful_recipient, missing_stamp, sent_stamp,
):
    mailer = FakeMailer(fail_for={failed_recipient})
    reviews, stripe = service(mailer), ReviewStripe()
    checkout(reviews, stripe)
    event = stripe.paid_event()
    with pytest.raises(PaymentError, match="notification_failed"):
        deliver(event, reviews, stripe=stripe)
    data = only_row(reviews)
    assert data["paid"] is True and data["notifications"][sent_stamp] and data["notifications"][missing_stamp] is None
    assert [m["to"] for m in mailer.sent] == [successful_recipient]

    mailer.fail_for = set()
    deliver(event, reviews, stripe=stripe)
    assert [m["to"] for m in mailer.sent] == [successful_recipient, failed_recipient]
    assert only_row(reviews)["notifications"][missing_stamp]


def test_unconfigured_email_still_records_payment():
    mailer = FakeMailer(configured=False)
    reviews, stripe = service(mailer), ReviewStripe()
    checkout(reviews, stripe)
    deliver(stripe.paid_event(), reviews, stripe=stripe)
    assert only_row(reviews)["paid"] is True and mailer.sent == []
    assert reviews.list(OWNER)[0].confirmation_sent_at is None


def test_refund_after_payment_and_refund_before_payment():
    reviews, stripe = service(), ReviewStripe()
    checkout(reviews, stripe)
    deliver(stripe.paid_event(), reviews, stripe=stripe)
    deliver(stripe.refund_event(), reviews, stripe=stripe)
    data = only_row(reviews)
    assert data["paid"] is False and data["refunded"] is True
    assert list(reviews.repository.purchases.values())[0]["status"] == "refunded"
    assert reviews.list(OWNER)[0].status == "refunded"
    with pytest.raises(PaymentError, match="review_paid"):
        checkout(reviews, stripe, UUID(data["request_id"]))

    early = service()
    stripe = ReviewStripe()
    checkout(early, stripe)
    event = stripe.paid_event()
    deliver(stripe.refund_event(), early, stripe=stripe)
    deliver(event, early, stripe=stripe)
    data = only_row(early)
    assert data["paid"] is False and data["refunded"] is True and data["payment"]["amount_cents"] == 24900
    assert list(early.repository.purchases.values())[0]["status"] == "refunded"
    assert early.mailer.sent == []


def test_paid_order_cannot_be_edited():
    reviews, stripe = service(), ReviewStripe()
    request_id = uuid4()
    checkout(reviews, stripe, request_id)
    deliver(stripe.paid_event(), reviews, stripe=stripe)
    with pytest.raises(PaymentError, match="review_paid"):
        checkout(reviews, stripe, request_id)


def test_details_require_name_program_and_deadline_only():
    assert DETAILS.full_name == "Priya Sharma"
    for bad in (
        {"full_name": " ", "target_program": "x", "application_deadline": "2027-01-15"},
        {"full_name": "a", "target_program": "x" * 201, "application_deadline": "2027-01-15"},
        {"full_name": "a", "target_program": "x"},
        {"full_name": "a", "target_program": "x", "application_deadline": "15/01/2027"},
        {"full_name": "a", "target_program": "x", "application_deadline": "2027-01-15", "email": "x@example.com"},
    ):
        with pytest.raises(ValueError):
            HumanReviewDetails(**bad)


def test_human_review_routes_end_to_end(auth_context, monkeypatch):
    """PostgreSQL + HTTP: runs when TEST_DATABASE_URL points at a *_test database."""
    client = auth_context.client
    configured = settings()
    auth_context.app.state.settings = auth_context.app.state.settings.model_copy(update={
        field: getattr(configured, field) for field in (
            "payments_mode", "stripe_secret_key", "stripe_complete_report_price_id",
            "stripe_webhook_secret", "stripe_human_review_price_id",
        )
    })
    stripe = ReviewStripe()
    mailer = FakeMailer()
    auth_context.app.state.mailer = mailer
    monkeypatch.setattr(payment_service, "StripeCheckoutClient", lambda _: stripe)

    assert client.get("/api/payments/human-review").status_code == 401
    auth_context.sign_in()
    listing = client.get("/api/payments/human-review")
    assert listing.json() == {"price_cents": 24900, "items": []}
    assert listing.headers["cache-control"] == "no-store"

    order = {"request_id": str(uuid4()), "details": DETAILS.model_dump(mode="json")}
    assert client.post("/api/payments/human-review/checkout", json=order, headers={"Origin": "https://other.example"}).status_code == 403
    bad = {**order, "details": {**order["details"], "full_name": ""}}
    assert client.post("/api/payments/human-review/checkout", json=bad).status_code == 422
    for _ in range(2):
        assert client.post("/api/payments/human-review/checkout", json=order).status_code == 200
    (item,) = client.get("/api/payments/human-review").json()["items"]
    assert item["status"] == "awaiting_payment" and item["request_id"] == order["request_id"]

    event = stripe.paid_event()
    payload = json.dumps(event).encode()
    response = client.post("/api/payments/stripe/webhook", content=payload, headers={"Stripe-Signature": signature(payload)})
    assert response.status_code == 200
    (item,) = client.get("/api/payments/human-review").json()["items"]
    assert item["status"] == "paid" and item["amount_cents"] == 24900 and item["confirmation_sent_at"]
    assert len(mailer.sent) == 2
    history = client.get("/api/payments/history").json()["items"]
    assert [(row["product_type"], row["amount_cents"], row["status"]) for row in history] == [("human_review", 24900, "paid")]
    assert client.post("/api/payments/human-review/checkout", json=order).status_code == 409
