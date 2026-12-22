"""Unit tests for CPU optimization fast-paths, binding cache, and SnapshotCache change detection."""

from __future__ import annotations

import json
import os
import sqlite3
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

PLUGIN_DIR = Path(__file__).resolve().parent.parent
if str(PLUGIN_DIR) not in sys.path:
    sys.path.insert(0, str(PLUGIN_DIR))

import collector  # noqa: E402
import server  # noqa: E402


def _make_collie_fixture(
    tmp_path: Path,
    *,
    workers: List[Dict[str, Any]],
    entries: List[Dict[str, Any]],
    kv: Optional[Dict[str, Any]] = None,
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
    return collie_dir


class _CountingConn:
    """Wrapper around sqlite3.Connection that counts execute() calls."""

    def __init__(self, real_conn: sqlite3.Connection) -> None:
        self._conn = real_conn
        self.execute_calls = 0

    def execute(self, sql: str, params: Any = ()) -> sqlite3.Cursor:
        self.execute_calls += 1
        return self._conn.execute(sql, params)


def test_bind_fast_path_zero_sql_and_zero_regex_when_no_active_empty_worker(tmp_path: Path) -> None:
    collector.clear_collector_caches()
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[],
        entries=[
            {
                "id": "e1",
                "n": 1,
                "at": int(now - 500),
                "topic": "老任务话题",
                "data": {"id": "e1", "role": "collie", "topic": "老任务话题", "text": "派出 `hub-old-gone`"},
            }
        ],
    )
    db_path = collie_dir / "herd.db"
    real_conn = collector.open_herd_db_readonly(db_path)
    assert real_conn is not None
    try:
        counting_conn = _CountingConn(real_conn)
        # Case 1: active worker HAS a topic, only finished worker has empty topic (not in recent_topic_messages)
        raw_workers = [
            {"name": "hub-active-topicked", "state": "flying", "topic": "已有话题", "_created_ts": now - 10},
            {"name": "hub-old-gone", "state": "home", "topic": "", "_created_ts": now - 100},
        ]
        stats: Dict[str, Any] = {}
        worker_to_topic: Dict[str, str] = {"hub-active-topicked": "已有话题"}
        collector._bind_untopicked_workers_from_messages(
            raw_workers,
            worker_to_topic,
            [],
            cutoff_ts=now - 86400,
            conn=counting_conn,  # type: ignore[arg-type]
            entry_cols={"id", "n", "at", "topic", "data"},
            db_path=db_path,
            cache_stats=stats,
        )
        assert counting_conn.execute_calls == 0
        assert stats["sql_queries"] == 0
        assert stats["regex_scans"] == 0
        assert stats["active_empty_count"] == 0
        assert stats["cache_hit"] is False

        # Second call hits cache with zero SQL and zero scans
        stats2: Dict[str, Any] = {}
        raw_workers2 = [
            {"name": "hub-active-topicked", "state": "flying", "topic": "已有话题", "_created_ts": now - 10},
            {"name": "hub-old-gone", "state": "home", "topic": "", "_created_ts": now - 100},
        ]
        collector._bind_untopicked_workers_from_messages(
            raw_workers2,
            dict(worker_to_topic),
            [],
            cutoff_ts=now - 86400,
            conn=counting_conn,  # type: ignore[arg-type]
            entry_cols={"id", "n", "at", "topic", "data"},
            db_path=db_path,
            cache_stats=stats2,
        )
        assert counting_conn.execute_calls == 0
        assert stats2["cache_hit"] is True
    finally:
        real_conn.close()


def test_bind_cache_hit_and_invalidation_for_active_empty_topic_worker(tmp_path: Path) -> None:
    collector.clear_collector_caches()
    now = 1_700_050_000.0
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[],
        entries=[
            {
                "id": "e1",
                "n": 1,
                "at": int(now - 2000),
                "topic": "缓存绑定目标话题",
                "data": {
                    "id": "e1",
                    "role": "collie",
                    "topic": "缓存绑定目标话题",
                    "text": "已派出 `hub-empty-active-01` 处理排查。",
                },
            }
        ],
    )
    db_path = collie_dir / "herd.db"
    real_conn = collector.open_herd_db_readonly(db_path)
    assert real_conn is not None
    try:
        counting_conn = _CountingConn(real_conn)
        w1 = [{"name": "hub-empty-active-01", "state": "flying", "topic": "", "_created_ts": now - 2010}]
        w2t1: Dict[str, str] = {}
        stats1: Dict[str, Any] = {}
        res1 = collector._bind_untopicked_workers_from_messages(
            w1,
            w2t1,
            [],  # force Pass B SQL lookup
            cutoff_ts=now - 86400,
            conn=counting_conn,  # type: ignore[arg-type]
            entry_cols={"id", "n", "at", "topic", "data"},
            db_path=db_path,
            cache_ttl_sec=5.0,
            cache_stats=stats1,
        )
        assert res1 == {"hub-empty-active-01": "缓存绑定目标话题"}
        assert w1[0]["topic"] == "缓存绑定目标话题"
        assert counting_conn.execute_calls == 1
        assert stats1["cache_hit"] is False

        # Second call with unchanged herd.db / herd.db-wal hits cache -> 0 additional SQL queries
        w2 = [{"name": "hub-empty-active-01", "state": "flying", "topic": "", "_created_ts": now - 2010}]
        w2t2: Dict[str, str] = {}
        stats2: Dict[str, Any] = {}
        res2 = collector._bind_untopicked_workers_from_messages(
            w2,
            w2t2,
            [],
            cutoff_ts=now - 86400,
            conn=counting_conn,  # type: ignore[arg-type]
            entry_cols={"id", "n", "at", "topic", "data"},
            db_path=db_path,
            cache_ttl_sec=5.0,
            cache_stats=stats2,
        )
        assert res2 == {"hub-empty-active-01": "缓存绑定目标话题"}
        assert w2[0]["topic"] == "缓存绑定目标话题"
        assert counting_conn.execute_calls == 1
        assert stats2["cache_hit"] is True
        assert stats2["sql_queries"] == 0

        # Simulate a newer mention written to herd.db -> DB mtime/size changes -> cache invalidates immediately
        wr = sqlite3.connect(str(db_path))
        try:
            wr.execute(
                "INSERT INTO entries (id, n, at, thread, topic, data) VALUES (?, ?, ?, ?, ?, ?)",
                (
                    "e2",
                    2,
                    int(now - 50),
                    "chat:main",
                    "新迁入话题",
                    json.dumps(
                        {
                            "id": "e2",
                            "role": "collie",
                            "topic": "新迁入话题",
                            "text": "最新核查：`hub-empty-active-01` 已转入新话题。",
                        },
                        ensure_ascii=False,
                    ),
                ),
            )
            wr.commit()
        finally:
            wr.close()
        # Bump mtime explicitly in case filesystem timestamp granularity is coarse
        st = os.stat(db_path)
        os.utime(db_path, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000))

        w3 = [{"name": "hub-empty-active-01", "state": "flying", "topic": "", "_created_ts": now - 2010}]
        w2t3: Dict[str, str] = {}
        stats3: Dict[str, Any] = {}
        res3 = collector._bind_untopicked_workers_from_messages(
            w3,
            w2t3,
            [],
            cutoff_ts=now - 86400,
            conn=counting_conn,  # type: ignore[arg-type]
            entry_cols={"id", "n", "at", "topic", "data"},
            db_path=db_path,
            cache_ttl_sec=5.0,
            cache_stats=stats3,
        )
        assert res3 == {"hub-empty-active-01": "新迁入话题"}
        assert w3[0]["topic"] == "新迁入话题"
        assert counting_conn.execute_calls == 2
        assert stats3["cache_hit"] is False
    finally:
        real_conn.close()


def test_snapshot_cache_serves_cached_when_sources_unchanged_and_refreshes_on_change(tmp_path: Path) -> None:
    collector.clear_collector_caches()
    now = time.time()
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[
            {
                "name": "demo-worker-live-1",
                "created_at_ts": int(now - 120),
                "data": {
                    "name": "demo-worker-live-1",
                    "kind": "demo-agent",
                    "status": "working",
                    "topic": "cache-test-topic",
                    "session": "sess_001",
                },
            }
        ],
        entries=[
            {
                "id": "e10",
                "n": 10,
                "at": int(now - 100),
                "topic": "cache-test-topic",
                "data": {"id": "e10", "role": "collie", "topic": "cache-test-topic", "text": "hello"},
            }
        ],
    )
    tr_file = collie_dir / "transcripts" / "demo-agent" / "sess_001.jsonl"
    tr_file.parent.mkdir(parents=True, exist_ok=True)
    tr_file.write_text('{"ev": 1}\n', encoding="utf-8")

    data_dir = tmp_path / "task-radar-data"
    reg = server.TopicColorRegistry(data_dir=data_dir)
    cache = server.SnapshotCache(
        collie_dir,
        ttl_sec=0.05,
        unchanged_ttl_sec=5.0,
        color_registry=reg,
    )

    snap1, fp1, json1, bytes1 = cache.get_serialized(force=False)
    assert cache.refresh_count == 1
    assert json1.encode("utf-8") == bytes1
    assert any(t["topic"] == "cache-test-topic" for t in snap1["topics"])

    # Wait past short ttl_sec (0.05s) while staying well inside unchanged_ttl_sec (5.0s)
    time.sleep(0.08)
    snap2, fp2, json2, bytes2 = cache.get_serialized(force=False)
    assert cache.refresh_count == 1
    assert cache.cache_hit_count >= 1
    assert fp2 == fp1
    assert bytes2 is bytes1
    assert json2 is json1
    assert snap2 is snap1

    # Touching active worker transcript file triggers immediate refresh after ttl_sec
    tr_file.write_text('{"ev": 1}\n{"ev": 2}\n', encoding="utf-8")
    st_tr = os.stat(tr_file)
    os.utime(tr_file, ns=(st_tr.st_atime_ns, st_tr.st_mtime_ns + 2_000_000))
    time.sleep(0.06)
    snap3, _fp3, _json3, _bytes3 = cache.get_serialized(force=False)
    assert cache.refresh_count == 2
    assert snap3 is not snap1


def test_redact_text_preserves_all_secret_redactions() -> None:
    cases = [
        ("https://alice:s3cr3tpass@example.com/api", "https://[REDACTED]@example.com/api"),
        ("GET https://x.test/cb?jwt=abcdef123456&ok=1", "GET https://x.test/cb?jwt=[REDACTED]&ok=1"),
        ("Header Bearer abcdef1234567890 done", "Header Bearer [REDACTED] done"),
        ("OpenAI sk-1234567890abcdef and ghp_1234567890abcdef1234", "OpenAI [REDACTED] and [REDACTED]"),
        ("JWT eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTYifQ.sig12345678", "JWT [REDACTED_JWT]"),
        ("config api_key=my_super_secret_value_123", "config api_key=[REDACTED]"),
        ("B=2 p=0.50 SNR>=44.2 dB", "B=2 p=0.50 SNR>=44.2 dB"),
    ]
    for raw, expected in cases:
        assert collector.redact_text(raw, max_len=200) == expected
    # Also verify exact parity against unconditional _SECRET_PATTERNS loop
    for raw, _ in cases:
        t = " ".join(raw.split())
        for pat, repl in collector._SECRET_PATTERNS:
            t = pat.sub(repl, t)
        assert collector.redact_text(raw, max_len=200) == t.lstrip("*#>-` ").strip()


def test_redact_text_blocks_whitespace_padding_pre_truncation_bypass_pocs() -> None:
    poc_url = "a" + " " * 525 + "https://admin:MyRealSecretPass@example.com/api"
    redacted_url = collector.redact_text(poc_url, max_len=160)
    assert "MyRe" not in redacted_url
    assert "MyRealSecretPass" not in redacted_url
    assert redacted_url == "a https://[REDACTED]@example.com/api"

    poc_jwt = (
        "a"
        + " " * 515
        + "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyX3NlY3JldF8xMjM0NTYifQ.signature123456"
    )
    redacted_jwt = collector.redact_text(poc_jwt, max_len=160)
    assert "eyJhbGci" not in redacted_jwt
    assert "eyJzdWI" not in redacted_jwt
    assert redacted_jwt == "a [REDACTED_JWT]"


def test_card_scan_cache_enforces_cutoff_on_incremental_refetch_and_invalidates_on_db_replace(
    tmp_path: Path,
) -> None:
    collector.clear_collector_caches()
    base_now = 1_700_050_000.0
    old_card_at = int(base_now - 29 * 86400)
    pinned_card_at = int(base_now - 29 * 86400)

    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[],
        entries=[
            {
                "id": "e1",
                "n": 1,
                "at": old_card_at,
                "topic": "AgingOptionTopic",
                "data": {
                    "id": "e1",
                    "role": "collie",
                    "topic": "AgingOptionTopic",
                    "text": "Old option card",
                    "options": [{"label": "Yes"}],
                },
            },
            {
                "id": "e2",
                "n": 2,
                "at": pinned_card_at,
                "topic": "LivePendingIdTopic",
                "data": {
                    "id": "e2",
                    "role": "collie",
                    "topic": "LivePendingIdTopic",
                    "text": "Still in kv.pending_ids",
                    "options": [{"label": "Approve"}],
                },
            },
        ],
        kv={"pending_ids": ["e2"]},
    )

    # First scan warms _CARD_SCAN_CACHE: both cards are within 30 days
    snap1 = collector.collect_snapshot(collie_dir, now_ts=base_now)
    pending_eids_1 = {
        c["entry_id"] for t in snap1["topics"] for c in (t.get("pending_cards") or [])
    }
    assert pending_eids_1 == {"e1", "e2"}

    # Advance time by 2 days so e1/e2 are now 31 days old (> 30d card_cutoff) and append a newer non-card entry
    # so the incremental path runs with prev_open_eids containing e1 and e2.
    later_now = base_now + 2 * 86400
    db_path = collie_dir / "herd.db"
    wr = sqlite3.connect(str(db_path))
    try:
        wr.execute(
            "INSERT INTO entries (id, n, at, thread, topic, data) VALUES (?, ?, ?, ?, ?, ?)",
            (
                "e3",
                3,
                int(later_now - 10),
                "chat:main",
                "FreshTopic",
                json.dumps({"id": "e3", "role": "collie", "topic": "FreshTopic", "text": "hi"}),
            ),
        )
        wr.commit()
    finally:
        wr.close()

    snap2 = collector.collect_snapshot(collie_dir, now_ts=later_now)
    pending_eids_2 = {
        c["entry_id"] for t in snap2["topics"] for c in (t.get("pending_cards") or [])
    }
    # e1 (non-pending_ids, aged past 30d) MUST be evicted; e2 (still in kv.pending_ids) stays pending
    assert "e1" not in pending_eids_2
    assert "e2" in pending_eids_2

    # Recreate/atomically replace herd.db at the SAME path (new inode) with a new card at n=1, cnt=3
    # matching/exceeding previous watermark -> cache key includes (path, st_dev, st_ino), so it MUST NOT hit stale watermark!
    replacement_db = collie_dir / "herd.db.new"
    wr2 = sqlite3.connect(str(replacement_db))
    try:
        wr2.execute("CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)")
        wr2.execute(
            "CREATE TABLE workers (name TEXT PRIMARY KEY, created_at INTEGER, label TEXT, origin_entry TEXT, data TEXT)"
        )
        wr2.execute(
            "CREATE TABLE entries (id TEXT PRIMARY KEY, n INTEGER, at INTEGER, thread TEXT, topic TEXT, data TEXT)"
        )
        wr2.execute(
            "CREATE TABLE triggers (id TEXT PRIMARY KEY, n INTEGER, at INTEGER, status TEXT, source TEXT, thread TEXT, data TEXT)"
        )
        wr2.execute("CREATE TABLE timers (id TEXT PRIMARY KEY, data TEXT)")
        wr2.execute(
            "CREATE TABLE approval_tokens (entry_id TEXT PRIMARY KEY, status TEXT, expires_at INTEGER)"
        )
        for idx, (eid, txt, has_opt) in enumerate(
            [
                ("e_new_1", "Brand new rebuilt card", True),
                ("e_new_2", "Normal msg 2", False),
                ("e_new_3", "Normal msg 3", False),
            ],
            start=1,
        ):
            payload: Dict[str, Any] = {
                "id": eid,
                "role": "collie",
                "topic": "RebuiltDbTopic",
                "text": txt,
            }
            if has_opt:
                payload["options"] = [{"label": "Go"}]
            wr2.execute(
                "INSERT INTO entries (id, n, at, thread, topic, data) VALUES (?, ?, ?, ?, ?, ?)",
                (eid, idx, int(later_now - 5 + idx), "chat:main", "RebuiltDbTopic", json.dumps(payload)),
            )
        wr2.commit()
    finally:
        wr2.close()
    os.replace(str(replacement_db), str(db_path))

    snap3 = collector.collect_snapshot(collie_dir, now_ts=later_now)
    pending_eids_3 = {
        c["entry_id"] for t in snap3["topics"] for c in (t.get("pending_cards") or [])
    }
    assert pending_eids_3 == {"e_new_1"}


def test_topic_color_registry_thread_safe_atomic_write_and_active_only_snapshot_colors(
    tmp_path: Path,
) -> None:
    import stat
    import threading

    collector.clear_collector_caches()
    data_dir = tmp_path / "task-radar-data"
    reg = server.TopicColorRegistry(data_dir=data_dir)

    errors: List[Exception] = []

    def _worker(tid: int) -> None:
        try:
            for j in range(15):
                reg.commit_new({f"threadtopic{tid}item{j}": (tid + j) % 16})
        except Exception as exc:  # pragma: no cover
            errors.append(exc)

    threads = [threading.Thread(target=_worker, args=(i,)) for i in range(6)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert errors == []
    reg_file = data_dir / "topic_colors.json"
    assert reg_file.is_file()
    mode = stat.S_IMODE(os.stat(reg_file).st_mode)
    assert mode == 0o600
    # Zero leftover temp files
    assert [p.name for p in data_dir.iterdir()] == ["topic_colors.json"]
    persisted = json.loads(reg_file.read_text(encoding="utf-8"))
    assert len(persisted["colors"]) == 90

    # Snapshot / SSE must emit ONLY active topics in `topic_colors`, NOT the 90 historical dead keys or archived topics
    now = time.time()
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[],
        entries=[
            {
                "id": "e_act",
                "n": 1,
                "at": int(now - 60),
                "topic": "ActiveLiveTopic",
                "data": {"id": "e_act", "role": "collie", "topic": "ActiveLiveTopic", "text": "active"},
            },
            {
                "id": "e_old",
                "n": 2,
                "at": int(now - 3 * 86400),
                "topic": "ArchivedOldTopic",
                "data": {"id": "e_old", "role": "collie", "topic": "ArchivedOldTopic", "text": "old"},
            },
        ],
    )
    cache = server.SnapshotCache(collie_dir, ttl_sec=0.01, unchanged_ttl_sec=0.01, color_registry=reg)
    snap, _fp = cache.get(force=True)
    active_key = collector.canonical_topic_color_key("ActiveLiveTopic")
    archived_key = collector.canonical_topic_color_key("ArchivedOldTopic")
    assert set(snap["topic_colors"].keys()) == {active_key}
    assert archived_key not in snap["topic_colors"]
    assert "threadtopic0item0" not in snap["topic_colors"]
    # Archived topic still carries its own locked color_index and stays persisted on disk
    by_topic = {t["topic"]: t for t in snap["topics"]}
    assert isinstance(by_topic["ArchivedOldTopic"]["color_index"], int)
    persisted_after = json.loads(reg_file.read_text(encoding="utf-8"))["colors"]
    assert active_key in persisted_after
    assert archived_key in persisted_after
    assert "threadtopic0item0" in persisted_after


def test_snapshot_cache_verifies_source_signature_even_within_idle_max_age_sec(
    tmp_path: Path,
) -> None:
    collector.clear_collector_caches()
    now = time.time()
    collie_dir = _make_collie_fixture(
        tmp_path,
        workers=[],
        entries=[
            {
                "id": "e1",
                "n": 1,
                "at": int(now - 60),
                "topic": "IdleSignatureTopic",
                "data": {"id": "e1", "role": "collie", "topic": "IdleSignatureTopic", "text": "initial"},
            }
        ],
    )
    cache = server.SnapshotCache(collie_dir, ttl_sec=0.04, unchanged_ttl_sec=5.0)
    snap1, _fp1, _j1, _b1 = cache.get_serialized(force=False)
    assert cache.refresh_count == 1
    assert snap1["counts"]["pending"] == 0

    # Wait past ttl_sec (0.04s) but well inside idle max_age_sec (4.0s) -> unchanged DB hits cache
    time.sleep(0.06)
    snap2, _fp2, _j2, _b2 = cache.get_serialized(force=False, max_age_sec=4.0)
    assert cache.refresh_count == 1
    assert snap2 is snap1

    # Write a brand-new pending approval to herd.db while age is still << max_age_sec (4.0s)
    db_path = collie_dir / "herd.db"
    wr = sqlite3.connect(str(db_path))
    try:
        wr.execute(
            "INSERT INTO entries (id, n, at, thread, topic, data) VALUES (?, ?, ?, ?, ?, ?)",
            (
                "e2",
                2,
                int(now - 5),
                "chat:main",
                "IdleSignatureTopic",
                json.dumps(
                    {
                        "id": "e2",
                        "role": "collie",
                        "topic": "IdleSignatureTopic",
                        "text": "Need approval now",
                        "options": [{"label": "Approve"}],
                    }
                ),
            ),
        )
        wr.execute(
            "INSERT OR REPLACE INTO kv (k, v) VALUES ('pending_ids', ?)",
            (json.dumps(["e2"]),),
        )
        wr.commit()
    finally:
        wr.close()
    st = os.stat(db_path)
    os.utime(db_path, ns=(st.st_atime_ns, st.st_mtime_ns + 2_000_000))

    # Even with max_age_sec=4.0, age >= ttl_sec MUST verify _source_signature() and refresh immediately!
    snap3, _fp3, _j3, _b3 = cache.get_serialized(force=False, max_age_sec=4.0)
    assert cache.refresh_count == 2
    assert snap3["counts"]["pending"] == 1
