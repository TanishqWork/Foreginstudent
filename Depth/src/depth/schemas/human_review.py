from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class HumanReviewDetails(BaseModel):
    """What the student types into the human review pop-up."""

    model_config = ConfigDict(extra="forbid")

    full_name: RequiredText
    target_program: RequiredText
    application_deadline: date


class HumanReviewCheckoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID = Field(description="Client-generated UUID; repeating it reuses the same order.")
    details: HumanReviewDetails


class HumanReviewItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    request_id: UUID
    reference: str
    status: Literal["awaiting_payment", "paid", "refunded"]
    details: HumanReviewDetails
    email: str
    amount_cents: int | None = Field(default=None, ge=0)
    currency: str | None = None
    submitted_at: datetime
    paid_at: datetime | None = None
    confirmation_sent_at: datetime | None = None


class HumanReviewListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    price_cents: int | None
    items: list[HumanReviewItem]
