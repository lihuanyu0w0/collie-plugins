# Flock Overview (`task-radar`)

A zero-dependency, loopback-only (`127.0.0.1:17799`) transparent reverse proxy and unified situation view for [Collie](https://github.com/lihuanyu0w0/collie-plugins) combining a collapsible left-sidebar **Flock Overview** with synchronized right-side **Topic Lanes** (`v0.10.0`).

## Highlights (v0.10.0)

- **Collapsible Left-Sidebar Flock Overview**:
  - When collapsed, inserts a single lightweight status strip inside Collie's left rail without disturbing native navigation.
  - When expanded, folds only the middle rail list (keeping `#nav-collie`, `#nav-auto`, `#side-plugins`, and `footer.side-foot` visible) and renders an **Editorial Ink-Line Meadow Canvas** (3-zone weather sky, 1:1 cloud-sheep counts for `Pending` / `Running` / `Done`, Border Collie herding transitions, `prefers-reduced-motion` support), a read-only **Runtime Pulse Strip** (`pulse.running_tasks_count`, next timer/blocked alert, today's completions), and **one-click topic rows** with expandable **Subagent/Swarm status drawers**.
- **Synchronized Merged Topic Lanes**:
  - **16-Hue Collision-Avoiding Palette**: immutable persistent topic color registry (`collector.py` + `TopicColorRegistry`) assigns each topic a perceptually separated hue from a 16-hue circular ring, keeping left sidebar accents, right-side pastel ribbons, and topic badges 100% aligned with zero color jumps.
  - **3-Row Bottom Capsule Bar**: displays `Pending` / `Running` / `Done` capsules above the composer driven by the exact same `collector.py` snapshot and shared local archive state as the left sidebar, supporting `filter`, `dim`, or `drawer` click focus modes.
  - **Dual-Layer Draft Cache**: preserves per-scope text, quote replies, and attachments across topic switches using memory + `localStorage` + IndexedDB blob storage.
- **Single Shared SSE Stream & CPU Load Optimizations**:
  - Host `inject.js` holds a single `/_task_radar/api/stream` SSE connection and fans snapshots out to both `topic-lanes.js` (same-page `CustomEvent`) and the expanded sidebar iframe (strict same-origin `postMessage`), eliminating duplicate SSE streams when expanding.
  - `SnapshotCache` reuses pre-serialized JSON bytes when `herd.db` / `tasks/*.md` / active worker transcripts are unchanged (`unchanged_ttl_sec=5.0`), paired with fast-path secret redaction and DB-mtime-cached empty-topic worker fallback binding.
- **3-Rule Anti-Miss Retention & Reverse-Chronological Archive**:
  1. **Active Dependency Pin**: any completed/waiting topic depended on by an active (`Pending` or `Running`) topic stays pinned in **Done** until active dependents finish.
  2. **12-Hour Cooldown + Unread Highlight**: recent `chat:main` topics stay in **Done** for 12 hours, highlighting unread Collie replies alongside retention for `pinned_topics`, active one-shot timers, and open tasks.
  3. **Explicit Closure**: topics closed via `memory/tasks/done/*.md` archive cleanly unless pinned by Rule 1 or `pinned_topics`.
  - Eligible completed topics can be dismissed locally (`localStorage['taskRadar.archivedTopics.v1']`, zero server writes) and auto-restore on new messages or reactivation.

## Requirements

- Collie `>= 0.4.4`
- Python `>= 3.9` (standard library only; runs under `python3 -I` isolated mode)
- OS: Linux or macOS (`darwin`)

## Installation & Quick Start

```bash
# Install from the Collie plugin registry
collie plugin add https://github.com/lihuanyu0w0/collie-plugins --id task-radar

# Start the local loopback service (listens on 127.0.0.1:17799)
collie plugin start task-radar

# Optional: set task-radar as Collie's default web UI entrypoint
collie plugin default-web task-radar
```

Once running, open `http://127.0.0.1:17799/` or click **Open ↗** on the plugin card in Collie Hub.

### Native Bypass (`?native=1`)

Append `?native=1` to any root URL (for example, `http://127.0.0.1:17799/?native=1`) to bypass all script and stylesheet injection and pass upstream Collie Hub responses through untouched.

## Configuration

Configuration is stored at `${COLLIE_DIR}/task-radar/config.json` (defaults to `~/.collie/task-radar/config.json`). See [`config.example.json`](./config.example.json):

| Key | Default | Description |
| --- | --- | --- |
| `listen_port` | `17799` | Loopback port bound strictly to `127.0.0.1` (`1024–65535`). |
| `upstream_url` | `auto` | `"auto"` (or empty) automatically chains with any running loopback Collie UI proxy plugin (preferring Collie's `default_web_plugin`, skipping standalone dashboards and non-loopback URLs) and falls back to `http://127.0.0.1:7788`. Explicit loopback HTTP URLs are honored verbatim. |
| `fallback_upstream_url` | `http://127.0.0.1:7788` | Pre-connect failover and loop-breaker fallback upstream (native local Collie Hub). |
| `lookback_days` | `7` | Read-only lookback window in days for recent `herd.db` topics (`1–90`). |
| `sse_active_interval_sec` | `2.5` | Shared snapshot cache poll interval while state changes are active (`0.5–15`). |
| `sse_idle_interval_sec` | `5.0` | Backoff poll interval when idle (`1–30`). |
| `topic_lanes_enabled` | `true` | Enable synchronized merged Topic Lanes pastel ribbons and 3-row bottom capsule bar. |
| `tint_strength` | `balanced` | Topic ribbon wash intensity: `subtle`, `balanced`, or `vivid`. |
| `show_lane_badge` | `true` | Show a compact topic header badge on the first message of each contiguous topic run. |
| `show_quick_bar` | `true` | Show the 3-row (`Pending` / `Running` / `Done`) capsule bar above the composer. |
| `focus_mode` | `filter` | Capsule click focus behavior: `filter`, `dim`, or `drawer`. |
| `allowed_origin_ports` | `""` | Optional comma-separated loopback ports (or JSON integer list in `config.json`) allowed for cross-port `Host`/`Origin`/CORS and `frame-ancestors`. Empty (default) enforces strict same-origin. |

Note: `upstream_url="auto"` probes running loopback peers once at startup (restart `task-radar` after installing or starting a peer UI proxy), and setups running Collie Hub on a non-default port or IPv6-only loopback address should configure `fallback_upstream_url` explicitly.

After editing `config.json`, apply changes with:

```bash
collie plugin restart task-radar
```

## Security & Permissions Model

- **Transparent Proxy & Settings Write Permissions (`access: "read_write"`, `write_confirmation: "none"`)**:
  - `server.py` acts as a transparent loopback reverse proxy in front of local Collie Hub, forwarding authenticated HTTP methods (`GET`, `POST`, `PUT`, `DELETE`, `PATCH`) and WebSocket streams to the upstream and injecting deferred sidebar and Topic Lanes assets into root HTML responses (unless `?native=1` is set).
  - The merged Topic Lanes toolbar also includes an optional same-origin "Set as default homepage" action that reads and updates Collie Hub's own same-origin settings endpoint (`/api/super/settings`, issuing a `PATCH` with `{ "default_web_plugin": "task-radar" }` directly to Hub without prefixing `/plugins/task-radar` or overwriting unrelated settings) only on explicit user click.
- **Strictly Read-Only Data Collector**: `collector.py` never writes to Collie state. It opens `${COLLIE_DIR}/herd.db` exclusively with SQLite URI `mode=ro` + `PRAGMA query_only=ON`, scans only `${COLLIE_DIR}/router/memory/tasks/*.md`, and restricts `os.stat` worker activity probes strictly inside `${COLLIE_DIR}` (`transcripts/` and `panes/`). It never reads outside `${COLLIE_DIR}` and never reads `secrets.json`, `token`, `peer_card_secret`, or raw `approval_tokens.token`.
- **Loopback-Only & Strict Host/Origin Enforcement**: Binds strictly to `127.0.0.1`, accepts only loopback upstreams (`127.0.0.1`, `localhost`, `::1`), enforces loopback `Host` with port pinning to `listen_port` / `allowed_origin_ports` on every request (in both proxy and standalone modes), rejects cross-site `Sec-Fetch-Site` / untrusted `Origin` on mutating requests and WebSocket upgrades, and emits zero cross-origin CORS headers by default.
- **Pre-Connect-Only Failover**: Upstream failover happens strictly if TCP `connect()` fails before any request bytes are written; mutating methods (`POST`, `PUT`, `DELETE`, `PATCH`) are never replayed after connect.
- **Strict CSP, Zero Inline `<script>`, & Same-Origin `postMessage`**:
  - All `/_task_radar/` HTML responses send a full strict `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'`).
  - Root HTML injection uses zero inline `<script>` tags: Topic Lanes config is passed via HTML-escaped `data-tl-cfg` on the deferred `<script>` tag. When `X-Forwarded-Prefix` is set (for example, via Hub's `/plugins/task-radar/` proxy), `server.py` places a tiny synchronous external `<script src="/plugins/task-radar/_task_radar/static/proxy_prefix.js?v=0.10.0" data-proxy-prefix="/plugins/task-radar"></script>` immediately before `<head>` (setting `window.__colliePluginProxyPrefix` before Hub's `<head>` proxy shim runs so Hub's own `/api/*` calls stay on the authenticated root origin instead of returning `401`) alongside `<meta name="collie-plugin-proxy-prefix" content="...">` inside `<head>`.
  - Parent/iframe `postMessage` traffic verifies exact `ev.origin === window.location.origin` and exact `ev.source` with zero `"*"` wildcards.
- **Fail-Closed Status Probe**: `plugin.json` intentionally omits a static `web_url`. `status.py` emits `web_url` dynamically only after verifying real process UID, script path (handling paths with spaces and ` - ` on Linux and macOS), `runtime.json` `instance_id`, and live `/_task_radar/health` checks.

## License

MIT (see repository root `LICENSE`).
