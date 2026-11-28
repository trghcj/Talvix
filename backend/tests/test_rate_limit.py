import re
import unittest
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.rate_limit import RateLimiter, Rule


def make_client(limiter: RateLimiter) -> TestClient:
    app = FastAPI()

    @app.middleware("http")
    async def limit(request, call_next):
        blocked = limiter.check(request)
        return blocked if blocked is not None else await call_next(request)

    @app.post("/api/organizations/join")
    def join():
        return {"ok": True}

    @app.get("/api/jobs")
    def jobs():
        return []

    @app.get("/")
    def root():
        return {"ok": True}

    return TestClient(app)


RULES = [
    Rule("join", "POST", re.compile(r"^/api/organizations/join$"), 3, 60),
    Rule("api", None, re.compile(r"^/api/"), 5, 60),
]


class RateLimiterTests(unittest.TestCase):
    def setUp(self):
        self.limiter = RateLimiter(RULES, trusted_proxy_hops=1)
        self.client = make_client(self.limiter)

    def test_blocks_after_limit_with_retry_after(self):
        for _ in range(3):
            self.assertEqual(self.client.post("/api/organizations/join").status_code, 200)
        res = self.client.post("/api/organizations/join")
        self.assertEqual(res.status_code, 429)
        self.assertIn("Retry-After", res.headers)
        self.assertIn("Too many requests", res.json()["detail"])

    def test_buckets_are_separate(self):
        for _ in range(3):
            self.client.post("/api/organizations/join")
        self.assertEqual(self.client.get("/api/jobs").status_code, 200)

    def test_clients_are_counted_separately_by_forwarded_ip(self):
        for _ in range(3):
            self.client.post("/api/organizations/join", headers={"X-Forwarded-For": "1.1.1.1"})
        self.assertEqual(self.client.post("/api/organizations/join", headers={"X-Forwarded-For": "1.1.1.1"}).status_code, 429)
        self.assertEqual(self.client.post("/api/organizations/join", headers={"X-Forwarded-For": "2.2.2.2"}).status_code, 200)

    def test_spoofed_forwarded_entries_are_ignored(self):
        # The proxy appends the real IP last; a client-supplied first entry must not create a fresh bucket.
        for i in range(3):
            self.client.post("/api/organizations/join", headers={"X-Forwarded-For": f"9.9.9.{i}, 1.1.1.1"})
        res = self.client.post("/api/organizations/join", headers={"X-Forwarded-For": "8.8.8.8, 1.1.1.1"})
        self.assertEqual(res.status_code, 429)

    def test_window_expires(self):
        with mock.patch("app.core.rate_limit.time.monotonic", return_value=1000.0):
            for _ in range(3):
                self.client.post("/api/organizations/join")
            self.assertEqual(self.client.post("/api/organizations/join").status_code, 429)
        with mock.patch("app.core.rate_limit.time.monotonic", return_value=1061.0):
            self.assertEqual(self.client.post("/api/organizations/join").status_code, 200)

    def test_unmatched_paths_and_disabled_limiter_are_not_limited(self):
        for _ in range(10):
            self.assertEqual(self.client.get("/").status_code, 200)
        self.limiter.enabled = False
        for _ in range(10):
            self.assertEqual(self.client.post("/api/organizations/join").status_code, 200)


if __name__ == "__main__":
    unittest.main()
