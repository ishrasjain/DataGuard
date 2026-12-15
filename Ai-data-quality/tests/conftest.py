import importlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


BACKEND_ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def api_module(monkeypatch, tmp_path):
    monkeypatch.chdir(tmp_path)
    monkeypatch.syspath_prepend(str(BACKEND_ROOT))

    # Keep any developer or production credentials out of imported app state.
    for name in (
        "DATABASE_URL",
        "NEON_AUTH_BASE_URL",
        "NEON_AUTH_JWKS_URL",
    ):
        monkeypatch.setenv(name, "")

    api = importlib.import_module("api")

    uploads = tmp_path / "uploads"
    baselines = tmp_path / "baselines"
    temporary = tmp_path / "temporary"
    uploads.mkdir(exist_ok=True)
    baselines.mkdir(exist_ok=True)
    temporary.mkdir(exist_ok=True)

    monkeypatch.setattr(api, "UPLOAD_DIR", str(uploads))
    monkeypatch.setattr(api, "BASELINE_DIR", str(baselines))
    monkeypatch.setattr(api.tempfile, "tempdir", str(temporary))
    api.app.dependency_overrides.clear()

    yield api

    api.app.dependency_overrides.clear()


@pytest.fixture
def client(api_module):
    api_module.app.dependency_overrides[
        api_module.get_current_user
    ] = lambda: {"user_id": "test-user"}

    with TestClient(api_module.app) as test_client:
        yield test_client


@pytest.fixture
def unauthenticated_client(api_module):
    with TestClient(api_module.app) as test_client:
        yield test_client
