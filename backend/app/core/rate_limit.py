"""In-memory, per-client rate limiting.

Limits are counted per client IP in a sliding window. Sensitive endpoints get
their own, tighter buckets (e.g. guessing invite codes, uploads). State lives
in process memory, which is fine for a single instance; with several instances
each one enforces its own limit.
"""
import math
import re
import time
from collections import deque
from dataclasses import dataclass
from typing import Deque, Dict, List, Optional, Tuple

from starlette.requests import Request
from starlette.responses import JSONResponse


@dataclass(frozen=True)
class Rule:
    name: str
    method: Optional[str]      # None matches any method
    path: re.Pattern
    limit: int
    window_seconds: int


# First matching rule wins; the last one is the general API limit.
RULES: List[Rule] = [
    Rule("join-organization", "POST", re.compile(r"^/api/organizations/join$"), 10, 15 * 60),
    Rule("auth-sync", "POST", re.compile(r"^/api/auth/sync$"), 20, 10 * 60),
    Rule("uploads", "POST", re.compile(r"^/api/(candidate/(resume|profile-picture)|public/upload|jobs/upload-jd)$"), 20, 10 * 60),
    Rule("apply", "POST", re.compile(r"^/api/applications$"), 30, 60 * 60),
    Rule("offer-letters", "POST", re.compile(r"^/api/applications/\d+/generate-offer$"), 20, 10 * 60),
    Rule("api", None, re.compile(r"^/api/"), 300, 60),
]


def client_ip(request: Request, trusted_proxy_hops: int) -> str:
    """The caller's IP. Behind a proxy (Render), the real address is the entry the proxy
    appended to X-Forwarded-For; earlier entries are client-supplied and can't be trusted."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded and trusted_proxy_hops > 0:
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        if hops:
            return hops[max(len(hops) - trusted_proxy_hops, 0)]
    return request.client.host if request.client else "unknown"


class RateLimiter:
    def __init__(self, rules: List[Rule], trusted_proxy_hops: int = 1, enabled: bool = True):
        self.rules = rules
        self.trusted_proxy_hops = trusted_proxy_hops
        self.enabled = enabled
        self._hits: Dict[Tuple[str, str], Deque[float]] = {}
        self._last_sweep = time.monotonic()

    def reset(self) -> None:
        self._hits.clear()

    def _match(self, method: str, path: str) -> Optional[Rule]:
        for rule in self.rules:
            if (rule.method is None or rule.method == method) and rule.path.match(path):
                return rule
        return None

    def _sweep(self, now: float) -> None:
        # Drop idle clients once a minute so memory doesn't grow without bound.
        if now - self._last_sweep < 60:
            return
        self._last_sweep = now
        longest = max(rule.window_seconds for rule in self.rules)
        for key in [k for k, hits in self._hits.items() if not hits or now - hits[-1] > longest]:
            del self._hits[key]

    def check(self, request: Request) -> Optional[JSONResponse]:
        """Records the request; returns a 429 response if the client is over its limit."""
        if not self.enabled or request.method == "OPTIONS":
            return None
        rule = self._match(request.method, request.url.path)
        if rule is None:
            return None

        now = time.monotonic()
        self._sweep(now)
        hits = self._hits.setdefault((rule.name, client_ip(request, self.trusted_proxy_hops)), deque())
        while hits and now - hits[0] >= rule.window_seconds:
            hits.popleft()

        if len(hits) >= rule.limit:
            retry_after = max(1, math.ceil(rule.window_seconds - (now - hits[0])))
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
                headers={"Retry-After": str(retry_after)},
            )
        hits.append(now)
        return None
