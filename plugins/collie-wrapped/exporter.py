"""CLI terminal summary printer & standalone single-file HTML report exporter.

Zero third-party dependencies. Builds a self-contained static HTML file by
inlining the exact same frontend CSS/JS assets with the pre-computed Wrapped
JSON embedded cleanly (no server required to open the exported HTML).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

STATIC_DIR = Path(__file__).resolve().with_name("static")


def _format_duration(seconds: int, lang: str = "zh") -> str:
    if seconds < 60:
        return f"{seconds} 秒" if lang == "zh" else f"{seconds}s"
    mins, secs = divmod(seconds, 60)
    if mins < 60:
        return f"{mins} 分 {secs} 秒" if lang == "zh" else f"{mins}m {secs}s"
    hours, rem_mins = divmod(mins, 60)
    return f"{hours} 小时 {rem_mins} 分" if lang == "zh" else f"{hours}h {rem_mins}m"


def _format_int(n: int) -> str:
    return f"{int(n):,}"


def format_terminal_summary(report: dict[str, Any], lang: str = "zh") -> str:
    """Render a crisp, editorial terminal summary (no color emoji, pure ASCII/Unicode)."""
    zh = lang != "en"
    year_label = ("全部历史" if zh else "All Time") if report.get("year") == "all" else str(report.get("year"))
    ov = report.get("overview") or {}
    rhythm = report.get("rhythm") or {}
    topics = report.get("topics") or {}
    workers = report.get("workers") or {}
    timers = report.get("timers")
    peers = report.get("peers")
    tokens = report.get("tokens")
    memory = report.get("memory")
    persona = report.get("persona") or {}

    lines: list[str] = []
    privacy_tag = (" [隐私脱敏]" if zh else " [Privacy Mode]") if report.get("privacy_mode") else ""
    lines.append(f"=== Collie Wrapped · {year_label}{privacy_tag} ===")

    if not report.get("has_data"):
        lines.append(
            "当前时间范围暂无本地协作记录。" if zh else "No local collaboration records found for this timeframe."
        )
        return "\n".join(lines)

    first_d = (ov.get("first_date") or "").replace("-", ".")
    last_d = (ov.get("last_date") or "").replace("-", ".")
    if first_d and last_d:
        span_line = (
            f"相伴 {ov.get('span_days', 0)} 天 · {first_d} – {last_d}（活跃 {ov.get('active_days', 0)} 天）"
            if zh
            else f"{ov.get('span_days', 0)} days together · {first_d} – {last_d} ({ov.get('active_days', 0)} active)"
        )
        lines.append(span_line)

    title = persona.get("title_zh" if zh else "title_en") or ""
    reason = persona.get("reason_zh" if zh else "reason_en") or ""
    if title:
        lines.append(("年度称号: " if zh else "Annual Title: ") + title)
    if reason:
        lines.append(f"  {reason}")

    lines.append("")
    if zh:
        lines.append(
            f"• 对话消息: {_format_int(ov.get('total_messages', 0))} "
            f"(你 {_format_int(ov.get('user_messages', 0))} / Collie {_format_int(ov.get('collie_messages', 0))})"
        )
        lines.append(
            f"• 派出执行员: {_format_int(workers.get('total', 0))} "
            f"(最高并发 {workers.get('max_concurrent', 0)})"
        )
        streak = ov.get("longest_streak") or {}
        if streak.get("days", 0) >= 2:
            lines.append(f"• 最长连续相伴: {streak['days']} 天 ({streak.get('start')} – {streak.get('end')})")
        busiest = ov.get("busiest_day")
        if busiest:
            lines.append(
                f"• 最忙的一天: {busiest['date']} ({busiest['messages']} 条消息, {busiest['workers']} 位执行员)"
            )
    else:
        lines.append(
            f"• Messages: {_format_int(ov.get('total_messages', 0))} "
            f"(You {_format_int(ov.get('user_messages', 0))} / Collie {_format_int(ov.get('collie_messages', 0))})"
        )
        lines.append(
            f"• Workers dispatched: {_format_int(workers.get('total', 0))} "
            f"(peak parallel {workers.get('max_concurrent', 0)})"
        )
        streak = ov.get("longest_streak") or {}
        if streak.get("days", 0) >= 2:
            lines.append(f"• Longest streak: {streak['days']} days ({streak.get('start')} – {streak.get('end')})")
        busiest = ov.get("busiest_day")
        if busiest:
            lines.append(
                f"• Busiest day: {busiest['date']} ({busiest['messages']} msgs, {busiest['workers']} workers)"
            )

    engines = workers.get("engines") or []
    if engines:
        top_eng = ", ".join(f"{e['name']} ({e['share']}%)" for e in engines[:3])
        lines.append(("• 常用引擎: " if zh else "• Top engines: ") + top_eng)

    longest_w = workers.get("longest")
    if longest_w:
        lbl = longest_w.get("label" if zh else "label_en") or longest_w.get("label") or ""
        dur = _format_duration(int(longest_w.get("duration_sec", 0)), lang="zh" if zh else "en")
        lines.append(("• 最长单次任务: " if zh else "• Longest mission: ") + f"{lbl} ({dur})")

    top_topics = topics.get("top") or []
    if top_topics:
        lines.append("")
        lines.append("热门话题:" if zh else "Top Topics:")
        for t in top_topics[:5]:
            tname = t.get("name" if zh else "name_en") or t.get("name") or ""
            lines.append(f"  {t['rank']}. {tname} — {t['messages']} msgs, {t['workers']} workers")

    extras: list[str] = []
    if timers and timers.get("fires_total", 0) > 0:
        extras.append(
            f"定时巡检触发 {timers['fires_total']} 次" if zh else f"{timers['fires_total']} scheduled runs"
        )
    if peers and (peers.get("paired_count", 0) > 0 or peers.get("messages_total", 0) > 0):
        extras.append(
            f"{peers['paired_count']} 位好狗友 / {peers['messages_total']} 封跨狗消息"
            if zh
            else f"{peers['paired_count']} peers / {peers['messages_total']} cross-hub msgs"
        )
    if memory and memory.get("total_items", 0) > 0:
        extras.append(
            f"归档任务 {memory['completed_tasks']} · 笔记 {memory['notes']}"
            if zh
            else f"{memory['completed_tasks']} archived tasks · {memory['notes']} notes"
        )
    if tokens and tokens.get("total_tokens", 0) > 0:
        extras.append(
            f"本地记录 Token {_format_int(tokens['total_tokens'])}"
            if zh
            else f"{_format_int(tokens['total_tokens'])} recorded local tokens"
        )
    if rhythm.get("latest_night"):
        ln = rhythm["latest_night"]
        extras.append(
            f"最晚深夜 {ln['time']} ({ln['date']})" if zh else f"Latest night {ln['time']} ({ln['date']})"
        )
    if extras:
        lines.append("")
        lines.append(("• 其他亮点: " if zh else "• Highlights: ") + " · ".join(extras))

    return "\n".join(lines)


def _safe_inline_json(obj: Any) -> str:
    """Serialize JSON safely for embedding inside an HTML <script> tag."""
    raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    return (
        raw.replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("&", "\\u0026")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def build_standalone_html(
    reports_by_year: dict[str, dict[str, Any]],
    *,
    default_year: str,
    default_lang: str = "zh",
    privacy_locked: bool = False,
) -> str:
    """Generate a single-file offline HTML report with zero external dependencies."""
    index_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    style_css = (STATIC_DIR / "style.css").read_text(encoding="utf-8")
    theme_init_js = (STATIC_DIR / "theme-init.js").read_text(encoding="utf-8")
    i18n_js = (STATIC_DIR / "i18n.js").read_text(encoding="utf-8")
    illustrations_js = (STATIC_DIR / "illustrations.js").read_text(encoding="utf-8")
    charts_js = (STATIC_DIR / "charts.js").read_text(encoding="utf-8")
    card_js = (STATIC_DIR / "card.js").read_text(encoding="utf-8")
    app_js = (STATIC_DIR / "app.js").read_text(encoding="utf-8")

    bootstrap = {
        "standalone": True,
        "defaultYear": default_year,
        "defaultLang": default_lang,
        "privacyLocked": bool(privacy_locked),
        "reports": reports_by_year,
    }
    boot_tag = f"<script>window.__COLLIE_WRAPPED_BOOT__={_safe_inline_json(bootstrap)};</script>"

    html = index_html
    html = html.replace('<link rel="stylesheet" href="./style.css">', f"<style>\n{style_css}\n</style>")
    html = html.replace('<script src="./theme-init.js"></script>', f"<script>\n{theme_init_js}\n</script>")
    html = html.replace(
        '<script defer src="./i18n.js"></script>',
        boot_tag + f"\n<script>\n{i18n_js}\n</script>",
    )
    html = html.replace(
        '<script defer src="./illustrations.js"></script>',
        f"<script>\n{illustrations_js}\n</script>",
    )
    html = html.replace('<script defer src="./charts.js"></script>', f"<script>\n{charts_js}\n</script>")
    html = html.replace('<script defer src="./card.js"></script>', f"<script>\n{card_js}\n</script>")
    html = html.replace('<script defer src="./app.js"></script>', f"<script>\n{app_js}\n</script>")
    return html
