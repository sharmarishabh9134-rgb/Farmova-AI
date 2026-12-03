from starlette.datastructures import Headers
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + 65_536
MAX_VOICE_AUDIO_BYTES = 10 * 1024 * 1024
UPLOAD_PATH_LIMITS = {
    "/api/v1/detection": MAX_REQUEST_BYTES,
    "/api/v1/detection/predict": MAX_REQUEST_BYTES,
    "/api/v1/detection/public-predict": MAX_REQUEST_BYTES,
    "/api/v1/voice-assistant/speech-to-text": MAX_VOICE_AUDIO_BYTES + 65_536,
}
UPLOAD_PATHS = set(UPLOAD_PATH_LIMITS)


class DetectionBodyLimit:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if (
            scope["type"] != "http" or scope["method"] != "POST"
            or scope["path"].rstrip("/") not in UPLOAD_PATH_LIMITS
        ):
            await self.app(scope, receive, send)
            return

        declared = Headers(scope=scope).get("content-length", "")
        max_bytes = UPLOAD_PATH_LIMITS[scope["path"].rstrip("/")]
        if declared.isdecimal() and (len(declared) >= 20 or int(declared) > max_bytes):
            response = JSONResponse({"detail": "Upload exceeds the request limit"}, status_code=413)
            await response(scope, receive, send)
            return
        received = 0

        async def limited_receive():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > max_bytes:
                raise HTTPException(413, "Upload exceeds the request limit")
            return message

        await self.app(scope, limited_receive, send)
