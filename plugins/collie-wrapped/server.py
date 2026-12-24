"""Loopback-only, strictly read-only HTTP server for collie-wrapped.

Routes (GET & HEAD only — all mutating HTTP verbs return 405):
  - GET /health?challenge=<hex>         HMAC-SHA256 liveness probe for status.py
  - GET /api/config                     Read-only plugin UI preferences
  - GET /api/wrapped?year=...&privacy=  Strictly read-only aggregated Wrapped JSON
  - GET / and static assets             Editorial zero-CDN frontend

Security guardrails:
  - Always binds to 127.0.0.1 (never 0.0.0.0 or public interfaces).
  - Never opens herd.db for writing; never reads secrets.json or Collie tokens.
  - Zero outbound network requests; strict CSP with script-src 'self'.
  - DNS-rebinding defense on Host header for direct loopback requests.
"""

from __future__ import annotations

import contextlib
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
import os
from pathlib import Path
import re
import threading
import time
from typing import Any, Callable
from urllib.parse import parse_qs, urlsplit

import aggregator

STATIC_DIR = Path(__file__).resolve().with_name("static")
PREFIX = "/plugins/collie-wrapped"
_CHALLENGE_RE = re.compile(r"^[0-9a-f]{16,128}$")
_YEAR_RE = re.compile(r"^(?:all|current|auto|20\d{2})$", re.IGNORECASE)

ASSETS: dict[str, tuple[str, str]] = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/theme-init.js": ("theme-init.js", "text/javascript; charset=utf-8"),
    "/i18n.js": ("i18n.js", "text/javascript; charset=utf-8"),
    "/illustrations.js": ("illustrations.js", "text/javascript; charset=utf-8"),
    "/charts.js": ("charts.js", "text/javascript; charset=utf-8"),
    "/card.js": ("card.js", "text/javascript; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/icon.svg": ("icon.svg", "image/svg+xml; charset=utf-8"),
}

_CSP_HEADER = (
    "default-src 'none'; "
    "script-src 'self'; "
    "style-src 'self'; "
    "img-src 'self' data: blob:; "
    "connect-src 'self'; "
    "font-src 'self'; "
    "base-uri 'none'; "
    "form-action 'none'; "
    "object-src 'none'; "
    "frame-ancestors 'self'"
)


def _is_safe_host_header(raw_host: str | None) -> bool:
    """Allow loopback/LAN hosts (blocks external DNS rebinding)."""
    if not raw_host:
        return True
    h = raw_host.strip().lower()
    if not h or "/" in h or " " in h:
        return False
    # Strip optional port (handle IPv6 [::1]:port)
    if h.startswith("["):
        end = h.find("]")
        if end < 0:
            return False
        hostname = h[1:end]
    else:
        hostname = h.split(":", 1)[0]
    if hostname in ("localhost", "127.0.0.1", "::1") or hostname.endswith(".local"):
        return True
    try:
        ip = ipaddress.ip_address(hostname)
        return bool(ip.is_loopback or ip.is_private or ip.is_link_local)
    except ValueError:
        return False


def _data_fingerprint(collie_dir: Path) -> tuple[int, int, int, int]:
    """Cheap stat-only fingerprint of herd.db + wal + token cache for 5s cache invalidation."""
    vals: list[int] = []
    for rel in ("herd.db", "herd.db-wal", "cache/token-usage.json", "router/memory/tasks/done"):
        p = collie_dir / rel
        try:
            st = p.stat()
            vals.append(int(st.st_mtime_ns) ^ int(st.st_size))
        except OSError:
            vals.append(0)
    return (vals[0], vals[1], vals[2], vals[3])


class _ReportCache:
    """Short-lived thread-safe in-memory cache keyed by (year, privacy, stat_fp)."""

    def __init__(self, ttl_sec: float = 5.0, max_entries: int = 16) -> None:
        self._ttl = ttl_sec
        self._max = max_entries
        self._lock = threading.Lock()
        self._store: dict[tuple[str, bool, tuple[int, int, int, int]], tuple[float, bytes]] = {}

    def get_or_build(
        self,
        collie_dir: Path,
        year: str,
        privacy: bool,
    ) -> bytes:
        fp = _data_fingerprint(collie_dir)
        key = (year, privacy, fp)
        now = time.monotonic()
        with self._lock:
            hit = self._store.get(key)
            if hit is not None and (now - hit[0]) <= self._ttl:
                return hit[1]
        report = aggregator.collect_wrapped(collie_dir, year=year, privacy=privacy)
        payload = json.dumps(report, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        with self._lock:
            if len(self._store) >= self._max:
                oldest = min(self._store.items(), key=lambda kv: kv[1][0])[0]
                self._store.pop(oldest, None)
            self._store[key] = (now, payload)
        return payload


class WrappedHTTPServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_cls,
        *,
        collie_dir: Path,
        config: dict[str, Any],
        instance_id: str,
        version: str,
    ) -> None:
        self.collie_dir = collie_dir.resolve()
        self.config = dict(config)
        self.instance_id = instance_id
        self.version = version
        self.report_cache = _ReportCache()
        self._asset_cache: dict[str, tuple[bytes, str, str]] = {}
        super().__init__(server_address, handler_cls)

    def load_asset(self, route: str) -> tuple[bytes, str, str] | None:
        spec = ASSETS.get(route)
        if spec is None:
            return None
        rel_name, ctype = spec
        full_path = (STATIC_DIR / rel_name).resolve()
        try:
            full_path.relative_to(STATIC_DIR.resolve())
        except ValueError:
            return None
        if not full_path.is_file():
            return None
        data = full_path.read_bytes()
        etag = f'"{hashlib.sha256(data).hexdigest()[:16]}"'
        return data, ctype, etag


class WrappedHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server: WrappedHTTPServer

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        # Keep logs quiet & free of user paths/queries
        return

    def _send_common_headers(self, content_type: str, length: int, *, cache_control: str = "no-store") -> None:
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(length))
        self.send_header("Cache-Control", cache_control)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "same-origin")
        self.send_header("X-Frame-Options", "SAMEORIGIN")
        self.send_header("Content-Security-Policy", _CSP_HEADER)

    def _send_bytes(
        self,
        status: int,
        body: bytes,
        content_type: str,
        *,
        cache_control: str = "no-store",
        etag: str | None = None,
        head_only: bool = False,
    ) -> None:
        self.send_response(status)
        self._send_common_headers(content_type, len(body), cache_control=cache_control)
        if etag:
            self.send_header("ETag", etag)
        self.end_headers()
        if not head_only and body:
            self.wfile.write(body)

    def _send_json(self, status: int, obj: Any, *, head_only: bool = False) -> None:
        body = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self._send_bytes(status, body, "application/json; charset=utf-8", head_only=head_only)

    def _reject_write(self) -> None:
        self.send_response(405)
        body = b'{"error":"method_not_allowed"}'
        self.send_header("Allow", "GET, HEAD")
        self._send_common_headers("application/json; charset=utf-8", len(body))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:
        self._reject_write()

    def do_PUT(self) -> None:
        self._reject_write()

    def do_PATCH(self) -> None:
        self._reject_write()

    def do_DELETE(self) -> None:
        self._reject_write()

    def do_HEAD(self) -> None:
        self._handle_read(head_only=True)

    def do_GET(self) -> None:
        self._handle_read(head_only=False)

    def _handle_read(self, *, head_only: bool) -> None:
        if not _is_safe_host_header(self.headers.get("Host")):
            self._send_json(403, {"error": "forbidden_host"}, head_only=head_only)
            return

        parts = urlsplit(self.path)
        path = parts.path or "/"
        # Support optional proxy prefix if accessed directly under /plugins/collie-wrapped
        if path == PREFIX:
            self.send_response(302)
            self.send_header("Location", PREFIX + "/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path.startswith(PREFIX + "/"):
            path = path[len(PREFIX) :]

        query = parse_qs(parts.query, keep_blank_values=False)

        if path == "/health":
            challenge = (query.get("challenge") or [""])[0].strip()
            resp: dict[str, Any] = {"ok": True, "version": self.server.version}
            if challenge and _CHALLENGE_RE.fullmatch(challenge):
                proof = hmac.new(
                    self.server.instance_id.encode("ascii"),
                    challenge.encode("ascii"),
                    hashlib.sha256,
                ).hexdigest()
                resp["proof"] = proof
            self._send_json(200, resp, head_only=head_only)
            return

        if path == "/api/config":
            self._send_json(
                200,
                {
                    "version": self.server.version,
                    "default_privacy_mode": bool(self.server.config.get("default_privacy_mode", False)),
                    "default_lang": str(self.server.config.get("default_lang", "zh")),
                },
                head_only=head_only,
            )
            return

        if path == "/api/wrapped":
            raw_year = (query.get("year") or ["current"])[0].strip().lower()
            if not _YEAR_RE.fullmatch(raw_year):
                self._send_json(400, {"error": "invalid_year"}, head_only=head_only)
                return
            raw_priv = (query.get("privacy") or [""])[0].strip().lower()
            if raw_priv in ("1", "true", "yes", "on"):
                privacy = True
            elif raw_priv in ("0", "false", "no", "off"):
                privacy = False
            else:
                privacy = bool(self.server.config.get("default_privacy_mode", False))
            body = self.server.report_cache.get_or_build(self.server.collie_dir, raw_year, privacy)
            self._send_bytes(
                200,
                body,
                "application/json; charset=utf-8",
                cache_control="no-store",
                head_only=head_only,
            )
            return

        asset = self.server.load_asset(path)
        if asset is not None:
            data, ctype, etag = asset
            inm = self.headers.get("If-None-Match", "")
            if inm and (inm.strip() == "*" or etag in inm):
                self.send_response(304)
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", "no-cache")
                self.end_headers()
                return
            self._send_bytes(
                200,
                data,
                ctype,
                cache_control="no-cache",
                etag=etag,
                head_only=head_only,
            )
            return

        self._send_json(404, {"error": "not_found"}, head_only=head_only)


def serve(
    collie_dir: Path,
    config: dict[str, Any],
    instance_id: str,
    on_ready: Callable[[int], None] | None = None,
    *,
    version: str = "0.1.0",
) -> None:
    """Start the loopback-only HTTP server and block until interrupted."""
    host = str(config.get("host") or "127.0.0.1")
    if host != "127.0.0.1":
        raise ValueError("collie-wrapped only binds to 127.0.0.1")
    port = int(config.get("port", 0))
    httpd = WrappedHTTPServer(
        (host, port),
        WrappedHandler,
        collie_dir=collie_dir,
        config=config,
        instance_id=instance_id,
        version=version,
    )
    bound_port = int(httpd.server_address[1])
    if on_ready is not None:
        on_ready(bound_port)
    try:
        httpd.serve_forever(poll_interval=0.25)
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        with contextlib.suppress(Exception):
            httpd.server_close()
