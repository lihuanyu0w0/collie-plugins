"""Unit tests for collie-wrapped read-only aggregator, privacy sanitizer, and exporter."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import sys

PLUGIN_DIR = Path(__file__).resolve().parents[1]
if str(PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(PLUGIN_DIR))

import aggregator  # noqa: E402
import exporter  # noqa: E402


def _init_full_schema(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path))
    conn.executescript(
        """
        CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
        CREATE TABLE triggers (
            id TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL,
            status TEXT NOT NULL, source TEXT NOT NULL, thread TEXT NOT NULL, data TEXT NOT NULL
        );
        CREATE TABLE threads (id TEXT PRIMARY KEY, last_at INTEGER NOT NULL, data TEXT NOT NULL);
        CREATE TABLE workers (
            name TEXT PRIMARY KEY, created_at INTEGER NOT NULL,
            label TEXT NOT NULL DEFAULT '', origin_entry TEXT NOT NULL DEFAULT '', data TEXT NOT NULL
        );
        CREATE TABLE entries (
            id TEXT PRIMARY KEY, n INTEGER NOT NULL, at INTEGER NOT NULL, thread TEXT NOT NULL,
            data TEXT NOT NULL, source_label TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '',
            source_handoff INTEGER NOT NULL DEFAULT 0, topic TEXT
        );
        CREATE TABLE timers (id TEXT PRIMARY KEY, data TEXT NOT NULL);
        CREATE TABLE peers (
            id TEXT PRIMARY KEY, hub_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
            note TEXT NOT NULL DEFAULT '', avatar TEXT NOT NULL DEFAULT '',
            addrs TEXT NOT NULL DEFAULT '[]', mode TEXT NOT NULL DEFAULT 'advise',
            status TEXT NOT NULL DEFAULT 'active', link_mode TEXT NOT NULL DEFAULT 'direct',
            auto_approve_send INTEGER NOT NULL DEFAULT 0, inbound_hash TEXT NOT NULL DEFAULT '',
            protocol_ver INTEGER NOT NULL DEFAULT 2, last_ok_at INTEGER NOT NULL DEFAULT 0,
            last_active_at INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
        );
        CREATE TABLE peer_messages (
            msg_id TEXT PRIMARY KEY, peer_id TEXT NOT NULL, topic_id TEXT NOT NULL,
            thread TEXT NOT NULL, direction TEXT NOT NULL, kind TEXT NOT NULL,
            subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL DEFAULT '',
            in_reply_to TEXT NOT NULL DEFAULT '', trigger_id TEXT NOT NULL DEFAULT '',
            entry_id TEXT NOT NULL DEFAULT '', status TEXT NOT NULL,
            hop INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
        );
        """
    )
    return conn


def _insert_entry(
    conn: sqlite3.Connection,
    eid: str,
    n: int,
    dt: datetime,
    role: str,
    *,
    topic: str = "",
    channel: str = "",
    pick_state: str = "",
    files: list[str] | None = None,
    claps: int = 0,
    re_entry: str = "",
) -> None:
    payload: dict = {
        "id": eid,
        "role": role,
        "thread": "chat:main",
        "text": "sample message",
        "at": dt.isoformat(),
    }
    if topic:
        payload["topic"] = topic
    if channel:
        payload["channel"] = channel
    if pick_state:
        payload["pick"] = {"state": pick_state, "text": "Yes", "at": dt.isoformat()}
    if files:
        payload["files"] = files
    if claps > 0:
        payload["reactions"] = [{"kind": "clap", "by": "you", "count": claps, "at": dt.isoformat()}]
    if re_entry:
        payload["re"] = {"entry": re_entry, "who": "you", "text": "quote"}
    conn.execute(
        "INSERT INTO entries(id, n, at, thread, data, topic) VALUES(?, ?, ?, ?, ?, ?)",
        (eid, n, int(dt.timestamp()), "chat:main", json.dumps(payload), topic),
    )


def _insert_worker(
    conn: sqlite3.Connection,
    name: str,
    created: datetime,
    *,
    ended: datetime | None = None,
    label: str = "",
    kind: str = "claude",
    model: str = "sonnet-4",
    topic: str = "",
    origin_entry: str = "",
    machine: str = "",
) -> None:
    payload: dict = {
        "name": name,
        "label": label,
        "kind": kind,
        "model": model,
        "run": [model, "high"],
        "status": "done",
        "ended": True,
        "created_at": created.isoformat(),
        "topic": topic,
        "origin_entry": origin_entry,
        "machine": machine,
    }
    if ended is not None:
        payload["ended_at"] = ended.isoformat()
        payload["report_at"] = ended.isoformat()
    conn.execute(
        "INSERT INTO workers(name, created_at, label, origin_entry, data) VALUES(?, ?, ?, ?, ?)",
        (name, int(created.timestamp()), label, origin_entry, json.dumps(payload)),
    )


def _build_rich_fixture(root: Path) -> datetime:
    tz = timezone(timedelta(hours=8))
    now = datetime(2026, 12, 24, 21, 0, tzinfo=tz)
    conn = _init_full_schema(root / "herd.db")

    conn.execute("INSERT INTO kv(k, v) VALUES('settings', ?)", (json.dumps({"assistant_name": "SecretPup"}),))

    # 2025 historical entries
    d_2025 = datetime(2025, 11, 10, 14, 20, tzinfo=tz)
    _insert_entry(conn, "e-old-1", 1, d_2025, "user", topic="Legacy Migration")
    _insert_entry(conn, "e-old-2", 2, d_2025 + timedelta(minutes=2), "collie", topic="Legacy Migration")

    # 2026 entries: 6-day consecutive streak (Aug 10..15) + early morning + late night
    seq = 10
    for offset in range(6):
        day = datetime(2026, 8, 10 + offset, 22, 30, tzinfo=tz)
        _insert_entry(conn, f"e-{seq}", seq, day, "user", topic="Project Aurora")
        seq += 1
        _insert_entry(
            conn,
            f"e-{seq}",
            seq,
            day + timedelta(minutes=3),
            "collie",
            topic="Project Aurora",
            pick_state="picked" if offset % 2 == 0 else "",
            files=["/tmp/report.md"] if offset == 0 else None,
            claps=2 if offset == 1 else 0,
        )
        seq += 1

    # Busiest day (2026-10-05) with extra late-night 02:47 and early-morning 06:15
    early = datetime(2026, 10, 5, 6, 15, tzinfo=tz)
    _insert_entry(conn, f"e-{seq}", seq, early, "user", topic="Secret Launchpad", channel="slack")
    seq += 1
    _insert_entry(conn, f"e-{seq}", seq, early + timedelta(minutes=1), "collie", re_entry=f"e-{seq - 1}")
    seq += 1

    late = datetime(2026, 10, 5, 2, 47, tzinfo=tz)
    _insert_entry(conn, f"e-{seq}", seq, late, "user", topic="Secret Launchpad")
    seq += 1
    _insert_entry(conn, f"e-{seq}", seq, late + timedelta(minutes=2), "collie", topic="Secret Launchpad")
    seq += 1

    # Earlier night 23:40 should NOT beat 02:47
    _insert_entry(conn, f"e-{seq}", seq, datetime(2026, 10, 5, 23, 40, tzinfo=tz), "user", topic="Project Aurora")
    seq += 1
    # Later morning 08:30 should NOT beat 06:15
    _insert_entry(conn, f"e-{seq}", seq, datetime(2026, 10, 5, 8, 30, tzinfo=tz), "user", topic="Project Aurora")
    seq += 1
    # Timeline chrome event must NOT be counted as chat message
    _insert_entry(conn, f"e-{seq}", seq, datetime(2026, 10, 5, 10, 0, tzinfo=tz), "event", topic="Project Aurora")

    # 4 overlapping workers on 2026-10-05 (peak concurrency = 4) + 1 longest 45m mission
    base_w = datetime(2026, 10, 5, 14, 0, tzinfo=tz)
    _insert_worker(
        conn,
        "w-alpha",
        base_w,
        ended=base_w + timedelta(minutes=45),
        label="Confidential Kernel Refactor",
        kind="claude",
        model="claude-sonnet-4",
        topic="Project Aurora",
        machine="workstation-north",
    )
    _insert_worker(
        conn,
        "w-beta",
        base_w + timedelta(minutes=5),
        ended=base_w + timedelta(minutes=25),
        label="Build Release Pipeline",
        kind="codex",
        model="gpt-5-codex",
        topic="Secret Launchpad",
        machine="workstation-south",
    )
    _insert_worker(
        conn,
        "w-gamma",
        base_w + timedelta(minutes=10),
        ended=base_w + timedelta(minutes=20),
        label="Audit Benchmarks",
        kind="gemini",
        model="gemini-2.5-pro",
        origin_entry="e-10",  # resolves to Project Aurora via origin_entry
    )
    _insert_worker(
        conn,
        "w-delta",
        base_w + timedelta(minutes=12),
        ended=base_w + timedelta(minutes=18),
        label="Verify Docs",
        kind="claude",
        model="claude-sonnet-4",
        topic="Docs Polish",
    )

    # Builtin & custom timers + triggers in 2026
    t_fire = datetime(2026, 10, 5, 9, 0, tzinfo=tz)
    conn.execute(
        "INSERT INTO timers(id, data) VALUES(?, ?)",
        (
            "builtin:morning_brief",
            json.dumps(
                {
                    "id": "builtin:morning_brief",
                    "builtin": True,
                    "kind": "morning_brief",
                    "spec": "daily 09:00",
                    "enabled": True,
                    "fire_count": 12,
                    "runs": [{"trigger_id": "tr-1", "fired_at": t_fire.isoformat(), "status": "replied"}],
                }
            ),
        ),
    )
    conn.execute(
        "INSERT INTO timers(id, data) VALUES(?, ?)",
        (
            "tm-custom-1",
            json.dumps(
                {
                    "id": "tm-custom-1",
                    "builtin": False,
                    "spec": "every 4h",
                    "topic": "Private Billing Watch",
                    "text": "Check private billing queue",
                    "enabled": True,
                    "fire_count": 5,
                    "runs": [{"trigger_id": "tr-2", "fired_at": (t_fire + timedelta(hours=4)).isoformat(), "status": "silent"}],
                }
            ),
        ),
    )
    for i in range(1, 5):
        ts = int((t_fire + timedelta(days=i)).timestamp())
        conn.execute(
            "INSERT INTO triggers(id, n, at, status, source, thread, data) VALUES(?, ?, ?, ?, ?, ?, ?)",
            (f"tr-{i}", i, ts, "delivered", "timer", "chat:main", json.dumps({"id": f"tr-{i}", "ref": "routine:morning_brief"})),
        )

    # Peers & peer messages
    conn.execute(
        "INSERT INTO peers(id, hub_id, name, status, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?)",
        ("peer-1", "hub-1", "Alice Studio Hub", "active", int(t_fire.timestamp()), int(t_fire.timestamp())),
    )
    conn.execute(
        "INSERT INTO peers(id, hub_id, name, status, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?)",
        ("peer-2", "hub-2", "Bob Lab Hub", "active", int(t_fire.timestamp()), int(t_fire.timestamp())),
    )
    for idx, (pid, direction) in enumerate([("peer-1", "out"), ("peer-1", "in"), ("peer-2", "out")], start=1):
        conn.execute(
            "INSERT INTO peer_messages(msg_id, peer_id, topic_id, thread, direction, kind, status, created_at) "
            "VALUES(?, ?, ?, ?, ?, ?, ?, ?)",
            (f"pm-{idx}", pid, "sync", "chat:main", direction, "ask", "delivered", int(t_fire.timestamp()) + idx * 60),
        )

    conn.commit()
    conn.close()

    # Optional router/memory files
    done_dir = root / "router" / "memory" / "tasks" / "done"
    notes_dir = root / "router" / "memory" / "notes"
    done_dir.mkdir(parents=True, exist_ok=True)
    notes_dir.mkdir(parents=True, exist_ok=True)
    for fn in ("ship-v1.md", "fix-parser.md"):
        p = done_dir / fn
        p.write_text("# Done task\n", encoding="utf-8")
        os.utime(p, (t_fire.timestamp(), t_fire.timestamp()))
    (done_dir / ".keep").write_text("", encoding="utf-8")
    (notes_dir / "index.md").write_text("# Index\n", encoding="utf-8")
    n1 = notes_dir / "architecture.md"
    n1.write_text("# Notes\n", encoding="utf-8")
    os.utime(n1, (t_fire.timestamp(), t_fire.timestamp()))

    # Optional real local token cache
    cache_dir = root / "cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    (cache_dir / "token-usage.json").write_text(
        json.dumps(
            {
                "version": 1,
                "files": {
                    "claude:abc": {"size": 100, "mod": 1, "days": {"2026-10-05": 125000, "2025-11-10": 40000}},
                    "codex:def": {"size": 200, "mod": 2, "days": {"2026-08-12": 75000}},
                },
            }
        ),
        encoding="utf-8",
    )
    return now


def test_missing_and_empty_database(tmp_path: Path) -> None:
    # No herd.db at all
    rep_missing = aggregator.collect_wrapped(tmp_path, year="2026")
    assert rep_missing["db_exists"] is False
    assert rep_missing["has_data"] is False
    assert rep_missing["peers"] is None
    assert rep_missing["timers"] is None
    assert rep_missing["tokens"] is None
    assert rep_missing["memory"] is None

    # Empty herd.db with schema only
    conn = _init_full_schema(tmp_path / "herd.db")
    conn.close()
    rep_empty = aggregator.collect_wrapped(tmp_path, year="2026")
    assert rep_empty["db_exists"] is True
    assert rep_empty["has_data"] is False
    assert rep_empty["overview"]["total_messages"] == 0
    assert rep_empty["peers"] is None
    assert rep_empty["tokens"] is None


def test_sparse_new_user_3_days(tmp_path: Path) -> None:
    tz = timezone(timedelta(hours=8))
    now = datetime(2026, 12, 24, 18, 0, tzinfo=tz)
    conn = _init_full_schema(tmp_path / "herd.db")
    for i in range(3):
        dt = datetime(2026, 12, 22 + i, 15, 0, tzinfo=tz)
        _insert_entry(conn, f"u-{i}", i * 2 + 1, dt, "user", topic="First Steps")
        _insert_entry(conn, f"c-{i}", i * 2 + 2, dt + timedelta(minutes=1), "collie", topic="First Steps")
    conn.commit()
    conn.close()

    rep = aggregator.collect_wrapped(tmp_path, year="2026", now=now)
    assert rep["has_data"] is True
    assert rep["overview"]["is_new_user"] is True
    assert rep["overview"]["span_days"] == 3
    assert rep["overview"]["active_days"] == 3
    assert rep["overview"]["first_date"] == "2026-12-22"
    assert rep["overview"]["last_date"] == "2026-12-24"
    assert rep["persona"]["id"] == "first_trail"
    # Optional dimensions strictly omitted when absent
    assert rep["peers"] is None
    assert rep["timers"] is None
    assert rep["tokens"] is None
    assert rep["memory"] is None


def test_rich_full_year_aggregation_and_year_switch(tmp_path: Path) -> None:
    now = _build_rich_fixture(tmp_path)
    rep = aggregator.collect_wrapped(tmp_path, year="2026", now=now)

    assert rep["has_data"] is True
    assert rep["year"] == "2026"
    assert rep["available_years"] == ["2026", "2025"]
    assert rep["assistant_name"] == "SecretPup"

    ov = rep["overview"]
    # 12 streak msgs + 6 busiest-day msgs (1 event row excluded) = 18
    assert ov["total_messages"] == 18
    assert ov["user_messages"] == 10
    assert ov["collie_messages"] == 8
    assert ov["longest_streak"]["days"] == 6
    assert ov["busiest_day"]["date"] == "2026-10-05"
    assert ov["decisions_resolved"] == 3
    assert ov["files_delivered"] == 1
    assert ov["claps_total"] == 2

    # Rhythm moments
    assert sum(rep["rhythm"]["hourly"]) == 18
    assert sum(sum(row) for row in rep["rhythm"]["heatmap"]) == 18
    assert rep["rhythm"]["latest_night"]["time"] == "02:49"
    assert rep["rhythm"]["earliest_morning"]["time"] == "06:15"

    # Topics (origin_entry resolved for w-gamma -> Project Aurora gets 2 workers)
    assert rep["topics"]["total"] == 3
    top0 = rep["topics"]["top"][0]
    assert top0["name"] == "Project Aurora"
    assert top0["workers"] == 2

    # Workers
    wk = rep["workers"]
    assert wk["total"] == 4
    assert wk["max_concurrent"] == 4
    assert wk["longest"]["duration_sec"] == 2700
    assert wk["longest"]["label"] == "Confidential Kernel Refactor"
    assert wk["engines"][0]["name"] == "claude"
    assert wk["engines"][0]["count"] == 2

    # Timers, Peers, Memory, Tokens
    assert rep["timers"]["fires_total"] >= 4
    assert rep["peers"]["paired_count"] == 2
    assert rep["peers"]["messages_total"] == 3
    assert rep["peers"]["messages_out"] == 2
    assert rep["peers"]["messages_in"] == 1
    assert rep["memory"]["completed_tasks"] == 2
    assert rep["memory"]["notes"] == 1
    assert rep["tokens"]["total_tokens"] == 200000

    # All-time includes 2025 tokens & messages too
    rep_all = aggregator.collect_wrapped(tmp_path, year="all", now=now)
    assert rep_all["overview"]["total_messages"] == 20
    assert rep_all["tokens"]["total_tokens"] == 240000


def test_privacy_mode_zero_leakage(tmp_path: Path) -> None:
    now = _build_rich_fixture(tmp_path)
    rep_priv = aggregator.collect_wrapped(tmp_path, year="2026", privacy=True, now=now)
    dumped = json.dumps(rep_priv, ensure_ascii=False)

    sensitive_strings = [
        "Project Aurora",
        "Secret Launchpad",
        "Docs Polish",
        "Confidential Kernel Refactor",
        "Build Release Pipeline",
        "w-alpha",
        "w-beta",
        "Alice Studio Hub",
        "Bob Lab Hub",
        "Private Billing Watch",
        "Check private billing queue",
        "workstation-north",
        "workstation-south",
        "SecretPup",
    ]
    for s in sensitive_strings:
        assert s not in dumped, f"Privacy Mode leaked sensitive string: {s!r}"

    # Real numeric stats must remain untouched
    assert rep_priv["privacy_mode"] is True
    assert rep_priv["overview"]["total_messages"] == 18
    assert rep_priv["workers"]["max_concurrent"] == 4
    assert rep_priv["topics"]["top"][0]["name"] == "秘密牧场 #1"
    assert rep_priv["topics"]["top"][0]["name_en"] == "Secret Pasture #1"
    assert rep_priv["workers"]["longest"]["label"] == "秘密硬仗 #1"
    assert rep_priv["peers"]["top_peers"][0]["name"] == "隔壁狗友 #1"

    # Standalone HTML export in privacy mode also leaks zero sensitive strings
    html = exporter.build_standalone_html({"2026": rep_priv}, default_year="2026", privacy_locked=True)
    for s in sensitive_strings:
        assert s not in html, f"Privacy HTML export leaked sensitive string: {s!r}"
    assert "window.__COLLIE_WRAPPED_BOOT__" in html


def test_legacy_minimal_schema_compatibility(tmp_path: Path) -> None:
    """Older DB missing topic column, workers, timers, peers, and kv still parses cleanly."""
    db_path = tmp_path / "herd.db"
    conn = sqlite3.connect(str(db_path))
    conn.execute("CREATE TABLE entries (id TEXT PRIMARY KEY, n INTEGER, at INTEGER, thread TEXT, data TEXT)")
    dt = datetime(2026, 6, 15, 11, 0, tzinfo=timezone.utc)
    conn.execute(
        "INSERT INTO entries VALUES(?, ?, ?, ?, ?)",
        ("e1", 1, int(dt.timestamp()), "chat:main", json.dumps({"role": "user", "topic": "Legacy Topic"})),
    )
    conn.commit()
    conn.close()

    rep = aggregator.collect_wrapped(tmp_path, year="2026")
    assert rep["has_data"] is True
    assert rep["overview"]["user_messages"] == 1
    assert rep["topics"]["top"][0]["name"] == "Legacy Topic"
    assert rep["workers"]["total"] == 0
    assert rep["timers"] is None
    assert rep["peers"] is None


def test_strict_sqlite_readonly_never_mutates_herd_db(tmp_path: Path) -> None:
    _build_rich_fixture(tmp_path)
    db_path = tmp_path / "herd.db"
    before_bytes = db_path.read_bytes()
    before_sha = hashlib.sha256(before_bytes).hexdigest()
    before_stat = db_path.stat()

    # Make both DB file and directory strictly read-only
    os.chmod(db_path, 0o400)
    os.chmod(tmp_path, 0o500)
    try:
        rep = aggregator.collect_wrapped(tmp_path, year="2026")
        assert rep["has_data"] is True
        assert rep["overview"]["total_messages"] == 18
    finally:
        os.chmod(tmp_path, 0o700)
        os.chmod(db_path, 0o600)

    after_bytes = db_path.read_bytes()
    after_sha = hashlib.sha256(after_bytes).hexdigest()
    after_stat = db_path.stat()
    assert after_sha == before_sha
    assert after_stat.st_mtime_ns == before_stat.st_mtime_ns
    assert not (tmp_path / "herd.db-wal").exists()
    assert not (tmp_path / "herd.db-shm").exists()


def test_terminal_summary_bilingual(tmp_path: Path) -> None:
    now = _build_rich_fixture(tmp_path)
    rep = aggregator.collect_wrapped(tmp_path, year="2026", now=now)
    zh = exporter.format_terminal_summary(rep, lang="zh")
    en = exporter.format_terminal_summary(rep, lang="en")
    assert "Collie Wrapped · 2026" in zh
    assert "Project Aurora" in zh
    assert "Workers dispatched" in en
    assert "Project Aurora" in en
