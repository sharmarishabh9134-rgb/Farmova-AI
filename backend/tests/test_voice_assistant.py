import pytest

pytest.importorskip("httpx")
pytest.importorskip("jwt")

from fastapi.testclient import TestClient

from app.core import Settings
from app.main import create_app
from app.services.ai_assistant import AIProviderError, _configured_key, _text_from_response, language_from_text

UNUSED_DATABASE = "postgresql+psycopg://localhost/farmova"
TEST_SECRET = "only-for-farmova-automated-tests" * 2


def test_responses_output_text_and_message_parts_are_supported():
    assert _text_from_response({"output_text": "  Water early in the day.  "}) == "Water early in the day."
    assert _text_from_response({"output": [{"type": "message", "content": [
        {"type": "output_text", "text": "Check several plants."},
    ]}]}) == "Check several plants."
    with pytest.raises(AIProviderError, match="invalid_response"):
        _text_from_response({"output": []})


def test_language_is_detected_from_common_farmer_scripts():
    assert language_from_text("ಎಲೆಗಳು ಹಳದಿಯಾಗಿವೆ") == "kn"
    assert language_from_text("पत्ते पीले हो रहे हैं") == "hi"
    assert language_from_text("ఆకులు పసుపు రంగులో ఉన్నాయి") == "te"
    assert language_from_text("இலைகள் மஞ்சளாக உள்ளன") == "ta"
    assert language_from_text("My tomato leaves are yellow") == "en"


def test_missing_provider_key_is_a_real_configuration_error():
    settings = Settings(UNUSED_DATABASE, TEST_SECRET)
    with pytest.raises(AIProviderError, match="not_configured"):
        _configured_key(settings)
    secret = "server-only-test-key"
    configured = Settings(UNUSED_DATABASE, TEST_SECRET, ai_api_key=secret)
    assert secret not in repr(configured)


def test_voice_routes_are_registered_and_require_authentication():
    with TestClient(create_app(Settings(UNUSED_DATABASE, TEST_SECRET))) as client:
        paths = client.get("/openapi.json").json()["paths"]
        assert "post" in paths["/api/v1/voice-assistant/chat"]
        assert "post" in paths["/api/v1/voice-assistant/speech-to-text"]
        assert "post" in paths["/api/v1/voice-assistant/text-to-speech"]
        assert "delete" in paths["/api/v1/voice-assistant/history"]
        assert client.get("/api/v1/voice-assistant/history").status_code == 401
        assert client.post("/api/v1/voice-assistant/chat", json={"question": "Help"}).status_code == 401
