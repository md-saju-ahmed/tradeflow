import json
from io import BytesIO
from unittest.mock import MagicMock
from urllib.error import HTTPError, URLError

import pytest

from app import worker


@pytest.fixture
def smtp(monkeypatch):
    monkeypatch.delenv("MAIL_TRANSPORT", raising=False)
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


@pytest.fixture
def brevo(smtp, monkeypatch):
    monkeypatch.setenv("MAIL_TRANSPORT", "brevo")
    monkeypatch.setenv("BREVO_API_KEY", "test-private-api-key")
    request = MagicMock()
    request.return_value.__enter__.return_value.status = 201
    monkeypatch.setattr(worker, "urlopen", request)
    yield request
    smtp[0].assert_not_called()


def test_brevo_sends_plain_text_over_https(brevo):
    body = "Accept your invitation:\nhttps://app.example.com/invite?token=private\nCafé"
    worker.send_email("recipient@example.com", "Join TradeFlow", body)
    request = brevo.call_args.args[0]
    assert request.full_url == "https://api.brevo.com/v3/smtp/email"
    assert request.get_method() == "POST"
    assert request.get_header("Api-key") == "test-private-api-key"
    assert request.get_header("Content-type") == "application/json"
    assert brevo.call_args.kwargs == {"timeout": 10}
    assert json.loads(request.data) == {
        "sender": {"email": "demo@example.com", "name": "TradeFlow"},
        "to": [{"email": "recipient@example.com"}],
        "subject": "Join TradeFlow",
        "textContent": body,
    }


@pytest.mark.parametrize("status", [400, 401, 403, 429, 500, 503])
def test_brevo_http_failures_are_private_and_retryable(brevo, status, caplog):
    brevo.side_effect = HTTPError(
        "https://api.brevo.com/v3/smtp/email",
        status,
        "private-provider-details",
        {},
        BytesIO(b"private-email-token"),
    )
    with pytest.raises(OSError, match="^Brevo email delivery failed[.]$") as error:
        worker.send_email("recipient@example.com", "Test", "private-email-token")
    assert error.value.__suppress_context__
    assert not caplog.records


@pytest.mark.parametrize("failure", [TimeoutError("private"), URLError("private")])
def test_brevo_network_failures_are_retryable(brevo, failure):
    brevo.side_effect = failure
    with pytest.raises(OSError, match="^Brevo email delivery failed[.]$"):
        worker.send_email("recipient@example.com", "Test", "Sample")


@pytest.mark.parametrize("status", [200, 202, 204])
def test_brevo_requires_api_acceptance(brevo, status):
    brevo.return_value.__enter__.return_value.status = status
    with pytest.raises(OSError, match="Brevo email delivery failed"):
        worker.send_email("recipient@example.com", "Test", "Sample")


@pytest.mark.parametrize("setting", ["BREVO_API_KEY", "MAIL_FROM"])
def test_brevo_requires_explicit_credentials_and_sender(brevo, monkeypatch, setting):
    monkeypatch.delenv(setting)
    with pytest.raises(OSError, match="Brevo requires BREVO_API_KEY and MAIL_FROM"):
        worker.send_email("recipient@example.com", "Test", "Sample")
    brevo.assert_not_called()


def test_unknown_transport_is_rejected(smtp, monkeypatch):
    monkeypatch.setenv("MAIL_TRANSPORT", "unknown")
    with pytest.raises(ValueError, match="MAIL_TRANSPORT"):
        worker.send_email("recipient@example.com", "Test", "Sample")
    smtp[0].assert_not_called()
