import asyncio
from typing import Annotated

import pytest
from fastapi import FastAPI, File, UploadFile
from sqlalchemy import inspect, select
from sqlalchemy.dialects.postgresql import dialect

from app.api.upload_limits import DetectionBodyLimit, UPLOAD_PATH_LIMITS, UPLOAD_PATHS
from app.models import Scan
from app.services.leaf_images import InvalidImage, decode_rgb


def test_empty_image_rejected_before_loading_image_libraries():
    with pytest.raises(InvalidImage, match="empty"):
        decode_rgb(b"")


def test_scan_list_defers_image_payload():
    assert inspect(Scan).attrs.image_payload.deferred
    sql = str(select(Scan).compile(dialect=dialect()))
    assert "scans.image_payload IS NOT NULL" in sql
    assert ", scans.image_payload," not in sql


def request_status(path, headers, chunks):
    app = FastAPI()
    app.add_middleware(DetectionBodyLimit)

    def upload(image: Annotated[UploadFile, File()]):
        return {"name": image.filename}

    app.post(path)(upload)
    scope = {
        "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
        "scheme": "http", "method": "POST", "path": path, "raw_path": path.encode(),
        "root_path": "", "query_string": b"", "headers": headers,
        "server": ("localhost", 80), "client": ("localhost", 12345),
    }
    messages = iter(chunks)
    sent = []

    async def receive():
        return next(messages)

    async def send(message):
        sent.append(message)

    asyncio.run(app(scope, receive, send))
    return next(message["status"] for message in sent if message["type"] == "http.response.start")


@pytest.mark.parametrize("path", sorted(UPLOAD_PATHS))
def test_oversized_multipart_body_rejected_with_and_without_length(path):
    max_bytes = UPLOAD_PATH_LIMITS[path]
    headers = [(b"content-type", b"multipart/form-data; boundary=test")]
    assert request_status(path, [*headers, (b"content-length", str(max_bytes + 1).encode())], []) == 413
    start = b'--test\r\nContent-Disposition: form-data; name="image"; filename="leaf.png"\r\n\r\n'
    end = b"\r\n--test--\r\n"
    assert request_status(path, headers, [
        {"type": "http.request", "body": start + b"x", "more_body": True},
        {"type": "http.request", "body": end, "more_body": False},
    ]) == 200
    assert request_status(path, headers, [
        {"type": "http.request", "body": start, "more_body": True},
        {"type": "http.request", "body": b"x" * max_bytes + end, "more_body": False},
    ]) == 413
