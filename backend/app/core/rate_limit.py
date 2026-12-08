import time
from collections import defaultdict, deque
from threading import Lock


class SlidingWindowRateLimiter:
    def __init__(self, window_seconds: int = 60):
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int) -> tuple[bool, int, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds

        with self._lock:
            bucket = self._buckets[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= limit:
                reset_in = max(1, int(self.window_seconds - (now - bucket[0])))
                return False, 0, reset_in

            bucket.append(now)
            remaining = max(0, limit - len(bucket))
            return True, remaining, self.window_seconds


rate_limiter = SlidingWindowRateLimiter(window_seconds=60)
