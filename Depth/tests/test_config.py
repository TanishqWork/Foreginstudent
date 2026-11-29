from pathlib import Path

import pytest
from pydantic import ValidationError

from depth.core.config import BACKEND_ROOT, Settings


def settings_for(database_url: str) -> Settings:
    return Settings(
        database_url=database_url,
        supabase_url="https://auth.example.test",
        supabase_publishable_key="test-publishable-key",
        _env_file=None,
    )


@pytest.mark.parametrize("scheme", ["postgresql", "postgres", "postgresql+psycopg"])
def test_supabase_connection_url_uses_psycopg_and_preserves_ssl(scheme: str) -> None:
    connection = (
        f"{scheme}://postgres.project:encoded%40password@pooler.example.com:5432/"
        "postgres?sslmode=verify-full&sslrootcert=C%3A%2Fcerts%2Froot.crt"
    )
    settings = settings_for(connection)
    assert settings.database_url == "postgresql+psycopg://" + connection.split("://", 1)[1]


def test_invalid_database_url_does_not_echo_credentials() -> None:
    with pytest.raises(ValidationError) as caught:
        settings_for("mysql://postgres:private-password@example.com/postgres")
    assert "PostgreSQL connection URL" in str(caught.value)
    assert "private-password" not in str(caught.value)


def test_environment_file_is_anchored_to_backend_directory(tmp_path: Path, monkeypatch) -> None:
    monkeypatch.chdir(tmp_path)
    assert Path(Settings.model_config["env_file"]) == BACKEND_ROOT / ".env"
    assert (BACKEND_ROOT / "pyproject.toml").is_file()


def smtp_values(**overrides) -> Settings:
    values = {
        "database_url": "postgresql+psycopg://test:test@example.test:5432/app",
        "supabase_url": "https://auth.example.test",
        "supabase_publishable_key": "test-publishable-key",
        "_env_file": None,
    }
    values.update(overrides)
    return Settings(**values)


def test_blank_smtp_values_mean_not_configured() -> None:
    settings = smtp_values(
        smtp_host=" ", smtp_port="", smtp_username="", smtp_password="", smtp_from="", owner_email="",
        stripe_human_review_price_id="",
    )
    assert settings.smtp_host is None and settings.smtp_username is None and settings.smtp_from is None
    assert settings.smtp_password is None and settings.owner_email is None
    assert settings.stripe_human_review_price_id is None
    assert settings.smtp_port == 465


@pytest.mark.parametrize("field,value", [
    ("smtp_from", "banda@example.com\r\nBcc: other@example.com"),
    ("owner_email", "Reviews <reviews@example.com>"),
    ("smtp_username", "not-an-email"),
    ("smtp_host", "smtp.hostinger.com:465"),
    ("smtp_from_name", "Reviews\r\nBcc: other@example.com"),
])
def test_invalid_smtp_values_are_rejected(field: str, value: str) -> None:
    with pytest.raises(ValidationError):
        smtp_values(**{field: value})


def test_smtp_password_is_hidden_from_repr_and_errors() -> None:
    settings = smtp_values(smtp_password="mailbox-secret")
    assert "mailbox-secret" not in repr(settings)
    with pytest.raises(ValidationError) as caught:
        smtp_values(smtp_password="mailbox-secret", owner_email="bad")
    assert "mailbox-secret" not in str(caught.value)
