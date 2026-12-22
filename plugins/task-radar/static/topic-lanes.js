/* Collie Task Radar · Merged Topic Lanes v0.10.0
 * Authoritative collector.py state + immutable 16-hue topic color registry + exact Topic Lanes visual styling.
 */
(() => {
  "use strict";

  // Instant `?native=1` escape hatch (zero DOM injection / modification)
  try {
    const qs = new URLSearchParams((window.location && window.location.search) || "");
    if (qs.get("native") === "1") return;
  } catch {}

  if (window.__COLLIE_TOPIC_LANES_LOADED__) return;
  window.__COLLIE_TOPIC_LANES_LOADED__ = true;

  function readScriptConfigAttr() {
    try {
      const cs = document.currentScript;
      const raw = cs && cs.dataset ? cs.dataset.tlCfg : "";
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function readMetaProxyPrefix() {
    try {
      const meta = document.querySelector('meta[name="collie-plugin-proxy-prefix"]');
      const content = meta ? meta.getAttribute("content") : "";
      const p = String(content || "").trim().replace(/\/+$/, "");
      if (p && p.startsWith("/") && !p.startsWith("//")) return p;
    } catch {}
    return "";
  }

  function escapeCssIdent(raw) {
    const str = String(raw == null ? "" : raw);
    if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
      return CSS.escape(str);
    }
    return str.replace(/([!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1");
  }

  function isSafeMapKey(key) {
    return typeof key === "string" && key.length > 0 && key !== "__proto__" && key !== "constructor" && key !== "prototype";
  }

  function resolveProxyPrefix(cfgPrefix) {
    const fromMeta = readMetaProxyPrefix();
    if (fromMeta) return fromMeta;
    const fromCfg = String(cfgPrefix || "").trim().replace(/\/+$/, "");
    if (fromCfg && fromCfg.startsWith("/") && !fromCfg.startsWith("//")) return fromCfg;
    try {
      if (typeof window !== "undefined" && typeof window.__colliePluginProxyPrefix === "string") {
        const p = window.__colliePluginProxyPrefix.trim().replace(/\/+$/, "");
        if (p && p.startsWith("/") && !p.startsWith("//")) return p;
      }
    } catch {}
    try {
      const pathname = (window.location && window.location.pathname) || "";
      const m = pathname.match(/^(\/plugins\/[^/]+)(?:\/|$)/);
      if (m) return m[1];
    } catch {}
    return "";
  }

  const CFG = Object.assign(
    {
      version: "0.10.0",
      pluginId: "task-radar",
      defaultEnabled: true,
      tintStrength: "balanced",
      showLaneBadge: true,
      showQuickBar: true,
      focusMode: "filter",
      proxyPrefix: "",
      apiBase: "/_task_radar",
    },
    window.__COLLIE_TOPIC_LANES_CFG__ || {},
    readScriptConfigAttr()
  );
  CFG.proxyPrefix = resolveProxyPrefix(CFG.proxyPrefix);
  if (CFG.proxyPrefix && (!CFG.apiBase || CFG.apiBase === "/_task_radar")) {
    CFG.apiBase = `${CFG.proxyPrefix}/_task_radar`;
  }

  const LANE_COUNT = 16;
  const HUE_RING_ORDER = [0, 13, 1, 14, 10, 2, 11, 3, 4, 5, 15, 6, 7, 8, 12, 9];
  const HUE_RING_POS = Object.fromEntries(HUE_RING_ORDER.map((lane, idx) => [lane, idx]));
  const LOCAL_ARCHIVE_STORAGE_KEY = "taskRadar.archivedTopics.v1";
  const LOCAL_ARCHIVE_TTL_MS = 30 * 86400 * 1000;
  const LANES = [
    { key: "pending", title: "待拍板" },
    { key: "running", title: "运行中" },
    { key: "done", title: "已完成" },
  ];
  const NATIVE_MODE_COPY = {
    zh: {
      native: ["切换为原生插件", "显示 Collie 原生界面和审批条"],
      lanes: ["恢复话题色带", "切回透明话题色带插件"],
    },
    en: {
      native: ["Switch to native plugin", "Show the native Collie interface and approval bar"],
      lanes: ["Restore Topic Lanes", "Switch back to the Topic Lanes plugin"],
    },
  };
  const NATIVE_TOPIC = ".th-pop-item[data-th-pick]";
  const LIVE_DECISION = ".decision-wrap[data-decision]:not(.is-receded):not([hidden])";
  const LIVE_CHECK = ".reply-opts[data-entry] button[data-ack]";
  const ROOT_NODES = "#app, #v-collie, #super-thread, #super-composer, #td-composer, #thread-drawer, #wd-composer, #worker-drawer, .cbox, #collie-threads-list, #pending-wrap";
  const ARCHIVE_STORAGE_KEY = "collie.topicLanes.archived.v1";
  const DRAFT_STORAGE_KEY = "collie.topicLanes.drafts.v1";
  const DRAFT_IDB_NAME = "collie-topic-lanes-drafts";
  const DRAFT_IDB_STORE = "blobs";
  const DRAFT_IDB_VERSION = 1;
  const MAX_DRAFT_SCOPES = 64;
  const MAX_DRAFT_FILES = 24;
  const MAX_IDB_BLOB_BYTES = 25 * 1024 * 1024;
  const SAY_API_RE = /(?:^|\/)api\/super\/say(?:\?|$)/;
  const WORKER_SEND_API_RE = /(?:^|\/)api\/(?:agents\/[^/?#]+\/prompt|panes\/[^/?#]+\/text)(?:\?|$)/;
  const EARLIER_API_RE = /(?:^|\/)api\/super\/earlier(?:\?|$)/;
  const EARLIER_API_PATH_RE = /(?:^|\/)api\/super\/earlier$/;
  const USER_SCROLL_DOCK_DEBOUNCE_MS = 320;
  const SCROLL_AT_BOTTOM_PX = 28;
  const ANCHOR_GUARD_MS = 220;
  const USER_DOWN_INPUT_GRACE_MS = 750;
  const WORKER_JUMP_BYPASS_MS = 4000;
  const EARLIER_GUARD_COOLDOWN_MS = 900;
  const EARLIER_GUARD_TOUCH_WAIT_MAX_MS = 1800;
  const WORKER_DRAWER_SEL = [
    ".msg-worker-row",
    ".worker-card",
  ].join(", ");
  const WORKER_GOTO_SEL = [
    "[data-goto-worker]",
    "[data-worker-jump]",
    "[data-jump-worker]",
    ".worker-jump-btn",
  ].join(", ");
  const SEARCH_HIT_SEL = [
    "#super-search-list .ss-item[data-hit-id]",
    ".ss-item[data-hit-id]",
    "[data-goto-search]",
  ].join(", ");
  const FOCUS_EMPTY_COPY = {
    zh: {
      withTitle: (title) => `当前视图窗口暂无「${title}」的消息（可能已被历史窗口裁剪）`,
      generic: "当前视图窗口暂无该话题的消息（可能已被历史窗口裁剪）",
      restore: "恢复全部消息",
    },
    en: {
      withTitle: (title) => `No messages from “${title}” in the current viewport window (may have been trimmed)`,
      generic: "No messages from this topic in the current viewport window (may have been trimmed)",
      restore: "Show all messages",
    },
  };
  const ARCHIVE_COPY = {
    zh: {
      closeTip: "归档此话题（来新消息自动恢复）",
      closeAria: (title) => `归档话题：${title}`,
      btn: (n) => `已归档 (${n})`,
      btnTip: "查看并恢复已归档话题",
      head: (n) => `已归档话题 (${n})`,
      hint: "来新消息时自动恢复",
      restoreAll: "全部恢复",
      restoreOne: "恢复",
      restoreOneAria: (title) => `恢复话题：${title}`,
    },
    en: {
      closeTip: "Archive topic (auto-restores on new messages)",
      closeAria: (title) => `Archive topic: ${title}`,
      btn: (n) => `Archived (${n})`,
      btnTip: "View and restore archived topics",
      head: (n) => `Archived topics (${n})`,
      hint: "Auto-restores on new messages",
      restoreAll: "Restore all",
      restoreOne: "Restore",
      restoreOneAria: (title) => `Restore topic: ${title}`,
    },
  };
  const DEFAULT_WEB_COPY = {
    zh: {
      setLabel: "设为默认首页",
      setTip: "设为 Collie 默认 Web 首页（免重启 Hub，可随时访问 /?native=1 切回原生页）",
      savingLabel: "设置中…",
      doneLabel: "已设为默认",
      doneTip: "已设为 Collie 默认 Web 首页（免重启 Hub），随时可访问 /?native=1 切回原生页",
      failTip: "设置失败，可在终端运行 collie plugin default-web task-radar（随时访问 /?native=1 切回原生页）",
    },
    en: {
      setLabel: "Set as home",
      setTip: "Set Task Radar + Topic Lanes as Collie default Web homepage (no Hub restart; visit /?native=1 anytime for native UI)",
      savingLabel: "Saving…",
      doneLabel: "Default set",
      doneTip: "Set as Collie default Web homepage; visit /?native=1 anytime to return to native UI",
      failTip: "Failed to save. Run `collie plugin default-web task-radar` (use /?native=1 for native UI)",
    },
  };
  const DRAFT_NOTICE_COPY = {
    zh: {
      quotaFull: "本地草稿缓存空间已满，当前草稿仅保存在内存中（刷新后可能丢失）",
      dismiss: "关闭提示",
    },
    en: {
      quotaFull: "Local draft cache is full; current drafts are kept in memory only.",
      dismiss: "Dismiss notice",
    },
  };
  const WORKER_PLACEHOLDER_TITLES = new Set([
    "进行中任务",
    "任务",
    "任务抽屉",
    "加载中",
    "加载中…",
    "加载中...",
    "active task",
    "running task",
    "task",
    "loading",
    "loading…",
    "loading...",
  ]);
  const WORKER_LINK_SEL = [
    "[data-open-worker]",
    "[data-side-worker]",
    "[data-rail-worker]",
    "[data-worker]",
    "[data-td-worker]",
    "[data-np-worker]",
    "[data-tm-open-worker]",
    'a[href^="#/w/"]',
    'a[href^="#/p/"]',
    'a[href^="#/h/"]',
  ].join(", ");

  const SVG_NS = "http://www.w3.org/2000/svg";
  const ICON_SPECS = {
    "eye-off": {
      viewBox: "0 0 24 24",
      nodes: [
        ["path", { d: "M3 3l18 18" }],
        ["path", { d: "M10.6 10.7a2.5 2.5 0 0 0 3.4 3.4" }],
        ["path", { d: "M9.4 5.2A10.2 10.2 0 0 1 12 4.9c5.2 0 9.1 3.7 10 7.1a11 11 0 0 1-2.5 4.2" }],
        ["path", { d: "M6.4 6.5A10.8 10.8 0 0 0 2 12c.9 3.4 4.8 7.1 10 7.1 1.6 0 3.1-.4 4.4-1" }],
      ],
    },
    drawer: {
      viewBox: "0 0 24 24",
      nodes: [
        ["rect", { x: "3.5", y: "4.5", width: "17", height: "15", rx: "2.5" }],
        ["path", { d: "M14.5 4.5v15" }],
      ],
    },
    "chev-up": {
      viewBox: "0 0 24 24",
      className: "tl-chev",
      nodes: [["path", { d: "M7 14l5-5 5 5" }]],
    },
    close: {
      viewBox: "0 0 12 12",
      nodes: [["path", { d: "M3 3l6 6M9 3l-6 6" }]],
    },
  };

  function createSvgIcon(name) {
    const spec = ICON_SPECS[name];
    const svg = document.createElementNS(SVG_NS, "svg");
    if (!spec) return svg;
    svg.setAttribute("viewBox", spec.viewBox);
    svg.setAttribute("aria-hidden", "true");
    if (spec.className) svg.setAttribute("class", spec.className);
    for (const [tag, attrs] of spec.nodes) {
      const child = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        child.setAttribute(k, v);
      }
      svg.appendChild(child);
    }
    return svg;
  }

  // Keep disable state strictly in-memory for the current page session so
  // closing completely removes all injected UI/observers without trapping reload.
  let enabled = !!CFG.defaultEnabled;

  // Authoritative `task-radar` collector.py state & immutable topic color registry
  let collectorSnapshot = null;
  let collectorFallbackFetchTimer = 0;
  let lastRenderedGroups = { pending: [], running: [], done: [] };
  let sharedLocalArchivedDisplay = [];

  let focusedRoot = "";
  let focusedSeenInNative = false;
  let focusedFallbackTopic = null;
  let unfocusedScrollTop = 0;
  let dockExpanded = false;
  let archiveOpen = false;
  let rafId = 0;
  let listenersBound = false;
  let dockEl = null;
  let dockControls = null;
  let focusEmptyEl = null;
  let topics = new Map();
  let assignedLanes = new Map();
  let archivedTopics = new Map();
  let latestSnapshots = new Map();
  let defaultWebState = "unknown"; // unknown | unset | saving | just_set | already_default | unavailable
  let defaultWebHideTimer = 0;
  let defaultWebError = false;
  let doneScrollLeft = 0;
  let nativeSelection = "";
  let nativeMode = false;
  let pulseTimer = 0;
  let pulsedRow = null;
  let threadObserver = null;
  let listObserver = null;
  let pendingObserver = null;
  let rootObserver = null;
  let scrollResizeObserver = null;
  let observedThreadEl = null;
  let observedListEl = null;
  let observedPendingEl = null;
  let observedScrollerEl = null;
  let observedRootEl = null;
  let rootObserverTimer = 0;
  let loadMoreGuardEl = null;
  let loadMoreRawFn = undefined;
  let loadMoreHadOwnProp = false;
  let workerJumpBypassUntil = 0;
  let guardedEarlierCooldownUntil = 0;
  let guardedEarlierWaiters = [];
  let topicSelectScrollRaf = 0;
  let scrollAnchorRaf = 0;
  let lastAnchorChildIndex = -1;
  let userGestureSeq = 0;
  let userScrollActiveUntil = 0;
  let userTouchActive = false;
  let lastTouchY = null;
  let lastTouchDir = 0;
  let userPointerActive = false;
  let userScrollbarDragging = false;
  let windowPointerMoveBound = false;
  let lastUserInputAt = 0;
  let lastUserDownInputAt = 0;
  let lastScrollerTop = 0;
  let lastUserAnchor = null;
  let pendingAnchorGuard = null;
  let anchorGuardRaf = 0;
  let resizeGuardUntil = 0;
  let dockDeferredTimer = 0;
  let dockDeferredPending = false;
  let ownScrollWriteDepth = 0;
  let ownScrollWriteUntil = 0;

  function getLang() {
    return /^en\b/i.test(document.documentElement.lang || "") ? "en" : "zh";
  }

  function parseTimestampMs(raw) {
    const text = String(raw || "").trim();
    if (!text) return 0;
    const ymd = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[T\s,]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (ymd) {
      const ms = new Date(
        Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]),
        Number(ymd[4]), Number(ymd[5]), Number(ymd[6] || 0)
      ).getTime();
      return Number.isFinite(ms) ? ms : 0;
    }
    const parsed = Date.parse(text);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function getRowEntryId(row) {
    if (!row) return "";
    const message = row.classList.contains("say") || row.classList.contains("mine");
    return ((message && row.querySelector(".msg[data-id]")?.dataset.id) || row.dataset.id || "").trim();
  }

  function getRowTimestampMs(row) {
    if (!row) return 0;
    const msg = row.querySelector(":scope > .msg");
    const raw = msg?.dataset.tlSavedTitle || msg?.getAttribute("title") || row.dataset.time || "";
    return parseTimestampMs(raw);
  }

  function loadArchivedTopics() {
    const map = new Map();
    try {
      const raw = window.localStorage.getItem(ARCHIVE_STORAGE_KEY);
      if (!raw) return map;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return map;
      for (const rootId of Object.keys(parsed)) {
        if (!Object.prototype.hasOwnProperty.call(parsed, rootId) || !isSafeMapKey(rootId)) continue;
        const entry = parsed[rootId];
        if (!entry || typeof entry !== "object") continue;
        const knownIds = Array.isArray(entry.knownIds)
          ? entry.knownIds.filter((id) => typeof id === "string" && id.trim()).slice(-64)
          : [];
        const latestId = typeof entry.latestId === "string" ? entry.latestId.trim() : "";
        if (latestId && !knownIds.includes(latestId)) knownIds.push(latestId);
        map.set(rootId, {
          rootId,
          title: cleanLabel(entry.title, 36) || `话题 ${rootId.slice(0, 6)}`,
          fullTitle: cleanLabel(entry.fullTitle || entry.title, Infinity) || "",
          lane: Number.isInteger(entry.lane) && entry.lane >= 0 && entry.lane < LANE_COUNT
            ? entry.lane
            : hashTopicLane(rootId),
          archivedAt: Number.isFinite(entry.archivedAt) ? entry.archivedAt : Date.now(),
          latestId,
          latestTime: Number.isFinite(entry.latestTime) ? entry.latestTime : 0,
          knownIds,
          rowCount: Number.isFinite(entry.rowCount) ? entry.rowCount : 0,
          timeText: typeof entry.timeText === "string" ? entry.timeText : "",
        });
      }
    } catch {}
    return map;
  }

  function saveArchivedTopics() {
    try {
      if (!archivedTopics.size) {
        window.localStorage.removeItem(ARCHIVE_STORAGE_KEY);
        return;
      }
      const payload = Object.create(null);
      for (const [rootId, entry] of archivedTopics) {
        if (!isSafeMapKey(rootId)) continue;
        payload[rootId] = entry;
      }
      window.localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {}
  }

  function shouldAutoRestore(archived, snap) {
    if (!archived || !snap) return false;
    const known = archived.knownIds || [];
    if (known.length > 0) {
      if (snap.latestId && !known.includes(snap.latestId)) return true;
      if (snap.nativeLatestId && !known.includes(snap.nativeLatestId)) return true;
    } else if (snap.latestId && archived.latestId && snap.latestId !== archived.latestId) {
      return true;
    }
    if (snap.latestTime > 0) {
      if (archived.latestTime > 0 && snap.latestTime > archived.latestTime) return true;
      if (!archived.latestId && known.length === 0 && !archived.latestTime && snap.latestTime > archived.archivedAt) {
        return true;
      }
    }
    if (!archived.latestId && known.length === 0 && !archived.latestTime) {
      if (snap.rowCount > archived.rowCount) return true;
      if (archived.timeText && snap.timeText && snap.timeText !== archived.timeText) return true;
    } else if (snap.lastRowHasNoId && snap.rowCount > archived.rowCount) {
      return true;
    }
    return false;
  }

  function normCollectorKey(raw) {
    return String(raw || "")
      .toLowerCase()
      .replace(/[\s\[\]【】()（）「」『』:：\-_·—/|.,，。!！?？]+/g, "");
  }

  function normalizeCollectorBucket(rawTopic) {
    const raw = String(
      (rawTopic && typeof rawTopic === "object" ? (rawTopic.bucket || rawTopic.state) : rawTopic) || ""
    ).trim().toLowerCase();
    if (raw === "pending" || raw === "requires_action" || raw === "action") return "pending";
    if (raw === "running" || raw === "active") return "running";
    if (raw === "archived") return "archived";
    return "done";
  }

  function normalizeEpochSec(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n > 1e12 ? n / 1000 : n;
  }

  function isNewerEntryId(curId, recId) {
    const cur = String(curId || "").trim();
    const rec = String(recId || "").trim();
    if (!cur || !rec || cur === rec) return false;
    const mCur = cur.match(/^([a-z]+)(\d+)$/i);
    const mRec = rec.match(/^([a-z]+)(\d+)$/i);
    if (mCur && mRec && mCur[1].toLowerCase() === mRec[1].toLowerCase()) {
      return Number(mCur[2]) > Number(mRec[2]);
    }
    return true;
  }

  function isSharedArchiveExpired(rec, nowMs = Date.now()) {
    if (!rec || typeof rec !== "object") return true;
    const rawArchivedAt = Number(rec.archivedAt);
    if (!Number.isFinite(rawArchivedAt) || rawArchivedAt <= 0) return false;
    const archivedAtMs = rawArchivedAt > 1e12 ? rawArchivedAt : rawArchivedAt * 1000;
    return nowMs - archivedAtMs > LOCAL_ARCHIVE_TTL_MS;
  }

  function readSharedLocalArchiveMap() {
    const out = Object.create(null);
    try {
      const raw = window.localStorage.getItem(LOCAL_ARCHIVE_STORAGE_KEY);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return out;
      for (const k of Object.keys(parsed)) {
        if (!Object.prototype.hasOwnProperty.call(parsed, k) || !isSafeMapKey(k)) continue;
        out[k] = parsed[k];
      }
      return out;
    } catch {
      return out;
    }
  }

  function writeSharedLocalArchiveMap(mapObj) {
    try {
      const clean = Object.create(null);
      if (mapObj && typeof mapObj === "object" && !Array.isArray(mapObj)) {
        for (const k of Object.keys(mapObj)) {
          if (!Object.prototype.hasOwnProperty.call(mapObj, k) || !isSafeMapKey(k)) continue;
          clean[k] = mapObj[k];
        }
      }
      window.localStorage.setItem(LOCAL_ARCHIVE_STORAGE_KEY, JSON.stringify(clean));
    } catch {}
  }

  function notifySharedArchiveChanged() {
    try {
      if (typeof window.CustomEvent === "function" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(
          new window.CustomEvent("task-radar:archive-changed", { detail: { source: "topic-lanes" } })
        );
      }
    } catch {}
  }

  function getCollectorArchiveKey(topicObj) {
    if (!topicObj) return "";
    if (typeof topicObj === "string") {
      return normCollectorKey(topicObj) || String(topicObj).trim();
    }
    const label = String(topicObj.title || topicObj.topic || "").replace(/\s+/g, " ").trim();
    const nk = normCollectorKey(label);
    if (nk) return nk;
    return String(topicObj.id || topicObj.root_id || "").trim();
  }

  function hasActiveDependents(topicObj) {
    if (!topicObj || typeof topicObj !== "object") return false;
    if (topicObj.pinned_by_active_dep) return true;
    const dep = topicObj.depended_by_active;
    if (Array.isArray(dep)) return dep.length > 0;
    if (Array.isArray(topicObj.depended_by)) {
      return topicObj.depended_by.some((d) => {
        const b = normalizeCollectorBucket(d && d.bucket);
        return b === "pending" || b === "running";
      });
    }
    return false;
  }

  function applyCollectorLocalArchiveOverlay(rawSnap, nowMs = Date.now()) {
    const store = readSharedLocalArchiveMap();
    let storeDirty = false;
    for (const k of Object.keys(store)) {
      if (!Object.prototype.hasOwnProperty.call(store, k)) continue;
      if (isSharedArchiveExpired(store[k], nowMs)) {
        delete store[k];
        storeDirty = true;
      }
    }
    if (!rawSnap || !Array.isArray(rawSnap.topics)) {
      if (storeDirty) writeSharedLocalArchiveMap(store);
      return { topics: [], locallyArchived: [] };
    }
    const outTopics = [];
    const locallyArchived = [];
    for (const rawTopic of rawSnap.topics) {
      if (!rawTopic || typeof rawTopic !== "object") continue;
      const rawBucket = normalizeCollectorBucket(rawTopic);
      const key = getCollectorArchiveKey(rawTopic);
      const rec =
        key &&
        Object.prototype.hasOwnProperty.call(store, key) &&
        store[key] &&
        typeof store[key] === "object"
          ? store[key]
          : null;

      if (rec) {
        if (rawBucket === "archived") {
          delete store[key];
          storeDirty = true;
          outTopics.push(Object.assign({}, rawTopic, { _effective_bucket: "archived" }));
          continue;
        }
        if (rawBucket === "pending" || rawBucket === "running") {
          delete store[key];
          storeDirty = true;
          outTopics.push(Object.assign({}, rawTopic, { _effective_bucket: rawBucket }));
          continue;
        }
        if (rawBucket === "done") {
          const curLastAt = normalizeEpochSec(
            rawTopic.last_at_ts !== undefined && rawTopic.last_at_ts !== null
              ? rawTopic.last_at_ts
              : rawTopic._last_at
          );
          const nb = rawTopic.notebook && typeof rawTopic.notebook === "object" ? rawTopic.notebook : null;
          const curEntryId = String(rawTopic.latest_entry_id || (nb && nb.latest_entry_id) || "").trim();
          const recLastAt = normalizeEpochSec(rec.lastAt);
          const recArchivedAt = normalizeEpochSec(rec.archivedAt);
          const recEntryId = String(rec.latestEntryId || "").trim();

          const hasNewerTs =
            recLastAt > 0
              ? curLastAt > recLastAt
              : curLastAt > 0 && recArchivedAt > 0 && curLastAt > recArchivedAt;
          const olderThanArchiveWithoutPrevTs =
            recLastAt === 0 && curLastAt > 0 && recArchivedAt > 0 && curLastAt <= recArchivedAt;
          const hasNewerEntry =
            !olderThanArchiveWithoutPrevTs && isNewerEntryId(curEntryId, recEntryId);

          if (hasNewerTs || hasNewerEntry || rawTopic.pinned_by_active_dep || hasActiveDependents(rawTopic)) {
            delete store[key];
            storeDirty = true;
            outTopics.push(Object.assign({}, rawTopic, { _effective_bucket: "done" }));
            continue;
          }
          if ((!recLastAt && curLastAt > 0) || (!recEntryId && curEntryId)) {
            store[key] = Object.assign({}, rec, {
              lastAt: recLastAt || curLastAt,
              latestEntryId: recEntryId || curEntryId,
            });
            storeDirty = true;
          }
          const wrapped = Object.assign({}, rawTopic, {
            _effective_bucket: "archived",
            _locally_archived: true,
            _local_archive_key: key,
            _archived_at_ms: recArchivedAt > 0 ? recArchivedAt * 1000 : nowMs,
          });
          outTopics.push(wrapped);
          locallyArchived.push(wrapped);
          continue;
        }
      }
      outTopics.push(Object.assign({}, rawTopic, { _effective_bucket: rawBucket }));
    }
    if (storeDirty) writeSharedLocalArchiveMap(store);
    return { topics: outTopics, locallyArchived };
  }

  function archiveTopic(rootId) {
    if (!rootId) return;
    const topic = topics.get(rootId);
    if (collectorSnapshot && topic?.collectorTopic) {
      const ct = topic.collectorTopic;
      if (normalizeCollectorBucket(ct) !== "done" || hasActiveDependents(ct)) {
        return;
      }
      const key = getCollectorArchiveKey(ct);
      if (!key) return;
      const nb = ct.notebook && typeof ct.notebook === "object" ? ct.notebook : null;
      const store = readSharedLocalArchiveMap();
      store[key] = {
        title: String(ct.title || ct.topic || ct.id || key).replace(/\s+/g, " ").trim(),
        archivedAt: Math.floor(Date.now() / 1000),
        lastAt: normalizeEpochSec(ct.last_at_ts !== undefined ? ct.last_at_ts : ct._last_at),
        latestEntryId: String(ct.latest_entry_id || (nb && nb.latest_entry_id) || "").trim(),
      };
      writeSharedLocalArchiveMap(store);
      notifySharedArchiveChanged();
      if (focusedRoot === rootId) {
        clearFocus();
      } else {
        syncAll({ immediateDock: true });
      }
      return;
    }
    const snap = latestSnapshots.get(rootId);
    const knownIds = [];
    for (const id of snap?.knownIds || []) {
      if (id && !knownIds.includes(id)) knownIds.push(id);
    }
    const latestId = snap?.latestId || snap?.nativeLatestId || topic?.latestId || "";
    if (latestId && !knownIds.includes(latestId)) knownIds.push(latestId);
    archivedTopics.set(rootId, {
      rootId,
      title: topic?.title || snap?.title || `话题 ${rootId.slice(0, 6)}`,
      fullTitle: topic?.fullTitle || snap?.fullTitle || topic?.title || "",
      lane: topic?.lane ?? snap?.lane ?? hashTopicLane(rootId),
      archivedAt: Date.now(),
      latestId,
      latestTime: snap?.latestTime || 0,
      knownIds: knownIds.slice(-64),
      rowCount: snap?.rowCount || 0,
      timeText: topic?.timeText || snap?.timeText || "",
    });
    saveArchivedTopics();
    if (focusedRoot === rootId) {
      clearFocus();
    } else {
      syncAll({ immediateDock: true });
    }
  }

  function restoreTopic(rootId) {
    if (!rootId) return;
    if (collectorSnapshot) {
      const store = readSharedLocalArchiveMap();
      const targetKey = Object.prototype.hasOwnProperty.call(store, rootId)
        ? rootId
        : normCollectorKey(rootId);
      if (targetKey && Object.prototype.hasOwnProperty.call(store, targetKey)) {
        delete store[targetKey];
        writeSharedLocalArchiveMap(store);
        if (Object.keys(store).length === 0) archiveOpen = false;
        notifySharedArchiveChanged();
        syncAll({ immediateDock: true });
        return;
      }
    }
    if (!archivedTopics.has(rootId)) return;
    archivedTopics.delete(rootId);
    if (!archivedTopics.size) archiveOpen = false;
    saveArchivedTopics();
    syncAll({ immediateDock: true });
  }

  function restoreAllTopics() {
    if (collectorSnapshot) {
      const store = readSharedLocalArchiveMap();
      if (Object.keys(store).length > 0) {
        writeSharedLocalArchiveMap({});
        archiveOpen = false;
        notifySharedArchiveChanged();
        syncAll({ immediateDock: true });
        return;
      }
    }
    if (!archivedTopics.size) return;
    archivedTopics.clear();
    archiveOpen = false;
    saveArchivedTopics();
    syncAll({ immediateDock: true });
  }

  archivedTopics = loadArchivedTopics();

  /* ==========================================================================
     Dual-Layer Draft Cache (Memory + localStorage + IndexedDB + Blob URL Pool)
     ========================================================================== */

  let draftFileSeq = 0;
  let draftChipSeq = 0;

  function nextDraftFileId() {
    draftFileSeq += 1;
    return `df_${Date.now().toString(36)}_${draftFileSeq.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function isUnpreviewableImageMime(mime) {
    const m = String(mime || "").toLowerCase();
    return m === "image/heic" || m === "image/heif" || m === "image/tiff";
  }

  function isImageDescriptor(name, mime, explicit) {
    if (explicit) return true;
    const m = String(mime || "").toLowerCase();
    if (m.startsWith("image/")) return true;
    return /\.(?:png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/i.test(String(name || ""));
  }

  function isDraftEmpty(draft) {
    if (!draft) return true;
    const hasText = typeof draft.text === "string" && draft.text.length > 0;
    const hasQuote = !!(draft.quote && (draft.quote.entryId || draft.quote.text || draft.quote.excerptText));
    const hasFiles = Array.isArray(draft.files) && draft.files.length > 0;
    return !hasText && !hasQuote && !hasFiles;
  }

  const BlobUrls = (() => {
    const owned = new Map();
    const byForm = new WeakMap();

    function setFor(form) {
      let s = byForm.get(form);
      if (!s) {
        s = new Set();
        byForm.set(form, s);
      }
      return s;
    }

    function create(form, blob, scopeKey = "", fileId = "") {
      if (!blob || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return "";
      try {
        const url = URL.createObjectURL(blob);
        if (!url) return "";
        owned.set(url, {
          form: form || null,
          scopeKey: String(scopeKey || ""),
          fileId: String(fileId || ""),
        });
        if (form) setFor(form).add(url);
        return url;
      } catch {
        return "";
      }
    }

    function revoke(url) {
      if (!url || !owned.has(url)) return;
      const meta = owned.get(url);
      owned.delete(url);
      if (meta?.form) {
        const formSet = byForm.get(meta.form);
        if (formSet) formSet.delete(url);
      }
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }

    function collectInUseUrls(form) {
      const inUse = new Set();
      if (!form) return inUse;
      if (Array.isArray(form._files)) {
        for (const f of form._files) {
          if (f && f.thumb) inUse.add(f.thumb);
        }
      }
      for (const img of form.querySelectorAll(".files img.fi-thumb[src]")) {
        const src = img.getAttribute("src");
        if (src) inUse.add(src);
      }
      return inUse;
    }

    function revokeFormUnused(form, opts = {}) {
      if (!form) return;
      const formSet = byForm.get(form);
      if (!formSet || !formSet.size) return;
      const inUse = collectInUseUrls(form);
      const excludeUrls = opts.excludeUrls instanceof Set ? opts.excludeUrls : null;
      const onlyScope = typeof opts.scopeKey === "string" && opts.scopeKey ? opts.scopeKey : "";
      for (const url of Array.from(formSet)) {
        if (inUse.has(url)) continue;
        if (excludeUrls && excludeUrls.has(url)) continue;
        if (onlyScope) {
          const meta = owned.get(url);
          if (meta && meta.scopeKey && meta.scopeKey !== onlyScope) continue;
        }
        revoke(url);
      }
    }

    function revokeAllForForm(form, opts = {}) {
      if (!form) return;
      const formSet = byForm.get(form);
      if (!formSet || !formSet.size) return;
      const targetScope = typeof opts.scopeKey === "string" ? opts.scopeKey : "";
      const targetFileIds = opts.fileIds instanceof Set
        ? opts.fileIds
        : Array.isArray(opts.fileIds)
          ? new Set(opts.fileIds.filter(Boolean))
          : null;
      const targetUrls = opts.urls instanceof Set
        ? opts.urls
        : Array.isArray(opts.urls)
          ? new Set(opts.urls.filter(Boolean))
          : null;
      const excludeUrls = opts.excludeUrls instanceof Set ? opts.excludeUrls : null;
      const inUse = opts.respectInUse ? collectInUseUrls(form) : null;
      const hasFileFilter = targetFileIds !== null || targetUrls !== null;

      for (const url of Array.from(formSet)) {
        if (inUse && inUse.has(url)) continue;
        if (excludeUrls && excludeUrls.has(url)) continue;
        const meta = owned.get(url);
        if (targetScope && meta?.scopeKey !== targetScope) continue;
        if (hasFileFilter) {
          const matchId = !!(targetFileIds && meta?.fileId && targetFileIds.has(meta.fileId));
          const matchUrl = !!(targetUrls && targetUrls.has(url));
          if (!matchId && !matchUrl) continue;
        }
        revoke(url);
      }
    }

    function migrateScope(oldKey, newKey) {
      if (!oldKey || !newKey || oldKey === newKey) return;
      for (const meta of owned.values()) {
        if (meta && meta.scopeKey === oldKey) {
          meta.scopeKey = newKey;
        }
      }
    }

    function revokeDetachedThumb(fileObj) {
      if (!fileObj || !fileObj.thumb) return;
      const url = fileObj.thumb;
      fileObj.thumb = "";
      if (owned.has(url)) {
        revoke(url);
        return;
      }
      if (typeof url === "string" && url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      }
    }

    function count() {
      return owned.size;
    }

    return { create, revoke, revokeFormUnused, revokeAllForForm, migrateScope, revokeDetachedThumb, count };
  })();

  let quotaNoticeShown = false;
  let quotaNoticeEl = null;
  let quotaNoticeTimer = 0;

  function isQuotaExceededError(err) {
    if (!err) return false;
    const name = String(err.name || "");
    if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED") return true;
    if (err.code === 22 || err.code === 1014) return true;
    return /quota/i.test(String(err.message || ""));
  }

  function clearQuotaNotice() {
    if (quotaNoticeTimer) {
      clearTimeout(quotaNoticeTimer);
      quotaNoticeTimer = 0;
    }
    if (quotaNoticeEl) {
      try {
        quotaNoticeEl.remove();
      } catch {}
      quotaNoticeEl = null;
    }
    const stray = document.getElementById("tl-quota-notice");
    if (stray) stray.remove();
  }

  function notifyDraftQuotaOnce() {
    if (quotaNoticeShown) return;
    quotaNoticeShown = true;
    if (!enabled || typeof document === "undefined" || !document.body) return;
    clearQuotaNotice();
    const copy = DRAFT_NOTICE_COPY[getLang()] || DRAFT_NOTICE_COPY.zh;
    const el = document.createElement("div");
    el.id = "tl-quota-notice";
    el.className = "tl-notice";
    el.dataset.tlOwned = "1";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");

    const textEl = document.createElement("span");
    textEl.className = "tl-notice-text";
    textEl.textContent = copy.quotaFull;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "tl-notice-close";
    closeBtn.setAttribute("aria-label", copy.dismiss);
    closeBtn.title = copy.dismiss;
    closeBtn.appendChild(createSvgIcon("close"));
    closeBtn.addEventListener("click", () => clearQuotaNotice());

    el.append(textEl, closeBtn);
    const host = dockEl?.parentElement
      || document.getElementById("super-composer")
      || document.body;
    if (dockEl && dockEl.parentElement === host) {
      host.insertBefore(el, dockEl);
    } else if (host.firstChild) {
      host.insertBefore(el, host.firstChild);
    } else {
      host.append(el);
    }
    quotaNoticeEl = el;
    quotaNoticeTimer = setTimeout(() => clearQuotaNotice(), 7000);
  }

  const DraftStore = (() => {
    const mem = new Map();
    const persistedBlobIds = new Set();
    let dbPromise = null;
    let dbInstance = null;
    let idbDisabled = false;
    let metaLoadedOk = false;

    function disableIdb() {
      idbDisabled = true;
      dbPromise = null;
      if (dbInstance) {
        try {
          dbInstance.close();
        } catch {}
        dbInstance = null;
      }
    }

    function isIdbFatalError(err) {
      if (!err || isQuotaExceededError(err)) return false;
      const name = String(err.name || "");
      return name === "InvalidStateError"
        || name === "UnknownError"
        || name === "VersionError"
        || name === "SecurityError"
        || name === "NotFoundError"
        || name === "ReadOnlyError"
        || name === "TransactionInactiveError";
    }

    function openDB() {
      if (idbDisabled) return Promise.resolve(null);
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve) => {
        try {
          const idb = window.indexedDB;
          if (!idb || typeof idb.open !== "function") {
            disableIdb();
            resolve(null);
            return;
          }
          const req = idb.open(DRAFT_IDB_NAME, DRAFT_IDB_VERSION);
          req.onupgradeneeded = () => {
            try {
              const db = req.result;
              if (!db.objectStoreNames.contains(DRAFT_IDB_STORE)) {
                db.createObjectStore(DRAFT_IDB_STORE, { keyPath: "id" });
              }
            } catch (err) {
              if (isQuotaExceededError(err)) notifyDraftQuotaOnce();
              else disableIdb();
            }
          };
          req.onsuccess = () => {
            const db = req.result || null;
            if (!db) {
              disableIdb();
              resolve(null);
              return;
            }
            dbInstance = db;
            try {
              db.onversionchange = () => disableIdb();
              db.onclose = () => disableIdb();
            } catch {}
            resolve(db);
          };
          req.onerror = () => {
            if (isQuotaExceededError(req.error)) notifyDraftQuotaOnce();
            disableIdb();
            resolve(null);
          };
          req.onblocked = () => {
            disableIdb();
            resolve(null);
          };
        } catch (err) {
          if (isQuotaExceededError(err)) notifyDraftQuotaOnce();
          disableIdb();
          resolve(null);
        }
      });
      return dbPromise;
    }

    async function idbPutBlob(id, scopeKey, fileMeta, blob) {
      if (!id || !blob || idbDisabled) return false;
      if (typeof blob.size === "number" && blob.size > MAX_IDB_BLOB_BYTES) return false;
      const db = await openDB();
      if (!db || idbDisabled) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(DRAFT_IDB_STORE, "readwrite");
          tx.objectStore(DRAFT_IDB_STORE).put({
            id,
            scopeKey,
            name: fileMeta.name || "",
            mime: fileMeta.mime || blob.type || "",
            size: fileMeta.size || blob.size || 0,
            blob,
            updatedAt: Date.now(),
          });
          tx.oncomplete = () => {
            persistedBlobIds.add(id);
            resolve(true);
          };
          const onFail = (ev) => {
            const err = tx.error || ev?.target?.error || null;
            if (isQuotaExceededError(err)) notifyDraftQuotaOnce();
            else if (isIdbFatalError(err)) disableIdb();
            resolve(false);
          };
          tx.onerror = onFail;
          tx.onabort = onFail;
        } catch (err) {
          if (isQuotaExceededError(err)) notifyDraftQuotaOnce();
          else if (isIdbFatalError(err)) disableIdb();
          resolve(false);
        }
      });
    }

    async function idbGetBlob(id) {
      if (!id || idbDisabled) return null;
      const db = await openDB();
      if (!db || idbDisabled) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(DRAFT_IDB_STORE, "readonly");
          const req = tx.objectStore(DRAFT_IDB_STORE).get(id);
          req.onsuccess = () => {
            const rec = req.result;
            resolve(rec && rec.blob instanceof Blob ? rec.blob : null);
          };
          req.onerror = () => {
            if (isIdbFatalError(req.error || tx.error)) disableIdb();
            resolve(null);
          };
        } catch (err) {
          if (isIdbFatalError(err)) disableIdb();
          resolve(null);
        }
      });
    }

    async function idbDeleteBlobs(ids) {
      if (!ids || !ids.length || idbDisabled) return;
      for (const id of ids) persistedBlobIds.delete(id);
      const db = await openDB();
      if (!db || idbDisabled) return;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(DRAFT_IDB_STORE, "readwrite");
          const store = tx.objectStore(DRAFT_IDB_STORE);
          for (const id of ids) {
            if (id) store.delete(id);
          }
          tx.oncomplete = () => resolve();
          const onFail = () => {
            if (isIdbFatalError(tx.error)) disableIdb();
            resolve();
          };
          tx.onerror = onFail;
          tx.onabort = onFail;
        } catch (err) {
          if (isIdbFatalError(err)) disableIdb();
          resolve();
        }
      });
    }

    async function pruneOrphanBlobs() {
      // Never prune IndexedDB blobs unless localStorage metadata was confirmed readable.
      if (!metaLoadedOk || idbDisabled) return false;
      const db = await openDB();
      if (!db || idbDisabled) return false;
      const valid = new Set();
      for (const entry of mem.values()) {
        for (const f of entry.files || []) {
          if (f && f.id) valid.add(f.id);
        }
      }
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(DRAFT_IDB_STORE, "readwrite");
          const store = tx.objectStore(DRAFT_IDB_STORE);
          const req = store.getAllKeys();
          req.onsuccess = () => {
            const keys = Array.isArray(req.result) ? req.result : [];
            for (const key of keys) {
              if (!valid.has(key)) store.delete(key);
            }
          };
          tx.oncomplete = () => resolve(true);
          const onFail = () => {
            if (isIdbFatalError(tx.error)) disableIdb();
            resolve(false);
          };
          tx.onerror = onFail;
          tx.onabort = onFail;
        } catch (err) {
          if (isIdbFatalError(err)) disableIdb();
          resolve(false);
        }
      });
    }

    function sanitizeQuote(raw) {
      if (!raw || typeof raw !== "object") return null;
      const entryId = typeof raw.entryId === "string" ? raw.entryId.trim() : "";
      const replyTo = typeof raw.replyTo === "string" ? raw.replyTo.trim() : "";
      const text = typeof raw.text === "string" ? raw.text : "";
      const excerptText = typeof raw.excerptText === "string" ? raw.excerptText : "";
      if (!entryId && !replyTo && !text && !excerptText) return null;
      return {
        entryId,
        ...(replyTo ? { replyTo } : {}),
        who: typeof raw.who === "string" ? raw.who : "",
        topic: typeof raw.topic === "string" ? raw.topic : "",
        text,
        excerpt: !!raw.excerpt,
        excerptText,
        mode: typeof raw.mode === "string" && raw.mode ? raw.mode : "quote",
      };
    }

    function sanitizeFileMeta(raw) {
      if (!raw || typeof raw !== "object") return null;
      const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : nextDraftFileId();
      const name = typeof raw.name === "string" && raw.name ? raw.name : "file";
      const mime = typeof raw.mime === "string" ? raw.mime : "";
      const size = Number.isFinite(raw.size) && raw.size >= 0 ? raw.size : 0;
      const isImage = isImageDescriptor(name, mime, !!raw.isImage);
      const path = typeof raw.path === "string" ? raw.path : "";
      const machine = typeof raw.machine === "string" ? raw.machine : "";
      return {
        id,
        name,
        size,
        mime,
        isImage,
        path,
        machine,
        blob: raw.blob instanceof Blob ? raw.blob : null,
        liveRef: raw.liveRef || null,
      };
    }

    function loadAllMeta() {
      metaLoadedOk = false;
      try {
        const storage = window.localStorage;
        if (!storage || typeof storage.getItem !== "function") return false;
        const raw = storage.getItem(DRAFT_STORAGE_KEY);
        if (raw === null || raw === "") {
          metaLoadedOk = true;
          return true;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
        for (const key of Object.keys(parsed)) {
          if (!Object.prototype.hasOwnProperty.call(parsed, key) || !isSafeMapKey(key)) continue;
          const entry = parsed[key];
          if (!entry || typeof entry !== "object") continue;
          const text = typeof entry.text === "string" ? entry.text : "";
          const quote = sanitizeQuote(entry.quote);
          const files = Array.isArray(entry.files)
            ? entry.files.map(sanitizeFileMeta).filter(Boolean).slice(0, MAX_DRAFT_FILES)
            : [];
          const rec = {
            key,
            text,
            quote,
            files,
            updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : Date.now(),
          };
          if (!isDraftEmpty(rec)) {
            mem.set(key, rec);
          }
        }
        metaLoadedOk = true;
        return true;
      } catch {
        metaLoadedOk = false;
        return false;
      }
    }

    function saveAllMeta() {
      try {
        if (!mem.size) {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
          return;
        }
        if (mem.size > MAX_DRAFT_SCOPES) {
          const sorted = Array.from(mem.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          const drop = sorted.slice(MAX_DRAFT_SCOPES);
          const dropBlobIds = [];
          for (const rec of drop) {
            mem.delete(rec.key);
            for (const f of rec.files || []) {
              if (f && f.id) dropBlobIds.push(f.id);
            }
          }
          if (dropBlobIds.length) void idbDeleteBlobs(dropBlobIds);
        }
        const payload = Object.create(null);
        for (const [key, rec] of mem) {
          if (!isSafeMapKey(key) || isDraftEmpty(rec)) continue;
          payload[key] = {
            text: rec.text || "",
            quote: rec.quote ? sanitizeQuote(rec.quote) : null,
            files: (rec.files || []).slice(0, MAX_DRAFT_FILES).map((f) => ({
              id: f.id,
              name: f.name,
              size: f.size,
              mime: f.mime,
              isImage: !!f.isImage,
              path: f.path || "",
              machine: f.machine || "",
            })),
            updatedAt: rec.updatedAt || Date.now(),
          };
        }
        if (!Object.keys(payload).length) {
          window.localStorage.removeItem(DRAFT_STORAGE_KEY);
          return;
        }
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
      } catch (err) {
        if (isQuotaExceededError(err)) {
          notifyDraftQuotaOnce();
        }
      }
    }

    function get(key) {
      return key ? mem.get(key) || null : null;
    }

    function has(key) {
      const rec = get(key);
      return !!rec && !isDraftEmpty(rec);
    }

    function keys() {
      return Array.from(mem.keys());
    }

    function set(key, next) {
      if (!key) return;
      const normalized = {
        key,
        text: typeof next?.text === "string" ? next.text : "",
        quote: sanitizeQuote(next?.quote),
        files: Array.isArray(next?.files)
          ? next.files.map(sanitizeFileMeta).filter(Boolean).slice(0, MAX_DRAFT_FILES)
          : [],
        updatedAt: Date.now(),
      };
      if (isDraftEmpty(normalized)) {
        clear(key);
        return;
      }
      const prev = mem.get(key);
      const nextIds = new Set(normalized.files.map((f) => f.id));
      const removedIds = [];
      if (prev?.files) {
        for (const f of prev.files) {
          if (f?.id && !nextIds.has(f.id)) removedIds.push(f.id);
        }
      }
      mem.set(key, normalized);
      saveAllMeta();
      if (removedIds.length) void idbDeleteBlobs(removedIds);
      for (const f of normalized.files) {
        if (f.blob instanceof Blob && !persistedBlobIds.has(f.id)) {
          void idbPutBlob(f.id, key, f, f.blob);
        }
      }
    }

    function clear(key) {
      if (!key) return;
      const prev = mem.get(key);
      mem.delete(key);
      saveAllMeta();
      if (prev?.files?.length) {
        const ids = prev.files.map((f) => f?.id).filter(Boolean);
        if (ids.length) void idbDeleteBlobs(ids);
      }
    }

    function migrateKey(oldKey, newKey) {
      if (!oldKey || !newKey || oldKey === newKey) return false;
      if (!mem.has(oldKey) || mem.has(newKey)) return false;
      const rec = mem.get(oldKey);
      mem.delete(oldKey);
      mem.set(newKey, { ...rec, key: newKey });
      saveAllMeta();
      return true;
    }

    async function hydrateBlobs(key) {
      const rec = mem.get(key);
      if (!rec || !rec.files?.length) return rec || null;
      const missing = rec.files.filter((f) => f && f.id && !(f.blob instanceof Blob));
      if (!missing.length) return rec;
      const blobs = await Promise.all(missing.map((f) => idbGetBlob(f.id)));
      for (let i = 0; i < missing.length; i++) {
        if (blobs[i] instanceof Blob) {
          missing[i].blob = blobs[i];
          if (!missing[i].size && blobs[i].size) missing[i].size = blobs[i].size;
          if (!missing[i].mime && blobs[i].type) missing[i].mime = blobs[i].type;
          persistedBlobIds.add(missing[i].id);
        }
      }
      return mem.get(key) || null;
    }

    return {
      loadAllMeta,
      saveAllMeta,
      pruneOrphanBlobs,
      get,
      has,
      keys,
      set,
      clear,
      migrateKey,
      hydrateBlobs,
      idbPutBlob,
      isIdbDisabled: () => idbDisabled,
      isMetaLoadedOk: () => metaLoadedOk,
    };
  })();

  const DraftManager = (() => {
    const main = {
      kind: "main",
      scopeKey: "main:all",
      suppressCapture: false,
      hydratingFiles: false,
      restoreGen: 0,
      lastQuoteClick: null,
      fallbackQuote: null,
      pendingNativeQuoteHydrate: null,
      explicitQuoteCancelAt: 0,
      activeSubmits: [],
      inClearFiles: false,
      clearedByHookScope: "",
      clearedByHookAt: 0,
      observedForm: null,
      observedFilesEl: null,
      observedReDraftEl: null,
      filesObserver: null,
      reDraftObserver: null,
      initialized: false,
    };

    const drawer = {
      kind: "drawer",
      scopeKey: "",
      activeRoot: "",
      activeTopicKey: "",
      open: false,
      suppressCapture: false,
      hydratingFiles: false,
      restoreGen: 0,
      lastQuoteClick: null,
      fallbackQuote: null,
      pendingNativeQuoteHydrate: null,
      explicitQuoteCancelAt: 0,
      activeSubmits: [],
      inClearFiles: false,
      clearedByHookScope: "",
      clearedByHookAt: 0,
      observedForm: null,
      observedFilesEl: null,
      observedDrawerEl: null,
      observedListEl: null,
      observedTitleEl: null,
      filesObserver: null,
      drawerObserver: null,
    };

    const worker = {
      kind: "worker",
      scopeKey: "",
      activeKey: "",
      activeTier: 0,
      activePaneId: "",
      open: false,
      unready: false,
      unreadyRetryTimer: 0,
      unreadyRetryCount: 0,
      lastOpenClick: null,
      suppressCapture: false,
      hydratingFiles: false,
      restoreGen: 0,
      activeSubmits: [],
      inClearFiles: false,
      clearedByHookScope: "",
      clearedByHookAt: 0,
      observedForm: null,
      observedFilesEl: null,
      observedDrawerEl: null,
      observedWorkerNodesKey: "",
      filesObserver: null,
      drawerObserver: null,
    };

    const workerKeyAliases = new Map();
    const drawerRootAliases = new Map();
    const inFlightByReqId = new Map();
    const scopeRevs = new Map();
    let submitSeq = 0;
    let fetchReqSeq = 0;

    function getScopeRev(scopeKey) {
      if (!scopeKey) return { all: 0, text: 0, quote: 0, files: 0 };
      let rev = scopeRevs.get(scopeKey);
      if (!rev) {
        rev = { all: 0, text: 0, quote: 0, files: 0 };
        scopeRevs.set(scopeKey, rev);
      }
      return rev;
    }

    function bumpScopeRev(scopeKey, part) {
      if (!scopeKey) return;
      const rev = getScopeRev(scopeKey);
      rev.all += 1;
      if (part && Object.prototype.hasOwnProperty.call(rev, part)) {
        rev[part] += 1;
      }
    }

    function migrateScopeRev(oldKey, newKey) {
      if (!oldKey || !newKey || oldKey === newKey) return;
      if (scopeRevs.has(oldKey) && !scopeRevs.has(newKey)) {
        scopeRevs.set(newKey, scopeRevs.get(oldKey));
        scopeRevs.delete(oldKey);
      }
      BlobUrls.migrateScope(oldKey, newKey);
    }

    function sameQuoteSnapshot(a, b) {
      if (!a && !b) return true;
      if (!a || !b) return false;
      return (a.entryId || "") === (b.entryId || "")
        && (a.replyTo || "") === (b.replyTo || "")
        && (a.text || "") === (b.text || "")
        && (a.excerptText || "") === (b.excerptText || "")
        && !!a.excerpt === !!b.excerpt
        && (a.mode || "quote") === (b.mode || "quote");
    }

    function getActiveSubmitBlobUrls(state) {
      const urls = new Set();
      if (!state || !state.activeSubmits.length) return urls;
      for (const s of state.activeSubmits) {
        if (s.settled || !Array.isArray(s.fileBlobUrls)) continue;
        for (const u of s.fileBlobUrls) {
          if (u) urls.add(u);
        }
      }
      return urls;
    }

    function hasPostSubmitEdit(state, scopeKey) {
      if (!state || !scopeKey || !state.activeSubmits.length) return false;
      let latest = null;
      for (const s of state.activeSubmits) {
        if (!s.settled && s.scopeKey === scopeKey) latest = s;
      }
      if (!latest || !latest.revAtSubmit) return false;
      const curRev = getScopeRev(scopeKey);
      return curRev.all !== latest.revAtSubmit.all;
    }

    function hasActiveSubmit(state, scopeKey) {
      if (!state || !state.activeSubmits.length) return false;
      if (!scopeKey) return true;
      return state.activeSubmits.some((s) => !s.settled && s.scopeKey === scopeKey);
    }

    function removeActiveSubmit(state, sub) {
      if (!state || !sub) return;
      const idx = state.activeSubmits.indexOf(sub);
      if (idx >= 0) state.activeSubmits.splice(idx, 1);
    }

    function drainComposerObservers(state) {
      try { state.filesObserver?.takeRecords(); } catch {}
      try { state.reDraftObserver?.takeRecords(); } catch {}
    }

    const watchedDonePromises = new WeakSet();
    let docListenersBound = false;
    let fetchPatched = false;

    function safeDecodeURIComponent(raw) {
      try {
        return decodeURIComponent(String(raw || ""));
      } catch {
        return String(raw || "");
      }
    }

    function parseWorkerHashHref(href) {
      const m = String(href || "").trim().match(/^#\/(w|p|h)\/([^?#]+)/);
      if (!m) return null;
      const value = safeDecodeURIComponent(m[2]).trim();
      if (!value) return null;
      if (m[1] === "w") return { kind: "worker", value };
      if (m[1] === "p") return { kind: "pane", value };
      return { kind: "hist", value };
    }

    function normalizeWorkerPlaceholder(text) {
      return String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
    }

    function isPlaceholderWorkerTitle(text) {
      const norm = normalizeWorkerPlaceholder(text);
      return !norm || WORKER_PLACEHOLDER_TITLES.has(norm);
    }

    function lookupSidebarWorkerByPane(paneId) {
      if (!paneId) return "";
      const side = document.querySelector(".side");
      if (!side) return "";
      try {
        const esc = escapeCssIdent(paneId);
        const item = side.querySelector(`a.item[data-pane-id="${esc}"][data-side-worker]`);
        if (item?.dataset?.sideWorker?.trim()) return item.dataset.sideWorker.trim();
        const rail = side.querySelector(`.sr-agent[data-rail-pane="${esc}"][data-rail-worker]`);
        if (rail?.dataset?.railWorker?.trim()) return rail.dataset.railWorker.trim();
      } catch {}
      return "";
    }

    function readActiveSidebarWorker() {
      const side = document.querySelector(".side");
      if (!side) return { worker: "", paneId: "" };
      const item = side.querySelector("a.item.active[data-side-worker], a.item.active[data-pane-id]");
      if (item) {
        return {
          worker: (item.dataset?.sideWorker || "").trim(),
          paneId: (item.dataset?.paneId || "").trim(),
        };
      }
      const rail = side.querySelector(".sr-agent.active[data-rail-worker], .sr-agent.active[data-rail-pane]");
      if (rail) {
        return {
          worker: (rail.dataset?.railWorker || "").trim(),
          paneId: (rail.dataset?.railPane || "").trim(),
        };
      }
      return { worker: "", paneId: "" };
    }

    function readWorkerUrlHashIdentity() {
      const hash = String(window.location?.hash || "");
      const parsed = parseWorkerHashHref(hash);
      if (parsed) return parsed;
      const qIdx = hash.indexOf("?");
      if (qIdx >= 0) {
        try {
          const sp = new URLSearchParams(hash.slice(qIdx + 1));
          const w = (sp.get("worker") || "").trim();
          if (w) return { kind: "worker", value: w };
          const p = (sp.get("pane") || sp.get("paneId") || "").trim();
          if (p) return { kind: "pane", value: p };
          const h = (sp.get("hist") || sp.get("histId") || "").trim();
          if (h) return { kind: "hist", value: h };
        } catch {}
      }
      return null;
    }

    function extractWorkerPaneIdFromDom() {
      const { drawerEl, form } = getWorkerEls();
      if (!drawerEl) return "";
      const dsPane = (drawerEl.dataset?.paneId || form?.dataset?.paneId || "").trim();
      if (dsPane) return dsPane;
      const hostShell = window.__collieDrawerShell || window.DrawerShell || null;
      if (hostShell && typeof hostShell.workerPaneId === "string" && hostShell.workerPaneId.trim()) {
        return hostShell.workerPaneId.trim();
      }
      for (const popId of ["wd-mp-popout", "wd-popout"]) {
        const el = document.getElementById(popId);
        if (el && !el.hidden) {
          const parsed = parseWorkerHashHref(el.getAttribute("href"));
          if (parsed?.kind === "pane") return parsed.value;
        }
      }
      const wdThread = document.getElementById("wd-thread");
      if (wdThread && typeof wdThread._renderedCacheKey === "string" && wdThread._renderedCacheKey.startsWith("p:")) {
        const p = wdThread._renderedCacheKey.slice(2).trim();
        if (p) return p;
      }
      return "";
    }

    const DRAWER_PLACEHOLDER_TITLES = new Set([
      "话题线",
      "thread",
      "话题",
      "topic",
      "话题抽屉",
      "thread drawer",
      "loading",
      "loading...",
      "加载中",
      "加载中...",
      "加载中…",
    ]);

    function normalizeDrawerTopicKey(rawTitle) {
      const cleaned = normalizeTopicCompare(rawTitle);
      if (!cleaned) return "";
      const lower = cleaned.toLowerCase();
      if (DRAWER_PLACEHOLDER_TITLES.has(lower)) return "";
      const norm = normCollectorKey(cleaned.replace(/[…]+$/g, ""));
      if (!norm || DRAWER_PLACEHOLDER_TITLES.has(norm)) return "";
      return norm;
    }

    function mainScopeFor(rootId) {
      return rootId ? `main:topic:${rootId}` : "main:all";
    }

    function drawerScopeFor(rootId, topicTitle = "") {
      const normTopic = normalizeDrawerTopicKey(topicTitle);
      if (normTopic) return `drawer:topic:${normTopic}`;
      const r = String(rootId || "").trim();
      return r ? `drawer:${r}` : "";
    }

    function workerScopeFor(wKey) {
      return wKey ? `worker:${wKey}` : "";
    }

    function getMainEls() {
      const form = document.getElementById("super-composer");
      const input = document.getElementById("super-input") || form?.querySelector("textarea");
      const filesEl = form?.querySelector(".files") || null;
      const reDraft = document.getElementById("re-draft");
      return { form, input, filesEl, reDraft };
    }

    function getDrawerEls() {
      const drawerEl = document.getElementById("thread-drawer");
      const listEl = document.getElementById("td-list");
      const titleEl = document.getElementById("td-title") || drawerEl?.querySelector(".td-title, .sd-title") || null;
      const form = document.getElementById("td-composer");
      const input = document.getElementById("td-input") || form?.querySelector("textarea");
      const filesEl = form?.querySelector(".files") || null;
      const targetText = document.getElementById("td-target-text");
      const targetReset = document.getElementById("td-target-reset");
      return { drawerEl, listEl, titleEl, form, input, filesEl, targetText, targetReset };
    }

    function getWorkerEls() {
      const drawerEl = document.getElementById("worker-drawer");
      const form = document.getElementById("wd-composer");
      const input = document.getElementById("wd-input") || form?.querySelector("textarea");
      const filesEl = form?.querySelector(".files") || null;
      const threadEl = document.getElementById("wd-thread");
      const titleEl = drawerEl?.querySelector("#wd-title, .wd-title") || null;
      const popoutEl = document.getElementById("wd-mp-popout") || document.getElementById("wd-popout") || null;
      const altPopoutEl = document.getElementById("wd-popout") !== popoutEl ? document.getElementById("wd-popout") : null;
      return { drawerEl, form, input, filesEl, threadEl, titleEl, popoutEl, altPopoutEl };
    }

    function isThreadDrawerVisible(drawerEl) {
      return !!(drawerEl && !drawerEl.hidden && drawerEl.getAttribute("aria-hidden") !== "true");
    }

    function getDrawerRootId() {
      const { drawerEl, listEl } = getDrawerEls();
      if (!isThreadDrawerVisible(drawerEl)) return "";
      if (listEl && typeof listEl._tdRoot === "string" && listEl._tdRoot.trim()) {
        return listEl._tdRoot.trim();
      }
      if (drawerEl.dataset?.tlDrawerRoot) return drawerEl.dataset.tlDrawerRoot.trim();
      const firstNode = listEl?.querySelector(".td-node[data-entry-id]");
      return (firstNode?.dataset?.entryId || "").trim();
    }

    function lookupDrawerTopicTitle(rootId, drawerEl, titleEl) {
      if (rootId) {
        const direct = topics.get(rootId);
        if (direct) {
          const cand = direct.fullTitle || direct.title || direct.collectorTopic?.title || direct.collectorTopic?.topic || "";
          if (normalizeDrawerTopicKey(cand)) return cand;
        }
        for (const rec of topics.values()) {
          if (Array.isArray(rec.domRootIds) && rec.domRootIds.includes(rootId)) {
            const cand = rec.fullTitle || rec.title || rec.collectorTopic?.title || rec.collectorTopic?.topic || "";
            if (normalizeDrawerTopicKey(cand)) return cand;
          }
        }
      }
      if (titleEl) {
        const titleAttr = titleEl.getAttribute?.("title") || "";
        if (normalizeDrawerTopicKey(titleAttr)) return titleAttr;
        const titleText = titleEl.textContent || "";
        if (normalizeDrawerTopicKey(titleText)) return titleText;
      }
      const dsTopic = drawerEl?.dataset?.tlDrawerTopic || drawerEl?.dataset?.topic || "";
      if (normalizeDrawerTopicKey(dsTopic)) return dsTopic;
      return "";
    }

    function resolveDrawerIdentity() {
      const { drawerEl, titleEl } = getDrawerEls();
      if (!isThreadDrawerVisible(drawerEl)) return null;
      const rootId = getDrawerRootId();
      const rawTitle = lookupDrawerTopicTitle(rootId, drawerEl, titleEl);
      const topicKey = normalizeDrawerTopicKey(rawTitle);
      const scopeKey = drawerScopeFor(rootId, topicKey);
      return { rootId, topicKey, scopeKey, hasCanonicalTopic: !!topicKey };
    }

    function listContainsEntryId(listEl, entryId) {
      if (!listEl || !entryId) return false;
      if (listEl._tdNodes && typeof listEl._tdNodes.has === "function" && listEl._tdNodes.has(entryId)) {
        return true;
      }
      try {
        const esc = escapeCssIdent(entryId);
        return !!listEl.querySelector?.(`.td-node[data-entry-id="${esc}"]`);
      } catch {
        return false;
      }
    }

    function isSameDrawerSessionMigration(oldRoot, oldTopicKey, oldScope, ident, listEl) {
      if (!oldScope || !ident || !ident.scopeKey || oldScope === ident.scopeKey) return false;
      if (oldTopicKey && ident.topicKey && oldTopicKey === ident.topicKey) return true;
      if (oldRoot && ident.rootId && oldRoot === ident.rootId) return true;
      if (oldRoot && ident.rootId && drawerRootAliases.get(oldRoot) === ident.rootId) return true;
      if (oldRoot && ident.rootId && oldRoot !== ident.rootId && listContainsEntryId(listEl, oldRoot)) return true;
      return false;
    }

    function resolveWorkerIdentity() {
      const { drawerEl, form, threadEl, titleEl, popoutEl, altPopoutEl } = getWorkerEls();
      if (!drawerEl || drawerEl.hidden || drawerEl.getAttribute("aria-hidden") === "true") return null;
      if (form?.hidden) return null;

      // 1. Collect secondary popout / cache signals (available synchronously in Collie syncWorkerDrawerMeta)
      let popWorker = "";
      let popPaneId = "";
      let popHistId = "";
      for (const el of [popoutEl, altPopoutEl]) {
        if (!el || el.hidden) continue;
        const parsed = parseWorkerHashHref(el.getAttribute("href"));
        if (!parsed) continue;
        if (parsed.kind === "worker" && !popWorker) popWorker = parsed.value;
        else if (parsed.kind === "pane" && !popPaneId) popPaneId = parsed.value;
        else if (parsed.kind === "hist" && !popHistId) popHistId = parsed.value;
      }
      if (!popPaneId && threadEl && typeof threadEl._renderedCacheKey === "string" && threadEl._renderedCacheKey.startsWith("p:")) {
        popPaneId = threadEl._renderedCacheKey.slice(2).trim();
      }

      const recordAlias = (canonicalId) => {
        if (!canonicalId) return;
        if (popPaneId) workerKeyAliases.set(`pane:${popPaneId}`, canonicalId);
        if (popHistId) workerKeyAliases.set(`h:${popHistId}`, canonicalId);
      };

      // 2. Host state object (if exposed by Collie or test harness)
      const hostShell = window.__collieDrawerShell || window.DrawerShell || null;
      if (hostShell && typeof hostShell === "object") {
        const hostKey = typeof hostShell.workerKey === "string" ? hostShell.workerKey.trim() : "";
        const hostName = typeof hostShell.workerName === "string" ? hostShell.workerName.trim() : "";
        const hostPane = typeof hostShell.workerPaneId === "string" ? hostShell.workerPaneId.trim() : "";
        if (hostKey || hostName || hostPane) {
          const id = hostKey || hostName || `pane:${hostPane}`;
          if (hostPane && (hostKey || hostName)) workerKeyAliases.set(`pane:${hostPane}`, hostKey || hostName);
          recordAlias(id);
          return { id, tier: 1, paneId: hostPane || popPaneId, histId: popHistId };
        }
      }

      // 3. Explicit DOM data-* attributes on #worker-drawer or #wd-composer
      const explicitWorkerKey = (drawerEl.dataset?.workerKey || form?.dataset?.workerKey || "").trim();
      const explicitWorker = (drawerEl.dataset?.worker || form?.dataset?.worker || "").trim();
      const explicitPane = (drawerEl.dataset?.paneId || form?.dataset?.paneId || "").trim();
      const explicitHist = (drawerEl.dataset?.histId || form?.dataset?.histId || "").trim();
      if (explicitWorkerKey || explicitWorker || explicitPane || explicitHist) {
        const id = explicitWorkerKey || explicitWorker || (explicitPane ? `pane:${explicitPane}` : `h:${explicitHist}`);
        if (explicitPane && (explicitWorkerKey || explicitWorker)) {
          workerKeyAliases.set(`pane:${explicitPane}`, explicitWorkerKey || explicitWorker);
        }
        recordAlias(id);
        return { id, tier: 1, paneId: explicitPane || popPaneId, histId: explicitHist || popHistId };
      }

      // 4. Collie's #wd-thread._renderedWorkerKey (exact activeWorkerKey written by app.js)
      const renderedKey = threadEl && typeof threadEl._renderedWorkerKey === "string"
        ? threadEl._renderedWorkerKey.trim()
        : "";
      if (renderedKey) {
        recordAlias(renderedKey);
        return { id: renderedKey, tier: 1, paneId: popPaneId, histId: popHistId };
      }

      // 5. Popout #/w/ or popout #/p/<paneId> mapped to canonical worker name via sidebar or alias table
      if (popWorker) {
        recordAlias(popWorker);
        return { id: popWorker, tier: 1, paneId: popPaneId, histId: popHistId };
      }
      if (popPaneId) {
        const sideByPane = lookupSidebarWorkerByPane(popPaneId);
        if (sideByPane) {
          recordAlias(sideByPane);
          return { id: sideByPane, tier: 1, paneId: popPaneId, histId: popHistId };
        }
        const aliased = workerKeyAliases.get(`pane:${popPaneId}`);
        if (aliased) {
          return { id: aliased, tier: 1, paneId: popPaneId, histId: popHistId };
        }
      }
      if (popHistId) {
        const aliased = workerKeyAliases.get(`h:${popHistId}`);
        if (aliased) {
          return { id: aliased, tier: 1, paneId: popPaneId, histId: popHistId };
        }
      }

      // 6. Active sidebar worker item (synchronized by Collie syncSideActive on desktop)
      const activeSide = readActiveSidebarWorker();
      if (activeSide.worker && (!popPaneId || !activeSide.paneId || activeSide.paneId === popPaneId)) {
        if (activeSide.paneId) workerKeyAliases.set(`pane:${activeSide.paneId}`, activeSide.worker);
        recordAlias(activeSide.worker);
        return { id: activeSide.worker, tier: 1, paneId: activeSide.paneId || popPaneId, histId: popHistId };
      }

      // 7. Recent worker link click (captures worker name immediately on open, including mobile)
      const clickInfo = worker.lastOpenClick && Date.now() - worker.lastOpenClick.at < 2500
        ? worker.lastOpenClick
        : null;
      if (clickInfo && clickInfo.worker) {
        const paneMatches = !popPaneId || !clickInfo.paneId || clickInfo.paneId === popPaneId;
        const histMatches = !popHistId || !clickInfo.histId || clickInfo.histId === popHistId;
        if (paneMatches && histMatches) {
          recordAlias(clickInfo.worker);
          return { id: clickInfo.worker, tier: 1, paneId: clickInfo.paneId || popPaneId, histId: clickInfo.histId || popHistId };
        }
      }

      // 8. URL hash identity (#/w/..., ?worker=..., etc.)
      const hashIdent = readWorkerUrlHashIdentity();
      if (hashIdent?.kind === "worker") {
        recordAlias(hashIdent.value);
        return { id: hashIdent.value, tier: 1, paneId: popPaneId, histId: popHistId };
      }

      // 9. Tier 2: Stable secondary ID from popout/cache/sidebar/click/URL (paneId or histId)
      const stablePane = popPaneId || activeSide.paneId || clickInfo?.paneId || (hashIdent?.kind === "pane" ? hashIdent.value : "");
      if (stablePane) {
        return { id: `pane:${stablePane}`, tier: 2, paneId: stablePane, histId: popHistId };
      }
      const stableHist = popHistId || clickInfo?.histId || (hashIdent?.kind === "hist" ? hashIdent.value : "");
      if (stableHist) {
        return { id: `h:${stableHist}`, tier: 2, paneId: "", histId: stableHist };
      }

      // 10. Tier 3: Smooth fallback when host exposes no stable ID at all.
      // Ignore empty or default placeholder titles so initial unready state never binds to a bogus key.
      const titleTip = (titleEl?.getAttribute?.("title") || "").trim();
      const tipMatch = titleTip.match(/\(([A-Za-z0-9][A-Za-z0-9._:@/-]{1,80})\)$/);
      if (tipMatch && tipMatch[1]) {
        return { id: `tip:${tipMatch[1]}`, tier: 3, paneId: "", histId: "" };
      }
      const rawTitle = (titleEl?.textContent || "").trim();
      if (isPlaceholderWorkerTitle(rawTitle)) {
        return { id: "", tier: 0, paneId: "", histId: "" };
      }
      return { id: `title:${rawTitle.slice(0, 64)}`, tier: 3, paneId: "", histId: "" };
    }

    function watchFileDone(form, state, fileObj, scopeKey) {
      if (!fileObj || !fileObj.done || typeof fileObj.done.then !== "function") return;
      if (watchedDonePromises.has(fileObj.done)) return;
      watchedDonePromises.add(fileObj.done);
      fileObj.done.then(() => {
        if (fileObj.removed || fileObj.err) {
          if (state.scopeKey === scopeKey && !state.suppressCapture) captureState(state);
          return;
        }
        const draftId = fileObj._tlDraftId || nextDraftFileId();
        fileObj._tlDraftId = draftId;
        const rec = DraftStore.get(scopeKey);
        if (rec) {
          let matched = rec.files.find((x) => x.id === draftId);
          if (!matched) {
            matched = {
              id: draftId,
              name: fileObj.name || "file",
              size: fileObj.size || fileObj.blob?.size || 0,
              mime: fileObj.mime || fileObj.blob?.type || "",
              isImage: isImageDescriptor(fileObj.name, fileObj.mime, !!fileObj.isImage),
              path: fileObj.path || "",
              machine: fileObj.machine || "",
              blob: fileObj.blob instanceof Blob ? fileObj.blob : null,
              liveRef: fileObj,
            };
            rec.files.push(matched);
          } else {
            matched.name = fileObj.name || matched.name;
            matched.size = fileObj.size || fileObj.blob?.size || matched.size;
            matched.mime = fileObj.mime || fileObj.blob?.type || matched.mime;
            matched.isImage = isImageDescriptor(matched.name, matched.mime, !!fileObj.isImage || matched.isImage);
            if (fileObj.path) matched.path = fileObj.path;
            if (fileObj.machine) matched.machine = fileObj.machine;
            if (fileObj.blob instanceof Blob) matched.blob = fileObj.blob;
            matched.liveRef = fileObj.uploading ? fileObj : null;
          }
          DraftStore.set(scopeKey, rec);
        }
        if (state.scopeKey === scopeKey) {
          if (!state.suppressCapture) captureState(state);
        } else {
          // Scope is offscreen: revoke any thumb created while detached to avoid leaks.
          BlobUrls.revokeDetachedThumb(fileObj);
        }
      }).catch(() => {});
    }

    function snapshotFormFiles(form, state, scopeKey) {
      if (!form || !Array.isArray(form._files)) return [];
      const out = [];
      for (const f of form._files) {
        if (!f || f.removed || f.err) continue;
        if (!f._tlDraftId) f._tlDraftId = nextDraftFileId();
        watchFileDone(form, state, f, scopeKey);
        out.push({
          id: f._tlDraftId,
          name: f.name || "file",
          size: Number.isFinite(f.size) ? f.size : (f.blob?.size || 0),
          mime: f.mime || f.blob?.type || "",
          isImage: isImageDescriptor(f.name, f.mime || f.blob?.type, !!f.isImage),
          path: typeof f.path === "string" ? f.path : "",
          machine: typeof f.machine === "string" ? f.machine : "",
          blob: f.blob instanceof Blob ? f.blob : null,
          liveRef: f.uploading ? f : null,
        });
      }
      return out.slice(0, MAX_DRAFT_FILES);
    }

    function readMainQuoteFromDom(scopeKey) {
      const { reDraft } = getMainEls();
      const prev = DraftStore.get(scopeKey)?.quote || null;
      if (!reDraft) return prev;
      if (reDraft.hidden) {
        if (main.explicitQuoteCancelAt && Date.now() - main.explicitQuoteCancelAt < 1500) {
          return null;
        }
        if (hasActiveSubmit(main, scopeKey)) {
          return hasPostSubmitEdit(main, scopeKey) ? null : prev;
        }
        // Preserve previously cached quote when Collie hides #re-draft unexpectedly
        // (e.g. non-contiguous anchor window reload while viewing older messages).
        return prev;
      }
      const who = (reDraft.querySelector(".re-who")?.textContent || "").trim();
      const topicEl = reDraft.querySelector(".re-topic");
      const domTopic = topicEl && !topicEl.hidden ? (topicEl.textContent || "").trim() : "";
      const reT = reDraft.querySelector(".re-t");
      const text = (reT?.textContent || "").trim();
      const isExcerpt = reDraft.classList.contains("is-excerpt");
      const clickInfo = main.lastQuoteClick && Date.now() - main.lastQuoteClick.at < 8000
        ? main.lastQuoteClick
        : null;
      const excerptText = isExcerpt
        ? ((reT?.getAttribute("title") || clickInfo?.excerptText || main.fallbackQuote?.excerptText || prev?.excerptText || text).trim())
        : "";
      const entryId = (
        reDraft.dataset.tlQuoteEntry
        || clickInfo?.entryId
        || main.fallbackQuote?.entryId
        || prev?.entryId
        || ""
      ).trim();
      const replyTo = (
        reDraft.dataset.tlQuoteReplyTo
        || clickInfo?.replyTo
        || main.fallbackQuote?.replyTo
        || prev?.replyTo
        || ""
      ).trim();
      const topic = (
        domTopic
        || clickInfo?.topic
        || main.fallbackQuote?.topic
        || prev?.topic
        || ""
      ).trim();
      const mode = clickInfo?.mode || main.fallbackQuote?.mode || prev?.mode || "quote";
      if (!entryId && !replyTo && !text && !excerptText) return null;
      return {
        entryId,
        ...(replyTo ? { replyTo } : {}),
        who,
        topic,
        text,
        excerpt: isExcerpt,
        excerptText: isExcerpt ? excerptText : "",
        mode,
      };
    }

    function readDrawerQuoteFromDom(scopeKey) {
      const { targetText, targetReset } = getDrawerEls();
      const prev = DraftStore.get(scopeKey)?.quote || null;
      if (!targetText || !targetReset) return prev;
      if (targetReset.hidden) {
        if (drawer.explicitQuoteCancelAt && Date.now() - drawer.explicitQuoteCancelAt < 1500) {
          return null;
        }
        if (hasActiveSubmit(drawer, scopeKey)) {
          return hasPostSubmitEdit(drawer, scopeKey) ? null : prev;
        }
        return null;
      }
      const clickInfo = drawer.lastQuoteClick && Date.now() - drawer.lastQuoteClick.at < 8000
        ? drawer.lastQuoteClick
        : null;
      const entryId = (
        targetText.dataset.tlQuoteEntry
        || clickInfo?.entryId
        || drawer.fallbackQuote?.entryId
        || prev?.entryId
        || ""
      ).trim();
      const text = (targetText.textContent || "").trim();
      const isExcerpt = clickInfo?.excerpt || drawer.fallbackQuote?.excerpt || prev?.excerpt || false;
      const excerptText = clickInfo?.excerptText || drawer.fallbackQuote?.excerptText || prev?.excerptText || "";
      const topic = (clickInfo?.topic || drawer.fallbackQuote?.topic || prev?.topic || "").trim();
      const mode = isExcerpt ? "drawer-excerpt" : "drawer-branch";
      if (!entryId && !text && !excerptText) return null;
      return {
        entryId,
        who: "",
        topic,
        text,
        excerpt: !!isExcerpt,
        excerptText,
        mode,
      };
    }

    function captureState(state, opts = {}) {
      if (!enabled) return;
      if (state.suppressCapture && !opts.force) return;
      const scopeKey = opts.scopeKey || state.scopeKey;
      if (!scopeKey) return;
      if (hasActiveSubmit(state, scopeKey) && !opts.force) return;

      let form = null;
      let input = null;
      let quote = null;
      if (state.kind === "main") {
        const els = getMainEls();
        form = els.form;
        input = els.input;
        quote = readMainQuoteFromDom(scopeKey);
      } else if (state.kind === "drawer") {
        const els = getDrawerEls();
        form = els.form;
        input = els.input;
        quote = readDrawerQuoteFromDom(scopeKey);
      } else if (state.kind === "worker") {
        const els = getWorkerEls();
        form = els.form;
        input = els.input;
      }
      if (!form && !input) return;

      const text = input ? String(input.value || "") : "";
      const liveFiles = snapshotFormFiles(form, state, scopeKey);
      const files = state.hydratingFiles && !liveFiles.length
        ? (DraftStore.get(scopeKey)?.files || [])
        : liveFiles;
      DraftStore.set(scopeKey, { text, quote, files });
      if (state.kind === "main") updateDockDraftIndicators();
    }

    function dispatchSyntheticInput(input) {
      if (!input) return;
      try {
        input.dispatchEvent(new Event("input", { bubbles: true }));
      } catch {}
    }

    function detachFormFilesPreservingUploads(form, state) {
      if (!form) return;
      if (typeof form._takeFiles === "function") {
        const taken = form._takeFiles() || [];
        for (const f of taken) {
          BlobUrls.revokeDetachedThumb(f);
        }
      } else if (Array.isArray(form._files)) {
        for (const f of form._files) {
          BlobUrls.revokeDetachedThumb(f);
        }
        form._files = [];
        const box = form.querySelector(".files");
        if (box) {
          box.replaceChildren();
          box.hidden = true;
        }
      }
      BlobUrls.revokeFormUnused(form, { excludeUrls: getActiveSubmitBlobUrls(state) });
    }

    function buildRestoredCollieFile(form, f, scopeKey = "") {
      if (f.liveRef && !f.liveRef.removed && !f.liveRef.err) {
        const live = f.liveRef;
        if (live.isImage && !live.thumb && live.blob instanceof Blob && !isUnpreviewableImageMime(live.mime)) {
          live.thumb = BlobUrls.create(form, live.blob, scopeKey, f.id);
        }
        live._tlDraftId = f.id;
        return live;
      }
      const thumb = f.isImage && f.blob instanceof Blob && !isUnpreviewableImageMime(f.mime)
        ? BlobUrls.create(form, f.blob, scopeKey, f.id)
        : "";
      return {
        id: "fi_tl_" + (++draftChipSeq),
        _tlDraftId: f.id,
        name: f.name || "file",
        size: f.size || f.blob?.size || 0,
        isImage: !!f.isImage,
        thumb,
        thumbFailed: false,
        blob: f.blob instanceof Blob ? f.blob : null,
        mime: f.mime || f.blob?.type || "",
        machine: f.machine || "",
        path: f.path || "",
        err: "",
        errTag: "",
        retryable: false,
        uploading: false,
        phase: "done",
        progress: 1,
        pct: 100,
        determinate: true,
        _paintKey: "",
        removed: false,
        abort: null,
        done: Promise.resolve(),
      };
    }

    function triggerNativePasteUpload(form, fileRecords) {
      if (!form || !fileRecords.length) return false;
      if (typeof form._handlePaste !== "function" || typeof DataTransfer !== "function" || typeof File !== "function") {
        return false;
      }
      try {
        const dt = new DataTransfer();
        for (const f of fileRecords) {
          if (!(f.blob instanceof Blob)) continue;
          const fileObj = new File([f.blob], f.name || "image.png", { type: f.mime || f.blob.type || "image/png" });
          dt.items.add(fileObj);
        }
        if (!dt.files.length) return false;
        const beforeLen = Array.isArray(form._files) ? form._files.length : 0;
        form._handlePaste({ clipboardData: dt, preventDefault() {} });
        if (Array.isArray(form._files)) {
          for (let i = 0; i < fileRecords.length; i++) {
            const added = form._files[beforeLen + i];
            if (added) added._tlDraftId = fileRecords[i].id;
          }
        }
        return true;
      } catch {
        return false;
      }
    }

    function restoreFilesIntoForm(form, state, scopeKey, fileRecords) {
      if (!form || !fileRecords?.length) return;
      const ready = [];
      const needUpload = [];
      for (const f of fileRecords) {
        if (!f) continue;
        if ((f.liveRef && !f.liveRef.removed && !f.liveRef.err) || f.path) {
          ready.push(f);
        } else if (f.blob instanceof Blob) {
          needUpload.push(f);
        }
      }

      if (ready.length) {
        const objs = ready.map((f) => buildRestoredCollieFile(form, f, scopeKey));
        for (const obj of objs) watchFileDone(form, state, obj, scopeKey);
        if (typeof form._restoreFiles === "function") {
          form._restoreFiles(objs);
        } else if (Array.isArray(form._files)) {
          form._files = [...objs, ...form._files];
        }
      }

      if (needUpload.length) {
        const uploadedViaPaste = triggerNativePasteUpload(form, needUpload);
        if (!uploadedViaPaste) {
          const objs = needUpload.map((f) => buildRestoredCollieFile(form, f, scopeKey));
          if (typeof form._restoreFiles === "function") {
            form._restoreFiles(objs);
          } else if (Array.isArray(form._files)) {
            form._files = [...objs, ...form._files];
          }
        } else if (Array.isArray(form._files)) {
          for (const obj of form._files) watchFileDone(form, state, obj, scopeKey);
        }
      }
    }

    function renderMainQuoteFallback(reDraft, quote) {
      if (!reDraft || !quote) return;
      reDraft.hidden = false;
      reDraft.classList.toggle("is-excerpt", !!quote.excerpt);
      if (quote.entryId) reDraft.dataset.tlQuoteEntry = quote.entryId;
      else delete reDraft.dataset.tlQuoteEntry;
      if (quote.replyTo) reDraft.dataset.tlQuoteReplyTo = quote.replyTo;
      else delete reDraft.dataset.tlQuoteReplyTo;
      const whoEl = reDraft.querySelector(".re-who");
      if (whoEl) whoEl.textContent = quote.who || "Collie";
      const topicEl = reDraft.querySelector(".re-topic");
      if (topicEl) {
        topicEl.textContent = quote.topic || "";
        topicEl.hidden = !quote.topic;
      }
      const reT = reDraft.querySelector(".re-t");
      if (reT) {
        if (quote.excerpt) {
          reT.textContent = quote.text || quote.excerptText || "";
          reT.title = quote.excerptText || quote.text || "";
        } else {
          reT.textContent = quote.text || "";
          reT.title = "";
        }
      }
    }

    function clearMainQuoteDom(reDraft, opts = {}) {
      main.fallbackQuote = null;
      main.pendingNativeQuoteHydrate = null;
      if (!reDraft) return;
      delete reDraft.dataset.tlQuoteEntry;
      delete reDraft.dataset.tlQuoteReplyTo;
      if (!opts.skipNativeCancel && !reDraft.hidden) {
        const cancelBtn = reDraft.querySelector("button");
        if (cancelBtn) {
          try {
            cancelBtn.click();
          } catch {}
        }
      }
      reDraft.hidden = true;
      reDraft.classList.remove("is-excerpt");
    }

    function restoreMainQuote(quote, opts = {}) {
      const { reDraft } = getMainEls();
      clearMainQuoteDom(reDraft);
      if (!quote) return;
      const prevActive = document.activeElement;
      const canClickNative = !quote.excerpt && quote.mode !== "supplement" && !!quote.entryId;
      if (canClickNative) {
        const threadEl = document.getElementById("super-thread");
        let reBtn = null;
        try {
          reBtn = threadEl?.querySelector(`.re-btn[data-re="${escapeCssIdent(quote.entryId)}"]`) || null;
        } catch {}
        if (reBtn) {
          try {
            reBtn.click();
          } catch {}
          if (reDraft && !reDraft.hidden) {
            reDraft.dataset.tlQuoteEntry = quote.entryId;
            main.fallbackQuote = null;
            main.pendingNativeQuoteHydrate = null;
            if (opts.preserveFocus && prevActive && prevActive !== document.activeElement && prevActive.isConnected) {
              try {
                prevActive.focus({ preventScroll: true });
              } catch {}
            }
            return;
          }
        }
      }
      renderMainQuoteFallback(reDraft, quote);
      main.fallbackQuote = quote;
      main.pendingNativeQuoteHydrate = canClickNative ? quote : null;
    }

    function tryHydratePendingMainQuote() {
      const q = main.pendingNativeQuoteHydrate;
      if (!q || !q.entryId || main.suppressCapture) return;
      const threadEl = document.getElementById("super-thread");
      let reBtn = null;
      try {
        reBtn = threadEl?.querySelector(`.re-btn[data-re="${escapeCssIdent(q.entryId)}"]`) || null;
      } catch {}
      if (!reBtn) return;
      const { reDraft, input } = getMainEls();
      const prevVal = input ? input.value : "";
      const prevActive = document.activeElement;
      main.suppressCapture = true;
      try {
        reBtn.click();
        if (reDraft && !reDraft.hidden) {
          reDraft.dataset.tlQuoteEntry = q.entryId;
          main.fallbackQuote = null;
          main.pendingNativeQuoteHydrate = null;
        }
        if (input && input.value !== prevVal) {
          input.value = prevVal;
          dispatchSyntheticInput(input);
        }
        if (prevActive && prevActive !== document.activeElement && prevActive.isConnected) {
          try {
            prevActive.focus({ preventScroll: true });
          } catch {}
        }
        drainComposerObservers(main);
      } finally {
        main.suppressCapture = false;
      }
    }

    function restoreDrawerQuote(quote) {
      const { listEl, targetText, targetReset } = getDrawerEls();
      drawer.fallbackQuote = null;
      drawer.pendingNativeQuoteHydrate = null;
      if (targetText) delete targetText.dataset.tlQuoteEntry;
      if (!quote) {
        if (targetReset && !targetReset.hidden) {
          try {
            targetReset.click();
          } catch {}
        }
        return;
      }
      if (!quote.excerpt && quote.entryId) {
        let replyBtn = null;
        try {
          replyBtn = listEl?.querySelector(`[data-td-reply="${escapeCssIdent(quote.entryId)}"]`) || null;
        } catch {}
        if (replyBtn) {
          try {
            replyBtn.click();
          } catch {}
          if (targetText) targetText.dataset.tlQuoteEntry = quote.entryId;
          return;
        }
      }
      if (targetText) {
        targetText.textContent = quote.text || quote.excerptText || "";
        if (quote.entryId) targetText.dataset.tlQuoteEntry = quote.entryId;
      }
      if (targetReset) targetReset.hidden = false;
      drawer.fallbackQuote = quote;
    }

    function applyScopeDraft(state, targetKey, opts = {}) {
      const gen = ++state.restoreGen;
      state.scopeKey = targetKey;
      const els = state.kind === "main"
        ? getMainEls()
        : state.kind === "drawer"
          ? getDrawerEls()
          : getWorkerEls();
      const { form, input } = els;
      if (!form && !input) return;

      const draft = DraftStore.get(targetKey);
      const prevInputValue = input ? input.value : "";
      const hasLiveText = !!(input && typeof prevInputValue === "string" && prevInputValue.trim().length > 0);
      const isFocused = !!(input && document.activeElement === input);
      const targetHasText = !!(draft && typeof draft.text === "string" && draft.text.length > 0);
      const protectLiveText = !opts.explicitClear
        && !opts.explicitSwitch
        && hasLiveText
        && !targetHasText
        && (isFocused || !!opts.preserveLiveText);
      const hasLiveFiles = !!(form && Array.isArray(form._files) && form._files.some((f) => f && !f.removed));
      const prevSuppressed = state.suppressCapture;
      state.suppressCapture = true;
      try {
        if (!(protectLiveText && hasLiveFiles)) {
          detachFormFilesPreservingUploads(form, state);
        }
        if (state.kind === "main") {
          // Clear #super-input before native #re-draft cancel / re-quote so Collie's
          // supplement-mode cancelComposerReplyTarget() cannot write the previous topic's
          // text into inlineDecisionDrafts when switching scopes.
          if (!protectLiveText) {
            if (input && input.value) input.value = "";
            restoreMainQuote(draft?.quote || null, { preserveFocus: !!opts.preserveFocus });
          } else if (draft?.quote) {
            restoreMainQuote(draft.quote, { preserveFocus: true });
          }
        } else if (state.kind === "drawer") {
          if (!protectLiveText || draft?.quote) {
            restoreDrawerQuote(draft?.quote || null);
          }
        }
        const nextText = protectLiveText ? prevInputValue : (draft?.text || "");
        if (input) {
          const textChanged = input.value !== nextText || prevInputValue !== nextText;
          if (input.value !== nextText) input.value = nextText;
          if (textChanged || opts.forceInputEvent) dispatchSyntheticInput(input);
        }

        if (draft?.files?.length) {
          const allBlobsReady = draft.files.every((f) => f && (f.blob instanceof Blob || f.liveRef));
          if (allBlobsReady) {
            state.hydratingFiles = false;
            restoreFilesIntoForm(form, state, targetKey, draft.files);
          } else {
            state.hydratingFiles = true;
            void DraftStore.hydrateBlobs(targetKey).then((hydrated) => {
              if (gen !== state.restoreGen) return;
              state.hydratingFiles = false;
              if (!enabled || state.scopeKey !== targetKey) return;
              if (!hydrated?.files?.length) return;
              const liveEls = state.kind === "main"
                ? getMainEls()
                : state.kind === "drawer"
                  ? getDrawerEls()
                  : getWorkerEls();
              if (!liveEls.form) return;
              const wasSup = state.suppressCapture;
              state.suppressCapture = true;
              try {
                // Keep any files the user may have added while IDB was hydrating.
                const userAdded = snapshotFormFiles(liveEls.form, state, targetKey);
                const mergedIds = new Set(hydrated.files.map((x) => x.id));
                const combined = [...hydrated.files, ...userAdded.filter((x) => !mergedIds.has(x.id))];
                detachFormFilesPreservingUploads(liveEls.form, state);
                restoreFilesIntoForm(liveEls.form, state, targetKey, combined);
                drainComposerObservers(state);
              } finally {
                state.suppressCapture = wasSup;
              }
            });
          }
        } else {
          state.hydratingFiles = false;
        }
        drainComposerObservers(state);
      } finally {
        state.suppressCapture = prevSuppressed;
      }
      if (protectLiveText && targetKey) {
        captureState(state, { force: true, scopeKey: targetKey });
      }
      if (state.kind === "main") updateDockDraftIndicators();
    }

    function switchMainScope(nextRoot, opts = {}) {
      const nextKey = mainScopeFor(nextRoot);
      if (nextKey === main.scopeKey && main.initialized) return;
      if (main.initialized && !opts.skipCapture) {
        captureState(main, { force: true });
      }
      main.initialized = true;
      applyScopeDraft(main, nextKey, opts);
    }

    function clearFallbackQuoteIfMatches(state, els, submittedQuote) {
      if (state.kind === "main" && main.fallbackQuote) {
        if (!submittedQuote || sameQuoteSnapshot(main.fallbackQuote, submittedQuote)) {
          const wasSup = main.suppressCapture;
          main.suppressCapture = true;
          try {
            clearMainQuoteDom(els.reDraft, { skipNativeCancel: true });
            drainComposerObservers(main);
          } finally {
            main.suppressCapture = wasSup;
          }
        }
      }
      if (state.kind === "drawer" && drawer.fallbackQuote) {
        if (!submittedQuote || sameQuoteSnapshot(drawer.fallbackQuote, submittedQuote)) {
          drawer.fallbackQuote = null;
          if (els.targetReset) els.targetReset.hidden = true;
        }
      }
    }

    function clearScopeAfterSend(state, subOrScopeKey) {
      const subObj = subOrScopeKey && typeof subOrScopeKey === "object" ? subOrScopeKey : null;
      const scopeKey = subObj ? subObj.scopeKey : String(subOrScopeKey || "");
      if (!scopeKey) return;
      const els = state.kind === "main"
        ? getMainEls()
        : state.kind === "drawer"
          ? getDrawerEls()
          : getWorkerEls();

      // Release ONLY blob URLs belonging to this scope AND this submission's files,
      // never touching thumbnails currently displayed for another topic or follow-up draft.
      if (els.form && subObj) {
        BlobUrls.revokeAllForForm(els.form, {
          scopeKey,
          fileIds: subObj.fileIds,
          urls: subObj.fileBlobUrls,
          respectInUse: true,
        });
      }

      const curRev = getScopeRev(scopeKey);
      const revAtSubmit = subObj?.revAtSubmit || null;
      const textEditedAfter = !!(revAtSubmit && curRev.text !== revAtSubmit.text);
      const quoteEditedAfter = !!(revAtSubmit && curRev.quote !== revAtSubmit.quote);
      const filesEditedAfter = !!(revAtSubmit && curRev.files !== revAtSubmit.files);
      const anyEditedAfter = textEditedAfter || quoteEditedAfter || filesEditedAfter;

      const existing = DraftStore.get(scopeKey);
      const isCurrentScope = state.scopeKey === scopeKey;
      const liveText = isCurrentScope && els.input ? String(els.input.value || "") : "";
      const submittedFileIdSet = new Set(subObj?.fileIds || []);

      if (!subObj || !anyEditedAfter) {
        const existingTextChanged = !!(
          subObj && existing && existing.text && existing.text !== subObj.rawText
        );
        const existingExtraFiles = subObj && existing?.files?.length
          ? existing.files.filter((f) => f && !submittedFileIdSet.has(f.id))
          : [];
        const existingQuoteChanged = !!(
          subObj && existing?.quote && !sameQuoteSnapshot(existing.quote, subObj.quoteSnapshot)
        );
        const liveHasNewContent = isCurrentScope && (
          (liveText.length > 0 && (!subObj || liveText !== subObj.rawText || !existing))
          || (els.form && Array.isArray(els.form._files)
            && els.form._files.some((f) => f && !f.removed && !f.err && !submittedFileIdSet.has(f._tlDraftId)))
        );

        if (!existingTextChanged && !existingExtraFiles.length && !existingQuoteChanged && !liveHasNewContent) {
          DraftStore.clear(scopeKey);
          if (isCurrentScope) {
            clearFallbackQuoteIfMatches(state, els, subObj?.quoteSnapshot || null);
          }
          if (state.kind === "main") updateDockDraftIndicators();
          return;
        }
      }

      if (isCurrentScope) {
        const liveFiles = snapshotFormFiles(els.form, state, scopeKey)
          .filter((f) => !submittedFileIdSet.has(f.id));
        const liveQuote = state.kind === "main"
          ? (quoteEditedAfter ? readMainQuoteFromDom(scopeKey) : null)
          : state.kind === "drawer"
            ? (quoteEditedAfter ? readDrawerQuoteFromDom(scopeKey) : null)
            : null;
        if (!quoteEditedAfter) {
          clearFallbackQuoteIfMatches(state, els, subObj?.quoteSnapshot || null);
        }
        const nextDraft = {
          text: liveText,
          quote: liveQuote,
          files: liveFiles,
        };
        if (isDraftEmpty(nextDraft)) DraftStore.clear(scopeKey);
        else DraftStore.set(scopeKey, nextDraft);
      } else if (existing) {
        const nextText = textEditedAfter
          ? existing.text
          : (subObj && existing.text === subObj.rawText ? "" : existing.text);
        const nextQuote = quoteEditedAfter
          ? existing.quote
          : (subObj && sameQuoteSnapshot(existing.quote, subObj.quoteSnapshot) ? null : existing.quote);
        const nextFiles = (existing.files || []).filter((f) => f && !submittedFileIdSet.has(f.id));
        const nextDraft = {
          text: nextText,
          quote: nextQuote,
          files: nextFiles,
        };
        if (isDraftEmpty(nextDraft)) DraftStore.clear(scopeKey);
        else DraftStore.set(scopeKey, nextDraft);
      }

      if (state.kind === "main") updateDockDraftIndicators();
    }

    function hookFormMethods(form, state) {
      if (!form || form._tlDraftMethodsHooked) return;
      const hasAny = typeof form._clearFiles === "function"
        || typeof form._revokeFiles === "function"
        || typeof form._restoreFiles === "function";
      if (!hasAny) return;
      form._tlDraftMethodsHooked = true;

      if (typeof form._clearFiles === "function") {
        const origClear = form._clearFiles;
        form._clearFiles = function tlClearFiles() {
          if (enabled && !state.suppressCapture && !hasActiveSubmit(state, state.scopeKey) && state.scopeKey) {
            captureState(state, { force: true });
            state.clearedByHookScope = state.scopeKey;
            state.clearedByHookAt = Date.now();
          }
          state.inClearFiles = true;
          try {
            const ret = origClear.apply(this, arguments);
            drainComposerObservers(state);
            return ret;
          } finally {
            state.inClearFiles = false;
            BlobUrls.revokeFormUnused(form, { excludeUrls: getActiveSubmitBlobUrls(state) });
          }
        };
      }

      if (typeof form._revokeFiles === "function") {
        const origRevoke = form._revokeFiles;
        form._revokeFiles = function tlRevokeFiles(files) {
          const ret = origRevoke.apply(this, arguments);
          if (enabled && !state.inClearFiles && state.activeSubmits.length) {
            // Only fall back to _revokeFiles attribution when no fetch request claimed this submit.
            const revokedIds = new Set(
              Array.isArray(files) ? files.map((f) => f && f._tlDraftId).filter(Boolean) : []
            );
            let sub = null;
            if (revokedIds.size) {
              sub = state.activeSubmits.find(
                (s) => !s.fetchBound && !s.settled && s.fileIds.some((id) => revokedIds.has(id))
              ) || null;
            }
            if (!sub) {
              sub = state.activeSubmits.find((s) => !s.fetchBound && !s.settled) || null;
            }
            if (sub) {
              sub.settled = true;
              removeActiveSubmit(state, sub);
              clearScopeAfterSend(state, sub);
            }
          }
          BlobUrls.revokeFormUnused(form, { excludeUrls: getActiveSubmitBlobUrls(state) });
          return ret;
        };
      }

      if (typeof form._restoreFiles === "function") {
        const origRestore = form._restoreFiles;
        form._restoreFiles = function tlRestoreFiles(files) {
          const ret = origRestore.apply(this, arguments);
          if (enabled && state.activeSubmits.length && !state.suppressCapture) {
            // Send failed and Collie restored files back into composer: keep draft!
            const restoredIds = new Set(
              Array.isArray(files) ? files.map((f) => f && f._tlDraftId).filter(Boolean) : []
            );
            const sub = restoredIds.size
              ? state.activeSubmits.find((s) => !s.settled && s.fileIds.some((id) => restoredIds.has(id)))
              : state.activeSubmits.find((s) => !s.settled && !s.fetchBound);
            if (sub) {
              sub.settled = true;
              removeActiveSubmit(state, sub);
            }
            captureState(state, { force: true });
          }
          return ret;
        };
      }
    }

    function restoreFallbackQuoteAfterFailedSend(state, sub, fb) {
      if (!state || !sub || !fb || state.scopeKey !== sub.scopeKey) return;
      if (state.kind === "main") {
        const { reDraft } = getMainEls();
        const wasSup = main.suppressCapture;
        main.suppressCapture = true;
        try {
          renderMainQuoteFallback(reDraft, fb);
          main.fallbackQuote = fb;
          main.pendingNativeQuoteHydrate = (!fb.excerpt && fb.mode !== "supplement" && fb.entryId) ? fb : null;
          drainComposerObservers(main);
        } finally {
          main.suppressCapture = wasSup;
        }
      } else if (state.kind === "drawer") {
        const { targetText, targetReset } = getDrawerEls();
        const wasSup = drawer.suppressCapture;
        drawer.suppressCapture = true;
        try {
          if (targetText) {
            targetText.textContent = fb.text || fb.excerptText || "";
            if (fb.entryId) targetText.dataset.tlQuoteEntry = fb.entryId;
          }
          if (targetReset) targetReset.hidden = false;
          drawer.fallbackQuote = fb;
          drainComposerObservers(drawer);
        } finally {
          drawer.suppressCapture = wasSup;
        }
      }
    }

    function bindComposerEvents(form, input, state) {
      if (!form || form._tlDraftEventsBound) return;
      form._tlDraftEventsBound = true;

      if (input) {
        input.addEventListener("input", () => {
          if (!enabled || state.suppressCapture) return;
          if (state.kind === "drawer" && !state.scopeKey) syncDrawerState({ preserveLiveText: true });
          if (state.kind === "worker" && !state.scopeKey) syncWorkerState({ preserveLiveText: true });
          if (state.scopeKey) bumpScopeRev(state.scopeKey, "text");
          captureState(state, { force: true });
        });
        input.addEventListener("keydown", (ev) => {
          if (!enabled || state.suppressCapture) return;
          if (state.kind === "main" && ev.key === "Escape" && !ev.isComposing && ev.keyCode !== 229) {
            const { reDraft } = getMainEls();
            if (reDraft && !reDraft.hidden) {
              main.explicitQuoteCancelAt = Date.now();
              if (main.scopeKey) bumpScopeRev(main.scopeKey, "quote");
              if (main.fallbackQuote) {
                clearMainQuoteDom(reDraft, { skipNativeCancel: true });
              }
              queueMicrotask(() => captureState(main, { force: true }));
            }
          }
        }, true);
      }

      form.addEventListener("submit", () => {
        if (!enabled) return;
        if (state.kind === "drawer" && !state.scopeKey) syncDrawerState({ preserveLiveText: true });
        if (state.kind === "worker" && !state.scopeKey) syncWorkerState({ preserveLiveText: true });
        const scopeKey = state.scopeKey;
        if (!scopeKey) return;

        const rawText = input ? String(input.value || "") : "";
        const trimmedText = rawText.trim();
        const curFiles = Array.isArray(form._files) ? form._files.filter((f) => f && !f.removed) : [];
        const hasFileErr = curFiles.some((f) => !!f.err);
        const uploadingFiles = curFiles.filter((f) => f.uploading || (!f.path && !f.err));
        // Mirror Collie's bindComposer guards so blocked/empty submits never hide quotes or enqueue stale tokens.
        if (hasFileErr) return;
        if (!trimmedText && uploadingFiles.length) return;
        if (!trimmedText && !curFiles.length) return;

        // Persist latest state before submit in case send fails.
        captureState(state, { force: true });
        const storedAtSubmit = DraftStore.get(scopeKey);
        const revAtSubmit = { ...getScopeRev(scopeKey) };
        const fallbackQ = state.kind === "main"
          ? main.fallbackQuote
          : state.kind === "drawer"
            ? drawer.fallbackQuote
            : null;
        const submitId = `tl_sub_${++submitSeq}`;
        const sub = {
          id: submitId,
          scopeKey,
          kind: state.kind,
          at: Date.now(),
          rawText,
          trimmedText,
          fileIds: curFiles.map((f) => f._tlDraftId).filter(Boolean),
          fileNames: curFiles.map((f) => String(f.name || "")).filter(Boolean),
          filePaths: curFiles.map((f) => String(f.path || "")).filter(Boolean),
          fileBlobUrls: curFiles.map((f) => (typeof f.thumb === "string" ? f.thumb : "")).filter(Boolean),
          quoteSnapshot: storedAtSubmit?.quote ? { ...storedAtSubmit.quote } : null,
          revAtSubmit,
          uploadPending: uploadingFiles.length > 0,
          workerPaneHint: state.kind === "worker" ? extractWorkerPaneIdFromDom() : "",
          fallbackQuote: fallbackQ ? { ...fallbackQ } : null,
          fetchBound: false,
          reqId: "",
          clientMsgId: "",
          settled: false,
        };
        if (uploadingFiles.length) {
          Promise.allSettled(
            uploadingFiles.map((f) => (f.done && typeof f.done.then === "function" ? f.done : Promise.resolve()))
          ).then(() => {
            sub.uploadPending = false;
            sub.filePaths = curFiles.map((f) => String(f.path || "")).filter(Boolean);
          });
        }
        state.activeSubmits.push(sub);

        let hidMainFallback = false;
        if (fallbackQ && state.kind === "main") {
          const { reDraft } = getMainEls();
          if (reDraft && !reDraft.hidden) {
            const wasSup = main.suppressCapture;
            main.suppressCapture = true;
            try {
              reDraft.hidden = true;
              hidMainFallback = true;
            } finally {
              main.suppressCapture = wasSup;
            }
          }
        }

        // Release stale unbound submit if host aborted before issuing fetch.
        const staleMs = sub.uploadPending ? 20000 : 4000;
        setTimeout(() => {
          if (!sub.fetchBound && !sub.settled) {
            sub.settled = true;
            removeActiveSubmit(state, sub);
            if (hidMainFallback && sub.fallbackQuote) {
              restoreFallbackQuoteAfterFailedSend(state, sub, sub.fallbackQuote);
            }
          }
        }, staleMs);
      }, true);
    }

    function handleFilesMutation(state, form) {
      if (!enabled || state.suppressCapture) return;
      if ((state.kind === "drawer" || state.kind === "worker") && !state.open) return;
      const scopeKey = state.scopeKey;
      if (scopeKey && hasActiveSubmit(state, scopeKey)) {
        const activeIds = new Set();
        let alreadyEditedFiles = false;
        const curFilesRev = getScopeRev(scopeKey).files;
        for (const s of state.activeSubmits) {
          if (s.settled || s.scopeKey !== scopeKey) continue;
          for (const id of s.fileIds || []) activeIds.add(id);
          if (s.revAtSubmit && curFilesRev !== s.revAtSubmit.files) alreadyEditedFiles = true;
        }
        const hasNewLiveFile = Array.isArray(form._files) && form._files.some(
          (f) => f && !f.removed && !f.err && (!f._tlDraftId || !activeIds.has(f._tlDraftId))
        );
        if (!hasNewLiveFile && !alreadyEditedFiles) return;
        bumpScopeRev(scopeKey, "files");
        BlobUrls.revokeFormUnused(form, { excludeUrls: getActiveSubmitBlobUrls(state) });
        captureState(state, { force: true });
        return;
      }
      if (scopeKey) bumpScopeRev(scopeKey, "files");
      BlobUrls.revokeFormUnused(form, { excludeUrls: getActiveSubmitBlobUrls(state) });
      captureState(state);
    }

    function attachComposerObservers() {
      if (!enabled) return;

      // 1. Main composer (#super-composer)
      const { form: mForm, input: mInput, filesEl: mFiles, reDraft } = getMainEls();
      if (mForm) {
        hookFormMethods(mForm, main);
        bindComposerEvents(mForm, mInput, main);
        main.observedForm = mForm;
        if (mFiles !== main.observedFilesEl) {
          main.filesObserver?.disconnect();
          main.observedFilesEl = mFiles;
          if (mFiles) {
            main.filesObserver = new MutationObserver(() => handleFilesMutation(main, mForm));
            main.filesObserver.observe(mFiles, { childList: true, subtree: true, attributes: true });
          }
        }
        if (reDraft !== main.observedReDraftEl) {
          main.reDraftObserver?.disconnect();
          main.observedReDraftEl = reDraft;
          if (reDraft) {
            const cancelBtn = reDraft.querySelector("button");
            if (cancelBtn && !cancelBtn._tlDraftCancelBound) {
              cancelBtn._tlDraftCancelBound = true;
              cancelBtn.addEventListener("click", () => {
                if (!enabled || main.suppressCapture) return;
                main.explicitQuoteCancelAt = Date.now();
                if (main.scopeKey) bumpScopeRev(main.scopeKey, "quote");
                if (main.fallbackQuote) {
                  const wasSup = main.suppressCapture;
                  main.suppressCapture = true;
                  try {
                    clearMainQuoteDom(reDraft, { skipNativeCancel: true });
                  } finally {
                    main.suppressCapture = wasSup;
                  }
                }
                queueMicrotask(() => captureState(main, { force: true }));
              }, true);
            }
            main.reDraftObserver = new MutationObserver(() => {
              if (!enabled || main.suppressCapture) return;
              if (reDraft.hidden) {
                const isExplicitCancel = main.explicitQuoteCancelAt && Date.now() - main.explicitQuoteCancelAt < 1500;
                const isSending = hasActiveSubmit(main, main.scopeKey);
                if (!isExplicitCancel && !isSending) {
                  // Collie unexpectedly cleared #re-draft (e.g. non-contiguous anchor window):
                  // keep the cached quote and restore its visual fallback so user doesn't lose it.
                  const savedQuote = DraftStore.get(main.scopeKey)?.quote;
                  if (savedQuote) {
                    const wasSup = main.suppressCapture;
                    main.suppressCapture = true;
                    try {
                      renderMainQuoteFallback(reDraft, savedQuote);
                      main.fallbackQuote = savedQuote;
                      main.pendingNativeQuoteHydrate = (!savedQuote.excerpt && savedQuote.mode !== "supplement" && savedQuote.entryId)
                        ? savedQuote
                        : null;
                      drainComposerObservers(main);
                    } finally {
                      main.suppressCapture = wasSup;
                    }
                    return;
                  }
                }
              }
              captureState(main, { force: !reDraft.hidden && hasPostSubmitEdit(main, main.scopeKey) });
            });
            main.reDraftObserver.observe(reDraft, {
              childList: true,
              subtree: true,
              characterData: true,
              attributes: true,
              attributeFilter: ["hidden", "class"],
            });
          }
        }
      }

      // 2. Thread drawer composer (#td-composer)
      const { drawerEl: tdEl, listEl: tdList, titleEl: tdTitle, form: tdForm, input: tdInput, filesEl: tdFiles, targetReset } = getDrawerEls();
      if (tdForm) {
        hookFormMethods(tdForm, drawer);
        bindComposerEvents(tdForm, tdInput, drawer);
        drawer.observedForm = tdForm;
        if (tdFiles !== drawer.observedFilesEl) {
          drawer.filesObserver?.disconnect();
          drawer.observedFilesEl = tdFiles;
          if (tdFiles) {
            drawer.filesObserver = new MutationObserver(() => handleFilesMutation(drawer, tdForm));
            drawer.filesObserver.observe(tdFiles, { childList: true, subtree: true, attributes: true });
          }
        }
        if (targetReset && !targetReset._tlDraftCancelBound) {
          targetReset._tlDraftCancelBound = true;
          targetReset.addEventListener("click", () => {
            if (!enabled || drawer.suppressCapture) return;
            drawer.explicitQuoteCancelAt = Date.now();
            if (drawer.scopeKey) bumpScopeRev(drawer.scopeKey, "quote");
            drawer.fallbackQuote = null;
            queueMicrotask(() => captureState(drawer, { force: true }));
          }, true);
        }
      }
      if (tdEl !== drawer.observedDrawerEl || tdList !== drawer.observedListEl || tdTitle !== drawer.observedTitleEl) {
        drawer.drawerObserver?.disconnect();
        drawer.observedDrawerEl = tdEl;
        drawer.observedListEl = tdList;
        drawer.observedTitleEl = tdTitle;
        if (tdEl || tdList || tdTitle) {
          drawer.drawerObserver = new MutationObserver(() => syncDrawerState());
          if (tdEl) {
            drawer.drawerObserver.observe(tdEl, {
              attributes: true,
              attributeFilter: ["hidden", "aria-hidden", "class", "data-tl-drawer-root", "data-tl-drawer-topic", "data-topic"],
            });
          }
          if (tdList) {
            drawer.drawerObserver.observe(tdList, { childList: true });
          }
          if (tdTitle) {
            drawer.drawerObserver.observe(tdTitle, {
              childList: true,
              characterData: true,
              attributes: true,
              attributeFilter: ["title"],
            });
          }
        }
      }

      // 3. Worker drawer composer (#wd-composer)
      const {
        drawerEl: wdEl,
        form: wdForm,
        input: wdInput,
        filesEl: wdFiles,
        threadEl: wdThread,
        titleEl: wdTitle,
        popoutEl: wdPopout,
        altPopoutEl: wdAltPopout,
      } = getWorkerEls();
      if (wdForm) {
        hookFormMethods(wdForm, worker);
        bindComposerEvents(wdForm, wdInput, worker);
        worker.observedForm = wdForm;
        if (wdFiles !== worker.observedFilesEl) {
          worker.filesObserver?.disconnect();
          worker.observedFilesEl = wdFiles;
          if (wdFiles) {
            worker.filesObserver = new MutationObserver(() => handleFilesMutation(worker, wdForm));
            worker.filesObserver.observe(wdFiles, { childList: true, subtree: true, attributes: true });
          }
        }
      }
      const workerNodesSig = [
        wdEl ? "1" : "0",
        wdForm ? "1" : "0",
        wdThread ? "1" : "0",
        wdPopout ? "1" : "0",
        wdAltPopout ? "1" : "0",
        wdTitle ? "1" : "0",
      ].join("");
      if (wdEl !== worker.observedDrawerEl || workerNodesSig !== worker.observedWorkerNodesKey) {
        worker.drawerObserver?.disconnect();
        worker.observedDrawerEl = wdEl;
        worker.observedWorkerNodesKey = workerNodesSig;
        if (wdEl) {
          worker.drawerObserver = new MutationObserver(() => syncWorkerState());
          worker.drawerObserver.observe(wdEl, {
            attributes: true,
            attributeFilter: ["hidden", "aria-hidden", "class", "data-worker-key", "data-pane-id", "data-worker", "data-hist-id"],
          });
          if (wdForm) {
            worker.drawerObserver.observe(wdForm, {
              attributes: true,
              attributeFilter: ["hidden", "data-worker-key", "data-pane-id", "data-worker", "data-hist-id"],
            });
          }
          if (wdPopout) {
            worker.drawerObserver.observe(wdPopout, { attributes: true, attributeFilter: ["href", "hidden"] });
          }
          if (wdAltPopout) {
            worker.drawerObserver.observe(wdAltPopout, { attributes: true, attributeFilter: ["href", "hidden"] });
          }
          if (wdThread) {
            worker.drawerObserver.observe(wdThread, { childList: true });
          }
          if (wdTitle) {
            worker.drawerObserver.observe(wdTitle, { childList: true, characterData: true, attributes: true, attributeFilter: ["title"] });
          }
        }
      }
    }

    function syncDrawerState(opts = {}) {
      if (!enabled) return;
      const { drawerEl, listEl, input, form } = getDrawerEls();

      // Only close drawer state when #thread-drawer itself is actually hidden / aria-hidden="true".
      // NEVER close merely because #td-list momentarily has 0 .td-node children during SSE re-render.
      if (!isThreadDrawerVisible(drawerEl)) {
        if (drawer.open && drawer.scopeKey) {
          const justCleared = drawer.clearedByHookScope === drawer.scopeKey && Date.now() - drawer.clearedByHookAt < 500;
          const hasLiveContent = !!((input && input.value) || (form && Array.isArray(form._files) && form._files.length));
          if (!justCleared && (hasLiveContent || !DraftStore.has(drawer.scopeKey))) {
            captureState(drawer, { force: true });
          }
          drawer.clearedByHookScope = "";
        }
        drawer.open = false;
        drawer.activeRoot = "";
        drawer.activeTopicKey = "";
        drawer.scopeKey = "";
        return;
      }

      const ident = resolveDrawerIdentity();
      const nextRoot = ident?.rootId || "";
      const nextTopicKey = ident?.topicKey || "";
      const nextKey = ident?.scopeKey || "";

      // Drawer is visibly open, but #td-list & #td-title are momentarily empty during SSE re-render.
      if (!nextKey) {
        drawer.open = true;
        return;
      }

      if (drawer.open && drawer.scopeKey === nextKey) {
        if (nextRoot) drawer.activeRoot = nextRoot;
        if (nextTopicKey) drawer.activeTopicKey = nextTopicKey;
        return;
      }

      const hasLiveText = !!(input && typeof input.value === "string" && input.value.trim().length > 0);
      const isFocused = !!(input && document.activeElement === input);
      const targetDraft = DraftStore.get(nextKey);
      const targetHasText = !!(targetDraft && typeof targetDraft.text === "string" && targetDraft.text.length > 0);
      const justCleared = drawer.clearedByHookScope === drawer.scopeKey && Date.now() - drawer.clearedByHookAt < 500;

      const oldScope = drawer.scopeKey;
      const oldRoot = drawer.activeRoot;
      const oldTopicKey = drawer.activeTopicKey;

      // Case 1: Same-session root migration or fallback->canonical topic upgrade while drawer stayed open.
      const isSameSession = drawer.open && !!oldScope && isSameDrawerSessionMigration(oldRoot, oldTopicKey, oldScope, ident, listEl);
      if (isSameSession && !justCleared) {
        drawer.activeRoot = nextRoot || drawer.activeRoot;
        drawer.activeTopicKey = nextTopicKey || drawer.activeTopicKey;
        if (hasLiveText && !targetHasText) {
          if (DraftStore.has(oldScope) && !DraftStore.has(nextKey)) {
            DraftStore.migrateKey(oldScope, nextKey);
            migrateScopeRev(oldScope, nextKey);
          } else if (oldScope !== nextKey && !oldScope.startsWith("drawer:topic:")) {
            DraftStore.clear(oldScope);
          }
          drawer.scopeKey = nextKey;
          captureState(drawer, { force: true, scopeKey: nextKey });
          return;
        }
        if (!hasLiveText && DraftStore.has(oldScope) && !DraftStore.has(nextKey)) {
          DraftStore.migrateKey(oldScope, nextKey);
          migrateScopeRev(oldScope, nextKey);
          drawer.scopeKey = nextKey;
          return;
        }
        if (!hasLiveText && !DraftStore.has(oldScope) && DraftStore.has(nextKey)) {
          applyScopeDraft(drawer, nextKey);
          return;
        }
        drawer.scopeKey = nextKey;
        if (hasLiveText && !targetHasText) {
          captureState(drawer, { force: true, scopeKey: nextKey });
        } else {
          applyScopeDraft(drawer, nextKey, { preserveLiveText: !!opts.preserveLiveText });
        }
        return;
      }

      // Case 2: Drawer was open on a previous scope (switching topics, or untitled root migrated while focused).
      if (drawer.open && oldScope && oldScope !== nextKey) {
        const focusedMigrationFromFallback = isFocused && hasLiveText && !targetHasText
          && oldScope.startsWith("drawer:") && !oldScope.startsWith("drawer:topic:");
        if (focusedMigrationFromFallback) {
          if (!justCleared) {
            if (DraftStore.has(oldScope) && !DraftStore.has(nextKey)) {
              DraftStore.migrateKey(oldScope, nextKey);
              migrateScopeRev(oldScope, nextKey);
            } else {
              DraftStore.clear(oldScope);
            }
          }
          drawer.clearedByHookScope = "";
          drawer.activeRoot = nextRoot;
          drawer.activeTopicKey = nextTopicKey;
          drawer.scopeKey = nextKey;
          captureState(drawer, { force: true, scopeKey: nextKey });
          return;
        }
        if (!justCleared) captureState(drawer, { force: true });
        drawer.clearedByHookScope = "";
      }

      drawer.open = true;
      drawer.activeRoot = nextRoot;
      drawer.activeTopicKey = nextTopicKey;
      applyScopeDraft(drawer, nextKey, {
        preserveLiveText: !!opts.preserveLiveText,
      });
    }

    function clearWorkerUnreadyRetry() {
      if (worker.unreadyRetryTimer) {
        clearTimeout(worker.unreadyRetryTimer);
        worker.unreadyRetryTimer = 0;
      }
      worker.unreadyRetryCount = 0;
    }

    function scheduleWorkerUnreadyRetry() {
      if (worker.unreadyRetryTimer || worker.unreadyRetryCount >= 8) return;
      worker.unreadyRetryCount += 1;
      worker.unreadyRetryTimer = setTimeout(() => {
        worker.unreadyRetryTimer = 0;
        if (enabled && worker.unready) syncWorkerState();
      }, 120);
    }

    function syncWorkerState(opts = {}) {
      if (!enabled) return;
      const ident = resolveWorkerIdentity();
      if (!ident) {
        clearWorkerUnreadyRetry();
        if (worker.open && worker.scopeKey) {
          const justCleared = worker.clearedByHookScope === worker.scopeKey && Date.now() - worker.clearedByHookAt < 500;
          const { input, form } = getWorkerEls();
          const hasLiveContent = !!((input && input.value) || (form && Array.isArray(form._files) && form._files.length));
          if (!justCleared && (hasLiveContent || !DraftStore.has(worker.scopeKey))) {
            captureState(worker, { force: true });
          }
          worker.clearedByHookScope = "";
        }
        worker.open = false;
        worker.unready = false;
        worker.activeKey = "";
        worker.activeTier = 0;
        worker.activePaneId = "";
        worker.scopeKey = "";
        return;
      }

      // Drawer is visible but host has not populated a stable identifier yet (title is empty/placeholder).
      if (ident.tier === 0 || !ident.id) {
        worker.open = true;
        worker.unready = true;
        scheduleWorkerUnreadyRetry();
        return;
      }

      clearWorkerUnreadyRetry();
      const nextKey = workerScopeFor(ident.id);
      if (worker.open && worker.scopeKey === nextKey) {
        if (!worker.activeTier || ident.tier < worker.activeTier) {
          worker.activeTier = ident.tier;
        }
        if (ident.paneId) worker.activePaneId = ident.paneId;
        worker.unready = false;
        return;
      }

      const { input, form } = getWorkerEls();
      const hasLiveContent = !!((input && input.value) || (form && Array.isArray(form._files) && form._files.length));
      const justCleared = worker.clearedByHookScope === worker.scopeKey && Date.now() - worker.clearedByHookAt < 500;

      // Case A: Transitioning from unready state to first resolved identity.
      if (worker.open && worker.unready && !worker.scopeKey) {
        worker.unready = false;
        worker.activeKey = ident.id;
        worker.activeTier = ident.tier;
        worker.activePaneId = ident.paneId || "";
        if (hasLiveContent) {
          worker.scopeKey = nextKey;
          captureState(worker, { force: true });
        } else {
          applyScopeDraft(worker, nextKey);
        }
        return;
      }

      // Case B: Smooth tier upgrade within the same open drawer session (e.g. pane:%42 or fallback -> canonical workerKey).
      const samePaneSession = !ident.paneId || !worker.activePaneId || ident.paneId === worker.activePaneId;
      if (worker.open && worker.scopeKey && worker.activeTier > ident.tier && !justCleared && samePaneSession) {
        const oldScope = worker.scopeKey;
        const oldKey = worker.activeKey;
        if (worker.activeTier === 2 && oldKey) {
          workerKeyAliases.set(oldKey, ident.id);
        }
        worker.activeKey = ident.id;
        worker.activeTier = ident.tier;
        if (ident.paneId) worker.activePaneId = ident.paneId;
        if (DraftStore.has(oldScope) && !DraftStore.has(nextKey)) {
          DraftStore.migrateKey(oldScope, nextKey);
          migrateScopeRev(oldScope, nextKey);
          worker.scopeKey = nextKey;
          return;
        }
        if (!DraftStore.has(oldScope) && DraftStore.has(nextKey) && !hasLiveContent) {
          applyScopeDraft(worker, nextKey);
          return;
        }
        worker.scopeKey = nextKey;
        if (hasLiveContent) captureState(worker, { force: true });
        return;
      }

      // Case C: Switching from one worker drawer target to another (or opening fresh).
      if (worker.open && worker.scopeKey && worker.scopeKey !== nextKey) {
        if (!justCleared && hasLiveContent) {
          captureState(worker, { force: true });
        }
        worker.clearedByHookScope = "";
      }
      worker.open = true;
      worker.unready = false;
      worker.activeKey = ident.id;
      worker.activeTier = ident.tier;
      worker.activePaneId = ident.paneId || "";
      applyScopeDraft(worker, nextKey, { preserveLiveText: !!opts.preserveLiveText });
    }

    function lookupTopicTitleForEl(el) {
      const row = el?.closest?.("[data-thread-root]");
      const rootId = (row?.dataset?.threadRoot || "").trim();
      if (!rootId) return "";
      return String(topics.get(rootId)?.title || "").trim();
    }

    function onDocumentClickCapture(ev) {
      if (!enabled) return;
      const target = ev.target;
      if (!target || typeof target.closest !== "function") return;

      // Track worker drawer trigger clicks so we have canonical worker identity on frame 0 (desktop & mobile)
      if (!target.closest("#worker-drawer")) {
        const wkEl = target.closest(WORKER_LINK_SEL);
        if (wkEl) {
          const hrefParsed = parseWorkerHashHref(wkEl.getAttribute?.("href"));
          const wName = (
            wkEl.dataset?.openWorker
            || wkEl.dataset?.sideWorker
            || wkEl.dataset?.railWorker
            || wkEl.dataset?.worker
            || wkEl.dataset?.tdWorker
            || wkEl.dataset?.npWorker
            || wkEl.dataset?.tmOpenWorker
            || (hrefParsed?.kind === "worker" ? hrefParsed.value : "")
            || ""
          ).trim();
          const pId = (
            wkEl.dataset?.paneId
            || wkEl.dataset?.railPane
            || (hrefParsed?.kind === "pane" ? hrefParsed.value : "")
            || ""
          ).trim();
          const hId = (
            wkEl.dataset?.histId
            || (hrefParsed?.kind === "hist" ? hrefParsed.value : "")
            || ""
          ).trim();
          if (wName || pId || hId) {
            worker.lastOpenClick = { worker: wName, paneId: pId, histId: hId, at: Date.now() };
            if (wName && pId) workerKeyAliases.set(`pane:${pId}`, wName);
            if (wName && hId) workerKeyAliases.set(`h:${hId}`, wName);
          }
        }
      }

      // Track quote button clicks in main chat
      const reBtn = target.closest(".re-btn[data-re]");
      if (reBtn && !main.suppressCapture) {
        main.explicitQuoteCancelAt = 0;
        if (main.scopeKey) bumpScopeRev(main.scopeKey, "quote");
        main.lastQuoteClick = {
          entryId: (reBtn.dataset.re || "").trim(),
          topic: lookupTopicTitleForEl(reBtn),
          mode: "quote",
          excerpt: false,
          excerptText: "",
          at: Date.now(),
        };
        main.fallbackQuote = null;
        main.pendingNativeQuoteHydrate = null;
        const { reDraft } = getMainEls();
        if (reDraft && main.lastQuoteClick.entryId) {
          reDraft.dataset.tlQuoteEntry = main.lastQuoteClick.entryId;
        }
        queueMicrotask(() => captureState(main, { force: true }));
        return;
      }

      // Track inline supplement toggle clicks
      const toggleInline = target.closest("[data-toggle-inline]");
      if (toggleInline && !main.suppressCapture) {
        main.explicitQuoteCancelAt = 0;
        if (main.scopeKey) bumpScopeRev(main.scopeKey, "quote");
        main.fallbackQuote = null;
        main.pendingNativeQuoteHydrate = null;
        main.lastQuoteClick = {
          entryId: (toggleInline.dataset.toggleInline || "").trim(),
          topic: lookupTopicTitleForEl(toggleInline),
          mode: "supplement",
          excerpt: false,
          excerptText: "",
          at: Date.now(),
        };
        return;
      }

      // Track selection quote clicks (#sel-quote-btn / #sel-quote-bar-btn / #td-sel-quote-bar-btn)
      const selBtn = target.closest("#sel-quote-btn, #sel-quote-bar-btn, #td-sel-quote-bar-btn");
      if (selBtn) {
        let entryId = "";
        let excerptText = "";
        let topicTitle = "";
        try {
          const sel = window.getSelection?.();
          excerptText = (sel?.toString?.() || "").trim();
          const anchor = sel?.anchorNode;
          const anchorEl = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
          const msgEl = anchorEl?.closest?.(".msg[data-id], .td-node[data-entry-id]");
          entryId = (msgEl?.dataset?.id || msgEl?.dataset?.entryId || "").trim();
          topicTitle = lookupTopicTitleForEl(msgEl);
        } catch {}
        const isDrawerSel = selBtn.id === "td-sel-quote-bar-btn";
        if (isDrawerSel && !drawer.suppressCapture) {
          drawer.explicitQuoteCancelAt = 0;
          if (drawer.scopeKey) bumpScopeRev(drawer.scopeKey, "quote");
          drawer.lastQuoteClick = { entryId, topic: topicTitle, mode: "drawer-excerpt", excerpt: true, excerptText, at: Date.now() };
          queueMicrotask(() => captureState(drawer, { force: true }));
        } else if (!isDrawerSel && !main.suppressCapture) {
          main.explicitQuoteCancelAt = 0;
          if (main.scopeKey) bumpScopeRev(main.scopeKey, "quote");
          main.fallbackQuote = null;
          main.pendingNativeQuoteHydrate = null;
          main.lastQuoteClick = { entryId, topic: topicTitle, mode: "quote", excerpt: true, excerptText, at: Date.now() };
          const { reDraft } = getMainEls();
          if (reDraft && entryId) reDraft.dataset.tlQuoteEntry = entryId;
          queueMicrotask(() => captureState(main, { force: true }));
        }
        return;
      }

      // Track thread drawer branch reply clicks
      const tdReplyBtn = target.closest("[data-td-reply]");
      if (tdReplyBtn && !drawer.suppressCapture) {
        drawer.explicitQuoteCancelAt = 0;
        if (drawer.scopeKey) bumpScopeRev(drawer.scopeKey, "quote");
        drawer.lastQuoteClick = {
          entryId: (tdReplyBtn.dataset.tdReply || "").trim(),
          topic: String(topics.get(drawer.activeRoot)?.title || "").trim(),
          mode: "drawer-branch",
          excerpt: false,
          excerptText: "",
          at: Date.now(),
        };
        drawer.fallbackQuote = null;
        const { targetText } = getDrawerEls();
        if (targetText && drawer.lastQuoteClick.entryId) {
          targetText.dataset.tlQuoteEntry = drawer.lastQuoteClick.entryId;
        }
        queueMicrotask(() => captureState(drawer, { force: true }));
      }
    }

    function extractPaneFromWorkerSendUrl(url) {
      const m = String(url || "").match(/(?:^|\/)api\/(?:agents|panes)\/([^/?#]+)\/(?:prompt|text)(?:\?|$)/);
      return m ? safeDecodeURIComponent(m[1]).trim() : "";
    }

    function matchSubmitForFetch({ isSay, isWorkerSend, parsed, payloadText, urlPaneId }) {
      const now = Date.now();
      const states = isSay ? [main, drawer] : isWorkerSend ? [worker] : [];
      if (isSay && parsed && parsed.pick) return null;

      let best = null;
      let bestScore = -Infinity;
      for (const st of states) {
        for (const sub of st.activeSubmits) {
          if (sub.fetchBound || sub.settled) continue;
          if (now - sub.at > 30000) continue;
          if (isWorkerSend && sub.workerPaneHint && urlPaneId && sub.workerPaneHint !== urlPaneId) continue;

          let score = 0;
          if (typeof payloadText === "string") {
            const payloadTrim = payloadText.trim();
            if (sub.trimmedText && !payloadText.includes(sub.trimmedText)) {
              continue;
            }
            if (payloadText === sub.rawText || (sub.trimmedText && payloadTrim === sub.trimmedText)) {
              score += 100;
            } else if (
              sub.fileNames.length > 0
              && (sub.filePaths.some((p) => p && payloadText.includes(p))
                || sub.fileNames.some((n) => n && payloadText.includes(n)))
            ) {
              score += 90;
            } else if (!sub.trimmedText && sub.fileNames.length > 0) {
              score += 60;
            } else if (!sub.trimmedText && !sub.fileNames.length) {
              score += 10;
            } else {
              continue;
            }
          } else {
            score += 5;
          }

          if (sub.uploadPending) score -= 40;
          if (isWorkerSend && sub.workerPaneHint && urlPaneId && sub.workerPaneHint === urlPaneId) score += 20;
          if (isSay && parsed) {
            if (
              sub.kind === "drawer"
              && parsed.re
              && ((drawer.scopeKey && sub.scopeKey === drawer.scopeKey)
                || (drawer.activeRoot && sub.scopeKey === drawerScopeFor(drawer.activeRoot)))
            ) {
              score += 5;
            }
            if (sub.kind === "main" && !parsed.re) {
              score += sub.fallbackQuote ? 8 : 4;
            }
          }

          if (score > bestScore || (score === bestScore && best && sub.at < best.sub.at)) {
            bestScore = score;
            best = { state: st, sub };
          }
        }
      }
      return best;
    }

    function patchFetch() {
      if (fetchPatched || typeof window.fetch !== "function") return;
      fetchPatched = true;
      const origFetch = window.fetch;
      window.fetch = function tlDraftFetch(input, init) {
        if (!enabled) return origFetch.apply(this, arguments);
        const url = typeof input === "string"
          ? input
          : (input && typeof input.url === "string" ? input.url : "");
        const method = String(init?.method || (input && typeof input.method === "string" ? input.method : "GET")).toUpperCase();
        if (method === "GET" && shouldGuardFullStreamEarlierFetch(url)) {
          return buildGuardedEarlierResponse(init);
        }
        const isSay = method === "POST" && SAY_API_RE.test(url);
        const isWorkerSend = method === "POST" && WORKER_SEND_API_RE.test(url);
        if (!isSay && !isWorkerSend) {
          return origFetch.apply(this, arguments);
        }

        let parsed = null;
        if (init && typeof init.body === "string") {
          try {
            const rawObj = JSON.parse(init.body);
            if (rawObj && typeof rawObj === "object") parsed = rawObj;
          } catch {}
        }
        if (isSay && !(parsed && parsed.pick)) {
          releaseScrollAnchorForNavigation({ exitFocus: false });
        }

        const payloadText = parsed && typeof parsed.text === "string" ? parsed.text : undefined;
        const urlPaneId = isWorkerSend ? extractPaneFromWorkerSendUrl(url) : "";
        const matched = matchSubmitForFetch({ isSay, isWorkerSend, parsed, payloadText, urlPaneId });
        const targetState = matched?.state || null;
        const targetSub = matched?.sub || null;

        const reqId = `tl_req_${++fetchReqSeq}`;
        let nextInit = init;
        let injectedFallback = null;
        if (isSay && parsed && !parsed.pick && targetSub?.fallbackQuote) {
          const fb = targetSub.fallbackQuote;
          const fbId = String(fb.entryId || fb.replyTo || "").trim();
          if (fbId) {
            let mutated = false;
            if (!parsed.re) {
              parsed.re = fbId;
              mutated = true;
            } else if (targetSub.kind === "drawer" && parsed.re !== fbId) {
              parsed.re = fbId;
              mutated = true;
            }
            if (("reply_to" in parsed && !parsed.reply_to) || (fb.replyTo && !parsed.reply_to)) {
              parsed.reply_to = fb.replyTo || fbId;
              mutated = true;
            }
            if (parsed.re === fbId) {
              const excerptVal = fb.excerpt ? String(fb.excerptText || fb.text || "").trim() : "";
              if (excerptVal && !parsed.quote_text) {
                parsed.quote_text = excerptVal;
                mutated = true;
              }
              const topicVal = String(fb.topic || "").trim();
              if (topicVal && !parsed.topic) {
                parsed.topic = topicVal;
                mutated = true;
              }
            }
            if (mutated) {
              nextInit = { ...init, body: JSON.stringify(parsed) };
              injectedFallback = fb;
            }
          }
        }

        if (targetState && targetSub) {
          targetSub.fetchBound = true;
          targetSub.reqId = reqId;
          targetSub.clientMsgId = (parsed && typeof parsed.client_msg_id === "string" && parsed.client_msg_id.trim())
            ? parsed.client_msg_id.trim()
            : reqId;
          inFlightByReqId.set(reqId, { state: targetState, sub: targetSub, injectedFallback });
        }

        const p = origFetch.call(this, input, nextInit);
        if (targetState && targetSub) {
          const settle = (ok) => {
            const rec = inFlightByReqId.get(reqId);
            if (!rec) return;
            inFlightByReqId.delete(reqId);
            rec.sub.settled = true;
            removeActiveSubmit(rec.state, rec.sub);
            if (ok) {
              clearScopeAfterSend(rec.state, rec.sub);
            } else if (rec.injectedFallback) {
              restoreFallbackQuoteAfterFailedSend(rec.state, rec.sub, rec.injectedFallback);
            }
          };
          p.then((res) => settle(!!(res && res.ok)), () => settle(false));
        }
        return p;
      };
    }

    function bindDocumentListeners() {
      if (docListenersBound) return;
      docListenersBound = true;
      document.addEventListener("click", onDocumentClickCapture, true);
      window.addEventListener("pagehide", onPageHide);
    }

    function unbindDocumentListeners() {
      if (!docListenersBound) return;
      docListenersBound = false;
      document.removeEventListener("click", onDocumentClickCapture, true);
      window.removeEventListener("pagehide", onPageHide);
    }

    function onPageHide() {
      if (!enabled) return;
      captureState(main, { force: true });
      if (drawer.open) captureState(drawer, { force: true });
      if (worker.open && worker.scopeKey) captureState(worker, { force: true });
    }

    function disconnect() {
      clearWorkerUnreadyRetry();
      main.filesObserver?.disconnect();
      main.reDraftObserver?.disconnect();
      drawer.filesObserver?.disconnect();
      drawer.drawerObserver?.disconnect();
      worker.filesObserver?.disconnect();
      worker.drawerObserver?.disconnect();
      main.filesObserver = null;
      main.reDraftObserver = null;
      drawer.filesObserver = null;
      drawer.drawerObserver = null;
      worker.filesObserver = null;
      worker.drawerObserver = null;
      main.observedFilesEl = null;
      main.observedReDraftEl = null;
      drawer.observedFilesEl = null;
      drawer.observedDrawerEl = null;
      drawer.observedListEl = null;
      drawer.observedTitleEl = null;
      worker.observedFilesEl = null;
      worker.observedDrawerEl = null;
      worker.observedWorkerNodesKey = "";
    }

    function init() {
      const metaOk = DraftStore.loadAllMeta();
      if (metaOk) {
        void DraftStore.pruneOrphanBlobs();
      }
      patchFetch();
      bindDocumentListeners();
      attachComposerObservers();
      main.scopeKey = mainScopeFor(focusedRoot);
      main.initialized = true;
      if (DraftStore.has(main.scopeKey)) {
        applyScopeDraft(main, main.scopeKey, { preserveFocus: true });
      }
      syncDrawerState();
      syncWorkerState();
    }

    function teardownDrafts() {
      captureState(main, { force: true });
      if (drawer.open) captureState(drawer, { force: true });
      if (worker.open && worker.scopeKey) captureState(worker, { force: true });
      if (main.observedForm) BlobUrls.revokeFormUnused(main.observedForm);
      if (drawer.observedForm) BlobUrls.revokeFormUnused(drawer.observedForm);
      if (worker.observedForm) BlobUrls.revokeFormUnused(worker.observedForm);
      disconnect();
      unbindDocumentListeners();
      clearQuotaNotice();
      main.initialized = false;
      main.activeSubmits.length = 0;
      drawer.activeSubmits.length = 0;
      worker.activeSubmits.length = 0;
      inFlightByReqId.clear();
    }

    function migrateAliases(aliases) {
      let changed = false;
      for (const [oldRoot, newRoot] of aliases) {
        const oldMain = mainScopeFor(oldRoot);
        const newMain = mainScopeFor(newRoot);
        if (DraftStore.migrateKey(oldMain, newMain)) {
          migrateScopeRev(oldMain, newMain);
          if (main.scopeKey === oldMain) main.scopeKey = newMain;
          changed = true;
        }
        if (oldRoot && newRoot && oldRoot !== newRoot) {
          drawerRootAliases.set(oldRoot, newRoot);
          if (drawer.activeRoot === oldRoot) drawer.activeRoot = newRoot;
        }
        const oldDrawer = drawerScopeFor(oldRoot);
        const newDrawer = drawerScopeFor(newRoot);
        if (DraftStore.migrateKey(oldDrawer, newDrawer)) {
          migrateScopeRev(oldDrawer, newDrawer);
          if (drawer.scopeKey === oldDrawer) {
            drawer.scopeKey = newDrawer;
            drawer.activeRoot = newRoot;
          }
          changed = true;
        }
      }
      if (changed) updateDockDraftIndicators();
    }

    function hasTopicDraft(rootId) {
      return !!rootId && DraftStore.has(mainScopeFor(rootId));
    }

    function clearScope(key) {
      if (!key) return;
      DraftStore.clear(key);
      if (main.scopeKey === key) applyScopeDraft(main, key, { preserveFocus: true, explicitClear: true });
      else if (drawer.scopeKey === key) applyScopeDraft(drawer, key, { explicitClear: true });
      else if (worker.scopeKey === key) applyScopeDraft(worker, key, { explicitClear: true });
      updateDockDraftIndicators();
    }

    return {
      init,
      teardown: teardownDrafts,
      attachComposerObservers,
      switchMainScope,
      syncDrawerState,
      syncWorkerState,
      tryHydratePendingMainQuote,
      migrateAliases,
      hasTopicDraft,
      clearScope,
      getKeys: () => DraftStore.keys(),
      getDrawerScopeKey: () => drawer.scopeKey,
      getWorkerScopeKey: () => worker.scopeKey,
      isIdbDisabled: () => DraftStore.isIdbDisabled(),
      isMetaLoadedOk: () => DraftStore.isMetaLoadedOk(),
      captureMain: () => captureState(main, { force: true }),
    };
  })();

  function updateDockDraftIndicators() {
    if (!dockControls?.lanes) return;
    for (const lane of dockControls.lanes.values()) {
      for (const [rootId, chip] of lane.chips) {
        const hasDraft = DraftManager.hasTopicDraft(rootId);
        if (hasDraft) {
          if (chip.button.dataset.tlHasDraft !== "1") chip.button.dataset.tlHasDraft = "1";
        } else if (chip.button.hasAttribute("data-tl-has-draft")) {
          chip.button.removeAttribute("data-tl-has-draft");
        }
      }
    }
  }

  function hashTopicLane(key) {
    const norm = normCollectorKey(key);
    const str = norm || String(key || "").trim().toLowerCase().replace(/\s+/g, " ");
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) % LANE_COUNT;
  }

  function getImmutableTopicColor(collectorTopic, fallbackKey) {
    if (
      collectorTopic &&
      Number.isInteger(collectorTopic.color_index) &&
      collectorTopic.color_index >= 0 &&
      collectorTopic.color_index < LANE_COUNT
    ) {
      return collectorTopic.color_index;
    }
    const nk = normCollectorKey(
      (collectorTopic && (collectorTopic.topic || collectorTopic.title)) || fallbackKey || ""
    );
    const reg = collectorSnapshot && collectorSnapshot.topic_colors;
    if (nk && reg && typeof reg === "object" && Object.prototype.hasOwnProperty.call(reg, nk)) {
      const v = Number(reg[nk]);
      if (Number.isInteger(v) && v >= 0 && v < LANE_COUNT) return v;
    }
    const cacheKey = nk || String(fallbackKey || "");
    if (cacheKey && assignedLanes.has(cacheKey)) {
      const existing = assignedLanes.get(cacheKey);
      if (Number.isInteger(existing) && existing >= 0 && existing < LANE_COUNT) return existing;
    }
    const usedVals = Array.from(assignedLanes.values());
    const prevLane = usedVals.length ? [usedVals[usedVals.length - 1]] : [];
    const h = pickAntiCollisionLane(cacheKey, prevLane, [], [], usedVals);
    if (cacheKey) assignedLanes.set(cacheKey, h);
    return h;
  }

  function hueRingDistance(a, b) {
    const pa = Object.prototype.hasOwnProperty.call(HUE_RING_POS, a) ? HUE_RING_POS[a] : a;
    const pb = Object.prototype.hasOwnProperty.call(HUE_RING_POS, b) ? HUE_RING_POS[b] : b;
    const diff = Math.abs(pa - pb);
    return Math.min(diff, LANE_COUNT - diff);
  }

  function minHueDistance(candidate, lanes) {
    if (!lanes || !lanes.length) return Math.floor(LANE_COUNT / 2);
    let min = LANE_COUNT;
    for (let i = 0; i < lanes.length; i++) {
      const d = hueRingDistance(candidate, lanes[i]);
      if (d < min) min = d;
    }
    return min;
  }

  function pickAntiCollisionLane(rootId, d1Lanes, d2Lanes, d3Lanes, recentLanes) {
    const base = hashTopicLane(rootId);
    const usage = new Array(LANE_COUNT).fill(0);
    for (let i = 0; i < recentLanes.length; i++) {
      const l = recentLanes[i];
      if (Number.isInteger(l) && l >= 0 && l < LANE_COUNT) usage[l] += 1;
    }
    let bestLane = base;
    let bestScore = null;
    for (let step = 0; step < LANE_COUNT; step++) {
      // Stride by 5 around the 16-hue ring (gcd(5,16)=1) so hash collisions jump across hues.
      const candidate = (base + step * 5) % LANE_COUNT;
      const minD1 = minHueDistance(candidate, d1Lanes);
      const minD2 = minHueDistance(candidate, d2Lanes);
      const minD3 = minHueDistance(candidate, d3Lanes);
      const nonAdj = !d1Lanes || !d1Lanes.length || minD1 >= 2 ? 1 : 0;
      const score = [
        -usage[candidate],
        nonAdj,
        minD1 >= 3 ? 3 : minD1,
        minD2 >= 2 ? 2 : minD2,
        minD3 >= 1 ? 1 : 0,
        minD1,
        minD2,
        -step,
      ];
      if (!bestScore) {
        bestScore = score;
        bestLane = candidate;
        continue;
      }
      for (let k = 0; k < score.length; k++) {
        if (score[k] !== bestScore[k]) {
          if (score[k] > bestScore[k]) {
            bestScore = score;
            bestLane = candidate;
          }
          break;
        }
      }
    }
    return bestLane;
  }

  function cleanLabel(text, maxLen = 30) {
    let s = String(text || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!s) return "";
    const chars = Array.from(s);
    if (chars.length > maxLen) {
      s = chars.slice(0, maxLen - 1).join("").trimEnd() + "…";
    }
    return s;
  }

  function extractSnippetFromRow(row) {
    if (!row) return "";
    const msg = row.querySelector(".msg.user, .msg.assistant");
    if (!msg) return "";
    const parts = [];
    const walker = document.createTreeWalker(msg, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (
          p.closest(
            ".msg-acts, .msg-foot, .decision-wrap, .reply-opts, .pin-ind, .src-badge, .re, .tl-lane-badge, .inplace-receipts, pre, code"
          )
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        return node.nodeValue && node.nodeValue.trim()
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_SKIP;
      },
    });
    let len = 0;
    let n;
    while ((n = walker.nextNode())) {
      const t = n.nodeValue.trim();
      if (!t) continue;
      parts.push(t);
      len += t.length;
      if (len >= 64) break;
    }
    return cleanLabel(parts.join(" "), 28);
  }

  function isElementHiddenInside(el, stopAncestor) {
    for (let cur = el; cur && cur !== stopAncestor; cur = cur.parentElement) {
      if (cur.hidden || cur.classList.contains("hidden") || cur.style?.display === "none") return true;
    }
    return false;
  }

  function hasNativeTerminalApprovalBar(wrap) {
    if (!wrap || isElementHiddenInside(wrap, wrap.parentElement)) return false;
    return Array.from(wrap.querySelectorAll("[data-pq-ask-pane]"))
      .some((ask) => !isElementHiddenInside(ask, wrap));
  }

  function setUnifiedReady(ready) {
    const root = document.documentElement;
    if (ready && enabled && CFG.showQuickBar) {
      if (root.dataset.tlUnified !== "1") root.dataset.tlUnified = "1";
    } else {
      delete root.dataset.tlUnified;
    }
  }

  function syncRootAttrs() {
    const root = document.documentElement;
    if (!root) return;
    if (!enabled || nativeMode) {
      delete root.dataset.tlEnabled;
      delete root.dataset.tlUnified;
      delete root.dataset.tlStrength;
      delete root.dataset.tlBadges;
      return;
    }
    root.dataset.tlEnabled = "1";
    root.dataset.tlStrength = CFG.tintStrength || "balanced";
    root.dataset.tlBadges = CFG.showLaneBadge ? "1" : "0";
  }

  function isMessageRow(row) {
    return !!(row && (row.classList.contains("say") || row.classList.contains("mine") || row.classList.contains("event")));
  }

  function isEmptyOrOnboardingRow(row) {
    if (!row) return false;
    return row.classList.contains("hello")
      || row.classList.contains("onboarding")
      || row.classList.contains("onb-shell")
      || row.hasAttribute("data-onb-phase");
  }

  function isThreadSeparatorRow(row) {
    if (!row) return false;
    return row.classList.contains("day-sep")
      || row.classList.contains("time-sep")
      || row.classList.contains("unread-sep")
      || row.classList.contains("earlier-row");
  }

  function isSystemNoticeRow(row) {
    if (!row || isMessageRow(row) || isThreadSeparatorRow(row) || isEmptyOrOnboardingRow(row)) {
      return false;
    }
    if (
      row.classList.contains("router-auth-note")
      || row.classList.contains("router-region-note")
      || row.hasAttribute("data-router-auth-code")
      || row.classList.contains("tl-focus-empty")
      || row.classList.contains("system-notice")
      || row.classList.contains("sys-notice")
      || row.classList.contains("error-banner")
      || row.classList.contains("status-banner")
      || row.classList.contains("notice")
      || row.classList.contains("banner")
      || row.classList.contains("mobile-nudge-line")
    ) {
      return true;
    }
    const role = (row.getAttribute("role") || "").toLowerCase();
    if (role === "alert" || role === "note" || role === "status") {
      return true;
    }
    const cls = typeof row.className === "string" ? row.className : "";
    return /(?:^|\s)(?:[\w-]*?(?:error|warn|alert|notice|note|banner|status|offline|disconnected)[\w-]*)(?:\s|$)/i.test(cls);
  }

  function removeFocusEmptyBar() {
    if (focusEmptyEl) {
      try {
        focusEmptyEl.remove();
      } catch {}
      focusEmptyEl = null;
    }
  }

  function syncFocusEmptyBar(threadEl, show, topicTitle) {
    const host = threadEl?.parentElement || null;
    if (!show || !threadEl || !host) {
      removeFocusEmptyBar();
      return;
    }
    const copy = FOCUS_EMPTY_COPY[getLang()] || FOCUS_EMPTY_COPY.zh;
    if (!focusEmptyEl) {
      const bar = document.createElement("div");
      bar.className = "tl-focus-empty";
      bar.dataset.tlOwned = "1";
      bar.dataset.tlFocus = "keep";
      bar.setAttribute("role", "status");
      bar.setAttribute("aria-live", "polite");
      const textEl = document.createElement("span");
      textEl.className = "tl-focus-empty-text";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tl-focus-empty-btn";
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        clearFocus();
      });
      bar.append(textEl, btn);
      focusEmptyEl = bar;
    }
    const textNode = focusEmptyEl.children[0];
    const btnNode = focusEmptyEl.children[1];
    const cleanTitle = String(topicTitle || "").trim();
    const nextText = cleanTitle ? copy.withTitle(cleanTitle) : copy.generic;
    if (textNode && textNode.textContent !== nextText) textNode.textContent = nextText;
    if (btnNode && btnNode.textContent !== copy.restore) btnNode.textContent = copy.restore;
    if (focusEmptyEl.dataset.tlOwned !== "1") focusEmptyEl.dataset.tlOwned = "1";
    if (focusEmptyEl.dataset.tlFocus !== "keep") focusEmptyEl.dataset.tlFocus = "keep";
    if (focusEmptyEl.parentElement !== host || threadEl.nextElementSibling !== focusEmptyEl) {
      threadEl.insertAdjacentElement("afterend", focusEmptyEl);
    }
  }

  function isFilterFocusActive() {
    return enabled && !nativeMode && !!focusedRoot && (CFG.focusMode || "filter") === "filter";
  }

  function isWorkerJumpBypassActive(now = performance.now()) {
    return workerJumpBypassUntil > 0 && now < workerJumpBypassUntil;
  }

  function flushGuardedEarlierWaiters() {
    if (!guardedEarlierWaiters.length) return;
    const waiters = guardedEarlierWaiters;
    guardedEarlierWaiters = [];
    for (let i = 0; i < waiters.length; i++) {
      try {
        waiters[i]();
      } catch {}
    }
  }

  function armWorkerJumpBypass(durationMs = WORKER_JUMP_BYPASS_MS) {
    workerJumpBypassUntil = Math.max(workerJumpBypassUntil, performance.now() + durationMs);
    guardedEarlierCooldownUntil = 0;
    flushGuardedEarlierWaiters();
  }

  function shouldGuardFullStreamEarlierFetch(rawUrl) {
    if (!isFilterFocusActive() || isWorkerJumpBypassActive() || !rawUrl || !EARLIER_API_RE.test(rawUrl)) return false;
    try {
      const base = (window.location && window.location.origin && window.location.origin !== "null")
        ? window.location.origin
        : "http://127.0.0.1";
      const parsed = new URL(rawUrl, base);
      if (!EARLIER_API_PATH_RE.test(parsed.pathname)) return false;
      const params = parsed.searchParams;
      if (!params.get("before")) return false;
      if (params.get("until") || params.get("anchor") || params.get("after") || params.get("thread") || params.get("root")) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function createGuardedEarlierHttpResponse(throttled) {
    const body = JSON.stringify({
      entries: [{}],
      has_older: true,
      more: true,
      tl_guarded: true,
      tl_throttled: !!throttled,
    });
    if (typeof Response === "function") {
      return new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    }
    return {
      ok: true,
      status: 200,
      headers: { get: (k) => (String(k || "").toLowerCase() === "content-type" ? "application/json" : null) },
      text: () => Promise.resolve(body),
      json: () => Promise.resolve(JSON.parse(body)),
    };
  }

  function buildGuardedEarlierResponse(init) {
    const now = performance.now();
    const sc = observedScrollerEl || getThreadScroller();
    const inRubberBand = !!(sc && sc.scrollTop < 0);
    const waitForTouch = userTouchActive || inRubberBand;
    const remainingCooldown = Math.max(0, guardedEarlierCooldownUntil - now);

    if (!waitForTouch && remainingCooldown <= 0) {
      guardedEarlierCooldownUntil = now + EARLIER_GUARD_COOLDOWN_MS;
      return Promise.resolve(createGuardedEarlierHttpResponse(false));
    }

    const signal = init && init.signal ? init.signal : null;
    return new Promise((resolve) => {
      let settled = false;
      let timer = 0;
      const deadline = now + Math.max(remainingCooldown, waitForTouch ? EARLIER_GUARD_TOUCH_WAIT_MAX_MS : 0);

      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        const idx = guardedEarlierWaiters.indexOf(finish);
        if (idx >= 0) guardedEarlierWaiters.splice(idx, 1);
        if (signal && typeof signal.removeEventListener === "function") {
          try { signal.removeEventListener("abort", finish); } catch {}
        }
        if (isFilterFocusActive() && !isWorkerJumpBypassActive()) {
          guardedEarlierCooldownUntil = performance.now() + EARLIER_GUARD_COOLDOWN_MS;
        }
        resolve(createGuardedEarlierHttpResponse(true));
      };

      const check = () => {
        if (settled) return;
        const t = performance.now();
        if (!enabled || !isFilterFocusActive() || isWorkerJumpBypassActive(t)) {
          finish();
          return;
        }
        const scNow = observedScrollerEl || getThreadScroller();
        const stillTouchOrRubber = userTouchActive || !!(scNow && scNow.scrollTop < 0);
        const cooldownLeft = guardedEarlierCooldownUntil - t;
        if ((!stillTouchOrRubber && cooldownLeft <= 0) || t >= deadline) {
          finish();
          return;
        }
        const nextWait = Math.min(
          Math.max(40, stillTouchOrRubber ? 80 : Math.ceil(cooldownLeft)),
          Math.max(16, Math.ceil(deadline - t))
        );
        timer = setTimeout(check, nextWait);
      };

      guardedEarlierWaiters.push(finish);
      if (signal) {
        if (signal.aborted) {
          finish();
          return;
        }
        if (typeof signal.addEventListener === "function") {
          signal.addEventListener("abort", finish, { once: true });
        }
      }
      const initialWait = Math.min(
        Math.max(40, waitForTouch ? 80 : Math.ceil(remainingCooldown)),
        Math.max(16, Math.ceil(deadline - now))
      );
      timer = setTimeout(check, initialWait);
    });
  }

  function unwrapLoadMoreGuard() {
    const el = loadMoreGuardEl;
    if (!el) return;
    const raw = loadMoreRawFn;
    const hadOwn = loadMoreHadOwnProp;
    loadMoreGuardEl = null;
    loadMoreRawFn = undefined;
    loadMoreHadOwnProp = false;
    try {
      delete el._loadMore;
      if (hadOwn || raw !== undefined) el._loadMore = raw;
    } catch {}
  }

  function wrapLoadMoreGuard(threadEl) {
    if (loadMoreGuardEl === threadEl) return;
    unwrapLoadMoreGuard();
    if (!threadEl) return;
    const hadOwn = Object.prototype.hasOwnProperty.call(threadEl, "_loadMore");
    let rawFn = threadEl._loadMore;
    const guarded = function tlGuardedLoadMore() {
      if (isFilterFocusActive() && !isWorkerJumpBypassActive()) return false;
      if (typeof rawFn === "function") return rawFn.apply(this, arguments);
      return false;
    };
    try {
      Object.defineProperty(threadEl, "_loadMore", {
        configurable: true,
        enumerable: true,
        get() {
          return typeof rawFn === "function" ? guarded : rawFn;
        },
        set(next) {
          rawFn = next;
          loadMoreRawFn = next;
        },
      });
      loadMoreGuardEl = threadEl;
      loadMoreRawFn = rawFn;
      loadMoreHadOwnProp = hadOwn;
    } catch {}
  }

  function getThreadScroller(threadEl = document.getElementById("super-thread")) {
    const sc = threadEl?.parentElement || null;
    return sc && sc.isConnected ? sc : null;
  }

  function isScrollableContainer(sc) {
    return !!(sc && sc.isConnected && sc.clientHeight > 0 && sc.scrollHeight > sc.clientHeight + 2);
  }

  function getDistFromBottom(sc) {
    if (!sc || sc.clientHeight <= 0) return 0;
    return Math.max(0, sc.scrollHeight - sc.scrollTop - sc.clientHeight);
  }

  function isRowVisiblyRendered(row) {
    if (!row || !row.isConnected) return false;
    const rect = row.getBoundingClientRect?.();
    return !!(rect && rect.height > 0.5 && rect.width > 0.5);
  }

  function isEligibleAnchorRow(row, filterRoot) {
    if (!isMessageRow(row)) return false;
    if (row.dataset.tlArchived === "1") return false;
    if (filterRoot) {
      if (row.dataset.tlFocus && row.dataset.tlFocus !== "match") return false;
      const rowRoot = row.dataset.tlRoot || row.dataset.threadRoot || "";
      if (rowRoot && rowRoot !== filterRoot) return false;
    }
    return true;
  }

  function readRenderedRect(row) {
    const rect = row?.getBoundingClientRect?.();
    return rect && rect.height > 0.5 && rect.width > 0.5 ? rect : null;
  }

  function makeAnchorRecord(row, rect, sr, sc, childIdx) {
    lastAnchorChildIndex = childIdx;
    return {
      row,
      offset: rect.top - sr.top,
      scrollTop: sc.scrollTop,
      seq: userGestureSeq,
    };
  }

  function findNearbyVisibleAnchor(children, filterRoot, edgeTop, edgeBottom, sr, sc) {
    const len = children.length;
    if (!len) return null;
    let seedIdx = -1;
    if (lastAnchorChildIndex >= 0 && lastAnchorChildIndex < len && lastUserAnchor?.row && children[lastAnchorChildIndex] === lastUserAnchor.row) {
      seedIdx = lastAnchorChildIndex;
    } else if (lastAnchorChildIndex >= 0 && lastAnchorChildIndex < len && isEligibleAnchorRow(children[lastAnchorChildIndex], filterRoot)) {
      seedIdx = lastAnchorChildIndex;
    }
    if (seedIdx < 0) return null;

    const findPrevEligible = (fromIdx) => {
      for (let i = fromIdx - 1; i >= 0; i--) {
        if (isEligibleAnchorRow(children[i], filterRoot)) return i;
      }
      return -1;
    };
    const findNextEligible = (fromIdx) => {
      for (let i = fromIdx + 1; i < len; i++) {
        if (isEligibleAnchorRow(children[i], filterRoot)) return i;
      }
      return -1;
    };

    if (!isEligibleAnchorRow(children[seedIdx], filterRoot)) return null;
    const seedRect = readRenderedRect(children[seedIdx]);
    if (!seedRect) return null;

    const MAX_LOCAL_STEPS = 8;
    if (seedRect.bottom > edgeTop && seedRect.top < edgeBottom) {
      // Seed is already intersecting viewport; walk backward to find exact first visible row.
      let bestIdx = seedIdx;
      let bestRect = seedRect;
      let steps = 0;
      while (steps < MAX_LOCAL_STEPS) {
        const prevIdx = findPrevEligible(bestIdx);
        if (prevIdx < 0) return makeAnchorRecord(children[bestIdx], bestRect, sr, sc, bestIdx);
        const prevRect = readRenderedRect(children[prevIdx]);
        if (!prevRect) return null;
        if (prevRect.bottom <= edgeTop) {
          return makeAnchorRecord(children[bestIdx], bestRect, sr, sc, bestIdx);
        }
        bestIdx = prevIdx;
        bestRect = prevRect;
        steps += 1;
      }
      return null;
    }

    if (seedRect.bottom <= edgeTop) {
      // Seed is above viewport (user scrolled down): probe forward a few eligible rows.
      let curIdx = seedIdx;
      for (let steps = 0; steps < MAX_LOCAL_STEPS; steps++) {
        const nextIdx = findNextEligible(curIdx);
        if (nextIdx < 0) return null;
        const nextRect = readRenderedRect(children[nextIdx]);
        if (!nextRect) return null;
        if (nextRect.bottom > edgeTop) {
          if (nextRect.top < edgeBottom) {
            return makeAnchorRecord(children[nextIdx], nextRect, sr, sc, nextIdx);
          }
          return null;
        }
        curIdx = nextIdx;
      }
      return null;
    }

    // Seed is below viewport (user scrolled up): probe backward a few eligible rows.
    let curIdx = seedIdx;
    let firstInViewIdx = -1;
    let firstInViewRect = null;
    for (let steps = 0; steps < MAX_LOCAL_STEPS; steps++) {
      const prevIdx = findPrevEligible(curIdx);
      if (prevIdx < 0) {
        return firstInViewIdx >= 0 ? makeAnchorRecord(children[firstInViewIdx], firstInViewRect, sr, sc, firstInViewIdx) : null;
      }
      const prevRect = readRenderedRect(children[prevIdx]);
      if (!prevRect) return null;
      if (prevRect.bottom <= edgeTop) {
        return firstInViewIdx >= 0 ? makeAnchorRecord(children[firstInViewIdx], firstInViewRect, sr, sc, firstInViewIdx) : null;
      }
      if (prevRect.top < edgeBottom) {
        firstInViewIdx = prevIdx;
        firstInViewRect = prevRect;
      }
      curIdx = prevIdx;
    }
    return null;
  }

  function captureVisibleAnchor(threadEl, sc, expectedFocusRoot = "") {
    if (!threadEl || !isScrollableContainer(sc)) return null;
    const sr = sc.getBoundingClientRect?.();
    if (!sr || sr.height <= 0) return null;
    const edgeTop = sr.top + 4;
    const edgeBottom = sr.bottom - 4;
    const filterRoot = expectedFocusRoot && (CFG.focusMode || "filter") === "filter" ? expectedFocusRoot : "";
    const children = threadEl.children;
    if (!children || !children.length) return null;

    // Fast O(1) nearby probe around the last captured anchor during incremental scrolling.
    const nearby = findNearbyVisibleAnchor(children, filterRoot, edgeTop, edgeBottom, sr, sc);
    if (nearby) return nearby;

    // Collect eligible rows using cheap DOM checks (0 layout/getBoundingClientRect calls),
    // then binary search in O(log M) to find the first row intersecting the viewport.
    const eligible = [];
    const eligibleChildIdx = [];
    for (let i = 0; i < children.length; i++) {
      const row = children[i];
      if (isEligibleAnchorRow(row, filterRoot)) {
        eligible.push(row);
        eligibleChildIdx.push(i);
      }
    }
    if (!eligible.length) return null;

    let lo = 0;
    let hi = eligible.length - 1;
    let firstAfterTopPos = -1;
    let firstAfterTopRect = null;
    let lastAbovePos = -1;
    let lastAboveRect = null;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      let probePos = mid;
      let rect = readRenderedRect(eligible[probePos]);
      if (!rect) {
        probePos = -1;
        for (let step = 1; mid - step >= lo || mid + step <= hi; step++) {
          if (mid - step >= lo) {
            const rL = readRenderedRect(eligible[mid - step]);
            if (rL) {
              probePos = mid - step;
              rect = rL;
              break;
            }
          }
          if (mid + step <= hi) {
            const rR = readRenderedRect(eligible[mid + step]);
            if (rR) {
              probePos = mid + step;
              rect = rR;
              break;
            }
          }
        }
        if (probePos < 0 || !rect) break;
      }

      if (rect.bottom > edgeTop) {
        if (firstAfterTopPos < 0 || probePos < firstAfterTopPos) {
          firstAfterTopPos = probePos;
          firstAfterTopRect = rect;
        }
        hi = probePos - 1;
      } else {
        if (probePos > lastAbovePos) {
          lastAbovePos = probePos;
          lastAboveRect = rect;
        }
        lo = probePos + 1;
      }
    }

    if (firstAfterTopPos >= 0 && firstAfterTopRect && firstAfterTopRect.top < edgeBottom) {
      return makeAnchorRecord(
        eligible[firstAfterTopPos],
        firstAfterTopRect,
        sr,
        sc,
        eligibleChildIdx[firstAfterTopPos]
      );
    }

    // Fallback when viewport lies in a gap between rows: choose nearer of lastAbove vs firstAfterTop.
    let pickPos = -1;
    let pickRect = null;
    if (firstAfterTopPos >= 0 && firstAfterTopRect && lastAbovePos >= 0 && lastAboveRect) {
      const distAbove = edgeTop - lastAboveRect.bottom;
      const distBelow = firstAfterTopRect.top - edgeBottom;
      if (distAbove <= distBelow) {
        pickPos = lastAbovePos;
        pickRect = lastAboveRect;
      } else {
        pickPos = firstAfterTopPos;
        pickRect = firstAfterTopRect;
      }
    } else if (firstAfterTopPos >= 0 && firstAfterTopRect) {
      pickPos = firstAfterTopPos;
      pickRect = firstAfterTopRect;
    } else if (lastAbovePos >= 0 && lastAboveRect) {
      pickPos = lastAbovePos;
      pickRect = lastAboveRect;
    }

    if (pickPos < 0 || !pickRect) return null;
    return makeAnchorRecord(eligible[pickPos], pickRect, sr, sc, eligibleChildIdx[pickPos]);
  }

  function isOwnScrollWriteActive() {
    return ownScrollWriteDepth > 0 || performance.now() < ownScrollWriteUntil;
  }

  function writeScrollerTop(sc, nextTop) {
    if (!sc || !sc.isConnected) return false;
    const maxTop = Math.max(0, sc.scrollHeight - sc.clientHeight);
    const clamped = Math.max(0, Math.min(maxTop, nextTop));
    if (Math.abs(sc.scrollTop - clamped) <= 0.5) return false;
    ownScrollWriteDepth += 1;
    ownScrollWriteUntil = performance.now() + 80;
    try {
      sc.scrollTop = clamped;
      lastScrollerTop = sc.scrollTop;
    } finally {
      ownScrollWriteDepth -= 1;
    }
    return true;
  }

  function restoreVisibleAnchor(sc, anchor) {
    if (!sc || !anchor || !anchor.row?.isConnected) return false;
    if (!isScrollableContainer(sc)) return false;
    const sr = sc.getBoundingClientRect?.();
    const mr = anchor.row.getBoundingClientRect?.();
    if (!sr || !mr || sr.height <= 0 || mr.height <= 0.5 || mr.width <= 0.5) return false;
    const delta = (mr.top - sr.top) - anchor.offset;
    if (Math.abs(delta) <= 0.5) return false;
    return writeScrollerTop(sc, sc.scrollTop + delta);
  }

  function cancelTopicSelectScroll() {
    if (topicSelectScrollRaf) {
      try {
        cancelAnimationFrame(topicSelectScrollRaf);
      } catch {}
      topicSelectScrollRaf = 0;
    }
  }

  function cancelScrollAnchorCapture() {
    if (scrollAnchorRaf) {
      try {
        cancelAnimationFrame(scrollAnchorRaf);
      } catch {}
      scrollAnchorRaf = 0;
    }
  }

  function clearAnchorGuard() {
    pendingAnchorGuard = null;
    if (anchorGuardRaf) {
      try {
        cancelAnimationFrame(anchorGuardRaf);
      } catch {}
      anchorGuardRaf = 0;
    }
  }

  function isDownwardUserIntentActive(now = performance.now()) {
    return userScrollbarDragging || (lastUserDownInputAt > 0 && now - lastUserDownInputAt <= USER_DOWN_INPUT_GRACE_MS);
  }

  function enforceActiveAnchorGuard() {
    if (!enabled || nativeMode) return false;
    const now = performance.now();
    if (isDownwardUserIntentActive(now)) return false;
    const guard = pendingAnchorGuard;
    if (guard) {
      if (now > guard.until || userGestureSeq !== guard.seq || !guard.sc?.isConnected || !guard.anchor?.row?.isConnected) {
        pendingAnchorGuard = null;
      } else {
        return restoreVisibleAnchor(guard.sc, guard.anchor);
      }
    }
    if (lastUserAnchor && lastUserAnchor.row?.isConnected && userGestureSeq === lastUserAnchor.seq) {
      const sc = observedScrollerEl || getThreadScroller();
      if (sc && isScrollableContainer(sc)) {
        return restoreVisibleAnchor(sc, lastUserAnchor);
      }
    }
    return false;
  }

  function armAnchorGuard(sc, anchor, durationMs = ANCHOR_GUARD_MS) {
    if (!sc || !anchor || !anchor.row?.isConnected) return;
    pendingAnchorGuard = {
      sc,
      anchor,
      seq: anchor.seq,
      until: performance.now() + durationMs,
    };
    if (anchorGuardRaf) {
      try {
        cancelAnimationFrame(anchorGuardRaf);
      } catch {}
    }
    anchorGuardRaf = requestAnimationFrame(() => {
      anchorGuardRaf = 0;
      enforceActiveAnchorGuard();
    });
  }

  function findRowRootByEntryId(entryId) {
    const id = String(entryId || "").trim();
    if (!id) return "";
    const threadEl = document.getElementById("super-thread");
    if (threadEl) {
      let node = null;
      try {
        const esc = escapeCssIdent(id);
        node = threadEl.querySelector(`.msg[data-id="${esc}"], .event[data-id="${esc}"], [data-id="${esc}"]`);
      } catch {}
      if (node) {
        let row = node;
        while (row && row.parentElement !== threadEl) row = row.parentElement;
        if (row && row.parentElement === threadEl) {
          return (row.dataset.tlRoot || row.dataset.threadRoot || "").trim();
        }
      }
    }
    for (const [rootId, snap] of latestSnapshots) {
      if (rootId === id || snap?.latestId === id || snap?.nativeLatestId === id || snap?.knownIds?.includes(id)) {
        return rootId;
      }
    }
    return "";
  }

  function shouldExitFocusForJump(targetId) {
    if (!focusedRoot || (CFG.focusMode || "filter") !== "filter") return false;
    const id = String(targetId || "").trim();
    if (!id) return true;
    const targetRoot = findRowRootByEntryId(id);
    return !targetRoot || targetRoot !== focusedRoot;
  }

  function findWorkerEventRow(workerId) {
    const id = String(workerId || "").trim();
    if (!id) return null;
    const threadEl = document.getElementById("super-thread");
    if (!threadEl) return null;
    try {
      const esc = escapeCssIdent(id);
      const match = threadEl.querySelector(
        `.event[data-id="${esc}"], .event[data-worker="${esc}"], .event[data-agent="${esc}"], .event[data-task="${esc}"], .event [data-open-worker="${esc}"], .event [data-worker="${esc}"], .event a[href="#/w/${esc}"]`
      );
      if (!match) return null;
      let row = match;
      while (row && row.parentElement !== threadEl) row = row.parentElement;
      return row && row.parentElement === threadEl && row.classList.contains("event") ? row : null;
    } catch {
      return null;
    }
  }

  function shouldExitFocusForWorkerJump(el) {
    if (!focusedRoot || (CFG.focusMode || "filter") !== "filter") return false;
    const workerId = (
      el?.dataset?.gotoWorker
      || el?.getAttribute?.("data-goto-worker")
      || el?.dataset?.workerJump
      || el?.dataset?.jumpWorker
      || ""
    ).trim();
    if (!workerId) return true;
    const evRow = findWorkerEventRow(workerId);
    if (!evRow) return true;
    const evRoot = (evRow.dataset.tlRoot || evRow.dataset.threadRoot || "").trim();
    return !evRoot || evRoot !== focusedRoot;
  }

  function releaseScrollAnchorForNavigation(opts = {}) {
    cancelTopicSelectScroll();
    cancelScrollAnchorCapture();
    clearAnchorGuard();
    lastUserAnchor = null;
    lastAnchorChildIndex = -1;
    lastUserDownInputAt = performance.now();
    userGestureSeq += 1;
    if (opts.exitFocus && focusedRoot) {
      clearFocus({ skipScrollRestore: true });
    }
  }

  function isUserScrollWindowActive() {
    return userTouchActive || userScrollbarDragging || performance.now() < userScrollActiveUntil;
  }

  function scheduleDeferredDockFlush() {
    clearTimeout(dockDeferredTimer);
    const remaining = Math.max(40, Math.ceil(userScrollActiveUntil - performance.now()) + 20);
    dockDeferredTimer = setTimeout(() => {
      dockDeferredTimer = 0;
      if (!enabled) {
        dockDeferredPending = false;
        return;
      }
      if (isUserScrollWindowActive()) {
        scheduleDeferredDockFlush();
        return;
      }
      if (!dockDeferredPending) return;
      dockDeferredPending = false;
      try {
        attachObservers();
        syncAll({ immediateDock: true });
      } catch {
        setUnifiedReady(false);
      }
    }, remaining);
  }

  function markUserScrollActive() {
    userScrollActiveUntil = performance.now() + USER_SCROLL_DOCK_DEBOUNCE_MS;
    if (dockDeferredPending) scheduleDeferredDockFlush();
  }

  function detachWindowPointerMove() {
    if (!windowPointerMoveBound) return;
    windowPointerMoveBound = false;
    window.removeEventListener("pointermove", onWindowPointerMove);
  }

  function attachWindowPointerMove() {
    if (windowPointerMoveBound) return;
    windowPointerMoveBound = true;
    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
  }

  function releasePointerDragState(opts = {}) {
    const wasDragging = userScrollbarDragging;
    userPointerActive = false;
    userScrollbarDragging = false;
    detachWindowPointerMove();
    if (enabled && wasDragging && opts.refreshGrace) {
      lastUserDownInputAt = performance.now();
      markUserScrollActive();
    }
  }

  function onWindowPointerMove(event) {
    if (!userPointerActive && !userScrollbarDragging) {
      detachWindowPointerMove();
      return;
    }
    if (typeof event?.buttons === "number" && event.buttons === 0) {
      releasePointerDragState({ refreshGrace: false });
    }
  }

  function onWindowBlur() {
    releasePointerDragState({ refreshGrace: false });
  }

  function onScrollerWheel(event) {
    if (!enabled) return;
    releasePointerDragState({ refreshGrace: false });
    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    const now = performance.now();
    lastUserInputAt = now;
    if (event.deltaY > 0) {
      lastUserDownInputAt = now;
    } else if (event.deltaY < 0) {
      lastUserDownInputAt = 0;
    }
    markUserScrollActive();
  }

  function onScrollerTouchStart(event) {
    if (!enabled) return;
    releasePointerDragState({ refreshGrace: false });
    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    userTouchActive = true;
    const y = event.touches?.[0]?.clientY;
    lastTouchY = typeof y === "number" && Number.isFinite(y) ? y : null;
    lastTouchDir = 0;
    lastUserInputAt = performance.now();
    markUserScrollActive();
  }

  function onScrollerTouchMove(event) {
    if (!enabled) return;
    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    const now = performance.now();
    lastUserInputAt = now;
    const y = event.touches?.[0]?.clientY;
    if (typeof y === "number" && Number.isFinite(y)) {
      if (lastTouchY !== null) {
        const dy = y - lastTouchY;
        if (dy < -1) {
          lastTouchDir = 1;
          lastUserDownInputAt = now;
        } else if (dy > 1) {
          lastTouchDir = -1;
          lastUserDownInputAt = 0;
        }
      }
      lastTouchY = y;
    }
    markUserScrollActive();
  }

  function onScrollerTouchEnd() {
    const endedDownward = lastTouchDir > 0;
    userTouchActive = false;
    lastTouchY = null;
    lastTouchDir = 0;
    if (enabled) {
      if (endedDownward) {
        lastUserDownInputAt = performance.now();
      }
      markUserScrollActive();
    }
  }

  function isScrollbarPointerDown(sc, event) {
    if (!sc || !event) return false;
    const rect = sc.getBoundingClientRect?.();
    if (rect && rect.width > 0 && typeof event.clientX === "number" && Number.isFinite(event.clientX)) {
      const scrollbarWidth = Math.max(0, (sc.offsetWidth || 0) - (sc.clientWidth || 0));
      if (scrollbarWidth > 0 && event.clientX >= rect.left + sc.clientWidth - 2) {
        return true;
      }
      if (event.clientX >= rect.right - 18) {
        return true;
      }
    }
    return event.target === sc;
  }

  function onScrollerPointerDown(event) {
    if (!enabled) return;
    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    const now = performance.now();
    lastUserInputAt = now;
    userPointerActive = true;
    attachWindowPointerMove();
    const sc = observedScrollerEl || getThreadScroller();
    if (isScrollbarPointerDown(sc, event)) {
      userScrollbarDragging = true;
      lastUserDownInputAt = now;
      markUserScrollActive();
    }
  }

  function onWindowPointerUp() {
    releasePointerDragState({ refreshGrace: true });
  }

  function scheduleScrollAnchorCapture() {
    if (scrollAnchorRaf) return;
    scrollAnchorRaf = requestAnimationFrame(() => {
      scrollAnchorRaf = 0;
      if (!enabled) return;
      const sc = observedScrollerEl;
      const threadEl = observedThreadEl || document.getElementById("super-thread");
      if (!sc || !threadEl || !sc.isConnected) return;
      const dist = getDistFromBottom(sc);
      if (dist <= SCROLL_AT_BOTTOM_PX) {
        lastUserAnchor = null;
        lastAnchorChildIndex = -1;
      } else {
        lastUserAnchor = captureVisibleAnchor(threadEl, sc, focusedRoot);
      }
    });
  }

  function onScrollerScroll() {
    const sc = observedScrollerEl;
    const threadEl = observedThreadEl || document.getElementById("super-thread");
    if (!enabled || !sc || !threadEl) return;
    if (isOwnScrollWriteActive()) {
      lastScrollerTop = sc.scrollTop;
      return;
    }
    const now = performance.now();
    const prevTop = lastScrollerTop;
    const curTop = sc.scrollTop;
    lastScrollerTop = curTop;

    const dist = getDistFromBottom(sc);
    const downwardIntent = isDownwardUserIntentActive(now) || (userPointerActive && curTop > prevTop);
    const hasGuard = !!(
      (pendingAnchorGuard && now <= pendingAnchorGuard.until && userGestureSeq === pendingAnchorGuard.seq)
      || (now < resizeGuardUntil && lastUserAnchor && userGestureSeq === lastUserAnchor.seq)
    );
    const jumpedDownWithoutInput = curTop > prevTop + 24 && !downwardIntent;

    if (hasGuard && (dist <= SCROLL_AT_BOTTOM_PX || jumpedDownWithoutInput) && !downwardIntent) {
      if (enforceActiveAnchorGuard()) {
        if (!anchorGuardRaf) {
          anchorGuardRaf = requestAnimationFrame(() => {
            anchorGuardRaf = 0;
            enforceActiveAnchorGuard();
          });
        }
        return;
      }
    }

    // Refresh downward grace window during continuous downward inertial scroll or scrollbar drag.
    if (curTop > prevTop + 1 && (downwardIntent || userPointerActive)) {
      lastUserDownInputAt = now;
      if (userPointerActive) userScrollbarDragging = true;
    } else if (curTop < prevTop - 1 && !userScrollbarDragging) {
      lastUserDownInputAt = 0;
    }

    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    markUserScrollActive();

    if (dist <= SCROLL_AT_BOTTOM_PX) {
      cancelScrollAnchorCapture();
      lastUserAnchor = null;
      lastAnchorChildIndex = -1;
    } else {
      scheduleScrollAnchorCapture();
    }
  }

  function onScrollContainerResize() {
    if (!enabled || nativeMode) return;
    resizeGuardUntil = performance.now() + ANCHOR_GUARD_MS;
    enforceActiveAnchorGuard();
  }

  function onDocumentScrollKeyDown(event) {
    if (!enabled || event.defaultPrevented) return;
    const key = event.key;
    const target = event.target;

    // Composer Enter send & search result Enter jump
    if (key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      if (target && (target.id === "super-input" || target.closest?.("#super-composer textarea"))) {
        releaseScrollAnchorForNavigation({ exitFocus: false });
        return;
      }
      if (target && target.id === "super-search-input") {
        const searchPanel = document.getElementById("super-search-panel");
        if (
          !searchPanel
          || searchPanel.hidden
          || searchPanel.getAttribute("aria-hidden") === "true"
          || getComputedStyle(searchPanel).display === "none"
        ) {
          return;
        }
        const searchList = document.getElementById("super-search-list");
        const activeHit = searchList?.querySelector?.('.ss-item[aria-selected="true"][data-hit-id]') || null;
        if (activeHit) {
          const targetId = activeHit.dataset?.targetId || activeHit.dataset?.hitId || "";
          releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
        }
        return;
      }
    }

    // Keyboard activation on Worker jump / notebook pin jump / search hit
    if ((key === "Enter" || key === " ") && !event.isComposing && event.keyCode !== 229 && target && typeof target.closest === "function") {
      const gotoWorkerEl = target.closest(WORKER_GOTO_SEL);
      if (gotoWorkerEl) {
        armWorkerJumpBypass();
        releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForWorkerJump(gotoWorkerEl) });
        return;
      }
      if (target.closest(WORKER_DRAWER_SEL)) {
        armWorkerJumpBypass();
        releaseScrollAnchorForNavigation({ exitFocus: false });
        return;
      }
      if (!target.closest("[data-unpin]")) {
        const pinEl = target.closest("[data-goto-pin]");
        if (pinEl) {
          const targetId = pinEl.dataset?.gotoPin || pinEl.getAttribute("data-goto-pin") || "";
          releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
          return;
        }
      }
      const searchHit = target.closest(SEARCH_HIT_SEL);
      if (searchHit) {
        const targetId = searchHit.dataset?.targetId || searchHit.dataset?.hitId || searchHit.dataset?.gotoSearch || "";
        releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
        return;
      }
    }

    if (!["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(key)) return;
    const tag = target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
    cancelTopicSelectScroll();
    userGestureSeq += 1;
    clearAnchorGuard();
    const now = performance.now();
    lastUserInputAt = now;
    if (key === "ArrowDown" || key === "PageDown" || key === "End" || key === " ") {
      lastUserDownInputAt = now;
      if (key === "End") {
        cancelScrollAnchorCapture();
        lastUserAnchor = null;
        lastAnchorChildIndex = -1;
      }
    } else if (key === "ArrowUp" || key === "PageUp" || key === "Home") {
      lastUserDownInputAt = 0;
    }
  }

  function onDocumentSubmit(event) {
    if (!enabled) return;
    if (event.target && event.target.id === "super-composer") {
      releaseScrollAnchorForNavigation({ exitFocus: false });
    }
  }

  function onDocumentNavClick(event) {
    if (!enabled) return;
    const target = event.target;
    if (!target || typeof target.closest !== "function") return;
    if (target.closest("[data-unpin]")) return;

    if (target.closest('#super-composer button.send, #super-composer button[type="submit"]')) {
      releaseScrollAnchorForNavigation({ exitFocus: false });
      return;
    }
    const gotoWorkerEl = target.closest(WORKER_GOTO_SEL);
    if (gotoWorkerEl) {
      armWorkerJumpBypass();
      releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForWorkerJump(gotoWorkerEl) });
      return;
    }
    if (target.closest(WORKER_DRAWER_SEL)) {
      armWorkerJumpBypass();
      releaseScrollAnchorForNavigation({ exitFocus: false });
      return;
    }
    const pinEl = target.closest("[data-goto-pin]");
    if (pinEl) {
      const targetId = pinEl.dataset?.gotoPin || pinEl.getAttribute("data-goto-pin") || "";
      releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
      return;
    }
    const searchHit = target.closest(SEARCH_HIT_SEL);
    if (searchHit) {
      const targetId = searchHit.dataset?.targetId || searchHit.dataset?.hitId || searchHit.dataset?.gotoSearch || "";
      releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
      return;
    }
    const gotoEl = target.closest("[data-goto], [data-goto-pending]");
    if (gotoEl) {
      const targetId = gotoEl.dataset?.goto || gotoEl.dataset?.gotoPending || "";
      releaseScrollAnchorForNavigation({ exitFocus: shouldExitFocusForJump(targetId) });
      return;
    }
    if (target.closest("#super-jump, .th-pop-item")) {
      releaseScrollAnchorForNavigation({ exitFocus: false });
    }
  }

  function detachScrollerListeners() {
    cancelScrollAnchorCapture();
    if (scrollResizeObserver) {
      try {
        scrollResizeObserver.disconnect();
      } catch {}
      scrollResizeObserver = null;
    }
    if (observedScrollerEl) {
      observedScrollerEl.removeEventListener("wheel", onScrollerWheel);
      observedScrollerEl.removeEventListener("touchstart", onScrollerTouchStart);
      observedScrollerEl.removeEventListener("touchmove", onScrollerTouchMove);
      observedScrollerEl.removeEventListener("touchend", onScrollerTouchEnd);
      observedScrollerEl.removeEventListener("touchcancel", onScrollerTouchEnd);
      observedScrollerEl.removeEventListener("pointerdown", onScrollerPointerDown);
      observedScrollerEl.removeEventListener("scroll", onScrollerScroll);
      observedScrollerEl = null;
    }
  }

  function disconnectObservers() {
    if (threadObserver) {
      threadObserver.disconnect();
      threadObserver = null;
    }
    if (listObserver) {
      listObserver.disconnect();
      listObserver = null;
    }
    if (pendingObserver) {
      pendingObserver.disconnect();
      pendingObserver = null;
    }
    if (rootObserverTimer) {
      clearTimeout(rootObserverTimer);
      rootObserverTimer = 0;
    }
    if (rootObserver) {
      rootObserver.disconnect();
      rootObserver = null;
    }
    detachScrollerListeners();
    unwrapLoadMoreGuard();
    observedThreadEl = null;
    observedListEl = null;
    observedPendingEl = null;
    observedRootEl = null;
  }

  function onHashOrPageShow() {
    scheduleSync();
  }

  function onVisibilityChange() {
    releasePointerDragState({ refreshGrace: false });
    if (!document.hidden) scheduleSync();
  }

  function onCollectorSnapshotEvent(ev) {
    const snap = ev && ev.detail;
    if (snap && typeof snap === "object" && Array.isArray(snap.topics)) {
      applyCollectorSnapshot(snap);
    }
  }

  function onSharedArchiveChangedEvent() {
    if (!enabled) return;
    syncAll({ immediateDock: true });
  }

  function onStorageSyncEvent(ev) {
    if (!enabled) return;
    if (!ev || !ev.key || ev.key === LOCAL_ARCHIVE_STORAGE_KEY) {
      syncAll({ immediateDock: true });
    }
  }

  function applyCollectorSnapshot(snap) {
    if (!snap || typeof snap !== "object" || !Array.isArray(snap.topics)) return;
    collectorSnapshot = snap;
    if (collectorFallbackFetchTimer) {
      clearTimeout(collectorFallbackFetchTimer);
      collectorFallbackFetchTimer = 0;
    }
    if (enabled) {
      syncAll({ immediateDock: true });
    }
  }

  function fetchCollectorSnapshotFallback() {
    if (!enabled || collectorSnapshot || !isHttpOrigin() || typeof window.fetch !== "function") return;
    const base = String(CFG.apiBase || `${CFG.proxyPrefix || ""}/_task_radar`).replace(/\/+$/, "");
    window
      .fetch(`${base}/api/snapshot`, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === "object" && Array.isArray(data.topics)) {
          applyCollectorSnapshot(data);
        }
      })
      .catch(() => {});
  }

  function unbindWindowListeners() {
    if (!listenersBound) return;
    listenersBound = false;
    window.removeEventListener("hashchange", onHashOrPageShow);
    window.removeEventListener("pageshow", onHashOrPageShow);
    window.removeEventListener("pointerup", onWindowPointerUp);
    window.removeEventListener("pointercancel", onWindowPointerUp);
    window.removeEventListener("blur", onWindowBlur);
    window.removeEventListener("task-radar:snapshot", onCollectorSnapshotEvent);
    window.removeEventListener("task-radar:archive-changed", onSharedArchiveChangedEvent);
    window.removeEventListener("storage", onStorageSyncEvent);
    detachWindowPointerMove();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    document.removeEventListener("keydown", onDocumentScrollKeyDown, true);
    document.removeEventListener("click", onDocumentNavClick, true);
    document.removeEventListener("submit", onDocumentSubmit, true);
  }

  function teardown() {
    DraftManager.teardown();
    cancelTopicSelectScroll();
    cancelScrollAnchorCapture();
    clearAnchorGuard();
    clearTimeout(dockDeferredTimer);
    dockDeferredTimer = 0;
    dockDeferredPending = false;
    clearTimeout(collectorFallbackFetchTimer);
    collectorFallbackFetchTimer = 0;
    workerJumpBypassUntil = 0;
    guardedEarlierCooldownUntil = 0;
    flushGuardedEarlierWaiters();
    removeFocusEmptyBar();
    focusedRoot = "";
    focusedSeenInNative = false;
    focusedFallbackTopic = null;
    unfocusedScrollTop = 0;
    userScrollActiveUntil = 0;
    userTouchActive = false;
    lastTouchY = null;
    lastTouchDir = 0;
    releasePointerDragState({ refreshGrace: false });
    lastUserInputAt = 0;
    lastUserDownInputAt = 0;
    lastScrollerTop = 0;
    lastUserAnchor = null;
    lastAnchorChildIndex = -1;
    resizeGuardUntil = 0;
    ownScrollWriteDepth = 0;
    ownScrollWriteUntil = 0;
    dockExpanded = false;
    archiveOpen = false;
    dockControls?.modeSwitch.remove();
    dockControls = null;
    topics.clear();
    assignedLanes.clear();
    latestSnapshots.clear();
    clearTimeout(defaultWebHideTimer);
    defaultWebHideTimer = 0;
    defaultWebState = "unknown";
    defaultWebError = false;
    doneScrollLeft = 0;
    nativeSelection = "";
    nativeMode = false;
    clearTimeout(pulseTimer);
    pulsedRow = null;

    if (rafId) {
      try {
        cancelAnimationFrame(rafId);
      } catch {}
      rafId = 0;
    }
    disconnectObservers();
    unbindWindowListeners();
    setUnifiedReady(false);
    syncRootAttrs();

    if (dockEl) {
      try {
        dockEl.remove();
      } catch {}
      dockEl = null;
    }
    const strayDock = document.getElementById("tl-dock");
    if (strayDock) strayDock.remove();

    const badges = document.querySelectorAll(".tl-lane-badge[data-tl-owned='1']");
    for (let i = 0; i < badges.length; i++) {
      badges[i].remove();
    }

    const threadEl = document.getElementById("super-thread");
    if (threadEl) {
      threadEl.removeAttribute("data-tl-focus-active");
      restoreMessageTitles(threadEl);
      const rows = Array.from(threadEl.children);
      for (let i = 0; i < rows.length; i++) clearRowLane(rows[i]);
    }

    const listEl = document.getElementById("collie-threads-list");
    if (listEl) {
      const items = listEl.querySelectorAll("[data-tl-lane]");
      for (let i = 0; i < items.length; i++) {
        items[i].removeAttribute("data-tl-lane");
      }
    }
  }

  function setEnabled(next) {
    const val = !!next;
    enabled = val;
    if (!enabled) {
      teardown();
      return;
    }
    syncRootAttrs();
    attachObservers();
    DraftManager.init();
    bindWindowListeners();
    scheduleSync();
    void probeDefaultWebPlugin();
  }

  function updateScrollFade(scroller, container) {
    if (!scroller || !container) return;
    const hasMore = scroller.scrollHeight > scroller.clientHeight + 2
      && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - 2;
    if (hasMore) {
      if (container.dataset.tlFadeBottom !== "1") container.dataset.tlFadeBottom = "1";
    } else if (container.hasAttribute("data-tl-fade-bottom")) {
      container.removeAttribute("data-tl-fade-bottom");
    }
  }

  function isHttpOrigin() {
    try {
      const proto = window.location?.protocol || "";
      return proto === "http:" || proto === "https:";
    } catch {
      return false;
    }
  }

  function buildSettingsApiUrl() {
    // Hub's own authenticated settings endpoint lives at the same-origin root;
    // prefixing proxyPrefix routes through /plugins/task-radar/ and drops Hub session cookies (401).
    return "/api/super/settings";
  }

  async function fetchSameOriginSettings() {
    if (!isHttpOrigin() || typeof window.fetch !== "function") return null;
    try {
      const res = await window.fetch(buildSettingsApiUrl(), {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!res || !res.ok) return null;
      const ct = (res.headers?.get?.("content-type") || "").toLowerCase();
      if (!ct.includes("application/json")) return null;
      const data = await res.json();
      if (
        !data ||
        typeof data !== "object" ||
        !data.settings ||
        typeof data.settings !== "object" ||
        Array.isArray(data.settings)
      ) {
        return null;
      }
      // Hub Go structs omit empty default_web_plugin via `omitempty`; treat missing key as "".
      const currentDefault =
        typeof data.settings.default_web_plugin === "string"
          ? data.settings.default_web_plugin
          : "";
      return Object.assign({}, data.settings, { default_web_plugin: currentDefault });
    } catch {
      return null;
    }
  }

  async function probeDefaultWebPlugin() {
    if (!enabled || !isHttpOrigin()) {
      defaultWebState = "unavailable";
      return;
    }
    const settings = await fetchSameOriginSettings();
    if (!enabled) return;
    if (!settings) {
      defaultWebState = "unavailable";
      return;
    }
    defaultWebError = false;
    const targetPluginId = String(CFG.pluginId || "task-radar");
    defaultWebState = settings.default_web_plugin === targetPluginId ? "already_default" : "unset";
    scheduleSync();
  }

  async function handleSetDefaultWebPlugin() {
    if (!enabled || defaultWebState !== "unset") return;
    defaultWebState = "saving";
    defaultWebError = false;
    syncAll({ immediateDock: true });
    try {
      const targetPluginId = String(CFG.pluginId || "task-radar");
      const res = await window.fetch(buildSettingsApiUrl(), {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ default_web_plugin: targetPluginId }),
      });
      if (!res || !res.ok) {
        const status = res && typeof res.status === "number" ? res.status : 0;
        throw new Error(status ? `settings_patch_failed_${status}` : "settings_patch_failed");
      }
      if (!enabled) return;
      defaultWebState = "just_set";
      defaultWebError = false;
      syncAll({ immediateDock: true });
      clearTimeout(defaultWebHideTimer);
      defaultWebHideTimer = setTimeout(() => {
        defaultWebHideTimer = 0;
        if (defaultWebState === "just_set") {
          defaultWebState = "already_default";
          if (enabled) scheduleSync();
        }
      }, 6000);
    } catch {
      if (!enabled) return;
      defaultWebState = "unset";
      defaultWebError = true;
      syncAll({ immediateDock: true });
    }
  }

  function readNativeTopics() {
    const records = [];
    const list = document.getElementById("collie-threads-list");
    for (const el of list?.querySelectorAll(NATIVE_TOPIC) || []) {
      const rootId = (el.dataset.thPick || "").trim();
      if (!rootId) continue;
      const title = el.querySelector(".th-pop-title");
      const fullTitle = cleanLabel(title?.getAttribute("title") || title?.textContent, Infinity);
      const metaText = el.querySelector(".th-pop-meta-info")?.textContent?.trim() || "";
      const isPending = el.dataset.thPending === "1";
      const isUnread = el.dataset.thUnread === "1";
      const isStuck = el.dataset.thStuck === "1";
      // Current Collie sets thActive for active workers or pending items. Its
      // is-active class also includes unread topics and is only a styling hook.
      const workerActive = el.dataset.thActive === "1" && !isPending;
      const isBlocked = /等你?确认|待确认|awaiting confirmation|\bblocked\b/i.test(metaText);
      const isRunning = workerActive || /在跑|运行中|进行中|重试中|\brunning\b|\bretrying\b/i.test(metaText);

      records.push({
        rootId,
        title: cleanLabel(title?.textContent || fullTitle, 36) || `话题 ${rootId.slice(0, 6)}`,
        fullTitle,
        preview: cleanLabel(el.querySelector(".th-pop-preview")?.textContent, 140),
        timeText: cleanLabel(el.querySelector(".th-pop-meta-time")?.textContent, 24),
        isPending,
        isUnread,
        isStuck,
        isBlocked,
        isRunning,
        isTopic: el.dataset.thHasTopic === "1" || el.dataset.thStub !== "1",
        nativeSelected: el.classList.contains("active"),
        pendingKind: el.dataset.thPendingKind === "check" ? "check" : "opt",
        targetId: (el.dataset.thFocus || "").trim(),
        latestId: (el.dataset.thLatest || "").trim(),
        el,
      });
    }
    return records;
  }

  function updateBadgeOnRow(row, show, lane, title, fullTitle, rootId) {
    let badge = row.querySelector(":scope > .tl-lane-badge[data-tl-owned='1']");
    if (!show || !enabled || !CFG.showLaneBadge || !title) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement("button");
      badge.type = "button";
      badge.className = "tl-lane-badge";
      badge.dataset.tlOwned = "1";
      const dot = document.createElement("span");
      dot.className = "tl-lane-badge-dot";
      dot.setAttribute("aria-hidden", "true");
      const txt = document.createElement("span");
      txt.className = "tl-lane-badge-text";
      badge.appendChild(dot);
      badge.appendChild(txt);
      badge.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const rid = badge.dataset.tlRoot || "";
        if (rid) handleTopicSelect(rid);
      });
      row.insertBefore(badge, row.firstChild);
    }
    if (badge.dataset.tlLane !== String(lane)) badge.dataset.tlLane = String(lane);
    if (badge.dataset.tlRoot !== rootId) badge.dataset.tlRoot = rootId;
    const desiredTitle = `话题：${fullTitle || title}（点击聚焦/恢复）`;
    if (badge.title !== desiredTitle) badge.title = desiredTitle;
    const txtEl = badge.querySelector(".tl-lane-badge-text");
    if (txtEl && txtEl.textContent !== title) txtEl.textContent = title;
  }

  function rehomeMessageTitle(row) {
    const msg = row.querySelector(":scope > .msg");
    if (!msg) return;
    const acts = row.classList.contains("say")
      ? msg.querySelector(":scope > .msg-acts")
      : row.querySelector(":scope > .msg-acts");
    const timeEl = acts?.querySelector(":scope > .t");
    if (!timeEl) {
      if (!msg.hasAttribute("title") && msg.dataset.tlSavedTitle) {
        msg.setAttribute("title", msg.dataset.tlSavedTitle);
        delete msg.dataset.tlSavedTitle;
      }
      return;
    }
    const rawTitle = msg.getAttribute("title");
    if (rawTitle) {
      msg.dataset.tlSavedTitle = rawTitle;
      msg.removeAttribute("title");
    }
    const saved = msg.dataset.tlSavedTitle || "";
    if (saved && timeEl.getAttribute("title") !== saved) {
      timeEl.setAttribute("title", saved);
      timeEl.dataset.tlTitleMoved = "1";
    }
  }

  function restoreMessageTitles(threadEl) {
    if (!threadEl) return;
    for (const msg of threadEl.querySelectorAll(".msg[data-tl-saved-title]")) {
      if (!msg.hasAttribute("title")) {
        msg.setAttribute("title", msg.dataset.tlSavedTitle);
      }
      delete msg.dataset.tlSavedTitle;
    }
    for (const timeEl of threadEl.querySelectorAll('.msg-acts > .t[data-tl-title-moved="1"]')) {
      timeEl.removeAttribute("title");
      delete timeEl.dataset.tlTitleMoved;
    }
  }

  function normalizeTopicCompare(text) {
    return String(text || "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function topicTitleMatchesBadge(reTopicText, title, fullTitle) {
    const a = normalizeTopicCompare(reTopicText);
    if (!a) return false;
    const candidates = [normalizeTopicCompare(title), normalizeTopicCompare(fullTitle)].filter(Boolean);
    for (const b of candidates) {
      if (a === b) return true;
      if (a.endsWith("…") && a.length > 2 && b.startsWith(a.slice(0, -1))) return true;
      if (b.endsWith("…") && b.length > 2 && a.startsWith(b.slice(0, -1))) return true;
    }
    return false;
  }

  function clearRowReDedup(row) {
    if (!row) return;
    for (const reEl of row.querySelectorAll(":scope > .re, :scope > .msg > .re")) {
      reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
    }
  }

  function dedupRowNativeTopicQuote(row, showBadge, rootId, title, fullTitle, aliases, rootsByMessage) {
    if (!row) return;
    const reEls = row.querySelectorAll(":scope > .re, :scope > .msg > .re");
    if (!reEls.length) return;
    const active = showBadge && enabled && !nativeMode && CFG.showLaneBadge && !!(title || fullTitle);
    for (const reEl of reEls) {
      if (!active) {
        reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
        continue;
      }
      const topicSpan = reEl.querySelector(":scope > .re-topic");
      if (!topicSpan || topicSpan.querySelector(".re-att-ico")) {
        reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
        continue;
      }
      const rawOpenRoot = (reEl.dataset?.openThread || "").trim();
      const openRoot = rawOpenRoot ? (aliases.get(rawOpenRoot) || rawOpenRoot) : "";
      if (openRoot && rootId && openRoot !== rootId) {
        reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
        continue;
      }
      const gotoId = (reEl.dataset?.goto || "").trim();
      const rawGotoRoot = gotoId ? (rootsByMessage.get(gotoId) || "") : "";
      const gotoRoot = rawGotoRoot ? (aliases.get(rawGotoRoot) || rawGotoRoot) : "";
      if (gotoRoot && rootId && gotoRoot !== rootId) {
        reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
        continue;
      }
      if (!topicTitleMatchesBadge(topicSpan.textContent, title, fullTitle)) {
        reEl.classList.remove("tl-re-dedup-hide", "tl-re-dedup-topic");
        continue;
      }
      const snipSpan = reEl.querySelector(":scope > .re-snip");
      const hasSnip = !!(snipSpan && (snipSpan.textContent.trim() || snipSpan.querySelector("svg, img")));
      if (hasSnip) {
        reEl.classList.remove("tl-re-dedup-hide");
        reEl.classList.add("tl-re-dedup-topic");
      } else {
        reEl.classList.remove("tl-re-dedup-topic");
        reEl.classList.add("tl-re-dedup-hide");
      }
    }
  }

  function readNativeAvatarSpec(img) {
    if (!img) return null;
    const src = (img.getAttribute("src") || "").trim();
    if (!src) return null;
    return {
      src,
      alt: img.getAttribute("alt") || "",
      isBitmap: img.classList.contains("av-bitmap"),
    };
  }

  function resolveDefaultCollieAvatarSpec(rows) {
    if (Array.isArray(rows)) {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (!r || !r.classList.contains("say") || r.classList.contains("cont") || r.classList.contains("working-row")) {
          continue;
        }
        const img = r.querySelector(':scope > .avatar > img:not([data-tl-owned="1"])');
        const spec = readNativeAvatarSpec(img);
        if (spec) return spec;
      }
    }
    const workingImg = document.querySelector('#v-collie .working-row.say > .avatar > img:not([data-tl-owned="1"])');
    const workingSpec = readNativeAvatarSpec(workingImg);
    if (workingSpec) return workingSpec;
    const brandImg = document.querySelector("#side-toggle-btn .bt-logo, .brand-toggle .bt-logo");
    if (brandImg) {
      const src = (brandImg.getAttribute("src") || "").trim();
      if (src) return { src, alt: "", isBitmap: false };
    }
    return { src: "/icon.svg", alt: "", isBitmap: false };
  }

  function resolveRowSenderAvatarSpec(rows, rowIndex, getFallbackSpec) {
    if (Array.isArray(rows)) {
      for (let j = rowIndex - 1; j >= 0; j--) {
        const prev = rows[j];
        if (!prev || !prev.classList.contains("say") || prev.classList.contains("working-row")) break;
        if (prev.classList.contains("cont")) continue;
        const img = prev.querySelector(':scope > .avatar > img:not([data-tl-owned="1"])');
        const spec = readNativeAvatarSpec(img);
        if (spec) return spec;
        break;
      }
    }
    return (typeof getFallbackSpec === "function" ? getFallbackSpec() : getFallbackSpec)
      || { src: "/icon.svg", alt: "", isBitmap: false };
  }

  function clearRowRestoredAvatar(row) {
    if (!row) return;
    if (row.hasAttribute("data-tl-block-first")) row.removeAttribute("data-tl-block-first");
    const ownedWraps = row.querySelectorAll(':scope > .avatar[data-tl-owned="1"]');
    for (let i = 0; i < ownedWraps.length; i++) ownedWraps[i].remove();
    const ownedImgs = row.querySelectorAll(':scope > .avatar > img[data-tl-owned="1"]');
    for (let i = 0; i < ownedImgs.length; i++) ownedImgs[i].remove();
  }

  function syncBlockFirstAvatar(row, isBlockFirst, rows, rowIndex, getFallbackSpec) {
    if (!row) return;
    const isSay = row.classList.contains("say") && !row.classList.contains("working-row");
    const active = !!(isSay && isBlockFirst && enabled && !nativeMode);
    if (!active) {
      clearRowRestoredAvatar(row);
      return;
    }
    if (row.dataset.tlBlockFirst !== "1") row.dataset.tlBlockFirst = "1";

    let av = row.querySelector(":scope > .avatar");
    const nativeImg = av ? av.querySelector('img:not([data-tl-owned="1"])') : null;
    if (nativeImg) {
      const staleOwned = av.querySelectorAll('img[data-tl-owned="1"]');
      for (let i = 0; i < staleOwned.length; i++) staleOwned[i].remove();
      return;
    }

    const spec = resolveRowSenderAvatarSpec(rows, rowIndex, getFallbackSpec);
    if (!av) {
      av = document.createElement("span");
      av.className = "avatar";
      av.dataset.tlOwned = "1";
      const msgEl = row.querySelector(":scope > .msg");
      if (msgEl) row.insertBefore(av, msgEl);
      else row.appendChild(av);
    }

    let img = av.querySelector(':scope > img[data-tl-owned="1"]');
    if (!img) {
      img = document.createElement("img");
      img.dataset.tlOwned = "1";
      av.appendChild(img);
    }
    if (img.getAttribute("src") !== spec.src) img.setAttribute("src", spec.src);
    if (img.getAttribute("alt") !== spec.alt) img.setAttribute("alt", spec.alt);
    img.classList.toggle("av-bitmap", !!spec.isBitmap);
  }

  function clearRowLane(row) {
    if (row.hasAttribute("data-tl-lane")) row.removeAttribute("data-tl-lane");
    if (row.hasAttribute("data-tl-run")) row.removeAttribute("data-tl-run");
    if (row.hasAttribute("data-tl-root")) row.removeAttribute("data-tl-root");
    if (row.hasAttribute("data-tl-focus")) row.removeAttribute("data-tl-focus");
    if (row.hasAttribute("data-tl-archived")) row.removeAttribute("data-tl-archived");
    if (row.hasAttribute("data-tl-pulse")) row.removeAttribute("data-tl-pulse");
    clearRowRestoredAvatar(row);
    clearRowReDedup(row);
    const badge = row.querySelector(":scope > .tl-lane-badge[data-tl-owned='1']");
    if (badge) badge.remove();
  }

  function addElement(parent, tag, className, text) {
    const el = document.createElement(tag);
    el.className = className;
    if (text !== undefined) el.textContent = text;
    parent.appendChild(el);
    return el;
  }

  function action(parent, text, label, onClick, icon) {
    const button = addElement(parent, "button", "tl-act-btn", text);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    if (icon) {
      const art = addElement(button, "span", "tl-action-icon");
      art.appendChild(createSvgIcon(icon));
    }
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    return button;
  }

  function buildDock() {
    const dock = document.createElement("div");
    dock.id = "tl-dock";
    dock.className = "tl-dock";
    dock.setAttribute("role", "region");
    dock.setAttribute("aria-label", "话题分类与快速切换栏");

    const lanes = new Map();
    for (const { key, title } of LANES) {
      const section = addElement(dock, "section", "tl-strip");
      section.dataset.tlSection = key;
      section.hidden = key !== "done";
      const heading = addElement(section, "h2", "tl-heading");
      heading.id = `tl-heading-${key}`;
      section.setAttribute("aria-labelledby", heading.id);
      addElement(heading, "span", "tl-heading-dot").setAttribute("aria-hidden", "true");
      addElement(heading, "span", "tl-heading-label", title);
      const count = addElement(heading, "span", "tl-count");
      const content = addElement(section, "div", "tl-strip-content");
      const list = addElement(content, "div", "tl-scroll-strip");
      list.id = `tl-list-${key}`;
      list.addEventListener("wheel", (event) => {
        if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
        if (list.scrollHeight > list.clientHeight || list.scrollWidth <= list.clientWidth) return;
        const previous = list.scrollLeft;
        const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? list.clientWidth : 1;
        list.scrollLeft += event.deltaY * scale;
        if (list.scrollLeft !== previous) event.preventDefault();
      }, { passive: false });
      if (key === "done") {
        list.addEventListener("scroll", () => updateScrollFade(list, content), { passive: true });
      }
      lanes.set(key, { section, content, count, list, chips: new Map() });
    }

    const { section: done, list: doneList } = lanes.get("done");
    const modeSwitch = action(lanes.get("pending").section, "", "", () => {
      nativeMode = !nativeMode;
      if (focusedRoot) {
        clearFocus();
      } else {
        syncAll({ immediateDock: true });
      }
    });
    modeSwitch.classList.add("tl-mode-switch");
    const actions = addElement(done, "div", "tl-dock-actions");
    const defaultWebBtn = action(actions, "", "", () => {
      void handleSetDefaultWebPlugin();
    });
    defaultWebBtn.classList.add("tl-default-web-btn");
    defaultWebBtn.hidden = true;
    const drawer = action(actions, "", "在原生话题抽屉中打开", () => {
      openNativeThreadDrawer(topics.get(focusedRoot));
    }, "drawer");
    const archiveBtn = action(actions, "", "", () => {
      archiveOpen = !archiveOpen;
      syncAll({ immediateDock: true });
    });
    archiveBtn.classList.add("tl-archive-btn");
    archiveBtn.hidden = true;
    archiveBtn.setAttribute("aria-controls", "tl-archive-panel");
    const expand = action(actions, "", "调整话题分栏高度", () => {
      if (!dockExpanded) doneScrollLeft = doneList.scrollLeft;
      dockExpanded = !dockExpanded;
      syncAll({ immediateDock: true });
      if (!dockExpanded) doneList.scrollLeft = doneScrollLeft;
    }, "chev-up");
    expand.setAttribute("aria-controls", doneList.id);
    const expandText = addElement(expand, "span", "tl-expand-label");
    action(actions, "", "隐藏话题色带", () => setEnabled(false), "eye-off");

    const archivePanel = addElement(dock, "div", "tl-archive-panel");
    archivePanel.id = "tl-archive-panel";
    archivePanel.hidden = true;
    const archiveHead = addElement(archivePanel, "div", "tl-archive-head");
    const archiveHeadInfo = addElement(archiveHead, "div", "tl-archive-head-info");
    const archiveHeadTitle = addElement(archiveHeadInfo, "span", "tl-archive-head-title");
    const archiveHeadHint = addElement(archiveHeadInfo, "span", "tl-archive-head-hint");
    const restoreAllBtn = action(archiveHead, "", "", () => restoreAllTopics());
    restoreAllBtn.classList.add("tl-archive-restore-all");
    const archiveListWrap = addElement(archivePanel, "div", "tl-archive-list-wrap");
    const archiveList = addElement(archiveListWrap, "div", "tl-archive-list");
    archiveList.addEventListener("scroll", () => updateScrollFade(archiveList, archiveListWrap), { passive: true });

    dockControls = {
      modeSwitch,
      actions,
      defaultWebBtn,
      drawer,
      archiveBtn,
      archivePanel,
      archiveHeadTitle,
      archiveHeadHint,
      restoreAllBtn,
      archiveListWrap,
      archiveList,
      expand,
      expandText,
      lanes,
    };
    return dock;
  }

  function ensureDock() {
    const composer = document.getElementById("super-composer");
    const cbox = composer?.querySelector(":scope > .cbox");
    if (!cbox) return null;
    if (!dockEl) dockEl = buildDock();
    if (dockEl.parentElement !== composer || dockEl.nextElementSibling !== cbox) {
      composer.insertBefore(dockEl, cbox);
    }
    return dockEl;
  }

  function openNativeThreadDrawer(topic) {
    if (topic?.el?.isConnected) {
      topic.el.click();
      return true;
    }
    if (!topic) return false;
    const domRoots = Array.isArray(topic.domRootIds) && topic.domRootIds.length
      ? topic.domRootIds
      : [topic.rootId];
    for (const rid of domRoots) {
      if (!rid) continue;
      const root = escapeCssIdent(rid);
      const trigger = document.getElementById("super-thread")?.querySelector(
        `.re[data-open-thread="${root}"], .thread-entry[data-open-thread="${root}"], .focus-btn[data-open-thread="${root}"]`
      );
      if (trigger) {
        trigger.click();
        return true;
      }
    }
    if (typeof window.__TASK_RADAR_LOCATE_TOPIC__ === "function") {
      const ct = topic.collectorTopic;
      const nb = ct && ct.notebook && typeof ct.notebook === "object" ? ct.notebook : null;
      const res = window.__TASK_RADAR_LOCATE_TOPIC__({
        topic: topic.fullTitle || topic.title || "",
        rootId: (domRoots[0] && !String(domRoots[0]).startsWith("topic:")) ? domRoots[0] : "",
        entryId: (ct && (ct.latest_entry_id || (nb && nb.latest_entry_id))) || topic.latestId || "",
        pendingEntryId: (nb && nb.pending_entry_id) || topic.targetId || "",
      });
      if (res && res.ok) return true;
    }
    return false;
  }

  function pulseRow(row) {
    clearTimeout(pulseTimer);
    pulsedRow?.removeAttribute("data-tl-pulse");
    pulsedRow = row;
    row.dataset.tlPulse = "1";
    pulseTimer = setTimeout(() => {
      row.removeAttribute("data-tl-pulse");
      pulsedRow = null;
    }, 1350);
  }

  function handleTopicSelect(rootId) {
    const topic = topics.get(rootId);
    if (!topic) return;
    const mode = CFG.focusMode || "filter";
    if (mode !== "drawer" && focusedRoot === rootId) {
      clearFocus();
      return;
    }
    if (mode === "drawer" || !topic.latestRow) {
      openNativeThreadDrawer(topic);
      return;
    }
    const sc = getThreadScroller();
    if (!focusedRoot) unfocusedScrollTop = sc?.scrollTop || 0;
    cancelTopicSelectScroll();
    cancelScrollAnchorCapture();
    clearAnchorGuard();
    lastUserAnchor = null;
    lastAnchorChildIndex = -1;
    guardedEarlierCooldownUntil = 0;
    flushGuardedEarlierWaiters();
    DraftManager.captureMain();
    focusedRoot = rootId;
    focusedSeenInNative = !!topic.el;
    focusedFallbackTopic = {
      rootId,
      title: topic.title,
      fullTitle: topic.fullTitle || topic.title,
      preview: topic.preview || "",
      timeText: topic.timeText || "",
      lane: topic.lane,
      isTopic: true,
    };
    syncAll({ immediateDock: true, skipAnchorRestore: true });
    DraftManager.switchMainScope(focusedRoot, { skipCapture: true, preserveFocus: true, explicitSwitch: true });
    const selectToken = userGestureSeq;
    topicSelectScrollRaf = requestAnimationFrame(() => {
      topicSelectScrollRaf = 0;
      if (!enabled || focusedRoot !== rootId || userGestureSeq !== selectToken) return;
      const current = topics.get(rootId);
      const target = current?.targetRow || current?.latestRow;
      if (!target?.isConnected) return;
      const scNow = getThreadScroller();
      if (isRowVisiblyRendered(target)) {
        ownScrollWriteDepth += 1;
        ownScrollWriteUntil = performance.now() + 80;
        try {
          target.scrollIntoView({ behavior: "instant", block: "center" });
          if (scNow) lastScrollerTop = scNow.scrollTop;
        } finally {
          ownScrollWriteDepth -= 1;
        }
      }
      pulseRow(target);
    });
  }

  function clearFocus(opts = {}) {
    cancelTopicSelectScroll();
    cancelScrollAnchorCapture();
    clearAnchorGuard();
    lastUserAnchor = null;
    lastAnchorChildIndex = -1;
    guardedEarlierCooldownUntil = 0;
    flushGuardedEarlierWaiters();
    removeFocusEmptyBar();
    DraftManager.captureMain();
    focusedRoot = "";
    focusedSeenInNative = false;
    focusedFallbackTopic = null;
    clearTimeout(pulseTimer);
    pulsedRow?.removeAttribute("data-tl-pulse");
    pulsedRow = null;
    syncAll({ immediateDock: true, skipAnchorRestore: true });
    DraftManager.switchMainScope("", { skipCapture: true, preserveFocus: true, explicitSwitch: true });
    if (opts.skipScrollRestore) return;
    const sc = getThreadScroller();
    if (sc) {
      ownScrollWriteDepth += 1;
      ownScrollWriteUntil = performance.now() + 80;
      try {
        sc.scrollTo?.({ top: unfocusedScrollTop, behavior: "instant" });
        lastScrollerTop = sc.scrollTop;
      } finally {
        ownScrollWriteDepth -= 1;
      }
    }
  }

  function topicCue(topic) {
    const cues = [];
    if (topic.pendingKind === "check") cues.push("待处理");
    if (topic.pendingKind === "blocked") cues.push("等确认");
    if (topic.pendingKind === "stuck") cues.push("卡住");
    if (topic.isUnread) cues.push("未读");
    return cues.join(" · ");
  }

  function makeTopicChip(rootId) {
    const item = document.createElement("span");
    item.className = "tl-chip-item";
    item.dataset.tlRoot = rootId;
    const button = document.createElement("button");
    button.className = "tl-chip tl-chip-topic";
    button.type = "button";
    button.dataset.tlRoot = rootId;
    addElement(button, "span", "tl-chip-dot").setAttribute("aria-hidden", "true");
    const label = addElement(button, "span", "tl-chip-label");
    const status = addElement(button, "span", "tl-chip-cue");
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      handleTopicSelect(rootId);
    });
    const closeBtn = document.createElement("button");
    closeBtn.className = "tl-chip-close";
    closeBtn.type = "button";
    closeBtn.dataset.tlCloseRoot = rootId;
    closeBtn.appendChild(createSvgIcon("close"));
    closeBtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      archiveTopic(rootId);
    });
    item.append(button, closeBtn);
    return { item, button, closeBtn, label, status };
  }

  function updateStrip(lane, items) {
    const count = String(items.length);
    if (lane.count.textContent !== count) lane.count.textContent = count;
    const copy = ARCHIVE_COPY[getLang()];

    const roots = new Set(items.map((topic) => topic.rootId));
    for (const [rootId, chip] of lane.chips) {
      if (!roots.has(rootId)) {
        chip.item.remove();
        lane.chips.delete(rootId);
      }
    }

    let next = lane.list.firstChild;
    for (const topic of items) {
      let chip = lane.chips.get(topic.rootId);
      if (!chip) {
        chip = makeTopicChip(topic.rootId);
        lane.chips.set(topic.rootId, chip);
      }
      const { item, button, closeBtn, label, status } = chip;
      const title = topic.fullTitle || topic.title;
      const cue = topicCue(topic);
      const details = [title, cue, topic.timeText].filter(Boolean).join(" · ");
      const tooltip = topic.preview && topic.preview !== title ? `${details}\n${topic.preview}` : details;
      if (label.textContent !== title) label.textContent = title;
      if (status.textContent !== cue) status.textContent = cue;
      status.hidden = !cue;
      if (button.title !== tooltip) button.title = tooltip;
      const laneStr = String(topic.lane);
      if (item.dataset.tlLane !== laneStr) item.dataset.tlLane = laneStr;
      if (button.dataset.tlLane !== laneStr) button.dataset.tlLane = laneStr;
      if (closeBtn.dataset.tlLane !== laneStr) closeBtn.dataset.tlLane = laneStr;
      const allowClose = topic.canArchive !== false;
      closeBtn.hidden = !allowClose;
      if (allowClose) {
        if (item.hasAttribute("data-tl-no-close")) item.removeAttribute("data-tl-no-close");
      } else if (item.dataset.tlNoClose !== "1") {
        item.dataset.tlNoClose = "1";
      }
      if (closeBtn.title !== copy.closeTip) closeBtn.title = copy.closeTip;
      const closeAria = copy.closeAria(title);
      if (closeBtn.getAttribute("aria-label") !== closeAria) closeBtn.setAttribute("aria-label", closeAria);
      button.setAttribute("aria-pressed", String(topic.rootId === focusedRoot));
      if (DraftManager.hasTopicDraft(topic.rootId)) {
        if (button.dataset.tlHasDraft !== "1") button.dataset.tlHasDraft = "1";
      } else if (button.hasAttribute("data-tl-has-draft")) {
        button.removeAttribute("data-tl-has-draft");
      }
      if (item !== next) lane.list.insertBefore(item, next);
      next = item.nextElementSibling;
    }
  }

  function hideDock() {
    setUnifiedReady(false);
    if (dockEl) dockEl.hidden = true;
    if (dockControls) dockControls.modeSwitch.hidden = true;
  }

  function isKeyboardTopicArchived(rootId) {
    if (!rootId) return false;
    if (collectorSnapshot) {
      for (let i = 0; i < sharedLocalArchivedDisplay.length; i++) {
        const entry = sharedLocalArchivedDisplay[i];
        if (entry && (entry.canonicalKey === rootId || entry.rootId === rootId)) {
          return true;
        }
      }
      const rec = topics.get(rootId);
      if (rec && rec.category === "archived") return true;
    }
    return archivedTopics.has(rootId);
  }

  function renderDock(groups, pendingIds) {
    const app = document.getElementById("app");
    const view = document.getElementById("v-collie");
    const visible = app && !app.hidden && view && !view.hidden && !view.classList.contains("is-parked");
    const dock = enabled && CFG.showQuickBar && visible ? ensureDock() : null;
    if (!dock?.isConnected) {
      hideDock();
      return;
    }
    const active = document.activeElement;
    dock.hidden = nativeMode;
    dockExpanded = dockExpanded && groups.done.length > 0;
    dock.classList.toggle("is-expanded", dockExpanded);

    const {
      modeSwitch,
      actions,
      defaultWebBtn,
      drawer,
      archiveBtn,
      archivePanel,
      archiveHeadTitle,
      archiveHeadHint,
      restoreAllBtn,
      archiveListWrap,
      archiveList,
      expand,
      expandText,
      lanes,
    } = dockControls;
    const language = getLang();
    const archiveCopy = ARCHIVE_COPY[language];
    const dwCopy = DEFAULT_WEB_COPY[language];
    const archivedEntries = collectorSnapshot
      ? sharedLocalArchivedDisplay.slice().sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0))
      : Array.from(archivedTopics.values()).sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
    const archivedCount = archivedEntries.length;
    if (!archivedCount) archiveOpen = false;
    dock.classList.toggle("has-archive-open", archiveOpen && archivedCount > 0 && !nativeMode);

    const showDefaultWebBtn = !nativeMode
      && (defaultWebState === "unset" || defaultWebState === "saving" || defaultWebState === "just_set");
    defaultWebBtn.hidden = !showDefaultWebBtn;
    if (showDefaultWebBtn) {
      const label = defaultWebState === "saving"
        ? dwCopy.savingLabel
        : defaultWebState === "just_set"
          ? dwCopy.doneLabel
          : dwCopy.setLabel;
      const tip = defaultWebState === "just_set"
        ? dwCopy.doneTip
        : defaultWebError
          ? dwCopy.failTip
          : dwCopy.setTip;
      if (defaultWebBtn.textContent !== label) defaultWebBtn.textContent = label;
      if (defaultWebBtn.title !== tip) defaultWebBtn.title = tip;
      defaultWebBtn.setAttribute("aria-label", label);
      defaultWebBtn.disabled = defaultWebState !== "unset";
      defaultWebBtn.dataset.tlDwState = defaultWebState === "just_set" ? "done" : defaultWebState;
    }

    const current = topics.get(focusedRoot);
    drawer.hidden = !current;
    archiveBtn.hidden = archivedCount === 0;
    if (archivedCount > 0) {
      const btnText = archiveCopy.btn(archivedCount);
      if (archiveBtn.textContent !== btnText) archiveBtn.textContent = btnText;
      archiveBtn.title = archiveCopy.btnTip;
      archiveBtn.setAttribute("aria-label", btnText);
      archiveBtn.setAttribute("aria-expanded", String(archiveOpen));
      archiveBtn.setAttribute("aria-pressed", String(archiveOpen));
    }
    expand.hidden = !groups.done.length;
    expand.setAttribute("aria-expanded", String(dockExpanded));
    expandText.textContent = dockExpanded ? "收起" : "展开";
    expand.title = dockExpanded ? "收起已完成话题" : "展开已完成话题";
    expand.setAttribute("aria-label", expand.title);

    const keyboardTopic = (active?.classList.contains("tl-chip-topic") || active?.classList.contains("tl-chip-close"))
      && dock.contains(active)
      ? (active.dataset.tlRoot || active.dataset.tlCloseRoot || "")
      : "";
    for (const [key, lane] of lanes) {
      const items = groups[key];
      updateStrip(lane, items);
      lane.section.hidden = key !== "done" && !items.length;
    }
    if (keyboardTopic && document.activeElement !== active) {
      const topic = !isKeyboardTopicArchived(keyboardTopic) ? (topics.get(keyboardTopic) || current) : current;
      const button = lanes.get(topic?.category)?.chips.get(topic?.rootId)?.button;
      const fallback = Array.from(lanes.values())
        .map((lane) => (!lane.section.hidden ? lane.list.querySelector(".tl-chip-topic") : null))
        .find(Boolean);
      (button || fallback || (!archiveBtn.hidden ? archiveBtn : modeSwitch)).focus({ preventScroll: !button });
    }

    archivePanel.hidden = !archiveOpen || archivedCount === 0 || nativeMode;
    if (!archivePanel.hidden) {
      archiveHeadTitle.textContent = archiveCopy.head(archivedCount);
      archiveHeadHint.textContent = archiveCopy.hint;
      restoreAllBtn.textContent = archiveCopy.restoreAll;
      restoreAllBtn.title = archiveCopy.restoreAll;
      restoreAllBtn.setAttribute("aria-label", archiveCopy.restoreAll);
      archiveList.replaceChildren();
      for (const entry of archivedEntries) {
        const live = topics.get(entry.rootId);
        const title = live?.fullTitle || live?.title || entry.fullTitle || entry.title || `话题 ${entry.rootId.slice(0, 6)}`;
        const laneIdx = live?.lane ?? entry.lane ?? hashTopicLane(entry.rootId);
        const timeText = live?.timeText || entry.timeText || "";
        const row = addElement(archiveList, "div", "tl-archive-row");
        row.dataset.tlLane = String(laneIdx);
        row.dataset.tlArchivedRoot = entry.rootId;
        addElement(row, "span", "tl-chip-dot").setAttribute("aria-hidden", "true");
        const titleEl = addElement(row, "span", "tl-archive-title", title);
        titleEl.title = title;
        if (timeText) addElement(row, "span", "tl-archive-time", timeText);
        const restoreBtn = action(
          row,
          archiveCopy.restoreOne,
          archiveCopy.restoreOneAria(title),
          () => restoreTopic(entry.rootId)
        );
        restoreBtn.classList.add("tl-archive-restore-one");
        restoreBtn.dataset.tlRestoreRoot = entry.rootId;
      }
    }

    const wrap = document.getElementById("pending-wrap");
    const wrapVisible = wrap && !isElementHiddenInside(wrap, wrap.parentElement) && !wrap.classList.contains("pin-only");
    const terminal = hasNativeTerminalApprovalBar(wrap);
    const nativeJumps = wrapVisible ? Array.from(wrap.querySelectorAll("[data-goto-pending]"))
      .filter((jump) => !isElementHiddenInside(jump, wrap)) : [];
    const nativeCount = Number(wrap?.querySelector(".pending-count")?.textContent || 0);
    const covered = !wrapVisible || (nativeJumps.length > 0
      && nativeJumps.every((jump) => pendingIds.has(jump.dataset.gotoPending))
      && nativeCount <= pendingIds.size);
    const [label, tooltip] = NATIVE_MODE_COPY[language][nativeMode ? "lanes" : "native"];
    if (modeSwitch.textContent !== label) modeSwitch.textContent = label;
    modeSwitch.title = tooltip;
    modeSwitch.setAttribute("aria-label", label);
    const firstLane = Array.from(lanes.values()).find((lane) => !lane.section.hidden);
    let switchParent = firstLane === lanes.get("done") ? actions : firstLane.section;
    let floating = false;
    if (nativeMode) {
      const bar = document.getElementById("pending-bar");
      // Collie replaces the bar's children when approvals refresh. The
      // pending observer reruns this placement after each refresh.
      floating = !bar || !wrap?.contains(bar) || isElementHiddenInside(bar, dock.parentElement);
      switchParent = floating ? dock.nextElementSibling : bar;
    }
    modeSwitch.classList.toggle("is-floating", floating);
    modeSwitch.hidden = false;
    if (modeSwitch.parentElement !== switchParent) {
      switchParent.appendChild(modeSwitch);
      if (active === modeSwitch) modeSwitch.focus({ preventScroll: true });
    }
    setUnifiedReady(!terminal && covered && !nativeMode);

    const doneLane = lanes.get("done");
    if (dockExpanded && !nativeMode) {
      updateScrollFade(doneLane.list, doneLane.content);
    } else if (doneLane?.content?.hasAttribute("data-tl-fade-bottom")) {
      doneLane.content.removeAttribute("data-tl-fade-bottom");
    }
    if (!archivePanel.hidden) {
      updateScrollFade(archiveList, archiveListWrap);
    } else if (archiveListWrap?.hasAttribute("data-tl-fade-bottom")) {
      archiveListWrap.removeAttribute("data-tl-fade-bottom");
    }
  }

  function syncAll(opts = {}) {
    if (!enabled) {
      teardown();
      return;
    }
    syncRootAttrs();

    const threadEl = document.getElementById("super-thread");
    const native = readNativeTopics();
    if (!threadEl) {
      removeFocusEmptyBar();
      hideDock();
      return;
    }
    const rawChildren = Array.from(threadEl.children);
    const rows = [];
    for (let i = 0; i < rawChildren.length; i++) {
      const child = rawChildren[i];
      if (child === focusEmptyEl || (child.dataset?.tlOwned === "1" && child.classList.contains("tl-focus-empty"))) {
        continue;
      }
      rows.push(child);
    }
    const rowRoots = new Array(rows.length).fill("");
    const messageRows = new Map();
    const rootsByMessage = new Map();
    let messageRowCount = 0;
    let hasEmptyOrOnboarding = false;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (isMessageRow(row)) messageRowCount += 1;
      if (isEmptyOrOnboardingRow(row)) hasEmptyOrOnboarding = true;
      const message = row.classList.contains("say") || row.classList.contains("mine");
      const rootId = (row.dataset.threadRoot || "").trim();
      const id = (message && row.querySelector(".msg[data-id]")?.dataset.id) || row.dataset.id;
      if (id && (message || row.classList.contains("event"))) {
        messageRows.set(id, row);
        if (message && rootId) rootsByMessage.set(id, rootId);
      }
      if (message) rowRoots[i] = rootId;
    }
    const sessionEmpty = messageRowCount === 0 || hasEmptyOrOnboarding;

    const aliases = new Map();
    const allTopics = new Map();
    const nativeRowRoots = new Map();
    for (const topic of native) {
      // A server-side topic can acquire a different root once its history loads.
      // Join on an exact entry ID and keep equal-looking, unrelated titles distinct.
      const nativeRoot = topic.rootId;
      const rootId = rootsByMessage.get(nativeRoot) || rootsByMessage.get(topic.latestId) || nativeRoot;
      if (nativeRoot !== rootId) aliases.set(nativeRoot, rootId);
      const previous = allTopics.get(rootId);
      if (!previous) {
        allTopics.set(rootId, { ...topic, rootId });
      } else {
        const primary = nativeRoot === rootId ? topic : previous;
        const other = primary === topic ? previous : topic;
        const pending = [primary, other].find((item) => item.isPending && item.pendingKind === "opt")
          || [primary, other].find((item) => item.isPending);
        allTopics.set(rootId, {
          ...primary, rootId,
          isTopic: primary.isTopic || other.isTopic,
          isPending: !!pending,
          pendingKind: pending?.pendingKind || primary.pendingKind,
          targetId: pending?.targetId || primary.targetId,
          isRunning: primary.isRunning || other.isRunning,
          isBlocked: primary.isBlocked || other.isBlocked,
          isStuck: primary.isStuck || other.isStuck,
          isUnread: primary.isUnread || other.isUnread,
          nativeSelected: primary.nativeSelected || other.nativeSelected,
        });
      }
      for (const id of [nativeRoot, topic.latestId, topic.targetId]) {
        const row = id && messageRows.get(id);
        if (row && !row.dataset.threadRoot) nativeRowRoots.set(row, rootId);
      }
    }

    const stream = new Map();
    const pendingIds = new Set();
    let prevRoot = "";
    const rootsBefore = rows.map((row, i) => {
      const before = prevRoot;
      rowRoots[i] = aliases.get(rowRoots[i]) || rowRoots[i] || nativeRowRoots.get(row) || "";
      if (!row.classList.contains("event")) prevRoot = rowRoots[i];
      return before;
    });
    let nextRoot = "";
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!row.classList.contains("event")) {
        nextRoot = rowRoots[i];
        continue;
      }
      const explicitRoot = row.dataset.threadRoot || rootsByMessage.get(row.dataset.id) || nativeRowRoots.get(row);
      // Adjacent same-topic events may inherit tint. Status needs a known owner.
      const between = rootsBefore[i] === nextRoot ? nextRoot : "";
      const rootId = aliases.get(explicitRoot) || explicitRoot || between;
      rowRoots[i] = rootId;
      if (!explicitRoot || !row.classList.contains("is-dispatch")) continue;
      const record = stream.get(rootId) || {};
      record.dispatchRow ||= row;
      if (row.classList.contains("state-blocked")) record.blockedRow ||= row;
      if (row.classList.contains("state-running") || row.classList.contains("state-retrying")) {
        record.running = true;
      }
      stream.set(rootId, record);
    }
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i], rootId = rowRoots[i];
      if (!rootId || row.classList.contains("event")) continue;
      const record = stream.get(rootId) || {};
      record.count = (record.count || 0) + 1;
      record.firstRow ||= row;
      record.latestRow = row;
      record.lastSeen = i;
      const rowEntryId = getRowEntryId(row);
      if (rowEntryId) {
        (record.msgIds ||= []).push(rowEntryId);
        record.latestMsgId = rowEntryId;
        record.lastRowHasNoId = false;
      } else {
        record.lastRowHasNoId = true;
      }
      const rowTs = getRowTimestampMs(row);
      if (rowTs > (record.latestTime || 0)) record.latestTime = rowTs;
      for (const card of row.querySelectorAll(".decision-wrap.is-receded[data-decision]")) {
        (record.recededIds ||= new Set()).add(card.dataset.decision);
      }
      const decision = Array.from(row.querySelectorAll(LIVE_DECISION))
        .find((card) => !isElementHiddenInside(card, row));
      const check = Array.from(row.querySelectorAll(LIVE_CHECK))
        .find((button) => !isElementHiddenInside(button, row));
      const entryId = decision?.dataset.decision || check?.dataset.ack;
      if (entryId) {
        (record.pendingEntryIds ||= []).push(entryId);
        if (decision || record.pendingKind !== "opt") {
          record.pendingKind = decision ? "opt" : "check";
          record.targetRow = row;
        }
      }
      stream.set(rootId, record);
    }

    // allMsgToRoot also assigns a root to single messages. Keep their tint,
    // but only count catalog topics, conversations and actionable decisions.
    for (const [rootId, record] of stream) {
      if (allTopics.has(rootId)) continue;
      if ((record.count || 0) < 2 && !record.pendingKind && !record.running && !record.blockedRow) continue;
      const title = extractSnippetFromRow(record.firstRow)
        || cleanLabel(record.dispatchRow?.querySelector(".dl-label")?.textContent, 36)
        || `话题 ${rootId.slice(0, 6)}`;
      allTopics.set(rootId, { rootId, title, isTopic: true });
    }

    let archivedChanged = false;
    for (const [oldRoot, newRoot] of aliases) {
      if (archivedTopics.has(oldRoot) && !archivedTopics.has(newRoot)) {
        const entry = archivedTopics.get(oldRoot);
        archivedTopics.delete(oldRoot);
        archivedTopics.set(newRoot, { ...entry, rootId: newRoot });
        archivedChanged = true;
      }
    }

    const resolvedFocusedRoot = aliases.get(focusedRoot) || focusedRoot;
    const nextSnapshots = new Map();
    const groups = { pending: [], running: [], done: [] };
    let locallyArchivedCanonicalSet = null;

    if (collectorSnapshot && Array.isArray(collectorSnapshot.topics)) {
      // AUTHORITATIVE SINGLE-SOURCE-OF-TRUTH MODE (collector.py + shared taskRadar.archivedTopics.v1)
      const { topics: effCollectorTopics, locallyArchived } = applyCollectorLocalArchiveOverlay(collectorSnapshot);
      const collectorByNorm = new Map();
      const collectorByEntry = new Map();
      locallyArchivedCanonicalSet = new Set();

      for (const ct of effCollectorTopics) {
        const canonicalKey = String(ct.id || `topic:${ct.topic || ct.title}`);
        const nk = normCollectorKey(ct.topic || ct.title || "");
        if (nk && !collectorByNorm.has(nk)) collectorByNorm.set(nk, ct);
        const nb = ct.notebook && typeof ct.notebook === "object" ? ct.notebook : null;
        const eids = [
          ct.root_id,
          ct.latest_entry_id,
          nb && nb.latest_entry_id,
          nb && nb.pending_entry_id,
          ...(Array.isArray(ct.match_entry_ids) ? ct.match_entry_ids : []),
          ...(Array.isArray(ct.pending_cards) ? ct.pending_cards.map((c) => c && c.entry_id) : []),
        ];
        for (const eid of eids) {
          const s = String(eid || "").trim();
          if (s && !collectorByEntry.has(s)) collectorByEntry.set(s, ct);
        }
        if (ct._locally_archived) {
          locallyArchivedCanonicalSet.add(canonicalKey);
        }
      }

      const matchDomToCollector = (domRootId, domTopic, rec) => {
        const idCands = [domRootId, domTopic?.latestId, domTopic?.targetId, ...(rec?.msgIds || [])];
        for (const cid of idCands) {
          const s = String(cid || "").trim();
          if (s && collectorByEntry.has(s)) return collectorByEntry.get(s);
        }
        for (const tCand of [domTopic?.fullTitle, domTopic?.title]) {
          const nk = normCollectorKey(tCand);
          if (nk && collectorByNorm.has(nk)) return collectorByNorm.get(nk);
        }
        const rawTitle = String(domTopic?.title || "").trim();
        if (rawTitle && (rawTitle.endsWith("…") || rawTitle.endsWith("..."))) {
          const prefixNorm = normCollectorKey(rawTitle.replace(/(?:…|\.{3})+$/, ""));
          if (prefixNorm.length >= 4) {
            for (const [nk, ct] of collectorByNorm) {
              if (nk.startsWith(prefixNorm)) return ct;
            }
          }
        }
        return null;
      };

      const domRootToCanonical = new Map();
      const domAggByCanonical = new Map();
      const ensureDomAgg = (canonicalKey) => {
        let agg = domAggByCanonical.get(canonicalKey);
        if (!agg) {
          agg = {
            domRootIds: new Set(),
            el: null,
            preview: "",
            timeText: "",
            latestId: "",
            targetId: "",
            latestRow: null,
            targetRow: null,
            lastSeen: -1,
            pendingEntryIds: [],
          };
          domAggByCanonical.set(canonicalKey, agg);
        }
        return agg;
      };

      for (const [domRootId, domTopic] of allTopics) {
        const rec = stream.get(domRootId);
        const ct = matchDomToCollector(domRootId, domTopic, rec);
        if (!ct) continue;
        const canonicalKey = String(ct.id || `topic:${ct.topic || ct.title}`);
        domRootToCanonical.set(domRootId, canonicalKey);
        if (domRootId !== canonicalKey) aliases.set(domRootId, canonicalKey);
        const agg = ensureDomAgg(canonicalKey);
        agg.domRootIds.add(domRootId);
        if (!agg.el && domTopic.el) agg.el = domTopic.el;
        if (!agg.preview && domTopic.preview) agg.preview = domTopic.preview;
        if (!agg.timeText && domTopic.timeText) agg.timeText = domTopic.timeText;
        if (!agg.latestId && domTopic.latestId) agg.latestId = domTopic.latestId;
        if (!agg.targetId && domTopic.targetId) agg.targetId = domTopic.targetId;
        const rowSeen = rec?.lastSeen ?? -1;
        if (rowSeen >= agg.lastSeen) {
          agg.lastSeen = rowSeen;
          if (rec?.latestRow || rec?.dispatchRow) {
            agg.latestRow = rec.latestRow || rec.dispatchRow;
          }
        }
        if (!agg.targetRow && (rec?.targetRow || rec?.blockedRow)) {
          agg.targetRow = rec.targetRow || rec.blockedRow;
        }
        if (rec?.pendingEntryIds) {
          for (const pid of rec.pendingEntryIds) {
            if (pid && !agg.pendingEntryIds.includes(pid)) agg.pendingEntryIds.push(pid);
          }
        }
      }

      // Also match any stream-only DOM root not yet in allTopics
      for (const [domRootId, rec] of stream) {
        if (domRootToCanonical.has(domRootId)) continue;
        const ct = matchDomToCollector(domRootId, null, rec);
        if (!ct) continue;
        const canonicalKey = String(ct.id || `topic:${ct.topic || ct.title}`);
        domRootToCanonical.set(domRootId, canonicalKey);
        if (domRootId !== canonicalKey) aliases.set(domRootId, canonicalKey);
        const agg = ensureDomAgg(canonicalKey);
        agg.domRootIds.add(domRootId);
        const rowSeen = rec?.lastSeen ?? -1;
        if (rowSeen >= agg.lastSeen) {
          agg.lastSeen = rowSeen;
          if (rec?.latestRow || rec?.dispatchRow) agg.latestRow = rec.latestRow || rec.dispatchRow;
        }
        if (!agg.targetRow && (rec?.targetRow || rec?.blockedRow)) {
          agg.targetRow = rec.targetRow || rec.blockedRow;
        }
      }

      // Remap #super-thread rowRoots to canonical collector keys so all turns share exact color & focus
      for (let i = 0; i < rows.length; i++) {
        const rawRoot = rowRoots[i];
        if (rawRoot && domRootToCanonical.has(rawRoot)) {
          rowRoots[i] = domRootToCanonical.get(rawRoot);
          continue;
        }
        const eid = getRowEntryId(rows[i]);
        if (eid && collectorByEntry.has(eid)) {
          const ct = collectorByEntry.get(eid);
          const canonicalKey = String(ct.id || `topic:${ct.topic || ct.title}`);
          if (rawRoot) {
            domRootToCanonical.set(rawRoot, canonicalKey);
            if (rawRoot !== canonicalKey) aliases.set(rawRoot, canonicalKey);
          }
          rowRoots[i] = canonicalKey;
          const agg = ensureDomAgg(canonicalKey);
          if (rawRoot) agg.domRootIds.add(rawRoot);
          if (i >= agg.lastSeen) {
            agg.lastSeen = i;
            if (!rows[i].classList.contains("event")) agg.latestRow = rows[i];
          }
        }
      }

      // Build authoritative topic map & 3-row dock groups 100% from collector.py effective state
      const authTopics = new Map();
      const nextLocalArchivedDisplay = [];
      for (const ct of effCollectorTopics) {
        const effBucket = ct._effective_bucket;
        const canonicalKey = String(ct.id || `topic:${ct.topic || ct.title}`);
        const rawLabel = String(ct.title || ct.topic || canonicalKey).trim();
        const lane = getImmutableTopicColor(ct, rawLabel || canonicalKey);
        assignedLanes.set(canonicalKey, lane);
        const domAgg = domAggByCanonical.get(canonicalKey);
        const cards = Array.isArray(ct.pending_cards) ? ct.pending_cards : [];
        const firstCard = cards[0] || null;
        const pendingKind = effBucket === "pending"
          ? (firstCard?.kind === "check" ? "check" : "opt")
          : "";
        const canArchive = effBucket === "done" && !ct.pinned_by_active_dep && !hasActiveDependents(ct);

        const targetRow = domAgg?.targetRow
          || (firstCard?.entry_id ? messageRows.get(String(firstCard.entry_id)) : null)
          || (ct.latest_entry_id ? messageRows.get(String(ct.latest_entry_id)) : null)
          || domAgg?.latestRow
          || null;

        const topicRec = {
          rootId: canonicalKey,
          domRootIds: domAgg ? Array.from(domAgg.domRootIds) : [],
          title: cleanLabel(rawLabel, 36) || `话题 ${canonicalKey.slice(0, 6)}`,
          fullTitle: cleanLabel(rawLabel, Infinity) || rawLabel,
          preview: domAgg?.preview || "",
          timeText: domAgg?.timeText || "",
          isPending: effBucket === "pending",
          isUnread: !!ct.unread,
          isRunning: effBucket === "running",
          isTopic: true,
          pendingKind,
          category: effBucket,
          canArchive,
          lane,
          latestRow: domAgg?.latestRow || targetRow || null,
          targetRow,
          lastSeen: domAgg ? domAgg.lastSeen : -1,
          lastAtTs: Number(ct.last_at_ts || 0),
          el: domAgg?.el || null,
          latestId: String(ct.latest_entry_id || domAgg?.latestId || ""),
          targetId: String((firstCard && firstCard.entry_id) || domAgg?.targetId || ""),
          collectorTopic: ct,
        };
        authTopics.set(canonicalKey, topicRec);

        const knownIds = [];
        for (const id of [
          ...(Array.isArray(ct.match_entry_ids) ? ct.match_entry_ids : []),
          topicRec.latestId,
          topicRec.targetId,
        ]) {
          if (id && !knownIds.includes(id)) knownIds.push(id);
        }
        nextSnapshots.set(canonicalKey, {
          rootId: canonicalKey,
          title: topicRec.title,
          fullTitle: topicRec.fullTitle,
          latestId: topicRec.latestId,
          nativeLatestId: domAgg?.latestId || "",
          latestTime: topicRec.lastAtTs * 1000,
          knownIds: knownIds.slice(-64),
          rowCount: 0,
          lastRowHasNoId: false,
          timeText: topicRec.timeText,
          lane,
        });

        if (ct._locally_archived) {
          nextLocalArchivedDisplay.push({
            rootId: ct._local_archive_key || getCollectorArchiveKey(ct),
            canonicalKey,
            title: topicRec.title,
            fullTitle: topicRec.fullTitle,
            lane,
            archivedAt: ct._archived_at_ms || Date.now(),
            timeText: topicRec.timeText,
          });
          continue;
        }
        if (effBucket === "pending" || effBucket === "running" || effBucket === "done") {
          groups[effBucket].push(topicRec);
          if (effBucket === "pending") {
            for (const c of cards) {
              if (c && c.entry_id) pendingIds.add(String(c.entry_id));
            }
            if (domAgg?.pendingEntryIds) {
              for (const pid of domAgg.pendingEntryIds) pendingIds.add(pid);
            }
          }
        }
      }

      // Preserve ribbon titles & immutable fallback colors for any uncataloged DOM-only rows
      for (const [domRootId, domTopic] of allTopics) {
        if (domRootToCanonical.has(domRootId)) continue;
        if (!authTopics.has(domRootId)) {
          const lane = getImmutableTopicColor(null, domTopic.fullTitle || domTopic.title || domRootId);
          assignedLanes.set(domRootId, lane);
          authTopics.set(domRootId, { ...domTopic, lane });
        }
      }

      allTopics.clear();
      for (const [k, v] of authTopics) allTopics.set(k, v);
      sharedLocalArchivedDisplay = nextLocalArchivedDisplay;
      latestSnapshots = nextSnapshots;

      const byOrder = (a, b) => (b.lastAtTs - a.lastAtTs) || (b.lastSeen - a.lastSeen);
      const priority = { opt: 0, blocked: 1, stuck: 2, check: 3, "": 4 };
      groups.pending.sort((a, b) => (priority[a.pendingKind] ?? 4) - (priority[b.pendingKind] ?? 4) || byOrder(a, b));
      groups.running.sort(byOrder);
      groups.done.sort(byOrder);
    } else {
      // Fallback before first collector.py snapshot arrives (still uses deterministic immutable colors)
      for (const [rootId, topic] of allTopics) {
        const record = stream.get(rootId);
        const live = record?.pendingKind;
        const blocked = topic.isBlocked || !!record?.blockedRow;
        const nativePending = topic.isPending && !record?.recededIds?.has(topic.targetId);
        const pendingKind = live || (nativePending ? topic.pendingKind : "")
          || (blocked ? "blocked" : topic.isStuck ? "stuck" : "");
        const running = topic.isRunning || record?.running;
        if (rootId !== resolvedFocusedRoot && !pendingKind && !running && !topic.isTopic && !topic.isUnread) {
          allTopics.delete(rootId);
          continue;
        }
        topic.pendingKind = pendingKind;
        topic.category = pendingKind ? "pending" : running ? "running" : "done";
        topic.canArchive = topic.category === "done";
        topic.lane = getImmutableTopicColor(null, topic.fullTitle || topic.title || rootId);
        assignedLanes.set(rootId, topic.lane);
        topic.latestRow = record?.latestRow || record?.dispatchRow;
        topic.targetRow = record?.targetRow || record?.blockedRow
          || (pendingKind ? messageRows.get(topic.targetId) : messageRows.get(topic.latestId));
        topic.lastSeen = record?.lastSeen ?? -1;

        const knownIds = [];
        for (const id of [...(record?.msgIds || []), topic.latestId, topic.targetId]) {
          if (id && !knownIds.includes(id)) knownIds.push(id);
        }
        const snap = {
          rootId,
          title: topic.title,
          fullTitle: topic.fullTitle || topic.title,
          latestId: record?.latestMsgId || topic.latestId || "",
          nativeLatestId: topic.latestId || "",
          latestTime: record?.latestTime || 0,
          knownIds: knownIds.slice(-64),
          rowCount: record?.count || 0,
          lastRowHasNoId: !!record?.lastRowHasNoId,
          timeText: topic.timeText || "",
          lane: topic.lane,
        };
        nextSnapshots.set(rootId, snap);

        const archivedEntry = archivedTopics.get(rootId);
        if (archivedEntry) {
          if (shouldAutoRestore(archivedEntry, snap)) {
            archivedTopics.delete(rootId);
            archivedChanged = true;
          } else {
            if (topic.title && archivedEntry.title !== topic.title) {
              archivedEntry.title = topic.title;
              archivedEntry.fullTitle = topic.fullTitle || topic.title;
            }
            if (topic.timeText && archivedEntry.timeText !== topic.timeText) {
              archivedEntry.timeText = topic.timeText;
            }
            continue;
          }
        }

        if (record?.pendingEntryIds) {
          for (const pid of record.pendingEntryIds) pendingIds.add(pid);
        }
        if (nativePending && topic.targetId && !topic.isStuck) pendingIds.add(topic.targetId);
        groups[topic.category].push(topic);
      }
      if (archivedChanged) saveArchivedTopics();
      latestSnapshots = nextSnapshots;

      const byRecency = (a, b) => b.lastSeen - a.lastSeen;
      const priority = { opt: 0, blocked: 1, stuck: 2, check: 3 };
      groups.pending.sort((a, b) => priority[a.pendingKind] - priority[b.pendingKind] || byRecency(a, b));
      groups.running.sort(byRecency);
      groups.done.sort(byRecency);
      for (const [rootId, entry] of archivedTopics) {
        const topic = allTopics.get(rootId);
        if (topic && topic.lane === undefined) topic.lane = entry.lane ?? getImmutableTopicColor(null, rootId);
        const snap = latestSnapshots.get(rootId);
        if (snap) snap.lane = topic?.lane ?? entry.lane ?? getImmutableTopicColor(null, rootId);
      }
    }

    lastRenderedGroups = {
      pending: groups.pending.slice(),
      running: groups.running.slice(),
      done: groups.done.slice(),
    };

    for (const topic of native) {
      const rootId = aliases.get(topic.rootId) || topic.rootId;
      const lane = String(
        allTopics.get(rootId)?.lane
        ?? assignedLanes.get(rootId)
        ?? getImmutableTopicColor(null, topic.fullTitle || topic.title || rootId)
      );
      if (topic.el.dataset.tlLane !== lane) topic.el.dataset.tlLane = lane;
    }
    DraftManager.migrateAliases(aliases);
    const nextSelection = native.find((topic) => topic.nativeSelected)?.rootId || "";
    const resolvedSelection = aliases.get(nextSelection) || nextSelection;
    const prevFocusedRoot = focusedRoot;
    focusedRoot = aliases.get(focusedRoot) || focusedRoot;
    let selected = allTopics.get(focusedRoot);
    if (focusedRoot && selected) {
      if (selected.el) focusedSeenInNative = true;
      focusedFallbackTopic = {
        rootId: focusedRoot,
        title: selected.title,
        fullTitle: selected.fullTitle || selected.title,
        preview: selected.preview || "",
        timeText: selected.timeText || "",
        lane: selected.lane,
        isTopic: true,
      };
    }
    const topicMissing = sessionEmpty || (!selected && (native.length > 0 && focusedSeenInNative));
    const nativeSwitched = !!(resolvedSelection && resolvedSelection !== nativeSelection && resolvedSelection !== focusedRoot);
    const isFocusedArchived = locallyArchivedCanonicalSet
      ? locallyArchivedCanonicalSet.has(focusedRoot)
      : archivedTopics.has(focusedRoot);
    if (focusedRoot && (topicMissing || isFocusedArchived || nativeSwitched)) {
      DraftManager.captureMain();
      focusedRoot = "";
      focusedSeenInNative = false;
      focusedFallbackTopic = null;
      guardedEarlierCooldownUntil = 0;
      flushGuardedEarlierWaiters();
    } else if (focusedRoot && !selected && focusedFallbackTopic) {
      const fallback = {
        ...focusedFallbackTopic,
        rootId: focusedRoot,
        category: "done",
        lastSeen: -1,
      };
      if (fallback.lane === undefined) {
        fallback.lane = assignedLanes.get(focusedRoot) ?? hashTopicLane(focusedRoot);
      }
      allTopics.set(focusedRoot, fallback);
      groups.done.push(fallback);
      selected = fallback;
    }
    nativeSelection = resolvedSelection;
    topics = allTopics;
    if (prevFocusedRoot !== focusedRoot && aliases.get(prevFocusedRoot) !== focusedRoot) {
      DraftManager.switchMainScope(focusedRoot, { skipCapture: true, preserveFocus: true });
    }

    const focusMode = CFG.focusMode || "filter";
    const isFocusActive = !!focusedRoot && (focusMode === "filter" || focusMode === "dim");

    const sc = getThreadScroller(threadEl);
    const focusUnchanged = prevFocusedRoot === focusedRoot || aliases.get(prevFocusedRoot) === focusedRoot;
    const shouldPreserveAnchor = !opts.skipAnchorRestore
      && focusUnchanged
      && !nativeMode
      && isScrollableContainer(sc)
      && (getDistFromBottom(sc) > SCROLL_AT_BOTTOM_PX || !!lastUserAnchor);
    const preSyncAnchor = shouldPreserveAnchor
      ? (captureVisibleAnchor(threadEl, sc, focusedRoot)
        || (lastUserAnchor?.row?.isConnected && isRowVisiblyRendered(lastUserAnchor.row) ? lastUserAnchor : null))
      : null;

    // Apply tint and add a single badge to the first message in each contiguous run.
    let labeledRoot = "";
    let matchedCount = 0;
    let cachedFallbackAvatarSpec = null;
    const getFallbackAvatarSpec = () => {
      if (!cachedFallbackAvatarSpec) {
        cachedFallbackAvatarSpec = resolveDefaultCollieAvatarSpec(rows);
      }
      return cachedFallbackAvatarSpec;
    };
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rootId = rowRoots[i];

      if (!rootId) {
        labeledRoot = "";
        clearRowLane(row);
        if (isFocusActive) {
          if (isSystemNoticeRow(row)) {
            row.dataset.tlFocus = "keep";
          } else {
            row.dataset.tlFocus = focusMode === "filter" ? "hidden" : "dim";
          }
        }
        continue;
      }

      const rec = topics.get(rootId);
      const lane = rec?.lane ?? assignedLanes.get(rootId) ?? hashTopicLane(rootId);
      const prevSame = i > 0 && rowRoots[i - 1] === rootId;
      const nextSame = i < rows.length - 1 && rowRoots[i + 1] === rootId;
      const runPos = prevSame && nextSame ? "mid" : prevSame ? "end" : nextSame ? "start" : "single";

      if (row.dataset.tlLane !== String(lane)) row.dataset.tlLane = String(lane);
      if (row.dataset.tlRoot !== rootId) row.dataset.tlRoot = rootId;
      if (row.dataset.tlRun !== runPos) row.dataset.tlRun = runPos;

      const isSayOrMine = row.classList.contains("say") || row.classList.contains("mine");
      if (!prevSame) labeledRoot = "";
      const showBadge = isSayOrMine && labeledRoot !== rootId;
      if (showBadge) labeledRoot = rootId;
      updateBadgeOnRow(
        row,
        showBadge,
        lane,
        rec?.title || "",
        rec?.fullTitle || "",
        rootId
      );
      syncBlockFirstAvatar(row, showBadge, rows, i, getFallbackAvatarSpec);
      dedupRowNativeTopicQuote(
        row,
        showBadge,
        rootId,
        rec?.title || "",
        rec?.fullTitle || "",
        aliases,
        rootsByMessage
      );

      const isRowArchived = locallyArchivedCanonicalSet
        ? locallyArchivedCanonicalSet.has(rootId)
        : archivedTopics.has(rootId);
      if (!nativeMode && isRowArchived) {
        if (row.dataset.tlArchived !== "1") row.dataset.tlArchived = "1";
      } else if (row.hasAttribute("data-tl-archived")) {
        row.removeAttribute("data-tl-archived");
      }

      if (isFocusActive) {
        const nextFocus = rootId === focusedRoot ? "match" : focusMode === "filter" ? "hidden" : "dim";
        if (row.dataset.tlFocus !== nextFocus) row.dataset.tlFocus = nextFocus;
        if (nextFocus === "match" && isMessageRow(row) && row.dataset.tlArchived !== "1") {
          matchedCount += 1;
        }
      } else if (row.hasAttribute("data-tl-focus")) {
        row.removeAttribute("data-tl-focus");
      }
    }

    if (isFocusActive) {
      if (threadEl.dataset.tlFocusActive !== focusMode) {
        threadEl.dataset.tlFocusActive = focusMode;
      }
    } else if (threadEl.hasAttribute("data-tl-focus-active")) {
      threadEl.removeAttribute("data-tl-focus-active");
    }

    const showFocusEmpty = isFocusActive && focusMode === "filter" && !nativeMode && !sessionEmpty && matchedCount === 0;
    syncFocusEmptyBar(threadEl, showFocusEmpty, selected?.title || focusedFallbackTopic?.title || "");

    // Move full-timestamp title from .msg onto .msg-acts > .t so hovering the
    // message body or gaps between action buttons never pops a tooltip over them.
    if (nativeMode) {
      restoreMessageTitles(threadEl);
    } else {
      for (let i = 0; i < rows.length; i++) {
        if (rows[i].classList.contains("say") || rows[i].classList.contains("mine")) {
          rehomeMessageTitle(rows[i]);
        }
      }
    }

    const appEl = document.getElementById("app");
    const viewEl = document.getElementById("v-collie");
    const viewVisible = !!(appEl && !appEl.hidden && viewEl && !viewEl.hidden && !viewEl.classList.contains("is-parked"));
    const wrapEl = document.getElementById("pending-wrap");
    const hasUrgentTerminal = hasNativeTerminalApprovalBar(wrapEl);
    const deferDock = !opts.immediateDock
      && viewVisible
      && !hasUrgentTerminal
      && !nativeMode
      && !!dockEl?.isConnected
      && !dockEl.hidden
      && isUserScrollWindowActive();
    if (deferDock) {
      dockDeferredPending = true;
      scheduleDeferredDockFlush();
    } else {
      clearTimeout(dockDeferredTimer);
      dockDeferredTimer = 0;
      dockDeferredPending = false;
      renderDock(groups, pendingIds);
    }

    if (preSyncAnchor && sc) {
      const restored = restoreVisibleAnchor(sc, preSyncAnchor);
      const activeAnchor = (preSyncAnchor.row?.isConnected && isRowVisiblyRendered(preSyncAnchor.row))
        ? preSyncAnchor
        : captureVisibleAnchor(threadEl, sc, focusedRoot);
      if (activeAnchor) {
        lastUserAnchor = {
          row: activeAnchor.row,
          offset: activeAnchor.offset,
          scrollTop: sc.scrollTop,
          seq: userGestureSeq,
        };
        armAnchorGuard(sc, lastUserAnchor);
      } else if (restored) {
        lastScrollerTop = sc.scrollTop;
      }
    }

    DraftManager.attachComposerObservers();
    DraftManager.tryHydratePendingMainQuote();
    DraftManager.syncDrawerState();
    DraftManager.syncWorkerState();
  }

  function scheduleSync() {
    if (!enabled || rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (!enabled) return;
      try {
        attachObservers();
        syncAll();
      } catch {
        setUnifiedReady(false);
      }
    });
  }

  function bindWindowListeners() {
    if (listenersBound) return;
    listenersBound = true;
    window.addEventListener("hashchange", onHashOrPageShow, { passive: true });
    window.addEventListener("pageshow", onHashOrPageShow, { passive: true });
    window.addEventListener("pointerup", onWindowPointerUp, { passive: true });
    window.addEventListener("pointercancel", onWindowPointerUp, { passive: true });
    window.addEventListener("blur", onWindowBlur, { passive: true });
    window.addEventListener("task-radar:snapshot", onCollectorSnapshotEvent);
    window.addEventListener("task-radar:archive-changed", onSharedArchiveChangedEvent);
    window.addEventListener("storage", onStorageSyncEvent);
    document.addEventListener("visibilitychange", onVisibilityChange);
    document.addEventListener("keydown", onDocumentScrollKeyDown, { capture: true, passive: true });
    document.addEventListener("click", onDocumentNavClick, { capture: true, passive: true });
    document.addEventListener("submit", onDocumentSubmit, { capture: true, passive: true });
  }

  function attachObservers() {
    if (!enabled) return;
    const thread = document.getElementById("super-thread");
    const scroller = thread?.parentElement || null;
    const list = document.getElementById("collie-threads-list");
    const pending = document.getElementById("pending-wrap");
    const prevThread = observedThreadEl;
    const threadChanged = thread !== prevThread;
    if (threadChanged) {
      threadObserver?.disconnect();
      unwrapLoadMoreGuard();
      if (prevThread && scrollResizeObserver) {
        try { scrollResizeObserver.unobserve(prevThread); } catch {}
      }
      observedThreadEl = thread;
      if (thread) {
        wrapLoadMoreGuard(thread);
        threadObserver = new MutationObserver((mutations) => {
          if (mutations.some((m) => {
            if (m.type === "attributes") {
              if (m.attributeName === "title") {
                return !nativeMode && m.target.classList?.contains("msg") && m.target.hasAttribute("title");
              }
              if (m.attributeName === "class") {
                const cls = m.target.classList;
                const oldVal = m.oldValue || "";
                if (cls?.contains("say") || /(?:^|\s)say(?:\s|$)/.test(oldVal)) {
                  const hadCont = /(?:^|\s)cont(?:\s|$)/.test(oldVal);
                  const hasCont = !!cls?.contains("cont");
                  if (hadCont !== hasCont) return true;
                }
                return m.target.matches(".event.is-dispatch, .decision-wrap, .reply-opts")
                  || /(?:^|\s)(?:decision-wrap|reply-opts|is-dispatch)(?:\s|$)/.test(oldVal);
              }
              return true;
            }
            const changed = [...m.addedNodes, ...m.removedNodes];
            return changed.some((n) => n.nodeType === 1 && !n.dataset?.tlOwned);
          })) scheduleSync();
        });
        threadObserver.observe(thread, {
          childList: true, subtree: true, attributes: true, attributeOldValue: true,
          attributeFilter: ["data-thread-root", "data-decision", "data-ack", "data-id", "class", "hidden", "title"],
        });
      }
    }
    if (scroller !== observedScrollerEl) {
      detachScrollerListeners();
      observedScrollerEl = scroller;
      if (scroller) {
        lastScrollerTop = scroller.scrollTop;
        scroller.addEventListener("wheel", onScrollerWheel, { passive: true });
        scroller.addEventListener("touchstart", onScrollerTouchStart, { passive: true });
        scroller.addEventListener("touchmove", onScrollerTouchMove, { passive: true });
        scroller.addEventListener("touchend", onScrollerTouchEnd, { passive: true });
        scroller.addEventListener("touchcancel", onScrollerTouchEnd, { passive: true });
        scroller.addEventListener("pointerdown", onScrollerPointerDown, { passive: true });
        scroller.addEventListener("scroll", onScrollerScroll, { passive: true });
        if (typeof ResizeObserver === "function") {
          scrollResizeObserver = new ResizeObserver(onScrollContainerResize);
          try { scrollResizeObserver.observe(scroller); } catch {}
          if (thread) {
            try { scrollResizeObserver.observe(thread); } catch {}
          }
        }
      }
    } else if (threadChanged && scrollResizeObserver && thread && scroller) {
      try { scrollResizeObserver.observe(thread); } catch {}
    }
    if (list !== observedListEl) {
      listObserver?.disconnect();
      observedListEl = list;
      if (list) {
        listObserver = new MutationObserver(scheduleSync);
        listObserver.observe(list, {
          childList: true, subtree: true, characterData: true, attributes: true,
          attributeFilter: ["data-th-pick", "data-th-pending", "data-th-pending-kind", "data-th-active",
            "data-th-stuck", "data-th-unread", "data-th-stub", "data-th-has-topic", "data-th-focus",
            "data-th-latest", "class", "title"],
        });
      }
    }
    if (pending !== observedPendingEl) {
      pendingObserver?.disconnect();
      observedPendingEl = pending;
      if (pending) {
        pendingObserver = new MutationObserver(scheduleSync);
        pendingObserver.observe(pending, {
          childList: true, subtree: true, attributes: true, characterData: true,
          attributeFilter: ["hidden", "class", "style", "data-pq-ask-pane", "data-goto-pending"],
        });
      }
    }
    const hostRoot = document.getElementById("v-collie") || document.getElementById("app") || null;
    const targetRoot = hostRoot || document.body;
    if (!rootObserver || targetRoot !== observedRootEl) {
      if (rootObserver) {
        rootObserver.disconnect();
        rootObserver = null;
      }
      observedRootEl = targetRoot;
      const scheduleRootSync = () => {
        if (rootObserverTimer) return;
        rootObserverTimer = setTimeout(() => {
          rootObserverTimer = 0;
          if (enabled) scheduleSync();
        }, 120);
      };
      rootObserver = new MutationObserver((mutations) => {
        if (mutations.some((m) => {
          if (m.type === "attributes") {
            return m.attributeName === "lang" || m.target.id === "app" || m.target.id === "v-collie";
          }
          return [...m.addedNodes, ...m.removedNodes].some((node) =>
            node.nodeType === 1 && (node.matches(ROOT_NODES) || (typeof node.querySelector === "function" && node.querySelector(ROOT_NODES)))
          );
        })) scheduleRootSync();
      });
      if (hostRoot) {
        rootObserver.observe(hostRoot, {
          childList: true, attributes: true, attributeFilter: ["hidden", "class"],
        });
        const appEl = document.getElementById("app");
        if (appEl && appEl !== hostRoot) {
          rootObserver.observe(appEl, {
            childList: true, attributes: true, attributeFilter: ["hidden", "class"],
          });
        }
      } else if (document.body) {
        // Fallback before SPA mounts #app/#v-collie: direct children only (no whole-body subtree storm).
        rootObserver.observe(document.body, { childList: true, subtree: false });
      }
      rootObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    }
  }

  function boot() {
    window.__COLLIE_TOPIC_LANES_CTRL__ = {
      disable: () => setEnabled(false),
      enable: () => setEnabled(true),
      isEnabled: () => enabled,
      getDraftKeys: () => DraftManager.getKeys(),
      getDrawerScopeKey: () => DraftManager.getDrawerScopeKey(),
      getWorkerScopeKey: () => DraftManager.getWorkerScopeKey(),
      isDraftIdbDisabled: () => DraftManager.isIdbDisabled(),
      isDraftMetaLoaded: () => DraftManager.isMetaLoadedOk(),
      getActiveBlobUrlCount: () => BlobUrls.count(),
      clearDraft: (key) => DraftManager.clearScope(key),
      getDefaultWebStatus: () => defaultWebState,
      getAssignedLane: (rootId) => assignedLanes.get(rootId),
      applyCollectorSnapshot: (snap) => applyCollectorSnapshot(snap),
      getGroups: () => ({
        pending: lastRenderedGroups.pending.map((t) => ({ id: t.rootId, title: t.fullTitle || t.title, lane: t.lane })),
        running: lastRenderedGroups.running.map((t) => ({ id: t.rootId, title: t.fullTitle || t.title, lane: t.lane })),
        done: lastRenderedGroups.done.map((t) => ({ id: t.rootId, title: t.fullTitle || t.title, lane: t.lane })),
      }),
      getColorForTopic: (name) => {
        const nk = normCollectorKey(name);
        if (collectorSnapshot && collectorSnapshot.topic_colors && Object.prototype.hasOwnProperty.call(collectorSnapshot.topic_colors, nk)) {
          return collectorSnapshot.topic_colors[nk];
        }
        return getImmutableTopicColor(null, name);
      },
    };

    if (!enabled) {
      teardown();
      return;
    }

    if (
      window.__TASK_RADAR_LAST_SNAPSHOT__ &&
      typeof window.__TASK_RADAR_LAST_SNAPSHOT__ === "object" &&
      Array.isArray(window.__TASK_RADAR_LAST_SNAPSHOT__.topics)
    ) {
      collectorSnapshot = window.__TASK_RADAR_LAST_SNAPSHOT__;
    }

    syncRootAttrs();
    attachObservers();
    DraftManager.init();
    syncAll({ immediateDock: true, skipAnchorRestore: true });
    bindWindowListeners();
    void probeDefaultWebPlugin();

    if (!collectorSnapshot) {
      collectorFallbackFetchTimer = setTimeout(() => {
        collectorFallbackFetchTimer = 0;
        fetchCollectorSnapshotFallback();
      }, 350);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
