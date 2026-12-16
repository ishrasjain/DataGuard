import jwt

from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from jwt import PyJWKClient

from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware

import hashlib
import os
import json
import shutil
import tempfile
import logging

import pandas as pd
import psycopg2

from dotenv import load_dotenv

from urllib.parse import urlparse
from fastapi.responses import JSONResponse

# Load backend environment variables
load_dotenv()

logger = logging.getLogger(__name__)


# =========================================================
# NEON DATABASE CONNECTION
# =========================================================

def get_db_connection():
    database_url = os.getenv("DATABASE_URL")

    if not database_url:
        raise RuntimeError(
            "DATABASE_URL is missing from backend .env"
        )

    return psycopg2.connect(
        database_url,
        sslmode="require"
    )


# =========================================================
# SAVE ANALYSIS TO DATABASE
# =========================================================


def save_analysis_to_db(
    dataset_name,
    dataset_id,
    status,
    quality_results,
    drift_results,
    anomaly_results,
    explainability_results
):
    connection = get_db_connection()
    cursor = None

    try:
        cursor = connection.cursor()

        cursor.execute("""
            INSERT INTO analysis_runs (
                dataset_name,
                dataset_id,
                status,
                quality_results,
                drift_results,
                anomaly_results,
                explainability_results
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (
            dataset_name,
            dataset_id,
            status,
            json.dumps(quality_results, default=str),
            json.dumps(drift_results, default=str),
            json.dumps(anomaly_results, default=str),
            json.dumps(explainability_results, default=str)
        ))

        connection.commit()

    except Exception as operation_error:
        try:
            connection.rollback()
        except Exception as rollback_error:
            logger.error(
                "Failed to roll back database transaction: %s",
                rollback_error,
                exc_info=True,
            )
        raise RuntimeError("Database operation failed.") from operation_error

    finally:
        if cursor is not None:
            try:
                cursor.close()
            except Exception as cursor_error:
                logger.error(
                    "Failed to close database cursor: %s",
                    cursor_error,
                    exc_info=True,
                )

        try:
            connection.close()
        except Exception as connection_error:
            logger.error(
                "Failed to close database connection: %s",
                connection_error,
                exc_info=True,
            )


# =========================================================
# AI MODULE IMPORTS
# =========================================================

from src.quality import analyze_quality
from src.drift import detect_drift

from src.anomaly import AutoencoderAnomalyDetector

from src.isolation_forest import (
    IsolationForestAnomalyDetector,
    IsolationForestConfig,
)

from src.ensemble import (
    EnsembleAnomalyDetector,
    EnsembleConfig,
)

from src.explainability import AnomalyExplainer
from src.recommendation import RecommendationEngine
from src.health_score import DataHealthScore

from src.monitoring import (
    HistoricalMonitor,
    MonitoringConfig,
)


# =========================================================
# FASTAPI APPLICATION
# =========================================================

app = FastAPI(
    title="AI Data Quality & Drift Detection Platform",
    description=(
        "AI-based enterprise data quality, drift detection, "
        "anomaly detection, explainability, recommendations "
        "and historical data health monitoring platform."
    ),
    version="1.0.0",
)


# =========================================================
# CORS CONFIGURATION
# =========================================================

frontend_origin = os.getenv("FRONTEND_ORIGIN", "").strip().rstrip("/")
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
if frontend_origin:
    allowed_origins.append(frontend_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],
)

# =========================================================
# NEON AUTH CONFIGURATION
# =========================================================

NEON_AUTH_BASE_URL = os.getenv("NEON_AUTH_BASE_URL", "").rstrip("/")
NEON_AUTH_JWKS_URL = os.getenv("NEON_AUTH_JWKS_URL", "").strip()

security = HTTPBearer(auto_error=False)

# Neon Auth publishes the public signing keys at this URL.
# The JWKS client selects the key matching the JWT's `kid` header.
jwks_client = (
    PyJWKClient(NEON_AUTH_JWKS_URL)
    if NEON_AUTH_JWKS_URL
    else None
)


def _allowed_neon_issuers():
    """Return issuer values derived from the configured Neon Auth URL."""
    if not NEON_AUTH_BASE_URL:
        return set()

    parsed = urlparse(NEON_AUTH_BASE_URL)
    if not parsed.scheme or not parsed.netloc:
        return set()

    origin = f"{parsed.scheme}://{parsed.netloc}"
    return {origin, NEON_AUTH_BASE_URL}


# =========================================================
# VERIFY SIGNED-IN USER
# =========================================================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Please sign in.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not NEON_AUTH_BASE_URL or not NEON_AUTH_JWKS_URL or jwks_client is None:
        raise HTTPException(
            status_code=500,
            detail="Neon Auth configuration is missing. Check the backend .env file.",
        )

        
    token = credentials.credentials

    try:
        decoded_info = jwt.decode(
            token,
            options={
                "verify_signature": False,
                "verify_aud": False,
            },
        )

        signing_key = jwks_client.get_signing_key_from_jwt(token)

        parsed_auth_url = urlparse(NEON_AUTH_BASE_URL)
        expected_audience = (
            f"{parsed_auth_url.scheme}://{parsed_auth_url.netloc}"
        )

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["EdDSA"],
            audience=expected_audience,
            options={
                "require": ["exp", "iss", "sub", "aud"],
                "verify_iss": False,
                "verify_aud": True,
            },
        )


    
        # Validate issuer against configured Neon URL forms.
        # Never trust an issuer value taken only from the token.
        actual_issuer = payload.get("iss")
        if actual_issuer not in _allowed_neon_issuers():
            logger.warning(
                "Neon JWT issuer mismatch. Token issuer: %r. Configured issuer candidates: %s",
                actual_issuer,
                sorted(_allowed_neon_issuers()),
            )
            raise HTTPException(
                status_code=401,
                detail="Neon Auth issuer does not match the configured project.",
            )

        return {"user_id": payload["sub"]}

    except HTTPException:
        raise
    except Exception as error:
        # Log the exact failure on the backend; do not expose token contents.
        logger.error(
            "Neon authentication verification failed: %s",
            type(error).__name__,
            exc_info=True,
        )
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from error


# =========================================================
# DIRECTORIES
# =========================================================

# =========================================================
# PERSISTENT STORAGE CONFIGURATION
# =========================================================

# Locally, DATA_DIR defaults to the backend project directory.
# On Render, set DATA_DIR=/var/data and attach a persistent disk there.
DATA_DIR = os.getenv("DATA_DIR") or "."

UPLOAD_DIR = os.path.join(DATA_DIR, "uploads")
BASELINE_DIR = os.path.join(DATA_DIR, "baselines")
HISTORY_PATH = os.path.join(DATA_DIR, "data", "analysis_history.json")

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(BASELINE_DIR, exist_ok=True)
os.makedirs(os.path.dirname(HISTORY_PATH), exist_ok=True)


# =========================================================
# HOME ENDPOINT
# =========================================================

@app.get("/")
def home():
    return {
        "message": (
            "AI Data Quality & Drift Detection API is running"
        ),
        "version": "1.0.0",
        "status": "healthy",
    }


# =========================================================
# HEALTH ENDPOINT
# =========================================================

@app.get("/health")
def api_health():
    return {
        "status": "healthy",
        "service": (
            "AI Data Quality & Drift Detection Platform"
        ),
    }


# =========================================================
# DATASET ID
# =========================================================

def create_dataset_id(
    df: pd.DataFrame,
    user_id: str,
    dataset_name: str,
) -> str:

    schema = "|".join(
        [
            f"{column}:{df[column].dtype}"
            for column in df.columns
        ]
    )
    normalized_name = " ".join(dataset_name.strip().lower().split())
    identity = f"{user_id}|{normalized_name}|{schema}"

    return hashlib.md5(
        identity.encode("utf-8")
    ).hexdigest()[:12]


# =========================================================
# BASELINE PATH
# =========================================================

def get_baseline_path(
    dataset_id: str,
) -> str:

    return os.path.join(
        BASELINE_DIR,
        f"{dataset_id}.csv",
    )


# =========================================================
# SAVE UPLOADED FILE
# =========================================================

def save_uploaded_file(
    file: UploadFile,
) -> str:

    safe_filename = os.path.basename(
        file.filename or "uploaded.csv"
    )

    file_path = os.path.join(
        UPLOAD_DIR,
        safe_filename,
    )

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(
            file.file,
            buffer,
        )

    return file_path


# =========================================================
# DATASET INFORMATION
# =========================================================

def get_dataset_info(
    df: pd.DataFrame,
) -> dict:

    return {
        "rows": int(len(df)),
        "columns": int(len(df.columns)),
        "column_names": list(df.columns),
    }


# =========================================================
# RUN COMPLETE AI ANALYSIS
# =========================================================

def run_ai_analysis(
    reference_df: pd.DataFrame,
    current_df: pd.DataFrame,
) -> dict:

    # =====================================================
    # TEMPORARY FILES
    # =====================================================

    reference_temp = tempfile.NamedTemporaryFile(
        suffix=".csv",
        delete=False,
    )

    current_temp = tempfile.NamedTemporaryFile(
        suffix=".csv",
        delete=False,
    )

    reference_temp.close()
    current_temp.close()

    reference_path = reference_temp.name
    current_path = current_temp.name

    try:

        reference_df.to_csv(
            reference_path,
            index=False,
        )

        current_df.to_csv(
            current_path,
            index=False,
        )

        # =================================================
        # 1. DATA QUALITY
        # =================================================

        quality_result = analyze_quality(
            current_path,
        )

        # =================================================
        # 2. DRIFT DETECTION
        # =================================================

        drift_result = detect_drift(
            reference_path,
            current_path,
        )

        # =================================================
        # 3. AUTOENCODER
        # =================================================

        autoencoder = AutoencoderAnomalyDetector()

        autoencoder.load()

        autoencoder_result = autoencoder.predict(
            current_df,
        )

        # =================================================
        # 4. ISOLATION FOREST
        # =================================================

        isolation_forest = IsolationForestAnomalyDetector(
            config=IsolationForestConfig(
                n_estimators=200,
                contamination=0.05,
            ),
            exclude_columns=[
                "Patient Number"
            ],
        )

        isolation_forest.load()

        isolation_result = isolation_forest.predict(
            current_df,
        )

        # =================================================
        # 5. ENSEMBLE ANOMALY DETECTION
        # =================================================

        ensemble = EnsembleAnomalyDetector(
            EnsembleConfig(
                autoencoder_weight=0.5,
                isolation_forest_weight=0.5,
                threshold=0.5,
            )
        )

        ensemble_result = ensemble.predict(

            autoencoder_result[
                "results"
            ][
                "reconstruction_error"
            ].values,

            isolation_result[
                "results"
            ][
                "isolation_score"
            ].values,

            autoencoder_result[
                "results"
            ][
                "is_anomaly"
            ].values,

            isolation_result[
                "results"
            ][
                "is_anomaly"
            ].values,
        )

        # =================================================
        # 6. EXPLAINABILITY
        # =================================================

        explainer = AnomalyExplainer()

        explanations = explainer.explain_dataset(
            reference_df=reference_df,
            current_df=current_df,
            ensemble_result=ensemble_result,
            only_anomalies=True,
        )

        MAX_EXPLANATIONS_IN_RESPONSE = 10

        top_explanations = explanations[
            :MAX_EXPLANATIONS_IN_RESPONSE
        ]

        # =================================================
        # 7. RECOMMENDATIONS
        # =================================================

        recommendation_engine = RecommendationEngine()

        recommendation_result = (
            recommendation_engine.generate_recommendations(
                quality_result=quality_result,
                drift_result=drift_result,
                anomaly_result=ensemble_result,
                explanations=explanations,
            )
        )

        # =================================================
        # 8. DATA HEALTH SCORE
        # =================================================

        health_calculator = DataHealthScore()

        health_result = (
            health_calculator.calculate_health_score(
                quality_result=quality_result,
                drift_result=drift_result,
                anomaly_result=ensemble_result,
            )
        )

        # =================================================
        # 9. HISTORICAL MONITORING
        # =================================================

        monitor = HistoricalMonitor(
            MonitoringConfig(
                history_path=HISTORY_PATH
            )
        )

        monitoring_result = monitor.record_run(
            result={
                "quality": quality_result,
                "drift": drift_result,
                "ensemble": ensemble_result,
                "health_score": health_result,
                "recommendations": recommendation_result,
            },
            reference_path=reference_path,
            current_path=current_path,
        )

        # =================================================
        # 10. RETURN COMPLETE RESULT
        # =================================================

        return {

            "data_quality": quality_result,

            "drift": drift_result,

            "autoencoder": {
                "anomaly_count": (
                    autoencoder_result["anomaly_count"]
                ),
                "anomaly_percentage": (
                    autoencoder_result["anomaly_percentage"]
                ),
                "threshold": (
                    autoencoder_result["threshold"]
                ),
            },

            "isolation_forest": {
                "anomaly_count": (
                    isolation_result["anomaly_count"]
                ),
                "anomaly_percentage": (
                    isolation_result["anomaly_percentage"]
                ),
            },

            "ensemble": {
                "anomaly_count": (
                    ensemble_result["anomaly_count"]
                ),
                "anomaly_percentage": (
                    ensemble_result["anomaly_percentage"]
                ),
                "strong_anomaly_count": (
                    ensemble_result["strong_anomaly_count"]
                ),
                "possible_anomaly_count": (
                    ensemble_result["possible_anomaly_count"]
                ),
                "agreement_percentage": (
                    ensemble_result["agreement_percentage"]
                ),
            },

            "explainability": {
                "explained_anomalies": len(explanations),
                "returned_explanations": len(top_explanations),
                "explanations": top_explanations,
            },

            "recommendations": recommendation_result,

            "health_score": health_result,

            "monitoring": monitoring_result,
        }

    finally:

        if os.path.exists(reference_path):
            os.remove(reference_path)

        if os.path.exists(current_path):
            os.remove(current_path)


# =========================================================
# ANALYZE DATASET ENDPOINT
# =========================================================

@app.post("/analyze")
async def analyze_dataset(
    file: UploadFile = File(...),
    dataset_name: str = Form("default_dataset"),
    current_user: dict = Depends(get_current_user),
):
    file_path = None

    try:
        if not file.filename:
            return JSONResponse(
                status_code=400,
                content={"status": "ERROR", "message": "No file was provided."},
            )

        if not file.filename.lower().endswith(".csv"):
            return JSONResponse(
                status_code=400,
                content={"status": "ERROR", "message": "Only CSV files are supported."},
            )

        try:
            file_path = save_uploaded_file(file)
        except Exception as error:
            logger.exception("Unable to save uploaded file.")
            return JSONResponse(
                status_code=500,
                content={
                    "status": "ERROR",
                    "message": "Unable to save uploaded file.",
                },
            )

        try:
            df = pd.read_csv(file_path)
        except Exception as error:
            logger.warning("Unable to read uploaded CSV: %s", error)
            return JSONResponse(
                status_code=400,
                content={
                    "status": "ERROR",
                    "message": f"Unable to read CSV: {error}",
                },
            )

        if df.empty or len(df.columns) == 0:
            return JSONResponse(
                status_code=400,
                content={
                    "status": "ERROR",
                    "message": "Uploaded dataset is empty.",
                },
            )

        user_id = str(current_user.get("user_id", "")).strip()
        normalized_dataset_name = " ".join(dataset_name.strip().lower().split())
        dataset_id = create_dataset_id(
            df,
            user_id=user_id,
            dataset_name=normalized_dataset_name,
        )
        baseline_path = get_baseline_path(dataset_id)
        dataset_info = get_dataset_info(df)

        if not os.path.exists(baseline_path):
            try:
                df.to_csv(baseline_path, index=False)
            except Exception as error:
                logger.exception("Unable to create baseline.")
                return JSONResponse(
                    status_code=500,
                    content={
                        "status": "ERROR",
                        "message": "Unable to create baseline.",
                    },
                )

            return {
                "filename": file.filename,
                "dataset_name": dataset_name,
                "dataset_id": dataset_id,
                "dataset": dataset_info,
                "baseline": {
                    "created": True,
                    "message": (
                        "Baseline created successfully. "
                        "Future uploads with the same schema "
                        "will be compared against this baseline."
                    ),
                },
                "status": "BASELINE_CREATED",
            }

        try:
            baseline_df = pd.read_csv(baseline_path)
        except Exception as error:
            logger.exception("Unable to read existing baseline.")
            return JSONResponse(
                status_code=500,
                content={
                    "status": "ERROR",
                    "message": "Unable to read baseline.",
                },
            )

        try:
            analysis_result = run_ai_analysis(
                reference_df=baseline_df,
                current_df=df,
            )
        except Exception as error:
            logger.exception("AI analysis failed.")
            return JSONResponse(
                status_code=500,
                content={
                    "status": "ERROR",
                    "message": "Analysis failed. Please try again later.",
                },
            )

        health_result = analysis_result["health_score"]
        health_level = health_result.get("health_level")

        if health_level == "EXCELLENT":
            status = "GOOD"
        elif health_level in ("GOOD", "NEEDS ATTENTION"):
            status = "WARNING"
        else:
            status = "CRITICAL"

        try:
            save_analysis_to_db(
                dataset_name=dataset_name,
                dataset_id=dataset_id,
                status=status,
                quality_results=analysis_result["data_quality"],
                drift_results=analysis_result["drift"],
                anomaly_results=analysis_result["ensemble"],
                explainability_results=analysis_result["explainability"],
            )
        except Exception as error:
            logger.exception("Failed to save analysis to Neon.")
            return JSONResponse(
                status_code=500,
                content={
                    "status": "DATABASE_ERROR",
                    "message": "Unable to save analysis. Please try again later.",
                },
            )

        return {
            "filename": file.filename,
            "dataset_name": dataset_name,
            "dataset_id": dataset_id,
            "dataset": dataset_info,
            "baseline": {
                "created": False,
                "message": "Existing baseline used for analysis.",
            },
            "data_quality": analysis_result["data_quality"],
            "drift": analysis_result["drift"],
            "anomaly_detection": {
                "autoencoder": analysis_result["autoencoder"],
                "isolation_forest": analysis_result["isolation_forest"],
                "ensemble": analysis_result["ensemble"],
            },
            "explainability": analysis_result["explainability"],
            "recommendations": analysis_result["recommendations"],
            "health_score": analysis_result["health_score"],
            "monitoring": analysis_result["monitoring"],
            "status": status,
        }
    finally:
        if file_path and os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as cleanup_error:
                logger.error(
                    "Failed to remove uploaded temporary file: %s",
                    cleanup_error,
                    exc_info=True,
                )
