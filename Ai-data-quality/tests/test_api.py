from types import SimpleNamespace

import numpy as np
import pandas as pd
import pytest


def upload(client, content, filename="dataset.csv", dataset_name="test"):
    return client.post(
        "/analyze",
        files={"file": (filename, content, "text/csv")},
        data={"dataset_name": dataset_name},
    )


def create_analysis_result():
    return {
        "data_quality": {
            "overall_quality_score": 98.0,
            "dataset": {"missing_cells": 0},
            "dimensions": {},
            "column_scores": {},
        },
        "drift": {
            "drift_percentage": 0.0,
            "affected_features": 0,
            "overall_severity": "low",
            "missingness_drift_percentage": 0.0,
            "results": [],
            "missingness": [],
        },
        "autoencoder": {
            "anomaly_count": 0,
            "anomaly_percentage": 0.0,
            "threshold": 0.1,
        },
        "isolation_forest": {
            "anomaly_count": 0,
            "anomaly_percentage": 0.0,
        },
        "ensemble": {
            "anomaly_count": 0,
            "anomaly_percentage": 0.0,
            "strong_anomaly_count": 0,
            "possible_anomaly_count": 0,
            "agreement_percentage": 100.0,
        },
        "explainability": {
            "explained_anomalies": 0,
            "returned_explanations": 0,
            "explanations": [],
        },
        "recommendations": {
            "total_recommendations": 0,
            "high_priority": 0,
            "recommendations": [],
        },
        "health_score": {
            "health_score": 98.0,
            "health_level": "EXCELLENT",
            "components": {},
        },
        "monitoring": {"run_id": "test-run"},
    }


class FakeCursor:
    def __init__(self, fail_on_execute=False):
        self.fail_on_execute = fail_on_execute
        self.executed = []
        self.closed = False

    def execute(self, query, parameters):
        if self.fail_on_execute:
            raise RuntimeError("test database write failure")
        self.executed.append((query, parameters))

    def close(self):
        self.closed = True


class FakeConnection:
    def __init__(self, fail_on_execute=False):
        self.cursor_instance = FakeCursor(fail_on_execute)
        self.committed = False
        self.rolled_back = False
        self.closed = False

    def cursor(self):
        return self.cursor_instance

    def commit(self):
        self.committed = True

    def rollback(self):
        self.rolled_back = True

    def close(self):
        self.closed = True


class FakeAutoencoder:
    def __init__(self, *args, **kwargs):
        pass

    def load(self):
        return self

    def predict(self, current_df):
        return {
            "results": pd.DataFrame(
                {
                    "reconstruction_error": np.zeros(len(current_df)),
                    "is_anomaly": np.zeros(len(current_df), dtype=bool),
                },
                index=current_df.index,
            ),
            "anomaly_count": 0,
            "anomaly_percentage": 0.0,
            "threshold": 0.1,
        }


class FakeIsolationForest:
    def __init__(self, *args, **kwargs):
        pass

    def load(self):
        return self

    def predict(self, current_df):
        results = current_df.copy()
        results["isolation_score"] = np.zeros(len(current_df))
        results["is_anomaly"] = np.zeros(len(current_df), dtype=bool)
        return {
            "results": results,
            "anomaly_count": 0,
            "anomaly_percentage": 0.0,
        }


def create_baseline(client, name="dataset.csv", dataset_name="test"):
    response = upload(
        client,
        b"value\n1.0\n2.0\n3.0\n",
        filename=name,
        dataset_name=dataset_name,
    )
    assert response.status_code == 200
    assert response.json()["status"] == "BASELINE_CREATED"
    return response.json()


def test_get_root_returns_service_status(client):
    response = client.get("/")

    assert response.status_code == 200
    assert response.json() == {
        "message": "AI Data Quality & Drift Detection API is running",
        "version": "1.0.0",
        "status": "healthy",
    }


def test_get_health_returns_service_status(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "healthy",
        "service": "AI Data Quality & Drift Detection Platform",
    }


def test_analyze_requires_authentication(unauthenticated_client):
    response = upload(
        unauthenticated_client,
        b"value\n1\n",
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Please sign in."


def test_analyze_rejects_invalid_authentication(
    api_module,
    unauthenticated_client,
    monkeypatch,
):
    class RejectingJwksClient:
        def get_signing_key_from_jwt(self, token):
            raise ValueError("synthetic invalid token")

    monkeypatch.setattr(
        api_module,
        "NEON_AUTH_BASE_URL",
        "https://auth.example.test",
    )
    monkeypatch.setattr(
        api_module,
        "NEON_AUTH_JWKS_URL",
        "https://auth.example.test/jwks",
    )
    monkeypatch.setattr(
        api_module,
        "jwks_client",
        RejectingJwksClient(),
    )
    monkeypatch.setattr(
        api_module.jwt,
        "decode",
        lambda *args, **kwargs: {"aud": "https://auth.example.test"},
    )

    response = unauthenticated_client.post(
        "/analyze",
        files={"file": ("dataset.csv", b"value\n1\n", "text/csv")},
        data={"dataset_name": "test"},
        headers={"Authorization": "Bearer synthetic-invalid-token"},
    )

    assert response.status_code == 401
    assert "Invalid or expired" in response.json()["detail"]


def test_analyze_accepts_mocked_authenticated_user(
    api_module,
    unauthenticated_client,
    monkeypatch,
):
    class FakeJwksClient:
        def get_signing_key_from_jwt(self, token):
            return SimpleNamespace(key="synthetic-signing-key")

    def decode_token(token, *args, **kwargs):
        if kwargs.get("options", {}).get("verify_signature") is False:
            return {"aud": "https://auth.example.test"}
        return {
            "aud": "https://auth.example.test",
            "iss": "https://auth.example.test",
            "sub": "synthetic-user",
        }

    monkeypatch.setattr(
        api_module,
        "NEON_AUTH_BASE_URL",
        "https://auth.example.test",
    )
    monkeypatch.setattr(
        api_module,
        "NEON_AUTH_JWKS_URL",
        "https://auth.example.test/jwks",
    )
    monkeypatch.setattr(
        api_module,
        "jwks_client",
        FakeJwksClient(),
    )
    monkeypatch.setattr(api_module.jwt, "decode", decode_token)

    response = unauthenticated_client.post(
        "/analyze",
        files={"file": ("auth.csv", b"value\n1\n", "text/csv")},
        headers={"Authorization": "Bearer synthetic-token"},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "BASELINE_CREATED"


def test_analyze_rejects_missing_csv_upload(client):
    response = client.post("/analyze", data={"dataset_name": "missing"})

    assert response.status_code == 422


def test_analyze_rejects_non_csv_extension(client):
    response = upload(
        client,
        b"value\n1\n",
        filename="dataset.txt",
    )

    assert response.json()["status"] == "ERROR"
    assert response.status_code == 400


@pytest.mark.parametrize(
    ("content", "filename"),
    [
        (b"", "empty.csv"),
        (b"value,name\n", "headers-only.csv"),
    ],
)
def test_analyze_rejects_empty_csv(client, content, filename):
    response = upload(client, content, filename=filename)

    assert response.json()["status"] == "ERROR"
    assert response.status_code == 400


def test_analyze_rejects_malformed_csv(client):
    response = upload(
        client,
        b"value,name\n\"unterminated,entry\n",
    )

    assert response.json()["status"] == "ERROR"
    assert "Unable to read CSV" in response.json()["message"]
    assert response.status_code == 400


def test_first_upload_creates_isolated_baseline(client, api_module, tmp_path):
    response = upload(
        client,
        b"value\n1\n2\n",
        filename="first.csv",
        dataset_name="first dataset",
    )

    body = response.json()
    baseline_path = (
        tmp_path
        / "baselines"
        / f"{body['dataset_id']}.csv"
    )

    assert response.status_code == 200
    assert body["status"] == "BASELINE_CREATED"
    assert body["baseline"]["created"] is True
    assert body["dataset"] == {
        "rows": 2,
        "columns": 1,
        "column_names": ["value"],
    }
    assert baseline_path.is_file()
    assert api_module.BASELINE_DIR == str(tmp_path / "baselines")
    assert api_module.UPLOAD_DIR == str(tmp_path / "uploads")


def test_second_upload_runs_analysis_and_persists_to_database(
    client,
    api_module,
    monkeypatch,
):
    create_baseline(client)
    analysis_result = create_analysis_result()
    connection = FakeConnection()
    monkeypatch.setattr(
        api_module,
        "run_ai_analysis",
        lambda reference_df, current_df: analysis_result,
    )
    monkeypatch.setattr(
        api_module,
        "get_db_connection",
        lambda: connection,
    )

    response = upload(
        client,
        b"value\n4.0\n5.0\n6.0\n",
        filename="current.csv",
    )

    body = response.json()
    assert response.status_code == 200
    assert body["status"] == "GOOD"
    assert body["baseline"]["created"] is False
    assert body["data_quality"] == analysis_result["data_quality"]
    assert body["drift"] == analysis_result["drift"]
    assert body["anomaly_detection"]["ensemble"] == analysis_result["ensemble"]
    assert body["recommendations"] == analysis_result["recommendations"]
    assert body["health_score"] == analysis_result["health_score"]
    assert len(connection.cursor_instance.executed) == 1
    assert connection.committed is True
    assert connection.rolled_back is False
    assert connection.closed is True
    query, parameters = connection.cursor_instance.executed[0]
    assert "INSERT INTO analysis_runs" in query
    assert parameters[0] == "test"
    assert parameters[1] == body["dataset_id"]


def test_database_failure_rolls_back_and_returns_server_error(
    client,
    api_module,
    monkeypatch,
    caplog,
):
    create_baseline(client)
    connection = FakeConnection(fail_on_execute=True)
    monkeypatch.setattr(
        api_module,
        "run_ai_analysis",
        lambda reference_df, current_df: create_analysis_result(),
    )
    monkeypatch.setattr(
        api_module,
        "get_db_connection",
        lambda: connection,
    )

    response = upload(
        client,
        b"value\n4.0\n5.0\n6.0\n",
        filename="database-failure.csv",
    )

    assert response.json()["status"] == "DATABASE_ERROR"
    assert connection.rolled_back is True
    assert connection.committed is False
    assert connection.closed is True
    assert response.status_code == 500
    assert "test database write failure" not in response.text
    assert "test database write failure" in caplog.text


def test_ml_processing_failure_returns_server_error(
    client,
    api_module,
    monkeypatch,
    tmp_path,
    caplog,
):
    create_baseline(client)

    def fail_analysis(reference_df, current_df):
        raise RuntimeError("synthetic model failure")

    monkeypatch.setattr(api_module, "run_ai_analysis", fail_analysis)

    response = upload(
        client,
        b"value\n4.0\n5.0\n6.0\n",
        filename="ml-failure.csv",
    )

    assert response.json()["status"] == "ERROR"
    assert response.status_code == 500
    assert response.json()["message"] == (
        "Analysis failed. Please try again later."
    )
    assert "synthetic model failure" not in response.text
    assert "synthetic model failure" in caplog.text
    assert list((tmp_path / "uploads").iterdir()) == []


def test_same_schema_datasets_do_not_share_identity_or_baseline(
    client,
    api_module,
    monkeypatch,
):
    monkeypatch.setattr(
        api_module,
        "run_ai_analysis",
        lambda reference_df, current_df: create_analysis_result(),
    )
    monkeypatch.setattr(
        api_module,
        "save_analysis_to_db",
        lambda **kwargs: None,
    )
    first = create_baseline(
        client,
        name="first.csv",
        dataset_name="first dataset",
    )
    second_response = upload(
        client,
        b"value\n100.0\n200.0\n",
        filename="second.csv",
        dataset_name="second dataset",
    )
    second = second_response.json()

    assert second_response.status_code == 200
    assert second["dataset_id"] != first["dataset_id"]
    assert second["baseline"]["created"] is True


def test_quality_analysis_uses_current_uploaded_data(
    client,
    api_module,
    monkeypatch,
):
    monkeypatch.setattr(
        api_module,
        "AutoencoderAnomalyDetector",
        FakeAutoencoder,
    )
    monkeypatch.setattr(
        api_module,
        "IsolationForestAnomalyDetector",
        FakeIsolationForest,
    )
    monkeypatch.setattr(
        api_module,
        "save_analysis_to_db",
        lambda **kwargs: None,
    )
    create_baseline(client)

    response = upload(
        client,
        b"value\n1.0\nNaN\n3.0\n",
        filename="current-with-missing-value.csv",
    )

    assert response.status_code == 200
    assert response.json()["data_quality"]["dataset"]["missing_cells"] == 1


def test_uploaded_file_is_cleaned_after_baseline_creation(
    client,
    tmp_path,
):
    response = upload(
        client,
        b"value\n1\n2\n",
        filename="temporary-upload.csv",
    )
    assert response.status_code == 200

    assert list((tmp_path / "uploads").iterdir()) == []


def test_analysis_temporary_files_are_cleaned_after_ml_failure(
    api_module,
    tmp_path,
    monkeypatch,
):
    class FailingAutoencoder:
        def __init__(self, *args, **kwargs):
            pass

        def load(self):
            raise RuntimeError("synthetic model load failure")

    monkeypatch.setattr(
        api_module,
        "AutoencoderAnomalyDetector",
        FailingAutoencoder,
    )

    with pytest.raises(RuntimeError, match="synthetic model load failure"):
        api_module.run_ai_analysis(
            reference_df=pd.DataFrame({"value": [1.0, 2.0, 3.0]}),
            current_df=pd.DataFrame({"value": [1.0, 2.0, 3.0]}),
        )

    assert list((tmp_path / "temporary").iterdir()) == []
