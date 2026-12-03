import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def parse_database_url(value: str | None) -> URL:
    if not value or not value.strip():
        raise ValueError("DATABASE_URL is required")
    try:
        url = make_url(value.strip())
    except (ArgumentError, ValueError):
        raise ValueError("DATABASE_URL must be a valid PostgreSQL connection URL") from None
    if url.drivername != "postgresql+psycopg":
        raise ValueError("DATABASE_URL must use postgresql+psycopg")
    if not url.database or not url.database.strip():
        raise ValueError("DATABASE_URL must specify a PostgreSQL database name")
    if url.port is not None and not 1 <= url.port <= 65535:
        raise ValueError("DATABASE_URL must specify a valid PostgreSQL port")
    return url


@dataclass(frozen=True)
class Settings:
    database_url: str = field(repr=False)
    jwt_secret: str = field(repr=False)
    cors_origins: tuple[str, ...] = ()
    model_path: str = ""
    labels_path: str = ""
    access_minutes: int = 30
    detection_confidence_floor: float = 0.8
    ai_api_key: str | None = field(default=None, repr=False)
    ai_model: str = "gpt-6.2-astra"
    ai_transcription_model: str = "gpt-transcribe"
    ai_speech_model: str = "gpt-4o-mini-tts"
    data_gov_in_api_key: str | None = field(default=None, repr=False)
    ai_base_url: str = "https://api.openai.com/v1"

    def __post_init__(self):
        try:
            secret_length = len(self.jwt_secret.strip().encode("utf-8"))
        except UnicodeEncodeError:
            raise ValueError("JWT_SECRET must be valid UTF-8") from None
        if secret_length < 32:
            raise ValueError("JWT_SECRET must contain at least 32 bytes excluding surrounding whitespace")
        parse_database_url(self.database_url)
        if not 1 <= self.access_minutes <= 1440:
            raise ValueError("JWT_ACCESS_MINUTES must be between 1 and 1440")
        if not 0 < self.detection_confidence_floor < 1:
            raise ValueError("DETECTION_CONFIDENCE_FLOOR must be between 0 and 1")

    @classmethod
    def from_env(cls):
        return cls(
            os.getenv("DATABASE_URL", ""),
            os.getenv("JWT_SECRET", ""),
            tuple(origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()),
            os.getenv("MODEL_PATH", ""),
            os.getenv("MODEL_LABELS_PATH", ""),
            int(os.getenv("JWT_ACCESS_MINUTES", "30")),
            float(os.getenv("DETECTION_CONFIDENCE_FLOOR", "0.8")),
            os.getenv("AI_API_KEY") or None,
            os.getenv("AI_MODEL", "gpt-6.2-astra"),
            os.getenv("AI_TRANSCRIPTION_MODEL", "gpt-transcribe"),
            os.getenv("AI_SPEECH_MODEL", "gpt-4o-mini-tts"),
            os.getenv("DATA_GOV_IN_API_KEY") or None,
            os.getenv("AI_BASE_URL", "https://api.openai.com/v1"),
        )
