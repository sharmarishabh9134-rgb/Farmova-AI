import io
import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import SQLAlchemyError

pytest.importorskip("httpx")
pytest.importorskip("jwt")
pytest.importorskip("psycopg")

from fastapi.testclient import TestClient

from app.core import Settings
from app.database import get_db
from app.main import create_app
from app.models import Base, Scan
from app.services.detection import ModelUnavailable, Prediction

TEST_SECRET = "only-for-farmova-automated-tests" * 2
UNUSED_DATABASE = "postgresql+psycopg://localhost/farmova"


@pytest.fixture
def client():
    with TestClient(create_app(Settings(UNUSED_DATABASE, TEST_SECRET))) as test_client:
        yield test_client


@pytest.fixture
def postgres_client():
    database_url = os.getenv("TEST_DATABASE_URL")
    if not database_url:
        pytest.skip("Set TEST_DATABASE_URL to run PostgreSQL integration tests")
    schema = "farmova_test_" + uuid4().hex
    url = make_url(database_url)
    engine = create_engine(url)
    options = f"-csearch_path={schema}"
    if url.query.get("options"):
        options = f"{url.query['options']} {options}"
    isolated_url = url.update_query_dict({"options": options})
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    try:
        from alembic import command
        from alembic.config import Config

        with pytest.MonkeyPatch.context() as environment:
            environment.setenv("DATABASE_URL", isolated_url.render_as_string(hide_password=False))
            command.upgrade(Config("alembic.ini"), "0001_initial")
            legacy_engine = create_engine(isolated_url)
            try:
                with legacy_engine.begin() as connection:
                    user_id = connection.scalar(text(
                        "INSERT INTO users (email, password_hash) VALUES ('legacy@example.com', 'test') RETURNING id"
                    ))
                    connection.execute(text(
                        "INSERT INTO farmer_profiles (user_id, display_name) VALUES (:id, 'Legacy Farmer')"
                    ), {"id": user_id})
            finally:
                legacy_engine.dispose()
            command.upgrade(Config("alembic.ini"), "head")
        with TestClient(create_app(Settings(isolated_url.render_as_string(hide_password=False), TEST_SECRET))) as api:
            with api.app.state.session_factory() as db:
                for table in Base.metadata.sorted_tables:
                    db.execute(table.select().limit(0))
                assert db.execute(text(
                    "SELECT display_name, phone_number FROM farmer_profiles WHERE user_id = :id"
                ), {"id": user_id}).one() == ("Legacy Farmer", None)
            yield api
        with pytest.MonkeyPatch.context() as environment:
            environment.setenv("DATABASE_URL", isolated_url.render_as_string(hide_password=False))
            command.downgrade(Config("alembic.ini"), "base")
    finally:
        with engine.begin() as connection:
            connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        engine.dispose()


def credentials(email="farmer@example.com"):
    return {"email": email, "password": "farmova-test-password"}


def register_and_login(api, email="farmer@example.com"):
    login = credentials(email)
    registration = {
        **login, "full_name": "Farmer", "phone_number": "+919876543210",
        "preferred_language": "hi", "confirm_password": login["password"],
    }
    assert api.post("/api/v1/auth/register", json=registration).status_code == 201
    response = api.post("/api/v1/auth/login", json=login)
    assert response.status_code == 200
    return {"Authorization": "Bearer " + response.json()["access_token"]}


def test_health_and_swagger(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/docs").status_code == 200
    paths = client.get("/openapi.json").json()["paths"]
    for path, method in (
        ("auth/register", "post"), ("auth/login", "post"), ("farmers/me", "get"),
        ("farmers/me/phone", "patch"), ("farmers/me/language", "patch"),
        ("farmers/me/account", "get"), ("farmers/me/password", "put"),
        ("farms", "post"), ("crops", "post"), ("detection", "post"),
        ("detection/predict", "post"), ("detection/history", "get"),
        ("detection/history/{scan_id}", "delete"),
    ):
        assert method in paths[f"/api/v1/{path}"]


def test_validation_and_unauthorized(client):
    response = client.post("/api/v1/auth/register", json={**credentials(), "password": "secret"})
    assert response.status_code == 422
    assert "secret" not in response.text
    assert client.get("/api/v1/weather?latitude=91&longitude=0").status_code == 422
    assert client.get("/api/v1/farmers/me").status_code == 401
    assert client.get("/api/v1/history", headers={"Authorization": "Bearer invalid"}).status_code == 401


def test_database_errors_are_redacted(client):
    def failed_db():
        raise SQLAlchemyError("private connection details")

    client.app.dependency_overrides[get_db] = failed_db
    response = client.get("/health/ready")
    assert response.status_code == 503
    assert "private" not in response.text


def test_database_connectivity(postgres_client):
    assert postgres_client.get("/health/ready").json() == {"status": "ready", "database": "ok"}


def test_registration_login_profile_logout(postgres_client):
    api = postgres_client
    headers = register_and_login(api)
    assert api.post("/api/v1/auth/register", json={**credentials(), "display_name": "Duplicate"}).status_code == 409
    assert api.post("/api/v1/auth/login", json={**credentials(), "password": "wrong"}).status_code == 401
    assert api.get("/api/v1/farmers/me", headers=headers).json()["display_name"] == "Farmer"
    assert api.get("/api/v1/farmers/me/account", headers=headers).json()["email"] == credentials()["email"]
    response = api.put("/api/v1/farmers/me", headers=headers, json={"display_name": "Asha", "region": "Punjab"})
    assert response.json()["region"] == "Punjab"
    phone = api.patch("/api/v1/farmers/me/phone", headers=headers, json={"phone_number": "+911234567890"})
    assert phone.status_code == 200
    language = api.patch("/api/v1/farmers/me/language", headers=headers, json={"preferred_language": "en-IN"})
    assert language.status_code == 200
    profile = api.get("/api/v1/farmers/me", headers=headers).json()
    assert profile["phone_number"] == "+911234567890"
    assert profile["preferred_language"] == "en-in"
    assert api.post("/api/v1/auth/logout", headers=headers).status_code == 204
    assert api.get("/api/v1/farmers/me", headers=headers).status_code == 401


def test_farm_ownership(postgres_client):
    api = postgres_client
    owner = register_and_login(api)
    other = register_and_login(api, "other@example.com")
    farm = api.post("/api/v1/farms", headers=owner, json={"name": "North Farm", "latitude": 30, "longitude": 75})
    assert farm.status_code == 201
    farm_id = farm.json()["id"]
    assert api.get(f"/api/v1/farms/{farm_id}", headers=other).status_code == 404
    assert api.post("/api/v1/crops", headers=other, json={"farm_id": farm_id, "name": "Wheat"}).status_code == 404


def test_password_change_and_session_revocation(postgres_client):
    api = postgres_client
    headers = register_and_login(api)
    password = "replacement-password"
    body = {"current_password": "wrong", "new_password": password, "confirm_password": password}
    assert api.put("/api/v1/farmers/me/password", headers=headers, json=body).status_code == 401
    body["current_password"] = credentials()["password"]
    assert api.put("/api/v1/farmers/me/password", headers=headers, json=body).status_code == 204
    assert api.get("/api/v1/farmers/me", headers=headers).status_code == 401
    assert api.post("/api/v1/auth/login", json=credentials()).status_code == 401
    assert api.post("/api/v1/auth/login", json={**credentials(), "password": password}).status_code == 200


def test_farm_and_crop_persistence(postgres_client):
    api = postgres_client
    owner = register_and_login(api)
    farm_body = {
        "name": "North Farm", "latitude": 30, "longitude": 75, "location": "Punjab",
        "total_land_area": 10, "land_area_unit": "acre", "soil_type": "Loam", "description": "Main farm",
    }
    created = api.post("/api/v1/farms", headers=owner, json=farm_body)
    assert created.status_code == 201
    farm_id = created.json()["id"]
    farm_url = f"/api/v1/farms/{farm_id}"
    assert api.get(farm_url, headers=owner).json()["total_land_area"] == 10
    response = api.put(farm_url, headers=owner, json={"name": "North", "latitude": 30, "longitude": 75})
    assert response.json()["soil_type"] == "Loam"
    crop_body = {
        "farm_id": farm_id, "name": "Wheat", "variety": "Winter", "planting_date": "2026-11-01",
        "expected_harvest_date": "2027-04-01", "cultivated_area": 4, "status": "planted",
    }
    crop = api.post("/api/v1/crops", headers=owner, json=crop_body)
    assert crop.status_code == 201
    crop_url = f"/api/v1/crops/{crop.json()['id']}"
    assert api.get(crop_url, headers=owner).json()["expected_harvest_date"] == "2027-04-01"
    assert api.put(crop_url, headers=owner, json={**crop_body, "status": "growing"}).json()["status"] == "growing"
    assert api.delete(crop_url, headers=owner).status_code == 204
    assert api.get(crop_url, headers=owner).status_code == 404


DETECTION = "/api/v1/detection"


def image_bytes(format="PNG", size=(32, 32)):
    image = pytest.importorskip("PIL.Image").new("RGB", size, "green")
    output = io.BytesIO()
    image.save(output, format=format)
    return output.getvalue()


def post_image(api, payload, headers=None, media_type="image/png", **params):
    return api.post(
        f"{DETECTION}/predict", files={"image": ("leaf.png", payload, media_type)},
        headers=headers, params=params,
    )


def test_detection_requires_authentication(client):
    assert post_image(client, b"data").status_code == 401
    assert client.get(f"{DETECTION}/history").status_code == 401
    assert client.get(f"{DETECTION}/history/1").status_code == 401
    assert client.delete(f"{DETECTION}/history/1").status_code == 401


def test_image_upload_validation(postgres_client):
    api = postgres_client
    auth = register_and_login(api)
    assert post_image(api, b"file", auth, "text/plain").status_code == 415
    assert post_image(api, b"\0" * (5 * 1024 * 1024 + 1), auth).status_code == 413
    assert post_image(api, b"", auth).status_code == 422
    assert post_image(api, b"not an image", auth).status_code == 422
    assert post_image(api, image_bytes("GIF"), auth).status_code == 415
    assert post_image(api, image_bytes("JPEG"), auth).status_code == 415
    assert post_image(api, image_bytes(size=(8, 8)), auth).status_code == 422


def test_model_error_and_uncertain_prediction(postgres_client, monkeypatch):
    pytest.importorskip("cv2")
    api = postgres_client
    auth = register_and_login(api)
    payload = image_bytes()

    def unavailable(*args):
        raise ModelUnavailable

    classifier = api.app.state.classifier
    monkeypatch.setattr(classifier, "predict_rgb", unavailable)
    response = post_image(api, payload, auth, crop_name="Tomato")
    assert response.status_code == 503 and response.json()["detail"]["code"] == "model_not_ready"
    monkeypatch.setattr(classifier, "predict_rgb", lambda *_: Prediction(
        False, None, 0.44, warning="low_confidence",
    ))
    response = post_image(api, payload, auth, crop_name="Tomato")
    assert response.status_code == 200
    result = response.json()
    assert result["uncertain"] and not result["success"] and result["scan_id"] is None
    assert result["predicted_disease"] is None and result["confidence_percentage"] == 44
    assert "expert verification" in result["explanation"]
    assert api.get(f"{DETECTION}/history", headers=auth).json() == []


def test_prediction_storage_and_owner_history(postgres_client, monkeypatch):
    pytest.importorskip("cv2")
    api = postgres_client
    auth = register_and_login(api)
    other = register_and_login(api, "other@example.com")
    farm = api.post("/api/v1/farms", headers=auth, json={"name": "Field", "latitude": 10, "longitude": 20})
    assert farm.status_code == 201
    farm_id = farm.json()["id"]
    payload = image_bytes("JPEG")

    def infer(rgb, crop):
        assert rgb.shape == (32, 32, 3)
        assert crop == "Tomato"
        return Prediction(True, "Tomato___healthy", 0.94, "Tomato", "plantvillage_screening_only")

    monkeypatch.setattr(api.app.state.classifier, "predict_rgb", infer)
    assert post_image(api, payload, other, "image/jpeg", crop_name="Tomato", farm_id=farm_id).status_code == 404
    response = post_image(api, payload, auth, "image/jpeg", crop_name="Tomato", farm_id=farm_id)
    assert response.status_code == 201
    result = response.json()
    scan_id = result["scan_id"]
    assert result["success"] and not result["uncertain"]
    assert result["predicted_disease"] == "Tomato___healthy" and result["confidence_percentage"] == 94
    assert result["image_reference"] == f"scan-image:{scan_id}" and result["farm_id"] == farm_id
    detail = f"{DETECTION}/history/{scan_id}"
    assert api.get(f"{DETECTION}/history", headers=auth).json() == [result]
    assert api.get(detail, headers=auth).json() == result
    assert api.get(f"/api/v1/history/{scan_id}", headers=auth).json()["label"] == "Tomato___healthy"
    assert api.get(detail, headers=other).status_code == 404
    assert api.delete(detail, headers=other).status_code == 404
    assert api.get(f"{DETECTION}/history", headers=other).json() == []
    with api.app.state.session_factory() as db:
        assert db.scalar(select(Scan.image_payload).where(Scan.id == scan_id)) == payload
    assert api.delete(detail, headers=auth).status_code == 204
    with api.app.state.session_factory() as db:
        assert db.get(Scan, scan_id) is None
