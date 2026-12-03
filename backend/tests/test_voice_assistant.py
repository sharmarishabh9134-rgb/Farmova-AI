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


def test_guest_voice_chat_is_real_provider_backed_and_history_is_private(monkeypatch):
    seen = {}

    async def answer(settings, instructions, messages):
        seen["messages"] = messages
        seen["instructions"] = instructions
        return "ನಿಮ್ಮ ಟೊಮೆಟೊ ಎಲೆಗಳ ಲಕ್ಷಣಗಳನ್ನು ಇನ್ನಷ್ಟು ವಿವರಿಸಿ."

    monkeypatch.setattr("app.api.voice_assistant.generate_answer", answer)
    with TestClient(create_app(Settings(UNUSED_DATABASE, TEST_SECRET))) as client:
        paths = client.get("/openapi.json").json()["paths"]
        assert "post" in paths["/api/v1/voice-assistant/chat"]
        assert "post" in paths["/api/v1/voice-assistant/speech-to-text"]
        assert "post" in paths["/api/v1/voice-assistant/text-to-speech"]
        assert "delete" in paths["/api/v1/voice-assistant/history"]
        assert client.get("/api/v1/voice-assistant/history").status_code == 401
        response = client.post("/api/v1/voice-assistant/chat", json={
            "question": "ನನ್ನ ಟೊಮೆಟೊ ಎಲೆಗಳು ಹಳದಿಯಾಗಿವೆ",
            "language_hint": "kn",
            "conversation": [
                {"role": "user", "content": "ನನ್ನ ಟೊಮೆಟೊ ಎಲೆಗಳ ಬಗ್ಗೆ ಸಹಾಯ ಬೇಕು"},
                {"role": "assistant", "content": "ಯಾವ ಲಕ್ಷಣಗಳು ಕಾಣುತ್ತಿವೆ?"},
            ],
        })
        assert response.status_code == 201
        assert response.json()["language"] == "kn"
        assert response.json()["answer"].startswith("ನಿಮ್ಮ ಟೊಮೆಟೊ")
        assert [item["role"] for item in seen["messages"]] == ["user", "assistant", "user"]
        assert "same language" in seen["instructions"]


def test_guest_speech_endpoints_validate_audio_and_return_generated_audio(monkeypatch):
    async def speech(settings, text, language):
        assert text == "ನೀರಾವರಿ ಪರಿಶೀಲಿಸಿ"
        assert language == "kn"
        return b"mp3-audio"

    monkeypatch.setattr("app.api.voice_assistant.synthesize_speech", speech)
    with TestClient(create_app(Settings(UNUSED_DATABASE, TEST_SECRET))) as client:
        invalid = client.post("/api/v1/voice-assistant/speech-to-text", files={"file": ("bad.png", b"x", "image/png")})
        assert invalid.status_code == 415
        audio = client.post("/api/v1/voice-assistant/text-to-speech", json={"text": "ನೀರಾವರಿ ಪರಿಶೀಲಿಸಿ", "language": "kn"})
        assert audio.status_code == 200
        assert audio.headers["content-type"] == "audio/mpeg"
        assert audio.content == b"mp3-audio"


def test_guest_voice_endpoints_report_missing_key_instead_of_fabricating_answers():
    with TestClient(create_app(Settings(UNUSED_DATABASE, TEST_SECRET))) as client:
        chat = client.post("/api/v1/voice-assistant/chat", json={"question": "What is wrong with my tomato leaves?"})
        transcript = client.post("/api/v1/voice-assistant/speech-to-text", files={
            "file": ("voice.webm", b"recorded audio", "audio/webm"),
        })
        speech = client.post("/api/v1/voice-assistant/text-to-speech", json={"text": "Check the leaves.", "language": "en"})
        assert chat.status_code == transcript.status_code == speech.status_code == 503
        assert chat.json()["detail"]["code"] == "ai_not_configured"
