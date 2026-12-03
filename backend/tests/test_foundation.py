import importlib.util
from pathlib import Path
from types import SimpleNamespace

import pytest
from pydantic import ValidationError
from sqlalchemy.dialects import postgresql
from sqlalchemy.orm import configure_mappers
from sqlalchemy.schema import CreateIndex, CreateTable

from app.core import Settings, parse_database_url
from app.models import Base
from app.schemas import CropInput, FarmInput, FarmerRegistration, Register
from app.services.auth_limits import AuthRateLimiter
from fastapi import HTTPException
from app.services.detection import LeafClassifier, ModelUnavailable

TABLES = {
    "users", "farmer_profiles", "farms", "crops", "diseases", "scans",
    "treatments", "weather_records", "risk_alerts", "farm_zones", "chat_history",
}


def test_schema_and_migration_match():
    configure_mappers()
    assert set(Base.metadata.tables) == TABLES
    dialect = postgresql.dialect()
    migration_path = Path(__file__).resolve().parents[1] / "migrations/versions/0001_initial.py"
    spec = importlib.util.spec_from_file_location("initial_migration", migration_path)
    migration = importlib.util.module_from_spec(spec)
    source = migration_path.read_text(encoding="utf-8").replace("from alembic import op", "")
    exec(compile(source, migration_path, "exec"), migration.__dict__)
    statements = []
    migration.op = SimpleNamespace(execute=lambda sql: statements.append(sql.strip()))
    migration.upgrade()
    expected = []
    for table in Base.metadata.sorted_tables:
        expected.append(str(CreateTable(table).compile(dialect=dialect)).strip())
        for index in sorted(table.indexes, key=lambda index: index.name):
            expected.append(str(CreateIndex(index).compile(dialect=dialect)))
    changed = {"farmer_profiles", "farms", "crops", "scans"}
    expected = [sql for sql in expected if not sql.startswith("CREATE INDEX ix_scans_farm_id ")]
    assert len(statements) == len(expected)
    for old, current in zip(statements, expected, strict=True):
        if any(old.startswith(f"CREATE TABLE {table} (") for table in changed):
            continue
        assert " ".join(old.split()) == " ".join(current.split())


def test_configuration_requires_postgresql_and_long_secret():
    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings("postgresql+psycopg://localhost/farmova", "short")
    with pytest.raises(ValueError, match="postgresql"):
        Settings("sqlite://", "x" * 32)


@pytest.mark.parametrize(("value", "message"), [
    (None, "required"),
    (" ", "required"),
    ("malformed-private-value", "valid PostgreSQL"),
    ("postgresql+psycopg://localhost:private-port/farmova", "valid PostgreSQL"),
    ("postgresql+psycopg://localhost", "database name"),
    ("postgresql://localhost/farmova", "postgresql\\+psycopg"),
])
def test_database_url_validation_redacts_invalid_values(value, message):
    with pytest.raises(ValueError, match=message) as error:
        parse_database_url(value)
    assert "private" not in str(error.value)


def test_environment_settings_and_repr(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://farmer:private-db-password@localhost/farmova")
    monkeypatch.setenv("JWT_SECRET", " " * 32)
    with pytest.raises(ValueError, match="JWT_SECRET"):
        Settings.from_env()
    monkeypatch.setenv("JWT_SECRET", "private-jwt-value-long-enough-for-test")
    settings = Settings.from_env()
    assert parse_database_url(settings.database_url).database == "farmova"
    assert "private" not in repr(settings)


def test_input_validation():
    with pytest.raises(ValidationError):
        FarmInput(name=" ", latitude=91, longitude=0)
    with pytest.raises(ValidationError):
        Register(email="farmer@example.com", display_name="Farmer", password="💚" * 19)


def test_missing_model():
    with pytest.raises(ModelUnavailable):
        LeafClassifier("", "")._load()


def test_extended_registration_and_management_validation():
    registration = {
        "full_name": "Asha", "email": "farmer@example.com", "phone_number": "+919876543210",
        "password": "long-test-password", "confirm_password": "long-test-password",
        "preferred_language": "en-IN",
    }
    assert FarmerRegistration(**registration).preferred_language == "en-in"
    for change in ({"phone_number": "123"}, {"confirm_password": "wrong"}, {"preferred_language": "123"}):
        with pytest.raises(ValidationError):
            FarmerRegistration(**{**registration, **change})
    with pytest.raises(ValidationError):
        Register(full_name="Asha", email="farmer@example.com", password="long-test-password")
    with pytest.raises(ValidationError):
        FarmInput(name="Field", latitude=30, longitude=75, total_land_area=5)
    with pytest.raises(ValidationError):
        CropInput(name="Wheat", farm_id=1, planting_date="2026-11-01", expected_harvest_date="2026-10-01")


def test_authentication_rate_limit():
    limiter = AuthRateLimiter()
    limiter.check("login", "client-a", 1)
    with pytest.raises(HTTPException) as rejected:
        limiter.check("login", "client-a", 1)
    assert rejected.value.status_code == 429
    assert int(rejected.value.headers["Retry-After"]) >= 1
    limiter.check("login", "client-b", 1)
    limiter.check("register", "client-a", 1)
