from collections import OrderedDict
from math import ceil
from threading import Lock
from time import monotonic

from fastapi import HTTPException, Request


class AuthRateLimiter:
    """Bounded, per-process authentication rate limiter."""

    def __init__(self, window_seconds: int = 60, max_keys: int = 10_000):
        self.window_seconds = window_seconds
        self.max_keys = max_keys
        self._buckets: OrderedDict[tuple[str, str], tuple[float, int]] = OrderedDict()
        self._lock = Lock()

    def check(self, action: str, client: str, limit: int, detail: str = "Too many authentication requests") -> None:
        with self._lock:
            now = monotonic()
            while self._buckets and next(iter(self._buckets.values()))[0] <= now:
                self._buckets.popitem(last=False)
            key = (action, client)
            bucket = self._buckets.get(key)
            if bucket is None:
                if len(self._buckets) >= self.max_keys:
                    self._reject(next(iter(self._buckets.values()))[0] - now, detail)
                self._buckets[key] = (now + self.window_seconds, 1)
                return
            expiry, count = bucket
            if count >= limit:
                self._reject(expiry - now, detail)
            self._buckets[key] = (expiry, count + 1)

    @staticmethod
    def _reject(remaining: float, detail: str) -> None:
        raise HTTPException(429, detail,
                            headers={"Retry-After": str(max(1, ceil(remaining)))})


def limit_registration(request: Request) -> None:
    _check(request, "register", 5)


def limit_login(request: Request) -> None:
    _check(request, "login", 10)


def limit_password_change(request: Request) -> None:
    _check(request, "password_change", 5)


def _check(request: Request, action: str, limit: int) -> None:
    client = request.client.host if request.client else "unknown"
    request.app.state.auth_limiter.check(action, client, limit)
