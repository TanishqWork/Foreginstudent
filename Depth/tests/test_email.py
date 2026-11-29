import smtplib

import pytest

from depth.core.config import Settings
from depth.integrations import email as email_module
from depth.integrations.email import EmailUnavailable, SmtpMailer


def smtp_settings(**overrides) -> Settings:
    values = {
        "database_url": "postgresql+psycopg://test:test@example.test:5432/app",
        "supabase_url": "https://auth.example.test",
        "supabase_publishable_key": "publishable",
        "smtp_host": "smtp.hostinger.com",
        "smtp_port": 465,
        "smtp_username": "banda@example.com",
        "smtp_password": "mailbox-secret",
        "smtp_from": "banda@example.com",
        "smtp_from_name": "Statement Studio Reviews",
        "owner_email": "reviews@example.com",
        "_env_file": None,
    }
    values.update(overrides)
    return Settings(**values)


class FakeSMTP:
    instances: list["FakeSMTP"] = []
    fail_on: str | None = None

    def __init__(self, host, port, timeout=None, context=None):
        self.host, self.port, self.timeout, self.context = host, port, timeout, context
        self.calls: list[str] = []
        self.sent = []
        FakeSMTP.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.calls.append("quit")

    def _step(self, name):
        self.calls.append(name)
        if FakeSMTP.fail_on == name:
            raise smtplib.SMTPAuthenticationError(535, b"Incorrect authentication data for banda@example.com")

    def starttls(self, context=None):
        self._step("starttls")

    def login(self, username, password):
        self._step("login")
        self.credentials = (username, password)

    def send_message(self, message):
        self._step("send")
        self.sent.append(message)


@pytest.fixture
def fake_smtp(monkeypatch):
    FakeSMTP.instances = []
    FakeSMTP.fail_on = None
    monkeypatch.setattr(email_module.smtplib, "SMTP_SSL", FakeSMTP)
    monkeypatch.setattr(email_module.smtplib, "SMTP", FakeSMTP)
    return FakeSMTP


def test_port_465_uses_implicit_tls_and_sends_plain_text(fake_smtp):
    SmtpMailer(smtp_settings()).send("student@example.com", "Received", "Hello", reply_to="reviews@example.com")
    client = fake_smtp.instances[0]
    assert (client.host, client.port, client.timeout) == ("smtp.hostinger.com", 465, 20)
    assert client.context is not None and client.context.verify_mode.name == "CERT_REQUIRED"
    assert client.calls == ["login", "send", "quit"]
    assert client.credentials == ("banda@example.com", "mailbox-secret")
    message = client.sent[0]
    assert message["From"] == "Statement Studio Reviews <banda@example.com>"
    assert message["To"] == "student@example.com"
    assert message["Reply-To"] == "reviews@example.com"
    assert message["Message-ID"].endswith("@example.com>")
    assert message.get_content_type() == "text/plain"
    assert message.get_content().strip() == "Hello"


def test_other_ports_upgrade_with_starttls_before_login(fake_smtp):
    SmtpMailer(smtp_settings(smtp_port=587)).send("student@example.com", "Received", "Hello")
    assert fake_smtp.instances[0].calls == ["starttls", "login", "send", "quit"]


def test_smtp_failure_is_mapped_without_leaking_server_reply(fake_smtp, caplog):
    fake_smtp.fail_on = "login"
    with pytest.raises(EmailUnavailable) as caught:
        SmtpMailer(smtp_settings()).send("student@example.com", "Received", "Hello")
    assert "banda@example.com" not in str(caught.value)
    assert "mailbox-secret" not in caplog.text and "Incorrect authentication" not in caplog.text
    assert "SMTPAuthenticationError" in caplog.text


def test_network_failure_is_mapped(monkeypatch):
    def refuse(*_args, **_kwargs):
        raise ConnectionRefusedError()

    monkeypatch.setattr(email_module.smtplib, "SMTP_SSL", refuse)
    with pytest.raises(EmailUnavailable):
        SmtpMailer(smtp_settings()).send("student@example.com", "Received", "Hello")


def test_header_injection_in_subject_is_refused(fake_smtp):
    with pytest.raises(EmailUnavailable):
        SmtpMailer(smtp_settings()).send("student@example.com", "Hi\r\nBcc: victim@example.com", "Hello")
    assert fake_smtp.instances == []


def test_unconfigured_mailer_never_connects(fake_smtp):
    mailer = SmtpMailer(smtp_settings(smtp_password=None))
    assert mailer.configured is False
    with pytest.raises(EmailUnavailable):
        mailer.send("student@example.com", "Received", "Hello")
    assert fake_smtp.instances == []


def test_html_is_sent_as_multipart_alternative_with_date(fake_smtp):
    SmtpMailer(smtp_settings()).send("student@example.com", "Received", "Hello", html="<p>Hello</p>")
    message = fake_smtp.instances[0].sent[0]
    assert message.get_content_type() == "multipart/alternative"
    plain, html = message.iter_parts()
    assert plain.get_content_type() == "text/plain" and plain.get_content().strip() == "Hello"
    assert html.get_content_type() == "text/html" and "<p>Hello</p>" in html.get_content()
    assert message["Date"] and message["Message-ID"].endswith("@example.com>")
