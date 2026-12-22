"""Unit tests for read-only empty-topic worker fallback binding in collector.py."""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

PLUGIN_DIR = Path(__file__).resolve().parent.parent
if str(PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(PLUGIN_DIR))

import collector  # noqa: E402


def _make_collie_fixture(
    tmp_path: Path,
    *,
    workers: List[Dict[str, Any]],
    entries: List[Dict[str, Any]],
    kv: Optional[Dict[str, Any]] = None,
    done_task_files: Optional[Dict[str, str]] = None,
) -> Path:
    collie_dir = tmp_path / ".collie"
    collie_dir.mkdir(parents=True, exist_ok=True)
    db_path = collie_dir / "herd.db"

    conn = sqlite3.connect(str(db_path))
    try:
        conn.execute("CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)")
        conn.execute(
            "CREATE TABLE workers (name TEXT PRIMARY KEY, created_at INTEGER, label TEXT, origin_entry TEXT, data TEXT)"
        )
        conn.execute(
            "CREATE TABLE entries (id TEXT PRIMARY KEY, n INTEGER, at INTEGER, thread TEXT, topic TEXT, data TEXT)"
        )
        conn.execute(
            "CREATE TABLE triggers (id TEXT PRIMARY KEY, n INTEGER, at INTEGER, status TEXT, source TEXT, thread TEXT, data TEXT)"
        )
        conn.execute("CREATE TABLE timers (id TEXT PRIMARY KEY, data TEXT)")
        conn.execute(
            "CREATE TABLE approval_tokens (entry_id TEXT PRIMARY KEY, status TEXT, expires_at INTEGER)"
        )

        for k, v in (kv or {}).items():
            conn.execute(
                "INSERT INTO kv (k, v) VALUES (?, ?)",
                (k, json.dumps(v, ensure_ascii=False) if not isinstance(v, str) else v),
            )

        for w in workers:
            conn.execute(
                "INSERT INTO workers (name, created_at, label, origin_entry, data) VALUES (?, ?, ?, ?, ?)",
                (
                    w["name"],
                    int(w.get("created_at_ts", 1700000000)),
                    w.get("label", w["name"]),
                    w.get("origin_entry", ""),
                    json.dumps(w["data"], ensure_ascii=False),
                ),
            )

        for e in entries:
            conn.execute(
                "INSERT INTO entries (id, n, at, thread, topic, data) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    e["id"],
                    int(e["n"]),
                    int(e["at"]),
                    e.get("thread", "chat:main"),
                    e.get("topic", ""),
                    json.dumps(e["data"], ensure_ascii=False),
                ),
            )
        conn.commit()
    finally:
        conn.close()

    if done_task_files:
        done_dir = collie_dir / "router" / "memory" / "tasks" / "done"
        done_dir.mkdir(parents=True, exist_ok=True)
        for fname, content in done_task_files.items():
            (done_dir / fname).write_text(content, encoding="utf-8")

    return collie_dir


def _topic_by_name(snap: Dict[str, Any], name: str) -> Dict[str, Any]:
    for t in snap["topics"]:
        if t["topic"] == name:
            return t
    raise AssertionError(f"Topic {name!r} not found in {[t['topic'] for t in snap['topics']]}")


def test_empty_topic_working_worker_binds_from_collie_reply_and_forces_running(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-alpha-triage",
                "created_at_ts": int(now - 300),
                "label": "alpha-triage",
                "data": {
                    "name": "worker-alpha-triage",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                    "label": "alpha-triage",
                    "created_at": "2023-11-15T11:55:00+00:00",
                },
            }
        ],
        entries=[
            {
                "id": "e100",
                "n": 100,
                "at": int(now - 290),
                "topic": "alpha-service-triage",
                "data": {
                    "id": "e100",
                    "role": "collie",
                    "topic": "alpha-service-triage",
                    "text": "Dispatched read-only triage worker **`worker-alpha-triage`** (`demo-agent`) to investigate.",
                },
            }
        ],
        kv={"last_read_entry_id": "e100"},
        done_task_files={
            "alpha-triage.md": "# alpha-service-triage\n- Goal: investigate alpha service timeout\n",
        },
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    topic = _topic_by_name(snap, "alpha-service-triage")

    assert topic["state"] == "running"
    assert topic["bucket"] == "running"
    assert [w["name"] for w in topic["workers"]] == ["worker-alpha-triage"]
    assert snap["counts"]["running"] == 1
    assert snap["pulse"]["running_tasks_count"] == 1

    top_workers = {w["name"]: w for w in snap["workers"]}
    assert top_workers["worker-alpha-triage"]["topic"] == "alpha-service-triage"


def test_primary_topic_is_never_overridden_by_newer_message_mention(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-explicit-01",
                "created_at_ts": int(now - 200),
                "data": {
                    "name": "worker-explicit-01",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "primary-topic",
                    "label": "explicit",
                },
            }
        ],
        entries=[
            {
                "id": "e10",
                "n": 10,
                "at": int(now - 180),
                "topic": "primary-topic",
                "data": {
                    "id": "e10",
                    "role": "collie",
                    "topic": "primary-topic",
                    "text": "Dispatched `worker-explicit-01`.",
                },
            },
            {
                "id": "e20",
                "n": 20,
                "at": int(now - 60),
                "topic": "side-discussion-topic",
                "data": {
                    "id": "e20",
                    "role": "collie",
                    "topic": "side-discussion-topic",
                    "text": "Noted that `worker-explicit-01` is still running.",
                },
            },
        ],
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    orig = _topic_by_name(snap, "primary-topic")
    other = _topic_by_name(snap, "side-discussion-topic")

    assert orig["bucket"] == "running"
    assert [w["name"] for w in orig["workers"]] == ["worker-explicit-01"]
    assert other["bucket"] != "running"
    assert other["workers"] == []


def test_word_boundary_prevents_partial_name_match_and_newest_topic_wins(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-a",
                "created_at_ts": int(now - 400),
                "data": {
                    "name": "worker-a",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                },
            },
            {
                "name": "worker-b-align-interfaces",
                "created_at_ts": int(now - 400),
                "data": {
                    "name": "worker-b-align-interfaces",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                },
            },
        ],
        entries=[
            {
                "id": "e10",
                "n": 10,
                "at": int(now - 350),
                "topic": "alpha-topic",
                "data": {
                    "id": "e10",
                    "role": "collie",
                    "topic": "alpha-topic",
                    "text": "Dispatched `worker-b-align-interfaces` to coordinate.",
                },
            },
            {
                "id": "e20",
                "n": 20,
                "at": int(now - 200),
                "topic": "beta-topic",
                "data": {
                    "id": "e20",
                    "role": "collie",
                    "topic": "beta-topic",
                    "text": "Status check: `worker-b-align-interfaces` is currently `working`.",
                },
            },
            {
                "id": "e30",
                "n": 30,
                "at": int(now - 100),
                "topic": "false-match-topic",
                "data": {
                    "id": "e30",
                    "role": "collie",
                    "topic": "false-match-topic",
                    "text": "Mentioned only `worker-a-extra`, `my-worker-a`, and `worker-a_v2`.",
                },
            },
        ],
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    t_beta = _topic_by_name(snap, "beta-topic")
    t_alpha = _topic_by_name(snap, "alpha-topic")
    t_false = _topic_by_name(snap, "false-match-topic")

    assert t_beta["state"] == "running"
    assert t_beta["bucket"] == "running"
    assert [w["name"] for w in t_beta["workers"]] == ["worker-b-align-interfaces"]

    assert t_alpha["workers"] == []
    assert t_alpha["bucket"] != "running"

    assert t_false["workers"] == []
    assert t_false["bucket"] != "running"
    top_workers = {w["name"]: w for w in snap["workers"]}
    assert top_workers["worker-a"]["topic"] == ""


def test_event_role_dispatch_prompt_does_not_hijack_other_worker(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-gamma-design",
                "created_at_ts": int(now - 300),
                "data": {
                    "name": "worker-gamma-design",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                },
            }
        ],
        entries=[
            {
                "id": "e100",
                "n": 100,
                "at": int(now - 250),
                "topic": "gamma-design-topic",
                "data": {
                    "id": "e100",
                    "role": "collie",
                    "topic": "gamma-design-topic",
                    "text": "Started **`worker-gamma-design`** for architecture review.",
                },
            },
            {
                "id": "e110",
                "n": 110,
                "at": int(now - 50),
                "topic": "delta-tooling-topic",
                "data": {
                    "id": "e110",
                    "role": "event",
                    "topic": "delta-tooling-topic",
                    "text": "Dispatched worker-other: Fix binding bug for `worker-gamma-design`.",
                },
            },
        ],
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    gamma = _topic_by_name(snap, "gamma-design-topic")
    delta = _topic_by_name(snap, "delta-tooling-topic")

    assert gamma["bucket"] == "running"
    assert [w["name"] for w in gamma["workers"]] == ["worker-gamma-design"]
    assert delta["workers"] == []
    assert delta["bucket"] != "running"


def test_pending_approval_precedence_preserved_with_fallback_worker(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-diff-check",
                "created_at_ts": int(now - 500),
                "data": {
                    "name": "worker-diff-check",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                },
            }
        ],
        entries=[
            {
                "id": "e200",
                "n": 200,
                "at": int(now - 450),
                "topic": "release-diff-review",
                "data": {
                    "id": "e200",
                    "role": "collie",
                    "topic": "release-diff-review",
                    "text": "Dispatched `worker-diff-check` to compare outputs; please approve release:",
                    "options": [{"label": "Approve"}, {"label": "Rollback"}],
                },
            }
        ],
        kv={"pending_ids": ["e200"]},
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    topic = _topic_by_name(snap, "release-diff-review")

    assert topic["state"] == "requires_action"
    assert topic["bucket"] == "pending"
    assert [w["name"] for w in topic["workers"]] == ["worker-diff-check"]


def test_sql_fallback_beyond_320_recent_entries_binds_flying_worker(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    entries: List[Dict[str, Any]] = [
        {
            "id": "e1",
            "n": 1,
            "at": int(now - 4000),
            "topic": "long-running-topic",
            "data": {
                "id": "e1",
                "role": "collie",
                "topic": "long-running-topic",
                "text": "Dispatched long-running worker `worker-long-runner-01` for stress test.",
            },
        }
    ]
    # Push e1 past the 320-entry in-memory window
    for i in range(2, 355):
        entries.append(
            {
                "id": f"e{i}",
                "n": i,
                "at": int(now - 3500 + i),
                "topic": "noisy-heartbeat-topic",
                "data": {
                    "id": f"e{i}",
                    "role": "collie",
                    "topic": "noisy-heartbeat-topic",
                    "text": f"heartbeat message #{i}",
                },
            }
        )

    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-long-runner-01",
                "created_at_ts": int(now - 4010),
                "data": {
                    "name": "worker-long-runner-01",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "",
                },
            }
        ],
        entries=entries,
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    topic = _topic_by_name(snap, "long-running-topic")
    assert topic["state"] == "running"
    assert topic["bucket"] == "running"
    assert [w["name"] for w in topic["workers"]] == ["worker-long-runner-01"]


def test_finished_empty_topic_worker_does_not_force_done_topic_to_running(tmp_path: Path) -> None:
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "worker-finished-01",
                "created_at_ts": int(now - 1000),
                "data": {
                    "name": "worker-finished-01",
                    "kind": "demo-agent",
                    "status": "gone",
                    "ended": True,
                    "topic": "",
                },
            }
        ],
        entries=[
            {
                "id": "e50",
                "n": 50,
                "at": int(now - 900),
                "topic": "completed-topic",
                "data": {
                    "id": "e50",
                    "role": "collie",
                    "topic": "completed-topic",
                    "text": "`worker-finished-01` completed all tasks.",
                },
            }
        ],
    )

    snap = collector.collect_snapshot(collie_dir, now_ts=now)
    topic = _topic_by_name(snap, "completed-topic")
    assert topic["state"] == "done"
    assert topic["bucket"] == "done_unarchived"
    assert topic["workers"] == []
    assert [w["name"] for w in topic["notebook"]["recent_workers"]] == ["worker-finished-01"]
