from collections.abc import Sequence
from typing import Any

import httpx

DEFAULT_BASE_URL = "https://api.openai.com/v1"
TIMEOUT = httpx.Timeout(50.0, connect=6.0)


class AIProviderError(Exception):
    def __init__(self, kind: str, retry_after: str | None = None):
        self.kind = kind
        self.retry_after = retry_after


def _endpoint(settings, path: str) -> str:
    base_url = getattr(settings, "ai_base_url", DEFAULT_BASE_URL) or DEFAULT_BASE_URL
    return f"{base_url.rstrip('/')}/{path.lstrip('/')}"


def _is_groq(settings) -> bool:
    return "api.groq.com" in getattr(settings, "ai_base_url", "").lower()


def _configured_key(settings) -> str:
    key = getattr(settings, "ai_api_key", None)
    if not key or not key.strip():
        raise AIProviderError("not_configured")
    return key.strip()


async def _request_json(url: str, settings, *, payload: dict[str, Any] | None = None,
                        files=None, data=None) -> dict[str, Any]:
    key = _configured_key(settings)
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(
                url, headers={"Authorization": f"Bearer {key}"},
                json=payload, files=files, data=data,
            )
    except httpx.TimeoutException:
        raise AIProviderError("timeout") from None
    except httpx.RequestError:
        raise AIProviderError("unavailable") from None

    if response.status_code in (401, 403):
        raise AIProviderError("not_configured")
    if response.status_code == 429:
        raise AIProviderError("rate_limited", response.headers.get("Retry-After"))
    if response.status_code >= 500:
        raise AIProviderError("unavailable")
    if not response.is_success:
        raise AIProviderError("request_rejected")
    try:
        result = response.json()
    except ValueError:
        raise AIProviderError("invalid_response") from None
    if not isinstance(result, dict):
        raise AIProviderError("invalid_response")
    return result


def _text_from_response(result: dict[str, Any]) -> str:
    text = result.get("output_text")
    if isinstance(text, str) and text.strip():
        return text.strip()
    fragments = []
    output_items = result.get("output")
    if not isinstance(output_items, list):
        output_items = []
    for item in output_items:
        if not isinstance(item, dict) or item.get("type") != "message":
            continue
        content = item.get("content")
        if not isinstance(content, list):
            continue
        for part in content:
            if isinstance(part, dict) and part.get("type") == "output_text" and isinstance(part.get("text"), str):
                fragments.append(part["text"])
    answer = "\n".join(fragments).strip()
    if not answer:
        raise AIProviderError("invalid_response")
    return answer


async def generate_answer(settings, instructions: str, messages: Sequence[dict[str, str]]) -> str:
    result = await _request_json(_endpoint(settings, "responses"), settings, payload={
        "model": settings.ai_model,
        "instructions": instructions,
        "input": list(messages),
        "max_output_tokens": 900,
    })
    return _text_from_response(result)


async def transcribe_audio(settings, payload: bytes, filename: str, content_type: str,
                          language_hint: str | None = None) -> tuple[str, str | None]:
    data: list[tuple[str, str]] = [("model", settings.ai_transcription_model)]
    if language_hint:
        data.append(("language" if _is_groq(settings) else "languages[]", language_hint))
    result = await _request_json(
        _endpoint(settings, "audio/transcriptions"), settings,
        files={"file": (filename, payload, content_type)}, data=data,
    )
    transcript = result.get("text")
    if not isinstance(transcript, str) or not transcript.strip():
        raise AIProviderError("no_speech")
    languages = result.get("languages")
    language = None
    if isinstance(languages, list) and languages and isinstance(languages[0], dict):
        code = languages[0].get("code")
        if isinstance(code, str) and code.isalpha() and len(code) <= 8:
            language = code.lower()
    return transcript.strip(), language


async def synthesize_speech(settings, text: str, language: str | None) -> bytes:
    language_names = {"en": "English", "hi": "Hindi", "kn": "Kannada", "te": "Telugu", "ta": "Tamil"}
    language_name = language_names.get((language or "").split("-")[0].lower())
    instructions = "Speak clearly at a calm pace. Preserve the language and script of the input."
    if language_name:
        instructions += f" Speak in {language_name}."
    if _is_groq(settings):
        # This configuration uses Groq's English Orpheus model. Let the client
        # use its device voice for the assistant's other supported languages.
        if (language or "en").split("-")[0].lower() != "en":
            raise AIProviderError("request_rejected")
        payload = {
            "model": settings.ai_speech_model,
            "voice": "troy",
            "input": text,
            "response_format": "wav",
        }
    else:
        payload = {"model": settings.ai_speech_model, "voice": "marin", "input": text,
                   "instructions": instructions, "response_format": "mp3"}
    key = _configured_key(settings)
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.post(
                _endpoint(settings, "audio/speech"), headers={"Authorization": f"Bearer {key}"},
                json=payload,
            )
    except httpx.TimeoutException:
        raise AIProviderError("timeout") from None
    except httpx.RequestError:
        raise AIProviderError("unavailable") from None
    if response.status_code in (401, 403):
        raise AIProviderError("not_configured")
    if response.status_code == 429:
        raise AIProviderError("rate_limited", response.headers.get("Retry-After"))
    if response.status_code >= 500:
        raise AIProviderError("unavailable")
    if not response.is_success:
        raise AIProviderError("request_rejected")
    if not response.content:
        raise AIProviderError("invalid_response")
    return response.content


def language_from_text(text: str, preferred: str | None = None) -> str | None:
    ranges = (
        ("kn", 0x0C80, 0x0CFF), ("te", 0x0C00, 0x0C7F),
        ("ta", 0x0B80, 0x0BFF), ("hi", 0x0900, 0x097F),
    )
    counts = {code: sum(start <= ord(char) <= end for char in text) for code, start, end in ranges}
    code = max(counts, key=counts.get)
    if counts[code]:
        return code
    if any(char.isascii() and char.isalpha() for char in text):
        return "en"
    return preferred.split("-")[0].lower() if preferred else None
