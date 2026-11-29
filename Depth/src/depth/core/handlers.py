import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from depth.core.exceptions import (
    AssessmentError, AuthenticationError, AuthInputError, AuthProviderUnavailableError,
    ExistingAccountSignInError, LLMError, PaymentError, RateLimitError,
)

logger = logging.getLogger(__name__)


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AuthProviderUnavailableError)
    async def auth_provider_unavailable(request: Request, error: AuthProviderUnavailableError):
        return JSONResponse(status_code=503, content={"detail": "Authentication is unavailable. Please try again later."})

    @app.exception_handler(AuthInputError)
    async def auth_input_error(request: Request, error: AuthInputError):
        return JSONResponse(status_code=422, content={"detail": str(error)})

    @app.exception_handler(AssessmentError)
    async def assessment_error(request: Request, error: AssessmentError):
        errors = {
            "not_found": (404, "This assessment is unavailable. Run a new free assessment."),
            "locked": (403, "Purchase this complete report before generating it."),
            "generating": (409, "This report is already generating. Wait for it to finish."),
            "needs_input": (422, "Complete the free assessment inputs before unlocking a report."),
            "exhausted": (403, "This purchase has no complete report generations remaining."),
            "already_unlocked": (409, "This complete report is already unlocked."),
        }
        code, detail = errors[error.code]
        return JSONResponse(status_code=code, content={"detail": detail}, headers={"Cache-Control": "no-store"})

    @app.exception_handler(PaymentError)
    async def payment_error(request: Request, error: PaymentError):
        errors = {
            "not_configured": (503, "Payments are not configured. Please try again later."),
            "provider_unavailable": (502, "Checkout is unavailable. Please try again later."),
            "invalid_webhook": (400, "Invalid payment event."),
            "cycle_active": (409, "Application Cycle Access is already active."),
            "review_paid": (409, "This human review request is already paid."),
            "notification_failed": (503, "Payment recorded; confirmation email is delayed."),
        }
        code, detail = errors[error.code]
        return JSONResponse(status_code=code, content={"detail": detail}, headers={"Cache-Control": "no-store"})

    @app.exception_handler(LLMError)
    async def llm_error(request: Request, error: LLMError):
        return JSONResponse(
            status_code=502, content={"detail": "AI generation did not return a complete response."},
        )

    @app.exception_handler(AuthenticationError)
    async def authentication_error(request: Request, error: AuthenticationError):
        return JSONResponse(status_code=401, content={"detail": "Invalid email, password, or session."})

    @app.exception_handler(ExistingAccountSignInError)
    async def existing_account_sign_in_error(request: Request, error: ExistingAccountSignInError):
        return JSONResponse(status_code=401, content={"detail": (
            "This email already has an account. Choose Continue with Google if you signed up with Google, "
            "or try your existing password. Use Forgot your password to reset it. "
            "To create a separate account, enter a different email."
        )})

    @app.exception_handler(RateLimitError)
    async def rate_limit_error(request: Request, error: RateLimitError):
        return JSONResponse(
            status_code=429, content={"detail": str(error)},
            headers={"Retry-After": str(error.retry_after)},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError):
        # FastAPI's default validation response includes raw input. Never echo passwords.
        details = [
            {"type": item["type"], "loc": item["loc"], "msg": item["msg"]}
            for item in error.errors()
        ]
        return JSONResponse(status_code=422, content={"detail": details})

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request: Request, error: SQLAlchemyError):
        logger.error("Database operation failed (%s)", type(error).__name__)
        return JSONResponse(
            status_code=503,
            content={"detail": "Database is unavailable. Please try again later."},
        )
