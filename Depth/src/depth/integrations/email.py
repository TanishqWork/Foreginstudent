"""Server-side email over SMTP (Hostinger in production). Credentials never leave the backend."""
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid

from depth.core.config import Settings

logger = logging.getLogger(__name__)

SMTP_TIMEOUT_SECONDS = 20


class EmailUnavailable(Exception):
    """Sending failed; provider responses and credentials are not exposed."""


class SmtpMailer:
    def __init__(self, settings: Settings):
        self.settings = settings

    @property
    def configured(self) -> bool:
        s = self.settings
        return bool(s.smtp_host and s.smtp_username and s.smtp_password and s.smtp_from and s.owner_email)

    @property
    def owner_email(self) -> str | None:
        return self.settings.owner_email

    def send(
        self, to: str, subject: str, body: str, *, html: str | None = None, reply_to: str | None = None,
    ) -> None:
        """Send one email: plain text, plus an HTML alternative when given.

        Raises EmailUnavailable on any SMTP, network, or TLS failure.
        """
        s = self.settings
        if not self.configured:
            raise EmailUnavailable()
        message = EmailMessage()
        # EmailMessage refuses CR/LF in header values, so submitted text cannot add headers.
        try:
            message["From"] = formataddr((s.smtp_from_name or "", s.smtp_from))
            message["To"] = to
            message["Subject"] = subject
            # Date and Message-ID are added here because smtplib does not; filters penalise mail without them.
            message["Date"] = formatdate(usegmt=True)
            message["Message-ID"] = make_msgid(domain=s.smtp_from.partition("@")[2])
            if reply_to:
                message["Reply-To"] = reply_to
        except ValueError as error:
            raise EmailUnavailable() from error
        message.set_content(body)
        if html:
            message.add_alternative(html, subtype="html")

        context = ssl.create_default_context()
        stage = "connect"
        try:
            if s.smtp_port == 465:
                client = smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=SMTP_TIMEOUT_SECONDS, context=context)
            else:
                client = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=SMTP_TIMEOUT_SECONDS)
            with client:
                if s.smtp_port != 465:
                    stage = "starttls"
                    client.starttls(context=context)
                stage = "login"
                client.login(s.smtp_username, s.smtp_password.get_secret_value())
                stage = "send"
                client.send_message(message)
                stage = "disconnect"
        except (smtplib.SMTPException, OSError) as error:
            # Omit raw SMTP replies, which can echo addresses or credentials.
            logger.warning("Email delivery failed during %s (%s)", stage, type(error).__name__)
            raise EmailUnavailable() from error
