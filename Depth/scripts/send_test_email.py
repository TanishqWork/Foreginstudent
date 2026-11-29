"""Send one test email through the configured SMTP mailbox (Hostinger) to OWNER_EMAIL.

Run from Depth:  uv run python scripts/send_test_email.py
     Designs:    uv run python scripts/send_test_email.py --samples   (both human review emails, sample data)
Reads the ignored Depth/.env. Prints only the outcome, never the password or server replies.
"""
import sys
from datetime import date, datetime, timedelta, timezone

from pydantic import ValidationError

from depth.core.config import Settings
from depth.integrations.email import EmailUnavailable, SmtpMailer
from depth.services.human_review_emails import owner_email, student_email

REQUIRED = ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM", "OWNER_EMAIL")


def send_samples(mailer: SmtpMailer, settings: Settings) -> None:
    """Send both human review emails, filled with sample data, to OWNER_EMAIL."""
    sample = {
        "order_id": "4f9a2c71-0000-4000-8000-000000000000",
        "account_email": settings.owner_email,
        "details": {"full_name": "Amara Osei", "target_program": "MPH, Johns Hopkins Bloomberg",
                    "application_deadline": (date.today() + timedelta(days=46)).isoformat()},
        "payment": {"amount_cents": 24900, "checkout_session_id": "cs_test_sample",
                    "paid_at": datetime.now(timezone.utc).isoformat()},
    }
    for mail in (
        student_email(sample, frontend_url=settings.frontend_url, reply_address=settings.owner_email),
        owner_email(sample, today=date.today()),
    ):
        mailer.send(settings.owner_email, f"[Sample] {mail.subject}", mail.text, html=mail.html,
                    reply_to=settings.owner_email)


def main() -> int:
    try:
        settings = Settings()
    except ValidationError as error:
        fields = ", ".join(sorted({str(item["loc"][0]).upper() for item in error.errors()}))
        print(f"Depth/.env has invalid values: {fields}")
        return 1
    mailer = SmtpMailer(settings)
    if not mailer.configured:
        print("Set " + ", ".join(REQUIRED) + " in Depth/.env first.")
        return 1
    try:
        if "--samples" in sys.argv[1:]:
            send_samples(mailer, settings)
        else:
            mailer.send(
                settings.owner_email,
                "Statement Studio test email",
                "This is a test from the Statement Studio backend.\n\n"
                "If you can read this, human review notifications will be delivered to this address.",
                reply_to=settings.owner_email,
            )
    except EmailUnavailable as error:
        cause = type(error.__cause__).__name__ if error.__cause__ else "unknown error"
        print(f"Sending failed ({cause}). Check SMTP_HOST, SMTP_PORT, SMTP_USERNAME and SMTP_PASSWORD.")
        return 1
    sent = "Both sample emails sent" if "--samples" in sys.argv[1:] else "Sent"
    print(f"{sent}. Check the inbox for {settings.owner_email}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
