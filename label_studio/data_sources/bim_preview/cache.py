import json
import threading
import time
from collections.abc import Callable
from contextlib import contextmanager, nullcontext

from core import redis as core_redis


class TokenCache:
    """Small process-local token cache with refresh single-flight."""

    def __init__(
        self,
        fetch_token: Callable[[], dict],
        *,
        clock: Callable[[], float] = time.time,
        safety_seconds: int = 30,
        shared_store=None,
    ):
        self._fetch_token = fetch_token
        self._clock = clock
        self._safety_seconds = max(0, safety_seconds)
        self._shared_store = shared_store
        self._token = ''
        self._expires_at = 0.0
        self._lock = threading.Lock()

    def get(self) -> str:
        now = self._clock()
        if self._token and now < self._expires_at:
            return self._token
        shared_token = self._load_shared(now)
        if shared_token:
            return shared_token

        with self._lock:
            now = self._clock()
            if self._token and now < self._expires_at:
                return self._token
            shared_token = self._load_shared(now)
            if shared_token:
                return shared_token

            lock_context = self._shared_store.lock() if self._shared_store else nullcontext()
            with lock_context:
                now = self._clock()
                shared_token = self._load_shared(now)
                if shared_token:
                    return shared_token
                result = self._fetch_token() or {}
                token = str(result.get('access_token') or result.get('token') or '').strip()
                if not token:
                    raise ValueError('黑洞服务未返回访问令牌')
                expires_in = max(1, int(result.get('expires_in') or result.get('expiresIn') or 300))
                self._token = token
                self._expires_at = now + max(1, expires_in - self._safety_seconds)
                if self._shared_store:
                    self._shared_store.save(self._token, self._expires_at)
                return token

    def _load_shared(self, now: float) -> str:
        if not self._shared_store:
            return ''
        value = self._shared_store.load()
        if not isinstance(value, dict):
            return ''
        token = str(value.get('token') or '').strip()
        try:
            expires_at = float(value.get('expires_at') or 0)
        except (TypeError, ValueError):
            return ''
        if not token or now >= expires_at:
            return ''
        self._token = token
        self._expires_at = expires_at
        return token

    def invalidate(self) -> None:
        with self._lock:
            self._token = ''
            self._expires_at = 0.0
            if self._shared_store:
                self._shared_store.clear()


class RedisTokenStore:
    key = 'bim-preview:blackhole:token:v1'
    lock_key = 'bim-preview:blackhole:token-lock:v1'

    def load(self):
        raw = core_redis.redis_get(self.key)
        if not raw:
            return None
        try:
            if isinstance(raw, bytes):
                raw = raw.decode('utf-8')
            return json.loads(raw)
        except (UnicodeDecodeError, TypeError, ValueError, json.JSONDecodeError):
            return None

    def save(self, token: str, expires_at: float) -> None:
        ttl = max(1, int(expires_at - time.time()))
        core_redis.redis_set(
            self.key,
            json.dumps({'token': token, 'expires_at': expires_at}),
            ttl=ttl,
        )

    def clear(self) -> None:
        core_redis.redis_delete(self.key)

    @contextmanager
    def lock(self):
        if not core_redis.redis_connected() or core_redis._redis is None:
            yield
            return
        lock = core_redis._redis.lock(self.lock_key, timeout=30, blocking_timeout=10)
        acquired = lock.acquire(blocking=True)
        try:
            yield
        finally:
            if acquired:
                try:
                    lock.release()
                except Exception:
                    pass
