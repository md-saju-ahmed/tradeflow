from fastapi.testclient import TestClient

from app.main import app


def test_malformed_request_uses_safe_versioned_error() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/auth/login",
            headers={"Content-Type": "application/json"},
            content='{"password": "sensitive input"',
        )

    assert response.status_code == 422
    assert "sensitive input" not in response.text
    assert response.json() == {
        "error": {
            "code": "validation_error",
            "message": "Check the submitted fields.",
            "request_id": response.headers["X-Request-ID"],
        }
    }
