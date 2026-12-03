import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import sessionmaker

from .api import alerts, auth, catalog, chatbot, crops, detection, farms, field, history, market, voice_assistant, weather
from .api.upload_limits import DetectionBodyLimit
from .core import Settings, parse_database_url
from .database import Db
from .security import hash_password
from .services.auth_limits import AuthRateLimiter
from .services.detection import LeafClassifier


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    engine = create_engine(
        parse_database_url(settings.database_url), pool_pre_ping=True,
        connect_args={"connect_timeout": 5}, hide_parameters=True,
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=3.0)) as client:
                app.state.weather_client = client
                app.state.market_client = client
                yield
        finally:
            engine.dispose()

    app = FastAPI(title="Farmova AI", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.session_factory = sessionmaker(engine, expire_on_commit=False)
    app.state.classifier = LeafClassifier(
        settings.model_path, settings.labels_path, settings.detection_confidence_floor
    )
    app.state.auth_limiter = AuthRateLimiter()
    app.state.public_scan_limiter = AuthRateLimiter(window_seconds=60)
    app.state.public_voice_limiter = AuthRateLimiter(window_seconds=60)
    app.state.dummy_hash = hash_password("unused-login-timing-hash")
    app.add_middleware(DetectionBodyLimit)
    app.add_middleware(
        CORSMiddleware, allow_origins=list(settings.cors_origins),
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        errors = [{"loc": item["loc"], "type": item["type"], "msg": item["msg"]} for item in exc.errors()]
        return JSONResponse({"detail": errors}, status_code=422)

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request: Request, exc: SQLAlchemyError):
        logging.getLogger(__name__).error("Database request failed (%s)", type(exc).__name__)
        return JSONResponse({"detail": "Database operation failed"}, status_code=503)

    @app.get("/health", tags=["health"])
    def health():
        return {"status": "ok"}

    @app.get("/health/ready", tags=["health"])
    def readiness(db: Db):
        db.execute(text("SELECT 1"))
        return {"status": "ready", "database": "ok"}

    api = APIRouter(prefix="/api/v1")
    for router in (
        auth.auth, auth.farmers, farms.router, crops.router, detection.router,
        catalog.diseases, catalog.treatments, weather.router, history.router,
        chatbot.router, voice_assistant.router, field.router, alerts.router, market.router,
    ):
        api.include_router(router)
    app.include_router(api)
    return app
