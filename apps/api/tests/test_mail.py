from unittest.mock import MagicMock

import pytest

from app import worker


@pytest.fixture
def smtp(monkeypatch):
    for key in (
        "SMTP_SSL",
        "SMTP_STARTTLS",
        "SMTP_USERNAME",
        "SMTP_PASSWORD",
        "SMTP_PORT",
    ):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("MAIL_FROM", "demo@example.com")
    connection = MagicMock()
    monkeypatch.setattr(worker.smtplib, "SMTP", connection)
    monkeypatch.setattr(worker.smtplib, "SMTP_SSL", connection)
    return connection, connection.return_value.__enter__.return_value


def test_local_mailpit_does_not_require_tls_or_login(smtp):
    connection, client = smtp
    worker.send_email("recipient@example.com", "Test", "Sample")
    connection.assert_called_once_with("smtp.example.com", 1025, timeout=10)
    client.starttls.assert_not_called()
    client.login.assert_not_called()
    message = client.send_message.call_args.args[0]
    assert message["From"] == "demo@example.com"
    assert message["To"] == "recipient@example.com"
    assert "Sample" in message.get_content()


def test_provider_upgrades_tls_before_authentication(smtp, monkeypatch):
    _, client = smtp
    monkeypatch.setenv("SMTP_STARTTLS", "true")
    monkeypatch.setenv("SMTP_PORT", "587")
    monkeypatch.setenv("SMTP_USERNAME", "provider-user")
    monkeypatch.setenv("SMTP_PASSWORD", "provider-test-secret")
    worker.send_email("recipient@example.com", "Test", "Sample")
    assert [call[0] for call in client.method_calls] == [
        "starttls",
        "login",
        "send_message",
    ]
    client.login.assert_called_once_with("provider-user", "provider-test-secret")
    assert client.starttls.call_args.kwargs["context"].check_hostname


def test_implicit_tls_uses_certificate_validation(smtp, monkeypatch):
    connection, client = smtp
    monkeypatch.setenv("SMTP_SSL", "true")
    worker.send_email("recipient@example.com", "Test", "Sample")
    assert connection.call_args.args == ("smtp.example.com", 465)
    assert connection.call_args.kwargs["context"].check_hostname
    client.starttls.assert_not_called()


def test_conflicting_tls_modes_are_rejected(smtp, monkeypatch):
    monkeypatch.setenv("SMTP_SSL", "true")
    monkeypatch.setenv("SMTP_STARTTLS", "true")
    with pytest.raises(ValueError, match="either"):
        worker.send_email("recipient@example.com", "Test", "Sample")
    smtp[0].assert_not_called()
