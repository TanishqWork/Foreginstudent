from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response

from depth.controllers import auth_controller, payment_controller
from depth.dependencies import get_auth_service, get_complete_report_records, get_human_review_service, get_payment_history_service
from depth.models.auth_session import AuthSession
from depth.schemas.human_review import HumanReviewCheckoutRequest, HumanReviewListResponse
from depth.schemas.payments import CheckoutSessionResponse, CycleAccessResponse, CycleCheckoutRequest, PaymentHistoryResponse, WebhookResponse
from depth.services.auth_service import AuthService
from depth.services.complete_report_record_service import CompleteReportRecordService
from depth.services.human_review_service import HumanReviewService
from depth.services.payment_history_service import PaymentHistoryService

router = APIRouter(prefix="/api/payments", tags=["payments"])
Reports = Annotated[CompleteReportRecordService, Depends(get_complete_report_records)]
History = Annotated[PaymentHistoryService, Depends(get_payment_history_service)]
Reviews = Annotated[HumanReviewService, Depends(get_human_review_service)]


def require_session(request: Request, response: Response, service: Annotated[AuthService, Depends(get_auth_service)]) -> AuthSession:
    return auth_controller.require_session(request, response, service)


CurrentSession = Annotated[AuthSession, Depends(require_session)]


@router.post("/cycle/checkout", response_model=CheckoutSessionResponse)
def checkout_cycle(body: CycleCheckoutRequest, request: Request, session: CurrentSession, reports: Reports) -> CheckoutSessionResponse:
    return payment_controller.cycle_checkout(body.request_id, session.user_id, session.user.email, reports, request)


@router.get("/cycle", response_model=CycleAccessResponse)
def cycle_access(request: Request, session: CurrentSession, reports: Reports) -> CycleAccessResponse:
    return payment_controller.cycle_access(session.user_id, reports, request)


@router.get("/history", response_model=PaymentHistoryResponse)
def payment_history(response: Response, session: CurrentSession, history: History) -> PaymentHistoryResponse:
    response.headers["Cache-Control"] = "no-store"
    return payment_controller.history(str(session.user_id), history)


@router.post("/human-review/checkout", response_model=CheckoutSessionResponse)
def checkout_human_review(
    body: HumanReviewCheckoutRequest, request: Request, response: Response, session: CurrentSession, reviews: Reviews,
) -> CheckoutSessionResponse:
    response.headers["Cache-Control"] = "no-store"
    return payment_controller.human_review_checkout(body, session.user_id, session.user.email, reviews, request)


@router.get("/human-review", response_model=HumanReviewListResponse)
def human_reviews(request: Request, response: Response, session: CurrentSession, reviews: Reviews) -> HumanReviewListResponse:
    response.headers["Cache-Control"] = "no-store"
    return payment_controller.human_reviews(session.user_id, reviews, request)


@router.post("/stripe/webhook", response_model=WebhookResponse, include_in_schema=False)
async def stripe_webhook(request: Request, reports: Reports, reviews: Reviews) -> WebhookResponse:
    return await payment_controller.stripe_webhook(request, reports, reviews)
