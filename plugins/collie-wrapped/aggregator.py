"""Strictly read-only local data aggregator for collie-wrapped.

Reads `$COLLIE_HOME/herd.db` (via SQLite URI `mode=ro` + `busy_timeout` +
`PRAGMA query_only=ON`), optional `$COLLIE_HOME/router/memory/`, and optional
`$COLLIE_HOME/cache/token-usage.json`.

Design guarantees:
  - Strictly read-only on all Collie user data (never writes, never opens rw).
  - Zero fabricated or estimated numbers: optional dimensions (tokens, peers,
    timers, memory artifacts, late-night/early-morning moments) are omitted
    when absent or zero in real local data.
  - Graceful schema compatibility: inspects `sqlite_master` and table columns
    before querying so older or sparse databases never raise uncaught errors.
  - Built-in Privacy Mode sanitizer: strips/anonymizes topic names, worker
    labels, peer names, machine names, and custom timer labels deterministically
    without leaking sensitive strings into API payloads or static exports.
"""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, timezone
import json
import os
from pathlib import Path
import re
import sqlite3
from typing import Any
from urllib.parse import quote

SCHEMA_VERSION = 1
_BUSY_TIMEOUT_MS = 5000
_MAX_TOPIC_LEN = 64
_MAX_LABEL_LEN = 64
_MAX_REASONABLE_DURATION_SEC = 14 * 86400  # guard against bogus clock-jump timestamps
_ACTIVE_WORKER_STATUSES = frozenset({"starting", "working", "retrying"})
_BUILTIN_ROUTINE_LABELS = {
    "morning_brief": ("每日晨报", "Morning Brief"),
    "weekly_review": ("每周复盘", "Weekly Review"),
    "stale_follow": ("滞留轻提醒", "Stale Follow-up"),
    "proactive_checkin": ("主动参谋", "Proactive Check-in"),
    "dream": ("夜间记忆整理", "Nightly Memory Tidy"),
}
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]+")


def _clean_text(raw: Any, max_len: int = _MAX_LABEL_LEN) -> str:
    if not isinstance(raw, str):
        return ""
    text = _CONTROL_RE.sub(" ", raw)
    text = " ".join(text.split())
    if len(text) > max_len:
        return text[: max_len - 1].rstrip() + "…"
    return text


def _normalize_topic_key(raw: str) -> str:
    return _clean_text(raw, _MAX_TOPIC_LEN).lower()


def _local_tz():
    return datetime.now().astimezone().tzinfo or timezone.utc


def _parse_timestamp(value: Any, tz=None) -> datetime | None:
    """Parse Unix seconds (int/float) or RFC3339/ISO8601 string into local aware datetime."""
    if tz is None:
        tz = _local_tz()
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        ts = float(value)
        if ts <= 0:
            return None
        # Handle milliseconds or nanoseconds defensively if ever encountered
        if ts > 1e15:
            ts /= 1e9
        elif ts > 1e12:
            ts /= 1e3
        try:
            dt = datetime.fromtimestamp(ts, tz=timezone.utc).astimezone(tz)
            if dt.year < 2000 or dt.year > 2100:
                return None
            return dt
        except (OSError, OverflowError, ValueError):
            return None
    if isinstance(value, str):
        s = value.strip()
        if not s or s.startswith("0001-01-01"):
            return None
        if s.isdigit():
            return _parse_timestamp(int(s), tz=tz)
        # Normalize RFC3339 trailing Z and fractional seconds > 6 digits (Go nanoseconds)
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        m = re.match(r"^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2})\.(\d+)([+-]\d{2}:\d{2})?$", s)
        if m:
            frac = m.group(2)[:6].ljust(6, "0")
            s = f"{m.group(1)}.{frac}{m.group(3) or ''}"
        try:
            dt = datetime.fromisoformat(s)
        except ValueError:
            return None
        if dt.year < 2000 or dt.year > 2100:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=tz)
        return dt.astimezone(tz)
    return None


def _safe_json_loads(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, str) or not raw:
        return {}
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, dict) else {}
    except (ValueError, TypeError):
        return {}


def _open_ro_sqlite(db_path: Path) -> sqlite3.Connection:
    """Open herd.db strictly read-only with busy_timeout and query_only PRAGMA."""
    encoded = quote(str(db_path.resolve()), safe="/:")
    uri = f"file:{encoded}?mode=ro"
    try:
        conn = sqlite3.connect(uri, uri=True, timeout=_BUSY_TIMEOUT_MS / 1000.0)
        conn.execute(f"PRAGMA busy_timeout = {_BUSY_TIMEOUT_MS}")
        conn.execute("PRAGMA query_only = ON")
        conn.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone()
        return conn
    except sqlite3.OperationalError:
        # Fallback for strictly read-only directories containing a WAL-mode DB without -shm.
        uri_imm = f"file:{encoded}?mode=ro&immutable=1"
        conn = sqlite3.connect(uri_imm, uri=True, timeout=_BUSY_TIMEOUT_MS / 1000.0)
        conn.execute("PRAGMA query_only = ON")
        return conn


def _table_columns(conn: sqlite3.Connection) -> dict[str, set[str]]:
    tables: dict[str, set[str]] = {}
    rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'"
    ).fetchall()
    for (name,) in rows:
        if not isinstance(name, str) or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
            continue
        try:
            cols = conn.execute(f'PRAGMA table_info("{name}")').fetchall()
            tables[name] = {str(c[1]) for c in cols if len(c) > 1}
        except sqlite3.DatabaseError:
            continue
    return tables


def _longest_streak(day_keys: set[str]) -> dict[str, Any]:
    if not day_keys:
        return {"days": 0, "start": None, "end": None}
    ordered = sorted(date.fromisoformat(d) for d in day_keys if _ISO_DATE_RE.match(d))
    if not ordered:
        return {"days": 0, "start": None, "end": None}
    best_len = 1
    best_start = ordered[0]
    best_end = ordered[0]
    cur_len = 1
    cur_start = ordered[0]
    for prev, cur in zip(ordered, ordered[1:]):
        if (cur - prev).days == 1:
            cur_len += 1
        else:
            cur_len = 1
            cur_start = cur
        if cur_len > best_len or (cur_len == best_len and cur > best_end):
            best_len = cur_len
            best_start = cur_start
            best_end = cur
    return {
        "days": best_len,
        "start": best_start.isoformat(),
        "end": best_end.isoformat(),
    }


def _compute_peak_concurrency(intervals: list[tuple[float, float]]) -> tuple[int, float | None]:
    if not intervals:
        return 0, None
    events: list[tuple[float, int]] = []
    for start_ts, end_ts in intervals:
        if end_ts < start_ts:
            end_ts = start_ts
        # +1 before -1 only if strictly overlapping; process ends (-1) before starts (+1) at equal ts
        events.append((start_ts, 1))
        events.append((end_ts, -1))
    events.sort(key=lambda item: (item[0], item[1]))
    cur = 0
    peak = 0
    peak_ts: float | None = None
    for ts, delta in events:
        cur += delta
        if cur > peak:
            peak = cur
            peak_ts = ts
    return peak, peak_ts


def _read_assistant_name(conn: sqlite3.Connection, tables: dict[str, set[str]]) -> str:
    if "kv" not in tables or not {"k", "v"}.issubset(tables["kv"]):
        return "Collie"
    try:
        row = conn.execute("SELECT v FROM kv WHERE k = 'settings' LIMIT 1").fetchone()
    except sqlite3.DatabaseError:
        return "Collie"
    if not row or not row[0]:
        return "Collie"
    cfg = _safe_json_loads(row[0])
    for key in ("assistant_name", "name", "collie_name"):
        val = _clean_text(cfg.get(key), 32)
        if val:
            return val
    return "Collie"


def _read_memory_stats(collie_dir: Path, year_filter: int | None, tz) -> dict[str, Any] | None:
    mem_dir = collie_dir / "router" / "memory"
    if not mem_dir.is_dir():
        return None

    def _scan_md(folder: Path, recursive: bool = False) -> int:
        if not folder.is_dir():
            return 0
        count = 0
        try:
            entries = folder.rglob("*.md") if recursive else folder.glob("*.md")
            for p in entries:
                if not p.is_file() or p.is_symlink():
                    continue
                if p.name.lower() in ("index.md", "readme.md", ".keep"):
                    continue
                try:
                    st = p.stat()
                except OSError:
                    continue
                if st.st_size <= 0:
                    continue
                if year_filter is not None:
                    mtime_dt = _parse_timestamp(st.st_mtime, tz=tz)
                    if mtime_dt is None or mtime_dt.year != year_filter:
                        continue
                count += 1
        except OSError:
            return count
        return count

    done_tasks = _scan_md(mem_dir / "tasks" / "done", recursive=False)
    open_tasks = _scan_md(mem_dir / "tasks", recursive=False)
    notes = _scan_md(mem_dir / "notes", recursive=True)
    if done_tasks == 0 and open_tasks == 0 and notes == 0:
        return None
    return {
        "completed_tasks": done_tasks,
        "open_tasks": open_tasks,
        "notes": notes,
        "total_items": done_tasks + open_tasks + notes,
    }


def _read_token_usage(
    collie_dir: Path,
    conn: sqlite3.Connection | None,
    tables: dict[str, set[str]],
    year_filter: int | None,
    tz,
) -> dict[str, Any] | None:
    """Read real local token usage from Collie cache or optional DB usage table.

    Returns None when no verified real token data exists (never estimates).
    """
    daily_tokens: dict[str, int] = defaultdict(int)
    total_cost_usd = 0.0
    has_cost = False
    sources: list[str] = []

    # 1. Optional Collie disk cache: $COLLIE_HOME/cache/token-usage.json (from token_usage.go)
    cache_path = collie_dir / "cache" / "token-usage.json"
    if cache_path.is_file() and not cache_path.is_symlink():
        try:
            raw = cache_path.read_text(encoding="utf-8")
            if len(raw) <= 8 * 1024 * 1024:
                payload = json.loads(raw)
                files = payload.get("files") if isinstance(payload, dict) else None
                if isinstance(files, dict):
                    added = False
                    for ent in files.values():
                        if not isinstance(ent, dict):
                            continue
                        days = ent.get("days")
                        if not isinstance(days, dict):
                            continue
                        for day_key, tok in days.items():
                            if not isinstance(day_key, str) or not _ISO_DATE_RE.match(day_key):
                                continue
                            if not isinstance(tok, (int, float)) or isinstance(tok, bool) or tok <= 0:
                                continue
                            if year_filter is not None and int(day_key[:4]) != year_filter:
                                continue
                            daily_tokens[day_key] += int(tok)
                            added = True
                    if added:
                        sources.append("cache")
        except (OSError, ValueError, TypeError):
            pass

    # 2. Optional SQLite `usage` table if present in future/custom Collie builds
    if conn is not None and "usage" in tables:
        cols = tables["usage"]
        tok_col = next((c for c in ("tokens", "total_tokens") if c in cols), None)
        ts_col = next((c for c in ("at", "created_at", "ts", "day", "date") if c in cols), None)
        cost_col = next((c for c in ("cost_usd", "cost") if c in cols), None)
        if tok_col or cost_col:
            sel_cols = [c for c in (ts_col, tok_col, cost_col) if c]
            try:
                rows = conn.execute(f"SELECT {', '.join(sel_cols)} FROM usage").fetchall()
                added_db = False
                for row in rows:
                    rec = dict(zip(sel_cols, row))
                    day_key: str | None = None
                    if ts_col:
                        val = rec.get(ts_col)
                        if isinstance(val, str) and _ISO_DATE_RE.match(val.strip()):
                            day_key = val.strip()
                        else:
                            dt = _parse_timestamp(val, tz=tz)
                            if dt is not None:
                                day_key = dt.date().isoformat()
                    if year_filter is not None:
                        if not day_key or int(day_key[:4]) != year_filter:
                            continue
                    if tok_col:
                        tv = rec.get(tok_col)
                        if isinstance(tv, (int, float)) and not isinstance(tv, bool) and tv > 0:
                            daily_tokens[day_key or "unknown"] += int(tv)
                            added_db = True
                    if cost_col:
                        cv = rec.get(cost_col)
                        if isinstance(cv, (int, float)) and not isinstance(cv, bool) and cv > 0:
                            total_cost_usd += float(cv)
                            has_cost = True
                            added_db = True
                if added_db:
                    sources.append("db")
            except sqlite3.DatabaseError:
                pass

    total_tokens = sum(daily_tokens.values())
    if total_tokens <= 0 and not has_cost:
        return None

    out: dict[str, Any] = {
        "total_tokens": total_tokens,
        "tracked_days": len([k for k, v in daily_tokens.items() if k != "unknown" and v > 0]),
        "sources": sources,
    }
    if has_cost:
        out["cost_usd"] = round(total_cost_usd, 2)
    return out


def _select_persona(
    *,
    has_data: bool,
    span_days: int,
    active_days: int,
    user_messages: int,
    total_messages: int,
    hourly_counts: list[int],
    workers_total: int,
    max_concurrent: int,
    longest_worker_sec: int,
    longest_streak: int,
    timer_fires: int,
    peer_count: int,
    peer_messages: int,
    top_topic_share: float,
    total_topics: int,
) -> dict[str, Any]:
    """Deterministically assign a transparent annual shepherd title backed by real metrics."""
    if not has_data:
        return {
            "id": "awaiting_journey",
            "title_zh": "整装待发的牧羊人",
            "title_en": "Ready on the Trail",
            "reason_zh": "当前时间范围暂无对话与任务记录",
            "reason_en": "No recorded conversations or tasks in this timeframe yet",
            "badges": [],
        }

    late_msgs = sum(hourly_counts[22:24]) + sum(hourly_counts[0:5])
    early_msgs = sum(hourly_counts[5:10])
    total_hourly = sum(hourly_counts)
    late_ratio = (late_msgs / total_hourly) if total_hourly > 0 else 0.0
    early_ratio = (early_msgs / total_hourly) if total_hourly > 0 else 0.0

    # Newcomer welcoming title when total history span is still fresh
    if span_days <= 14 and total_messages < 60 and workers_total < 15:
        persona = {
            "id": "first_trail",
            "title_zh": "初遇牧羊人",
            "title_en": "First-Trail Herder",
            "reason_zh": f"刚开启与 Collie 的同行之旅，已在 {active_days} 个活跃日留下 {total_messages} 条对话足迹",
            "reason_en": f"Off to a fresh start with {total_messages} messages across {active_days} active day(s)",
        }
    elif late_ratio >= 0.28 and late_msgs >= 5:
        pct = round(late_ratio * 100)
        persona = {
            "id": "midnight_shepherd",
            "title_zh": "星夜牧场主",
            "title_en": "Starlight Shepherd",
            "reason_zh": f"{pct}% 的协作发生在 22:00 之后，夜深人静正是灵感高光时刻",
            "reason_en": f"{pct}% of your activity happened after 22:00 — night owl builder",
        }
    elif max_concurrent >= 4 or (workers_total >= 40 and max_concurrent >= 3):
        persona = {
            "id": "parallel_conductor",
            "title_zh": "多线牧羊王",
            "title_en": "Flock Maestro",
            "reason_zh": f"全年派出 {workers_total} 只执行员小羊，最高同时驾驭 {max_concurrent} 线并发推进",
            "reason_en": f"Dispatched {workers_total} workers with up to {max_concurrent} running in parallel",
        }
    elif timer_fires >= 30 and timer_fires >= max(15, int(user_messages * 0.25)):
        persona = {
            "id": "automation_watchkeeper",
            "title_zh": "稳健守夜人",
            "title_en": "Steady Watchkeeper",
            "reason_zh": f"定时巡检默默触发 {timer_fires} 次，把重复琐事安心交给节拍",
            "reason_en": f"Scheduled routines fired {timer_fires} times automatically in the background",
        }
    elif peer_messages >= 20 and peer_count >= 2:
        persona = {
            "id": "flock_diplomat",
            "title_zh": "跨院串门官",
            "title_en": "Pasture Diplomat",
            "reason_zh": f"连接 {peer_count} 位好狗友并往来 {peer_messages} 封跨狗消息",
            "reason_en": f"Connected with {peer_count} peers across {peer_messages} cross-hub messages",
        }
    elif early_ratio >= 0.25 and early_msgs >= 5:
        pct = round(early_ratio * 100)
        persona = {
            "id": "dawn_navigator",
            "title_zh": "晨雾放羊人",
            "title_en": "Dawn Herder",
            "reason_zh": f"{pct}% 的协作发生在清晨 05:00–10:00，总是抢先一步起跑",
            "reason_en": f"{pct}% of your activity happened between 05:00 and 10:00",
        }
    elif longest_streak >= 14:
        persona = {
            "id": "steady_trailblazer",
            "title_zh": "长跑牧羊人",
            "title_en": "Endurance Herder",
            "reason_zh": f"创下连续 {longest_streak} 天与 Collie 每天并肩协作的稳健纪录",
            "reason_en": f"Kept a {longest_streak}-day consecutive collaboration streak",
        }
    elif longest_worker_sec >= 1800 or (total_topics >= 1 and top_topic_share >= 0.45 and total_messages >= 30):
        mins = max(1, round(longest_worker_sec / 60))
        if longest_worker_sec >= 1800:
            reason_zh = f"单次最长任务深潜 {mins} 分钟，偏好把复杂问题一次啃透"
            reason_en = f"Longest single mission ran {mins} minutes — built for deep dives"
        else:
            reason_zh = f"把 {round(top_topic_share * 100)}% 的对话精力倾注在核心主线话题"
            reason_en = f"Focused {round(top_topic_share * 100)}% of conversation energy on your main topic"
        persona = {
            "id": "deep_work_builder",
            "title_zh": "深潜牧羊官",
            "title_en": "Deep-Pasture Builder",
            "reason_zh": reason_zh,
            "reason_en": reason_en,
        }
    else:
        persona = {
            "id": "all_round_shepherd",
            "title_zh": "全能牧场主",
            "title_en": "All-Round Shepherd",
            "reason_zh": f"在 {active_days} 个活跃日里完成 {total_messages} 条对话与 {workers_total} 次执行委派",
            "reason_en": f"Balanced {total_messages} messages and {workers_total} worker missions across {active_days} active days",
        }

    # Secondary fact-only badges (max 3)
    badges: list[dict[str, str]] = []
    if max_concurrent >= 2:
        badges.append({
            "zh": f"最高 {max_concurrent} 线并发",
            "en": f"{max_concurrent}x Peak Parallel",
        })
    if longest_streak >= 3:
        badges.append({
            "zh": f"连续 {longest_streak} 天同行",
            "en": f"{longest_streak}-Day Streak",
        })
    if late_ratio >= 0.20 and late_msgs >= 3:
        badges.append({
            "zh": f"夜间活跃 {round(late_ratio * 100)}%",
            "en": f"{round(late_ratio * 100)}% Night Owl",
        })
    elif early_ratio >= 0.20 and early_msgs >= 3:
        badges.append({
            "zh": f"清晨活跃 {round(early_ratio * 100)}%",
            "en": f"{round(early_ratio * 100)}% Early Bird",
        })
    if timer_fires >= 5 and len(badges) < 3:
        badges.append({
            "zh": f"{timer_fires} 次定时巡检",
            "en": f"{timer_fires} Routine Runs",
        })
    if peer_count >= 1 and peer_messages >= 1 and len(badges) < 3:
        badges.append({
            "zh": f"{peer_count} 位好狗友",
            "en": f"{peer_count} Paired Peer{'s' if peer_count != 1 else ''}",
        })
    persona["badges"] = badges[:3]
    return persona


def collect_wrapped(
    collie_dir: Path,
    year: str | int | None = None,
    *,
    privacy: bool = False,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Read local Collie data read-only and build the complete Wrapped report payload."""
    collie_dir = Path(collie_dir).expanduser().resolve()
    tz = now.tzinfo if (now is not None and now.tzinfo is not None) else _local_tz()
    ref_now = now.astimezone(tz) if now is not None else datetime.now(tz=tz)
    db_path = collie_dir / "herd.db"

    requested_year_str = "current" if year is None else str(year).strip().lower()
    if requested_year_str in ("", "current", "auto"):
        year_filter: int | None = ref_now.year
        selected_year_key = str(ref_now.year)
    elif requested_year_str == "all":
        year_filter = None
        selected_year_key = "all"
    else:
        try:
            y = int(requested_year_str)
            if 2000 <= y <= 2100:
                year_filter = y
                selected_year_key = str(y)
            else:
                year_filter = ref_now.year
                selected_year_key = str(ref_now.year)
        except ValueError:
            year_filter = ref_now.year
            selected_year_key = str(ref_now.year)

    db_exists = db_path.is_file()
    conn: sqlite3.Connection | None = None
    tables: dict[str, set[str]] = {}
    assistant_name = "Collie"

    raw_entries: list[dict[str, Any]] = []
    raw_workers: list[dict[str, Any]] = []
    raw_timers: list[dict[str, Any]] = []
    raw_timer_triggers: list[dict[str, Any]] = []
    raw_peers: list[dict[str, Any]] = []
    raw_peer_msgs: list[dict[str, Any]] = []

    if db_exists:
        try:
            conn = _open_ro_sqlite(db_path)
            tables = _table_columns(conn)
            assistant_name = _read_assistant_name(conn, tables)

            # 1. Load workers first so entries can resolve worker-linked topics
            if "workers" in tables and "data" in tables["workers"]:
                w_cols = tables["workers"]
                sel = ["name", "created_at", "data"]
                if "label" in w_cols:
                    sel.append("label")
                if "origin_entry" in w_cols:
                    sel.append("origin_entry")
                for row in conn.execute(f"SELECT {', '.join(sel)} FROM workers").fetchall():
                    rec = dict(zip(sel, row))
                    data = _safe_json_loads(rec.get("data"))
                    created_dt = _parse_timestamp(rec.get("created_at"), tz=tz) or _parse_timestamp(
                        data.get("created_at"), tz=tz
                    )
                    if created_dt is None:
                        continue
                    report_dt = _parse_timestamp(data.get("report_at"), tz=tz)
                    ended_dt = _parse_timestamp(data.get("ended_at"), tz=tz)
                    raw_workers.append(
                        {
                            "name": _clean_text(rec.get("name") or data.get("name"), 64),
                            "label": _clean_text(rec.get("label") or data.get("label"), _MAX_LABEL_LEN),
                            "kind": _clean_text(data.get("kind"), 32).lower(),
                            "model": _clean_text(
                                (data.get("run")[0] if isinstance(data.get("run"), list) and data.get("run") else "")
                                or data.get("model"),
                                64,
                            ),
                            "effort": _clean_text(
                                (
                                    data.get("run")[1]
                                    if isinstance(data.get("run"), list) and len(data.get("run")) > 1
                                    else ""
                                )
                                or data.get("effort"),
                                24,
                            ),
                            "status": _clean_text(data.get("status"), 24).lower(),
                            "ended": bool(data.get("ended")),
                            "topic": _clean_text(data.get("topic"), _MAX_TOPIC_LEN),
                            "origin_entry": _clean_text(rec.get("origin_entry") or data.get("origin_entry"), 64),
                            "machine": _clean_text(data.get("machine"), 48),
                            "created_dt": created_dt,
                            "report_dt": report_dt,
                            "ended_dt": ended_dt,
                        }
                    )

            # 2. Load entries
            if "entries" in tables and "data" in tables["entries"]:
                e_cols = tables["entries"]
                sel = ["id", "at", "data"]
                if "topic" in e_cols:
                    sel.append("topic")
                if "source_label" in e_cols:
                    sel.append("source_label")
                for row in conn.execute(f"SELECT {', '.join(sel)} FROM entries ORDER BY at ASC").fetchall():
                    rec = dict(zip(sel, row))
                    data = _safe_json_loads(rec.get("data"))
                    dt = _parse_timestamp(rec.get("at"), tz=tz) or _parse_timestamp(data.get("at"), tz=tz)
                    if dt is None:
                        continue
                    role = _clean_text(data.get("role"), 16).lower()
                    if role not in ("user", "collie", "event"):
                        continue
                    topic = _clean_text(rec.get("topic") or data.get("topic"), _MAX_TOPIC_LEN)
                    re_obj = data.get("re") if isinstance(data.get("re"), dict) else {}
                    pick_obj = data.get("pick") if isinstance(data.get("pick"), dict) else {}
                    files = data.get("files") if isinstance(data.get("files"), list) else []
                    reactions = data.get("reactions") if isinstance(data.get("reactions"), list) else []
                    claps = 0
                    for rx in reactions:
                        if isinstance(rx, dict) and rx.get("kind") == "clap":
                            c = rx.get("count", 1)
                            if isinstance(c, int) and c > 0:
                                claps += c
                    if claps == 0 and isinstance(data.get("claps"), int) and data["claps"] > 0:
                        claps = data["claps"]
                    raw_entries.append(
                        {
                            "id": _clean_text(rec.get("id") or data.get("id"), 64),
                            "role": role,
                            "dt": dt,
                            "topic": topic,
                            "ref": _clean_text(data.get("ref"), 64),
                            "turn_origin": _clean_text(data.get("turn_origin"), 64),
                            "re_entry": _clean_text(re_obj.get("entry"), 64),
                            "re_worker": _clean_text(re_obj.get("worker"), 64),
                            "channel": _clean_text(data.get("channel"), 32).lower(),
                            "pick_state": _clean_text(pick_obj.get("state"), 24).lower(),
                            "files_count": len([f for f in files if isinstance(f, str) and f.strip()]),
                            "claps": claps,
                        }
                    )

            # 3. Load timers
            if "timers" in tables and "data" in tables["timers"]:
                for (tid, raw_data) in conn.execute("SELECT id, data FROM timers").fetchall():
                    data = _safe_json_loads(raw_data)
                    t_id = _clean_text(tid or data.get("id"), 64)
                    kind = _clean_text(data.get("kind"), 32).lower()
                    is_builtin = bool(data.get("builtin")) or t_id.startswith("builtin:")
                    if not kind and t_id.startswith("builtin:"):
                        kind = t_id.split(":", 1)[1]
                    runs_raw = data.get("runs") if isinstance(data.get("runs"), list) else []
                    runs: list[dict[str, Any]] = []
                    for r in runs_raw:
                        if not isinstance(r, dict):
                            continue
                        fdt = _parse_timestamp(r.get("fired_at"), tz=tz)
                        if fdt is None:
                            continue
                        runs.append(
                            {
                                "trigger_id": _clean_text(r.get("trigger_id"), 64),
                                "dt": fdt,
                                "status": _clean_text(r.get("status"), 24).lower(),
                            }
                        )
                    fire_count = data.get("fire_count", 0)
                    if not isinstance(fire_count, int) or fire_count < 0:
                        fire_count = 0
                    raw_timers.append(
                        {
                            "id": t_id,
                            "builtin": is_builtin,
                            "kind": kind,
                            "spec": _clean_text(data.get("spec"), 64),
                            "topic": _clean_text(data.get("topic"), _MAX_TOPIC_LEN),
                            "text": _clean_text(data.get("text"), 64),
                            "enabled": bool(data.get("enabled")),
                            "fire_count": fire_count,
                            "runs": runs,
                        }
                    )

            # 4. Load timer triggers for accurate year-scoped counts
            if "triggers" in tables and {"id", "at", "source", "data"}.issubset(tables["triggers"]):
                for row in conn.execute(
                    "SELECT id, at, data FROM triggers WHERE source = 'timer'"
                ).fetchall():
                    trig_id, at_val, raw_data = row
                    data = _safe_json_loads(raw_data)
                    dt = _parse_timestamp(at_val, tz=tz) or _parse_timestamp(data.get("at"), tz=tz)
                    if dt is None:
                        continue
                    raw_timer_triggers.append(
                        {
                            "id": _clean_text(trig_id, 64),
                            "dt": dt,
                            "ref": _clean_text(data.get("ref"), 64),
                        }
                    )

            # 5. Load peers & peer_messages
            if "peers" in tables and {"id", "name"}.issubset(tables["peers"]):
                p_cols = tables["peers"]
                sel = ["id", "name"]
                if "status" in p_cols:
                    sel.append("status")
                if "created_at" in p_cols:
                    sel.append("created_at")
                for row in conn.execute(f"SELECT {', '.join(sel)} FROM peers").fetchall():
                    rec = dict(zip(sel, row))
                    raw_peers.append(
                        {
                            "id": _clean_text(rec.get("id"), 64),
                            "name": _clean_text(rec.get("name"), 48) or "Peer",
                            "status": _clean_text(rec.get("status"), 24).lower() or "active",
                            "created_dt": _parse_timestamp(rec.get("created_at"), tz=tz),
                        }
                    )

            if "peer_messages" in tables and {"peer_id", "direction", "created_at"}.issubset(
                tables["peer_messages"]
            ):
                for row in conn.execute(
                    "SELECT peer_id, direction, created_at FROM peer_messages"
                ).fetchall():
                    peer_id, direction, created_at = row
                    dt = _parse_timestamp(created_at, tz=tz)
                    if dt is None:
                        continue
                    raw_peer_msgs.append(
                        {
                            "peer_id": _clean_text(peer_id, 64),
                            "direction": _clean_text(direction, 16).lower(),
                            "dt": dt,
                        }
                    )
        except sqlite3.DatabaseError:
            # Corrupted or unreadable DB degrades gracefully to empty report with status notice
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
                conn = None

    # Resolve available years across all timestamped sources
    all_years_set: set[int] = set()
    for e in raw_entries:
        if e["role"] in ("user", "collie"):
            all_years_set.add(e["dt"].year)
    for w in raw_workers:
        all_years_set.add(w["created_dt"].year)
    for t in raw_timer_triggers:
        all_years_set.add(t["dt"].year)
    for pm in raw_peer_msgs:
        all_years_set.add(pm["dt"].year)

    available_years = sorted(all_years_set, reverse=True)
    # If caller asked for default/current year and current year has no data but another year does,
    # keep current year selectable ONLY if explicitly requested; otherwise default to most recent active year.
    if requested_year_str in ("", "current", "auto") and available_years and ref_now.year not in available_years:
        year_filter = available_years[0]
        selected_year_key = str(available_years[0])

    # Cross-link topics across entries and workers (bounded, cycle-safe)
    entry_by_id = {e["id"]: e for e in raw_entries if e["id"]}
    worker_by_name = {w["name"]: w for w in raw_workers if w["name"]}

    def _resolve_worker_topic(w: dict[str, Any]) -> str:
        if w["topic"]:
            return w["topic"]
        orig = entry_by_id.get(w["origin_entry"])
        if orig and orig["topic"]:
            return orig["topic"]
        return ""

    def _resolve_entry_topic(e: dict[str, Any]) -> str:
        if e["topic"]:
            return e["topic"]
        for wname in (e["re_worker"], e["ref"]):
            if wname and wname in worker_by_name:
                wt = _resolve_worker_topic(worker_by_name[wname])
                if wt:
                    return wt
        cur = e
        seen = {e["id"]} if e["id"] else set()
        for _ in range(5):
            nxt_id = cur["re_entry"] or cur["turn_origin"]
            if not nxt_id or nxt_id in seen:
                break
            seen.add(nxt_id)
            nxt = entry_by_id.get(nxt_id)
            if nxt is None:
                break
            if nxt["topic"]:
                return nxt["topic"]
            cur = nxt
        return ""

    # Filter records by selected year (or all)
    entries = [e for e in raw_entries if year_filter is None or e["dt"].year == year_filter]
    workers = [w for w in raw_workers if year_filter is None or w["created_dt"].year == year_filter]
    timer_triggers = [t for t in raw_timer_triggers if year_filter is None or t["dt"].year == year_filter]
    peer_msgs = [pm for pm in raw_peer_msgs if year_filter is None or pm["dt"].year == year_filter]

    # Read optional local memory & token usage (strictly read-only, omitted if absent/zero)
    memory_stats = _read_memory_stats(collie_dir, year_filter, tz)
    token_usage = _read_token_usage(collie_dir, conn, tables, year_filter, tz)

    if conn is not None:
        try:
            conn.close()
        except Exception:
            pass

    # ---------------- Aggregate Entries ----------------
    user_messages = 0
    collie_messages = 0
    decisions_resolved = 0
    claps_total = 0
    files_delivered = 0
    channels: Counter[str] = Counter()
    hourly_counts = [0] * 24
    heatmap = [[0] * 24 for _ in range(7)]  # 0=Mon .. 6=Sun
    monthly_counter: Counter[str] = Counter()
    day_stats: dict[str, dict[str, int]] = defaultdict(
        lambda: {"user": 0, "collie": 0, "workers": 0, "total": 0}
    )
    active_dates: set[str] = set()

    # Topic tracking
    topic_msgs: Counter[str] = Counter()
    topic_workers: Counter[str] = Counter()
    topic_display_votes: dict[str, Counter[str]] = defaultdict(Counter)
    topic_first_date: dict[str, str] = {}
    topic_last_date: dict[str, str] = {}

    latest_night: dict[str, Any] | None = None
    earliest_morning: dict[str, Any] | None = None

    for e in entries:
        role = e["role"]
        dt: datetime = e["dt"]
        dkey = dt.date().isoformat()
        mkey = f"{dt.year:04d}-{dt.month:02d}"
        resolved_topic = _resolve_entry_topic(e)
        tkey = _normalize_topic_key(resolved_topic)

        if role in ("user", "collie"):
            active_dates.add(dkey)
            hourly_counts[dt.hour] += 1
            heatmap[dt.weekday()][dt.hour] += 1
            monthly_counter[mkey] += 1
            day_stats[dkey]["total"] += 1
            if role == "user":
                user_messages += 1
                day_stats[dkey]["user"] += 1
                ch = e["channel"] or "web"
                channels[ch] += 1
            else:
                collie_messages += 1
                day_stats[dkey]["collie"] += 1

            if e["pick_state"] in ("picked", "custom"):
                decisions_resolved += 1
            if e["claps"] > 0:
                claps_total += e["claps"]
            if e["files_count"] > 0:
                files_delivered += e["files_count"]

            if tkey:
                topic_msgs[tkey] += 1
                topic_display_votes[tkey][resolved_topic] += 1
                if tkey not in topic_first_date or dkey < topic_first_date[tkey]:
                    topic_first_date[tkey] = dkey
                if tkey not in topic_last_date or dkey > topic_last_date[tkey]:
                    topic_last_date[tkey] = dkey

            # Late-night moment (22:00..04:59): deeper after midnight
            if dt.hour >= 22 or dt.hour <= 4:
                night_minutes = (dt.hour * 60 + dt.minute) if dt.hour >= 22 else ((dt.hour + 24) * 60 + dt.minute)
                if latest_night is None or night_minutes > latest_night["_score"]:
                    latest_night = {
                        "_score": night_minutes,
                        "time": dt.strftime("%H:%M"),
                        "date": dkey,
                        "role": role,
                        "topic_key": tkey,
                        "topic": resolved_topic,
                    }

            # Early-morning moment (05:00..09:59): earliest clock minute
            if 5 <= dt.hour <= 9:
                morning_minutes = dt.hour * 60 + dt.minute
                if earliest_morning is None or morning_minutes < earliest_morning["_score"]:
                    earliest_morning = {
                        "_score": morning_minutes,
                        "time": dt.strftime("%H:%M"),
                        "date": dkey,
                        "role": role,
                        "topic_key": tkey,
                        "topic": resolved_topic,
                    }

    # ---------------- Aggregate Workers ----------------
    engine_counts: Counter[str] = Counter()
    model_counts: Counter[str] = Counter()
    machine_counts: Counter[str] = Counter()
    worker_intervals: list[tuple[float, float]] = []
    longest_worker: dict[str, Any] | None = None
    completed_workers = 0

    for w in workers:
        dt = w["created_dt"]
        dkey = dt.date().isoformat()
        mkey = f"{dt.year:04d}-{dt.month:02d}"
        active_dates.add(dkey)
        day_stats[dkey]["workers"] += 1
        day_stats[dkey]["total"] += 1
        if user_messages == 0 and collie_messages == 0:
            # If a sparse DB has only workers, still reflect rhythm honestly
            hourly_counts[dt.hour] += 1
            heatmap[dt.weekday()][dt.hour] += 1
            monthly_counter[mkey] += 1

        eng = w["kind"] or "unknown"
        engine_counts[eng] += 1
        if w["model"]:
            model_counts[f"{eng} · {w['model']}" if eng != "unknown" else w["model"]] += 1
        if w["machine"]:
            machine_counts[w["machine"]] += 1
        if w["ended"] or w["status"] in ("done", "idle"):
            completed_workers += 1

        resolved_topic = _resolve_worker_topic(w)
        tkey = _normalize_topic_key(resolved_topic)
        if tkey:
            topic_workers[tkey] += 1
            topic_display_votes[tkey][resolved_topic] += 1
            if tkey not in topic_first_date or dkey < topic_first_date[tkey]:
                topic_first_date[tkey] = dkey
            if tkey not in topic_last_date or dkey > topic_last_date[tkey]:
                topic_last_date[tkey] = dkey

        start_ts = dt.timestamp()
        end_dt = w["ended_dt"] or w["report_dt"]
        real_duration_sec: int | None = None
        if end_dt is not None:
            diff = int(round(end_dt.timestamp() - start_ts))
            if 0 < diff <= _MAX_REASONABLE_DURATION_SEC:
                real_duration_sec = diff
                worker_intervals.append((start_ts, end_dt.timestamp()))
        if real_duration_sec is None:
            if not w["ended"] and w["status"] in _ACTIVE_WORKER_STATUSES:
                approx_end = min(ref_now.timestamp(), start_ts + 3600.0)
                worker_intervals.append((start_ts, max(start_ts + 60.0, approx_end)))
            else:
                worker_intervals.append((start_ts, start_ts + 60.0))

        if real_duration_sec is not None:
            if longest_worker is None or real_duration_sec > longest_worker["duration_sec"]:
                display_label = w["label"] or w["name"]
                longest_worker = {
                    "label": display_label,
                    "topic_key": tkey,
                    "topic": resolved_topic,
                    "kind": eng,
                    "model": w["model"],
                    "duration_sec": real_duration_sec,
                    "date": dkey,
                }

    max_concurrent, peak_conc_ts = _compute_peak_concurrency(worker_intervals)
    peak_conc_dt = _parse_timestamp(peak_conc_ts, tz=tz) if peak_conc_ts else None

    # ---------------- Aggregate Timers ----------------
    observed_fire_keys: set[str] = set()
    timer_fire_by_ref: Counter[str] = Counter()
    for trig in timer_triggers:
        key = f"trig:{trig['id']}" if trig["id"] else f"ts:{int(trig['dt'].timestamp())}"
        observed_fire_keys.add(key)
        timer_fire_by_ref[trig["ref"] or "timer"] += 1

    for tm in raw_timers:
        for run in tm["runs"]:
            if year_filter is not None and run["dt"].year != year_filter:
                continue
            key = f"trig:{run['trigger_id']}" if run["trigger_id"] else f"run:{tm['id']}:{int(run['dt'].timestamp() // 60)}"
            if key not in observed_fire_keys:
                observed_fire_keys.add(key)
                timer_fire_by_ref[tm["id"]] += 1

    observed_timer_fires = len(observed_fire_keys)
    sum_fire_count = sum(tm["fire_count"] for tm in raw_timers)
    # In All Time (or when the entire DB lives within the single selected year), fire_count
    # captures historical triggers pruned from triggers/runs. In multi-year mode, never guess a split.
    if year_filter is None or (len(available_years) <= 1 and (not available_years or available_years[0] == year_filter)):
        timer_fires_total = max(observed_timer_fires, sum_fire_count)
    else:
        timer_fires_total = observed_timer_fires

    builtin_routines: list[dict[str, Any]] = []
    custom_timers: list[dict[str, Any]] = []
    for tm in raw_timers:
        if tm["builtin"]:
            zh_lbl, en_lbl = _BUILTIN_ROUTINE_LABELS.get(tm["kind"], (tm["kind"] or tm["id"], tm["kind"] or tm["id"]))
            # Count fires attributable to this builtin routine
            ref_key = "dream" if tm["kind"] == "dream" else f"routine:{tm['kind']}"
            obs = timer_fire_by_ref.get(ref_key, 0) + timer_fire_by_ref.get(tm["id"], 0)
            fires = max(obs, tm["fire_count"]) if (year_filter is None or len(available_years) <= 1) else obs
            if tm["enabled"] or fires > 0:
                builtin_routines.append(
                    {
                        "kind": tm["kind"],
                        "label_zh": zh_lbl,
                        "label_en": en_lbl,
                        "enabled": tm["enabled"],
                        "fires": fires,
                    }
                )
        else:
            obs = timer_fire_by_ref.get(tm["id"], 0)
            fires = max(obs, tm["fire_count"]) if (year_filter is None or len(available_years) <= 1) else obs
            if tm["enabled"] or fires > 0:
                custom_timers.append(
                    {
                        "label": tm["topic"] or tm["text"] or tm["spec"] or "Scheduled Task",
                        "spec": tm["spec"],
                        "enabled": tm["enabled"],
                        "fires": fires,
                    }
                )
    builtin_routines.sort(key=lambda x: (-x["fires"], x["kind"]))
    custom_timers.sort(key=lambda x: (-x["fires"], x["label"]))

    # ---------------- Aggregate Peers ----------------
    active_peers = [p for p in raw_peers if p["status"] != "revoked_by_peer"]
    peer_name_by_id = {p["id"]: p["name"] for p in raw_peers}
    peer_msg_counts: Counter[str] = Counter()
    peer_in = 0
    peer_out = 0
    for pm in peer_msgs:
        peer_msg_counts[pm["peer_id"]] += 1
        if pm["direction"] == "in":
            peer_in += 1
        elif pm["direction"] == "out":
            peer_out += 1

    top_peers = [
        {
            "id": pid,
            "name": peer_name_by_id.get(pid, "Peer"),
            "messages": cnt,
        }
        for pid, cnt in peer_msg_counts.most_common(5)
    ]
    peers_section: dict[str, Any] | None = None
    if len(active_peers) > 0 or len(peer_msgs) > 0:
        peers_section = {
            "paired_count": len(active_peers),
            "messages_total": len(peer_msgs),
            "messages_in": peer_in,
            "messages_out": peer_out,
            "top_peers": top_peers,
        }

    # ---------------- Derived Summaries ----------------
    total_messages = user_messages + collie_messages
    workers_total = len(workers)
    has_data = (total_messages + workers_total + timer_fires_total + len(peer_msgs)) > 0

    sorted_dates = sorted(active_dates)
    first_date = sorted_dates[0] if sorted_dates else None
    last_date = sorted_dates[-1] if sorted_dates else None
    if first_date and last_date:
        span_days = (date.fromisoformat(last_date) - date.fromisoformat(first_date)).days + 1
    else:
        span_days = 0
    active_days = len(active_dates)
    streak = _longest_streak(active_dates)

    # Busiest day
    busiest_day: dict[str, Any] | None = None
    if day_stats:
        b_date, b_counts = max(
            day_stats.items(),
            key=lambda kv: (kv[1]["total"], kv[1]["user"] + kv[1]["collie"], kv[1]["workers"], kv[0]),
        )
        busiest_day = {
            "date": b_date,
            "total_activity": b_counts["total"],
            "messages": b_counts["user"] + b_counts["collie"],
            "user_messages": b_counts["user"],
            "collie_messages": b_counts["collie"],
            "workers": b_counts["workers"],
        }

    # Monthly series
    monthly_series: list[dict[str, Any]] = []
    if year_filter is not None:
        for m in range(1, 13):
            mk = f"{year_filter:04d}-{m:02d}"
            monthly_series.append({"key": mk, "month": m, "count": monthly_counter.get(mk, 0)})
    else:
        for mk in sorted(monthly_counter.keys()):
            monthly_series.append({"key": mk, "month": int(mk.split("-")[1]), "count": monthly_counter[mk]})

    # Topics leaderboard
    all_topic_keys = set(topic_msgs.keys()) | set(topic_workers.keys())
    topic_rows: list[dict[str, Any]] = []
    for tkey in all_topic_keys:
        disp = topic_display_votes[tkey].most_common(1)[0][0] if topic_display_votes[tkey] else tkey
        m_cnt = topic_msgs.get(tkey, 0)
        w_cnt = topic_workers.get(tkey, 0)
        topic_rows.append(
            {
                "key": tkey,
                "name": disp,
                "messages": m_cnt,
                "workers": w_cnt,
                "score": m_cnt + w_cnt * 3,
                "first_date": topic_first_date.get(tkey),
                "last_date": topic_last_date.get(tkey),
            }
        )
    topic_rows.sort(key=lambda x: (-x["score"], -x["messages"], -x["workers"], x["name"]))
    top_topics = topic_rows[:6]
    top_topic_share = (top_topics[0]["messages"] / total_messages) if (top_topics and total_messages > 0) else 0.0

    # Engines & Models leaderboard
    engines_rank = [
        {
            "name": name,
            "count": cnt,
            "share": round((cnt / workers_total) * 100, 1) if workers_total > 0 else 0.0,
        }
        for name, cnt in engine_counts.most_common(6)
    ]
    models_rank = [
        {
            "name": name,
            "count": cnt,
            "share": round((cnt / workers_total) * 100, 1) if workers_total > 0 else 0.0,
        }
        for name, cnt in model_counts.most_common(6)
    ]

    # Peak hour
    peak_hour = max(range(24), key=lambda h: hourly_counts[h]) if sum(hourly_counts) > 0 else None

    # Clean internal score fields from moments
    if latest_night is not None:
        latest_night = {k: v for k, v in latest_night.items() if not k.startswith("_")}
    if earliest_morning is not None:
        earliest_morning = {k: v for k, v in earliest_morning.items() if not k.startswith("_")}

    persona = _select_persona(
        has_data=has_data,
        span_days=span_days,
        active_days=active_days,
        user_messages=user_messages,
        total_messages=total_messages,
        hourly_counts=hourly_counts,
        workers_total=workers_total,
        max_concurrent=max_concurrent,
        longest_worker_sec=longest_worker["duration_sec"] if longest_worker else 0,
        longest_streak=streak["days"],
        timer_fires=timer_fires_total,
        peer_count=len(active_peers),
        peer_messages=len(peer_msgs),
        top_topic_share=top_topic_share,
        total_topics=len(all_topic_keys),
    )

    # Channel breakdown (only meaningful if > 1 channel or non-web channel present)
    channel_breakdown = [
        {"channel": ch, "count": cnt}
        for ch, cnt in channels.most_common()
    ]

    # Timers section (only non-null when real timers or fires exist)
    timers_section: dict[str, Any] | None = None
    if timer_fires_total > 0 or builtin_routines or custom_timers:
        timers_section = {
            "fires_total": timer_fires_total,
            "builtin_routines": builtin_routines,
            "custom_timers": custom_timers[:6],
            "custom_count": len(custom_timers),
        }

    report: dict[str, Any] = {
        "schema_version": SCHEMA_VERSION,
        "generated_at": ref_now.isoformat(timespec="seconds"),
        "year": selected_year_key,
        "available_years": [str(y) for y in available_years],
        "privacy_mode": False,
        "db_exists": db_exists,
        "has_data": has_data,
        "assistant_name": assistant_name,
        "overview": {
            "first_date": first_date,
            "last_date": last_date,
            "span_days": span_days,
            "active_days": active_days,
            "is_new_user": has_data and span_days <= 30,
            "total_messages": total_messages,
            "user_messages": user_messages,
            "collie_messages": collie_messages,
            "workers_total": workers_total,
            "total_topics": len(all_topic_keys),
            "longest_streak": streak,
            "busiest_day": busiest_day,
            "decisions_resolved": decisions_resolved,
            "claps_total": claps_total,
            "files_delivered": files_delivered,
            "channels": channel_breakdown,
        },
        "rhythm": {
            "hourly": hourly_counts,
            "heatmap": heatmap,
            "monthly": monthly_series,
            "peak_hour": peak_hour,
            "late_night_count": sum(hourly_counts[22:24]) + sum(hourly_counts[0:5]),
            "early_morning_count": sum(hourly_counts[5:10]),
            "latest_night": latest_night,
            "earliest_morning": earliest_morning,
        },
        "topics": {
            "total": len(all_topic_keys),
            "top": [
                {
                    "rank": idx + 1,
                    "key": t["key"],
                    "name": t["name"],
                    "messages": t["messages"],
                    "workers": t["workers"],
                    "first_date": t["first_date"],
                    "last_date": t["last_date"],
                }
                for idx, t in enumerate(top_topics)
            ],
        },
        "workers": {
            "total": workers_total,
            "completed": completed_workers,
            "max_concurrent": max_concurrent,
            "peak_concurrent_at": peak_conc_dt.strftime("%Y-%m-%d %H:%M") if peak_conc_dt else None,
            "engines": engines_rank,
            "models": models_rank,
            "longest": longest_worker,
            "machines": [
                {"name": name, "count": cnt}
                for name, cnt in machine_counts.most_common(5)
            ],
        },
        "timers": timers_section,
        "peers": peers_section,
        "memory": memory_stats,
        "tokens": token_usage,
        "persona": persona,
    }

    if privacy:
        return apply_privacy(report)
    return report


def apply_privacy(report: dict[str, Any]) -> dict[str, Any]:
    """Return a deep-sanitized copy of a Wrapped report with zero sensitive labels."""
    data = json.loads(json.dumps(report))
    data["privacy_mode"] = True
    data["assistant_name"] = "Collie"

    # Build deterministic topic-key -> anonymous index map
    topic_alias_map: dict[str, int] = {}

    def _topic_alias(topic_key: str | None, raw_topic: str | None) -> tuple[str, str]:
        k = (topic_key or _normalize_topic_key(raw_topic or "")).strip()
        if not k:
            return "", ""
        if k not in topic_alias_map:
            topic_alias_map[k] = len(topic_alias_map) + 1
        idx = topic_alias_map[k]
        return f"秘密牧场 #{idx}", f"Secret Pasture #{idx}"

    # 1. Topics
    topics_block = data.get("topics")
    if isinstance(topics_block, dict) and isinstance(topics_block.get("top"), list):
        for item in topics_block["top"]:
            zh, en = _topic_alias(item.get("key"), item.get("name"))
            item["key"] = f"topic-{topic_alias_map.get(item.get('key') or '', item.get('rank', 1))}"
            item["name"] = zh
            item["name_en"] = en

    # 2. Rhythm moments
    rhythm = data.get("rhythm")
    if isinstance(rhythm, dict):
        for mkey in ("latest_night", "earliest_morning"):
            moment = rhythm.get(mkey)
            if isinstance(moment, dict):
                zh, en = _topic_alias(moment.get("topic_key"), moment.get("topic"))
                moment["topic_key"] = ""
                moment["topic"] = zh
                if en:
                    moment["topic_en"] = en

    # 3. Workers
    workers_block = data.get("workers")
    if isinstance(workers_block, dict):
        longest = workers_block.get("longest")
        if isinstance(longest, dict):
            zh_t, en_t = _topic_alias(longest.get("topic_key"), longest.get("topic"))
            longest["label"] = "秘密硬仗 #1"
            longest["label_en"] = "Secret Mission #1"
            longest["topic_key"] = ""
            longest["topic"] = zh_t
            if en_t:
                longest["topic_en"] = en_t
        machines = workers_block.get("machines")
        if isinstance(machines, list):
            for idx, m in enumerate(machines, start=1):
                m["name"] = f"牧场节点 #{idx}"
                m["name_en"] = f"Pasture Node #{idx}"

    # 4. Custom timers (built-in routine labels are generic official labels)
    timers_block = data.get("timers")
    if isinstance(timers_block, dict) and isinstance(timers_block.get("custom_timers"), list):
        for idx, tm in enumerate(timers_block["custom_timers"], start=1):
            tm["label"] = f"秘密巡检 #{idx}"
            tm["label_en"] = f"Secret Routine #{idx}"
            tm["spec"] = ""

    # 5. Peers
    peers_block = data.get("peers")
    if isinstance(peers_block, dict) and isinstance(peers_block.get("top_peers"), list):
        for idx, p in enumerate(peers_block["top_peers"], start=1):
            p["id"] = f"peer-{idx}"
            p["name"] = f"隔壁狗友 #{idx}"
            p["name_en"] = f"Neighbor Pup #{idx}"

    return data
