import os
import tempfile
from pathlib import Path

# La configuración se lee al importar la app: apuntamos a una base temporal antes de importarla.
_TMP_DIR = Path(tempfile.mkdtemp(prefix="valora-tests-"))
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP_DIR / 'test.db'}"
os.environ["JWT_SECRET"] = "test-secret-key-with-at-least-thirty-two-bytes-1234"
os.environ["SEED_ON_STARTUP"] = "true"
os.environ["UPLOAD_DIR"] = str(_TMP_DIR / "uploads")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def demo_headers(client):
    response = client.post("/api/auth/login", json={"email": "demo@valora.app", "password": "demo1234"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def second_org_headers(client):
    response = client.post(
        "/api/auth/register",
        json={
            "org_name": "Inmobiliaria Norte",
            "full_name": "Carlos Pérez",
            "email": "carlos@norte.app",
            "password": "clave-segura-123",
        },
    )
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
