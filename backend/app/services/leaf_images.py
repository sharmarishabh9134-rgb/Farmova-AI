import io

IMAGE_SIZE = 224
MAX_PIXELS = 12_000_000


class InvalidImage(ValueError):
    pass


class UnsupportedImage(InvalidImage):
    pass


def decode_rgb(payload: bytes, expected_format: str | None = None, min_dimension: int = 1):
    if not payload:
        raise InvalidImage("Image is empty")
    from PIL import Image, UnidentifiedImageError

    try:
        with Image.open(io.BytesIO(payload)) as image:
            if image.format not in {"JPEG", "PNG"} or (expected_format and image.format != expected_format):
                raise UnsupportedImage("Image format must match its JPEG or PNG content type")
            if min(image.size) < min_dimension:
                raise InvalidImage(f"Image width and height must be at least {min_dimension} pixels")
            if image.width * image.height > MAX_PIXELS or getattr(image, "n_frames", 1) != 1:
                raise InvalidImage("Upload a single image of at most 12 megapixels")
            image.verify()
    except (OSError, SyntaxError, UnidentifiedImageError, Image.DecompressionBombError):
        raise InvalidImage("Upload a valid JPEG or PNG") from None

    import cv2
    import numpy as np

    try:
        decoded = cv2.imdecode(np.frombuffer(payload, dtype=np.uint8), cv2.IMREAD_COLOR)
    except cv2.error:
        raise InvalidImage("Upload a valid JPEG or PNG") from None
    if decoded is None:
        raise InvalidImage("Unable to decode image")
    return cv2.cvtColor(decoded, cv2.COLOR_BGR2RGB)


def resize_rgb(rgb):
    import cv2

    return cv2.resize(rgb, (IMAGE_SIZE, IMAGE_SIZE), interpolation=cv2.INTER_LINEAR)


def normalize_rgb(rgb):
    return rgb.astype("float32") / 127.5 - 1.0
