"""Unit tests for collie-wrapped loopback HTTP server, service lifecycle, and open-source hygiene."""

from __future__ import annotations

import hashlib
import hmac
import http.client
import json
from pathlib import Path
import re
import secrets
import subprocess
import sys
import threading

PLUGIN_DIR = Path(__file__).resolve().parents[1]
if str(PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(PLUGIN_DIR))

import server  # noqa: E402
import service  # noqa: E402
from tests.test_aggregator import _build_rich_fixture  # noqa: E402


def _start_test_server(collie_dir: Path):
    instance_id = secrets.token_hex(32)
    cfg = {
        "host": "127.0.0.1",
        "port": 0,
        "default_privacy_mode": False,
        "default_lang": "zh",
    }
    httpd = server.WrappedHTTPServer(
        ("127.0.0.1", 0),
        server.WrappedHandler,
        collie_dir=collie_dir,
        config=cfg,
        instance_id=instance_id,
        version="0.1.0",
    )
    port = int(httpd.server_address[1])
    thread = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
    thread.start()
    return httpd, port, instance_id, thread


def _request(port: int, method: str, path: str, headers: dict[str, str] | None = None):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3.0)
    try:
        conn.request(method, path, headers=headers or {})
        resp = conn.getresponse()
        body = resp.read()
        return resp.status, dict(resp.getheaders()), body
    finally:
        conn.close()


def test_http_server_routes_security_and_privacy(tmp_path: Path) -> None:
    _build_rich_fixture(tmp_path)
    httpd, port, instance_id, thread = _start_test_server(tmp_path)
    try:
        # 1. HMAC health verification
        challenge = secrets.token_hex(16)
        st, _, body = _request(port, "GET", f"/health?challenge={challenge}")
        assert st == 200
        payload = json.loads(body)
        expected = hmac.new(instance_id.encode("ascii"), challenge.encode("ascii"), hashlib.sha256).hexdigest()
        assert payload["proof"] == expected

        # 2. Static assets & strict CSP
        for route in ("/", "/style.css", "/theme-init.js", "/i18n.js", "/illustrations.js", "/charts.js", "/card.js", "/app.js", "/icon.svg"):
            st, hdrs, data = _request(port, "GET", route)
            assert st == 200, f"GET {route} failed with {st}"
            assert len(data) > 0
            csp = hdrs.get("Content-Security-Policy", "")
            assert "default-src 'none'" in csp
            assert "script-src 'self'" in csp
            assert hdrs.get("X-Content-Type-Options") == "nosniff"

        # 3. Proxied prefix route works
        st, _, data = _request(port, "GET", "/plugins/collie-wrapped/")
        assert st == 200
        assert b"Collie Wrapped" in data

        # 4. API config + wrapped full vs privacy
        st, _, body = _request(port, "GET", "/api/config")
        assert st == 200
        assert json.loads(body)["default_lang"] == "zh"

        st, _, body_full = _request(port, "GET", "/api/wrapped?year=2026&privacy=0")
        assert st == 200
        assert b"Project Aurora" in body_full

        st, _, body_priv = _request(port, "GET", "/api/wrapped?year=2026&privacy=1")
        assert st == 200
        assert b"Project Aurora" not in body_priv
        assert b"Secret Launchpad" not in body_priv
        assert b"Alice Studio Hub" not in body_priv
        assert json.loads(body_priv)["privacy_mode"] is True

        # 5. Invalid year -> 400
        st, _, _ = _request(port, "GET", "/api/wrapped?year=invalid!")
        assert st == 400

        # 6. All write methods strictly rejected with 405
        for verb in ("POST", "PUT", "PATCH", "DELETE"):
            st, hdrs, _ = _request(port, verb, "/api/wrapped")
            assert st == 405
            assert hdrs.get("Allow") == "GET, HEAD"

        # 7. DNS rebinding host rejection -> 403
        st, _, _ = _request(port, "GET", "/api/config", headers={"Host": "evil.example.com"})
        assert st == 403
    finally:
        httpd.shutdown()
        httpd.server_close()
        thread.join(timeout=2.0)


def test_service_lifecycle_isolated_start_status_stop(tmp_path: Path) -> None:
    _build_rich_fixture(tmp_path)
    service.initialize(tmp_path)

    payload, code = service.status(tmp_path)
    assert code == 3
    assert payload["state"] == "stopped"

    service.control(tmp_path, "start")
    try:
        payload, code = service.status(tmp_path)
        assert code == 0
        assert payload["state"] == "running"
        assert payload["web_url"].startswith("http://127.0.0.1:")
        port = int(payload["web_url"].split(":")[-1].rstrip("/"))
        st, _, body = _request(port, "GET", "/api/wrapped?year=2026")
        assert st == 200
        assert json.loads(body)["has_data"] is True
    finally:
        service.control(tmp_path, "stop")

    payload, code = service.status(tmp_path)
    assert code == 3
    assert payload["state"] == "stopped"

    service.uninstall(tmp_path, purge=True)
    assert not (tmp_path / "collie-wrapped").exists()


def test_cli_summary_and_export_readonly(tmp_path: Path) -> None:
    _build_rich_fixture(tmp_path)
    out_html = tmp_path / "exports" / "wrapped-2026-private.html"

    res_sum = subprocess.run(
        [sys.executable, "-EsB", str(PLUGIN_DIR / "service.py"), "summary", "--data-dir", str(tmp_path), "--year", "2026", "--privacy"],
        capture_output=True,
        text=True,
        check=True,
    )
    assert "Collie Wrapped · 2026 [隐私脱敏]" in res_sum.stdout
    assert "Project Aurora" not in res_sum.stdout

    res_exp = subprocess.run(
        [
            sys.executable,
            "-EsB",
            str(PLUGIN_DIR / "service.py"),
            "export",
            "--data-dir",
            str(tmp_path),
            "--year",
            "2026",
            "--privacy",
            "--out",
            str(out_html),
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    assert out_html.is_file()
    html = out_html.read_text(encoding="utf-8")
    assert "window.__COLLIE_WRAPPED_BOOT__" in html
    assert "Project Aurora" not in html
    assert "Alice Studio Hub" not in html
    # Pure CLI actions must NOT create runtime plugin state directory under data-dir
    assert not (tmp_path / "collie-wrapped").exists()


def test_open_source_hygiene_and_zero_external_network() -> None:
    """Scan all tracked plugin files for zero external URLs in static assets, zero foreignObject, and zero internal leaks."""
    static_dir = PLUGIN_DIR / "static"
    for p in static_dir.iterdir():
        if not p.is_file():
            continue
        text = p.read_text(encoding="utf-8")
        # Zero external CDN or http(s) URLs in frontend assets (excluding W3C SVG xmlns URI)
        cleaned = text.replace("http://www.w3.org/2000/svg", "")
        assert "http://" not in cleaned and "https://" not in cleaned, f"External URL found in {p.name}"
        # Zero Safari-unsafe SVG foreignObject canvas hacks
        assert "foreignObject" not in text, f"foreignObject found in {p.name}"

    # Scan entire plugin directory for forbidden patterns (private IPs, personal home dirs, corporate domains)
    forbidden = [
        re.compile(r"/(?:home|Users)/[a-zA-Z0-9._-]+/"),
        re.compile(r"\b(?:10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b"),
        re.compile(r"\.(?:corp|internal)\b", re.IGNORECASE),
    ]
    for p in PLUGIN_DIR.rglob("*"):
        if not p.is_file() or "__pycache__" in p.parts or p.name == "test_service_and_server.py":
            continue
        text = p.read_text(encoding="utf-8")
        for rx in forbidden:
            assert not rx.search(text), f"Forbidden pattern {rx.pattern!r} matched in {p.relative_to(PLUGIN_DIR)}"
