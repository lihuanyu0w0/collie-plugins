# Collie Wrapped (`collie-wrapped`)

**Local-only, strictly read-only Year in Review for Collie** (Linux & macOS).

Collie Wrapped reads your local `$COLLIE_HOME` (`~/.collie`) strictly read-only (`SQLite mode=ro` + `busy_timeout` + `PRAGMA query_only=ON`) and generates a private editorial annual collaboration report—complete with Story & Scroll dual reading modes, one-click **Privacy Mode** redaction for public sharing, **2× retina pure Canvas 2D PNG share card export** (Chrome + Safari/WebKit compatible), and zero-dependency CLI export.

## Highlights

- **Zero dependencies & zero telemetry**: Python 3.9+ standard library backend, zero-build HTML/CSS/JS/SVG/Canvas frontend, strictly bound to `127.0.0.1`, zero external network requests.
- **100% real local data (no fabricated estimates)**:
  - `herd.db` (`entries`, `workers`, `timers`, `triggers`, `peers`, `peer_messages`, `kv`): days together, active dates, longest streak, busiest day, 7×24 activity heatmap, 24h rhythm, latest night / earliest morning moments, human vs. Collie balance, Top topics, worker total, peak concurrency, engine & model MVP leaderboard, longest single mission, scheduled routine runs, and paired peer activity (omitted automatically when zero).
  - Optional `$COLLIE_HOME/router/memory/` (`tasks/done/`, `notes/`) and `$COLLIE_HOME/cache/token-usage.json`: included only when real local records exist; skipped otherwise.
  - Year selector (`2026`, earlier active years, or `All Time`) with warm newcomer copy for short tenures.
- **Editorial Illustrated Yearbook UX & Privacy Wax Seal**:
  - Six full-bleed illustrated acts (**Pasture Gate**, **Pasture Skyline**, **The Great Herding**, **Signposts & Trophy Shelf**, **Official Shepherd License**, **Souvenir Ticket Stub**) with Pawprint Trail progress, keyboard `←`/`→`, swipe, and Scroll mode.
  - Warm Cotton Paper (`#F7F3EB`) & Starlight Night (`#0F1419`) themes with Pasture Green (`#246A46` / `#4EC284`), Postmark Vermilion (`#C85A32`), and Wheat Gold (`#D9A74A`), plus bilingual `中文 / EN` toggle.
  - **Privacy Mode**: one click seals specific topic names, task labels, peer names, machine names, and custom timer labels into safe placeholders (`秘密牧场 #1` / `Secret Pasture #1`, `秘密硬仗 #1` / `Secret Mission #1`) with wax-seal visual tags while keeping all real numbers, cadence, concurrency records, engine shares, and your Official Shepherd License intact.
- **HD 2× Souvenir Ticket Stub PNG Export**:
  - Rendered locally at 2× DPR (`1080 × 1520` px) via pure Canvas 2D API (never `SVG foreignObject`) as a vintage perforated Collie Pasture boarding pass with bespoke Border Collie illustration, circular pawprint postmark, ruled ledger, and 24h mountain skyline — crisp and reliable on Chrome, Safari/WebKit, and Firefox.

## Install

Requires Linux or macOS, Python 3.9+, and Collie v0.4.14+.

```bash
collie plugin add https://github.com/lihuanyu0w0/collie-plugins --id collie-wrapped
collie plugin start collie-wrapped
```

Once running, open **Collie Wrapped** directly from Collie's left sidebar (proxied via `/plugins/collie-wrapped/`) or from the plugin card in Settings.

## Standalone CLI (strictly read-only)

You can also inspect your Wrapped summary or export a self-contained single-file HTML report without starting the background service:

```bash
# Print terminal annual summary
python3 plugins/collie-wrapped/service.py summary --year 2026

# Print Privacy Mode summary in English
python3 plugins/collie-wrapped/service.py summary --year all --privacy --lang en

# Export a standalone offline single-file HTML report
python3 plugins/collie-wrapped/service.py export --year 2026 --out ./collie-wrapped-2026.html

# Export a Privacy Mode offline HTML report (sensitive names stripped at build time)
python3 plugins/collie-wrapped/service.py export --year 2026 --privacy --out ./collie-wrapped-2026-private.html
```

## Security & Privacy Guarantees

- Opens `herd.db` strictly with SQLite URI `?mode=ro` + `busy_timeout=5000` + `PRAGMA query_only=ON`.
- HTTP server accepts only `GET` and `HEAD` (returns `405 Method Not Allowed` on all mutating verbs), binds strictly to `127.0.0.1`, enforces `Content-Security-Policy: default-src 'none'; script-src 'self' ...`, and verifies process identity + HMAC challenge on `/health`.
- Never reads `secrets.json`, Hub tokens, or message bodies into the report output.

## Development & Tests

```bash
collie plugin validate --strict ./plugins/collie-wrapped
pytest ./plugins/collie-wrapped/tests
```
