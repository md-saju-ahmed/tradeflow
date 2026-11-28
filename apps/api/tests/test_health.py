import pytest
from fastapi.testclient import TestClient

from app import main


def test_health_returns_ok() -> None:
    with TestClient(main.app) as client:
        response = client.get("/api/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize(
    ("postgres_ready", "redis_ready", "status_code"),
    [(True, True, 200), (True, False, 503), (False, True, 503), (False, False, 503)],
)
def test_readiness_reports_each_dependency(
    monkeypatch: pytest.MonkeyPatch,
    postgres_ready: bool,
    redis_ready: bool,
    status_code: int,
) -> None:
    monkeypatch.setattr(main, "postgres_is_ready", lambda: postgres_ready)
    monkeypatch.setattr(main, "redis_is_ready", lambda: redis_ready)
    with TestClient(main.app) as client:
        response = client.get("/api/v1/health/ready")

    assert response.status_code == status_code
    assert response.json() == {
        "status": "ok" if status_code == 200 else "unavailable",
        "postgres": "ok" if postgres_ready else "unavailable",
        "redis": "ok" if redis_ready else "unavailable",
    }
