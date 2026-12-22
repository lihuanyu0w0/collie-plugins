#!/usr/bin/env node
"use strict";

/**
 * Zero-dependency Node.js regression tests for task-radar v0.10.0 frontend fixes:
 * 1. proxy_prefix.js: data-proxy-prefix, <meta>, URL pathname, root "/", protocol-relative rejection,
 *    and short-circuiting Hub's <head> proxy shim before it rewrites /api/* -> 401.
 * 2. topic-lanes.js buildSettingsApiUrl(): always returns same-origin "/api/super/settings" even under /plugins/task-radar/.
 * 3. topic-lanes.js fetchSameOriginSettings() + handleSetDefaultWebPlugin():
 *    - tolerates Hub Go `omitempty` (missing `default_web_plugin` treated as "") so "设为默认首页" renders;
 *    - uses PATCH /api/super/settings with `{ default_web_plugin: "task-radar" }` only (no full POST overwrite);
 *    - cleanly recovers on PATCH failure without falling back to POST.
 * 4. topic-lanes.js renderDock() keyboard focus restoration aligned with shared local archive set
 *    (`taskRadar.archivedTopics.v1`) in collectorSnapshot mode, plus dead-function removal verification.
 */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const STATIC_DIR = path.resolve(__dirname, "..", "static");
const PROXY_PREFIX_JS = fs.readFileSync(path.join(STATIC_DIR, "proxy_prefix.js"), "utf8");
const TOPIC_LANES_JS = fs.readFileSync(path.join(STATIC_DIR, "topic-lanes.js"), "utf8");

function runProxyPrefixScript({ pathname = "/", href, currentScript = null, metaContent = null, existingPrefix } = {}) {
  const win = {
    location: {
      pathname,
      href: href || `http://127.0.0.1:7788${pathname}`,
    },
  };
  if (existingPrefix !== undefined) {
    win.__colliePluginProxyPrefix = existingPrefix;
  }
  const doc = {
    currentScript,
    querySelector(sel) {
      if (sel === 'meta[name="collie-plugin-proxy-prefix"]' && metaContent !== null) {
        return { getAttribute: (k) => (k === "content" ? metaContent : null) };
      }
      return null;
    },
  };
  const ctx = vm.createContext({ window: win, document: doc, URL });
  vm.runInContext(PROXY_PREFIX_JS, ctx, { filename: "proxy_prefix.js" });
  return win;
}

function testProxyPrefixJs() {
  // 1a. data-proxy-prefix on synchronous external script short-circuits Hub <head> shim
  const w1 = runProxyPrefixScript({
    pathname: "/plugins/task-radar/",
    currentScript: {
      src: "http://127.0.0.1:7788/plugins/task-radar/_task_radar/static/proxy_prefix.js?v=0.10.0",
      getAttribute: (k) => (k === "data-proxy-prefix" ? "/plugins/task-radar/" : null),
    },
  });
  assert.strictEqual(w1.__colliePluginProxyPrefix, "/plugins/task-radar");
  let hubShimPatchedFetch = false;
  (function simulatedHubHeadShim(win) {
    if (win.__colliePluginProxyPrefix) return;
    hubShimPatchedFetch = true;
  })(w1);
  assert.strictEqual(hubShimPatchedFetch, false, "Hub <head> shim must short-circuit once proxy_prefix.js ran");

  // 1b. Falls back to <meta name="collie-plugin-proxy-prefix"> when data-proxy-prefix is absent
  const w2 = runProxyPrefixScript({
    pathname: "/",
    metaContent: "/plugins/task-radar",
  });
  assert.strictEqual(w2.__colliePluginProxyPrefix, "/plugins/task-radar");

  // 1c. Falls back to window.location.pathname under /plugins/task-radar/ when meta/attr absent
  const w3 = runProxyPrefixScript({
    pathname: "/plugins/task-radar/index.html",
  });
  assert.strictEqual(w3.__colliePluginProxyPrefix, "/plugins/task-radar");

  // 1d. Root "/" with no meta/attr/prefix leaves window.__colliePluginProxyPrefix unset
  const w4 = runProxyPrefixScript({
    pathname: "/",
    currentScript: {
      src: "http://127.0.0.1:17799/_task_radar/static/proxy_prefix.js?v=0.10.0",
      getAttribute: () => null,
    },
  });
  assert.strictEqual(w4.__colliePluginProxyPrefix, undefined);

  // 1e. Rejects protocol-relative "//evil.example" values
  const w5 = runProxyPrefixScript({
    pathname: "/",
    metaContent: "//evil.example/plugins/task-radar",
    currentScript: {
      src: "http://127.0.0.1:17799/_task_radar/static/proxy_prefix.js?v=0.10.0",
      getAttribute: () => "//evil.example",
    },
  });
  assert.strictEqual(w5.__colliePluginProxyPrefix, undefined);
}

/* ---------- Minimal Zero-Dependency DOM Harness for real topic-lanes.js ---------- */

function createMiniDom({ pathname = "/plugins/task-radar/", metaPrefix = "/plugins/task-radar", fetchImpl }) {
  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(String(k)) ? storageMap.get(String(k)) : null),
    setItem: (k, v) => { storageMap.set(String(k), String(v)); },
    removeItem: (k) => { storageMap.delete(String(k)); },
    clear: () => { storageMap.clear(); },
  };

  let activeElement = null;

  class MiniElement {
    constructor(tagName, id = "") {
      this.nodeType = 1;
      this.tagName = String(tagName || "DIV").toUpperCase();
      this.id = id;
      this.parentElement = null;
      this.children = [];
      this.hidden = false;
      this.disabled = false;
      this.type = "";
      this.title = "";
      this.value = "";
      this._textContent = "";
      this.scrollTop = 0;
      this.scrollLeft = 0;
      this.scrollHeight = 100;
      this.clientHeight = 100;
      this.scrollWidth = 100;
      this.clientWidth = 100;
      this._attrs = new Map();
      this._classes = new Set();
      this._listeners = new Map();
      this.style = {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, String(v)); },
        removeProperty(k) { this._props.delete(k); },
      };
      this.dataset = new Proxy({}, {
        get: (_t, prop) => {
          const attr = "data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
          return this._attrs.get(attr);
        },
        set: (_t, prop, val) => {
          const attr = "data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
          this._attrs.set(attr, String(val));
          return true;
        },
        deleteProperty: (_t, prop) => {
          const attr = "data-" + String(prop).replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
          this._attrs.delete(attr);
          return true;
        },
      });
      this.classList = {
        add: (...cs) => cs.forEach((c) => { if (c) this._classes.add(c); }),
        remove: (...cs) => cs.forEach((c) => this._classes.delete(c)),
        contains: (c) => this._classes.has(c),
        toggle: (c, force) => {
          const on = force === undefined ? !this._classes.has(c) : Boolean(force);
          if (on) this._classes.add(c);
          else this._classes.delete(c);
          return on;
        },
      };
    }

    get className() { return Array.from(this._classes).join(" "); }
    set className(val) {
      this._classes.clear();
      for (const tok of String(val || "").split(/\s+/)) {
        if (tok) this._classes.add(tok);
      }
    }

    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map((c) => c.textContent).join("");
    }
    set textContent(v) {
      this._textContent = String(v == null ? "" : v);
      this.children = [];
    }

    get isConnected() {
      let cur = this;
      while (cur) {
        if (cur === doc.documentElement || cur === doc.body) return true;
        cur = cur.parentElement;
      }
      return false;
    }

    get firstElementChild() { return this.children[0] || null; }
    get nextElementSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
    }

    setAttribute(k, v) {
      if (k === "id") this.id = String(v);
      else if (k === "class") this.className = String(v);
      this._attrs.set(k, String(v));
    }
    getAttribute(k) {
      if (k === "id") return this.id || null;
      if (k === "class") return this.className;
      return this._attrs.has(k) ? this._attrs.get(k) : null;
    }
    hasAttribute(k) { return this._attrs.has(k); }
    removeAttribute(k) { this._attrs.delete(k); }

    appendChild(child) {
      if (child.parentElement) child.remove();
      child.parentElement = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) {
      for (const n of nodes) {
        if (n && typeof n === "object") this.appendChild(n);
      }
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.remove();
      const idx = this.children.indexOf(ref);
      child.parentElement = this;
      if (idx < 0) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    }
    remove() {
      if (activeElement && this.contains(activeElement)) {
        activeElement = doc.body;
      }
      if (!this.parentElement) return;
      const idx = this.parentElement.children.indexOf(this);
      if (idx >= 0) this.parentElement.children.splice(idx, 1);
      this.parentElement = null;
    }
    replaceChildren(...nodes) {
      for (const c of this.children.slice()) c.remove();
      for (const n of nodes) {
        if (n && typeof n === "object") this.appendChild(n);
      }
    }
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, []);
      this._listeners.get(ev).push(fn);
    }
    removeEventListener(ev, fn) {
      const list = this._listeners.get(ev);
      if (!list) return;
      const idx = list.indexOf(fn);
      if (idx >= 0) list.splice(idx, 1);
    }
    dispatchEvent(ev) {
      const list = this._listeners.get(ev.type) || [];
      for (const fn of list.slice()) fn.call(this, ev);
      return true;
    }
    click() {
      this.dispatchEvent({
        type: "click",
        target: this,
        currentTarget: this,
        preventDefault() {},
        stopPropagation() {},
      });
    }
    focus() {
      activeElement = this;
    }
    blur() {
      if (activeElement === this) activeElement = doc.body;
    }
    getBoundingClientRect() { return { top: 0, bottom: 32, left: 0, right: 120, width: 120, height: 32 }; }
    matches(sel) {
      return sel.split(",").some((part) => matchSimpleSelector(this, part.trim()));
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  }

  function matchSimpleSelector(el, sel) {
    if (!sel) return false;
    let rem = sel.trim();
    if (rem.startsWith(":scope > ")) rem = rem.slice(9).trim();
    if (rem.includes(" ")) {
      const parts = rem.split(/\s+/).filter((p) => p && p !== ">");
      const last = parts[parts.length - 1];
      if (!matchSimpleSelector(el, last)) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        while (cur && !matchSimpleSelector(cur, parts[i])) cur = cur.parentElement;
        if (!cur) return false;
        cur = cur.parentElement;
      }
      return true;
    }
    const attrMatches = [];
    rem = rem.replace(/\[([^\]=]+)(?:=["']?([^"'\]]*)["']?)?\]/g, (_m, k, v) => {
      attrMatches.push([k.trim(), v]);
      return "";
    });
    const tokens = rem.match(/#[A-Za-z0-9_-]+|\.[A-Za-z0-9_-]+|^[A-Za-z0-9_-]+/g) || [];
    for (const tok of tokens) {
      if (tok.startsWith("#")) {
        if (el.id !== tok.slice(1)) return false;
      } else if (tok.startsWith(".")) {
        if (!el.classList.contains(tok.slice(1))) return false;
      } else {
        if (el.tagName !== tok.toUpperCase()) return false;
      }
    }
    for (const [k, v] of attrMatches) {
      const got = el.getAttribute(k);
      if (got === null) return false;
      if (v !== undefined && got !== v) return false;
    }
    return tokens.length > 0 || attrMatches.length > 0;
  }

  const doc = {
    readyState: "complete",
    documentElement: new MiniElement("html"),
    head: new MiniElement("head"),
    body: new MiniElement("body"),
    currentScript: {
      dataset: {
        tlCfg: JSON.stringify({
          version: "0.10.0",
          pluginId: "task-radar",
          defaultEnabled: true,
          tintStrength: "balanced",
          showLaneBadge: true,
          showQuickBar: true,
          focusMode: "filter",
          proxyPrefix: metaPrefix || "",
          apiBase: `${metaPrefix || ""}/_task_radar`,
        }),
      },
    },
    get activeElement() { return activeElement; },
    createElement: (tag) => new MiniElement(tag),
    createElementNS: (_ns, tag) => new MiniElement(tag),
    getElementById(id) {
      const walk = (n) => {
        if (n.id === id) return n;
        for (const c of n.children) {
          const hit = walk(c);
          if (hit) return hit;
        }
        return null;
      };
      return walk(this.documentElement);
    },
    querySelector(sel) { return this.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return this.documentElement.querySelectorAll(sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement.lang = "zh-CN";
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  activeElement = doc.body;

  if (metaPrefix) {
    const meta = doc.createElement("meta");
    meta.setAttribute("name", "collie-plugin-proxy-prefix");
    meta.setAttribute("content", metaPrefix);
    doc.head.appendChild(meta);
  }

  // Minimal Collie Hub SPA shell required by topic-lanes.js ensureDock()/syncAll()
  const app = doc.createElement("div");
  app.id = "app";
  const view = doc.createElement("section");
  view.id = "v-collie";
  const scroller = doc.createElement("div");
  scroller.className = "thread-scroll";
  const thread = doc.createElement("div");
  thread.id = "super-thread";
  scroller.appendChild(thread);
  const composer = doc.createElement("form");
  composer.id = "super-composer";
  const cbox = doc.createElement("div");
  cbox.className = "cbox";
  composer.appendChild(cbox);
  const threadsList = doc.createElement("div");
  threadsList.id = "collie-threads-list";
  const pendingWrap = doc.createElement("div");
  pendingWrap.id = "pending-wrap";
  pendingWrap.hidden = true;
  view.appendChild(scroller);
  view.appendChild(composer);
  view.appendChild(threadsList);
  view.appendChild(pendingWrap);
  app.appendChild(view);
  doc.body.appendChild(app);

  const timers = new Map();
  let nextTimerId = 1;
  const win = {
    location: {
      protocol: "http:",
      origin: "http://127.0.0.1:7788",
      pathname,
      search: "",
      href: `http://127.0.0.1:7788${pathname}`,
    },
    __colliePluginProxyPrefix: metaPrefix || undefined,
    document: doc,
    localStorage,
    fetch: fetchImpl,
    CustomEvent: function CustomEvent(type, init) {
      this.type = type;
      this.detail = init && init.detail;
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    requestAnimationFrame: (fn) => {
      const id = nextTimerId++;
      const handle = setImmediate(() => {
        if (timers.has(id)) {
          timers.delete(id);
          fn();
        }
      });
      timers.set(id, { fn, handle });
      return id;
    },
    cancelAnimationFrame: (id) => {
      const rec = timers.get(id);
      if (rec && rec.handle) clearImmediate(rec.handle);
      timers.delete(id);
    },
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => { timers.delete(id); },
    MutationObserver: function MutationObserver() {
      this.observe = () => {};
      this.disconnect = () => {};
    },
    NodeFilter: { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3 },
  };
  win.window = win;

  const ctx = vm.createContext({
    window: win,
    document: doc,
    localStorage,
    URL,
    URLSearchParams,
    CustomEvent: win.CustomEvent,
    MutationObserver: win.MutationObserver,
    NodeFilter: win.NodeFilter,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    setTimeout: win.setTimeout,
    clearTimeout: win.clearTimeout,
    performance,
    console,
  });

  vm.runInContext(TOPIC_LANES_JS, ctx, { filename: "topic-lanes.js" });
  return { win, doc, storageMap, timers };
}

async function flushMicrotasks() {
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setImmediate(r));
  }
}

async function testSettingsOmitEmptyAndPatchUnderProxyPrefix() {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", body: init.body });
    if ((init.method || "GET") === "GET") {
      // Simulate Hub Go `omitempty`: `default_web_plugin` key is omitted when unset
      return {
        ok: true,
        status: 200,
        headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json; charset=utf-8" : null) },
        json: async () => ({ settings: { theme: "warm", coat: "collie" } }),
      };
    }
    if (init.method === "PATCH") {
      return {
        ok: true,
        status: 200,
        headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
        json: async () => ({ ok: true }),
      };
    }
    throw new Error(`Unexpected fetch method ${init.method} to ${url}`);
  };

  const { win, doc } = createMiniDom({
    pathname: "/plugins/task-radar/",
    metaPrefix: "/plugins/task-radar",
    fetchImpl,
  });
  await flushMicrotasks();

  // 2 & 3a. buildSettingsApiUrl() must call same-origin "/api/super/settings" (NOT "/plugins/task-radar/api/super/settings")
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].url, "/api/super/settings");
  assert.strictEqual(calls[0].method, "GET");

  // 3b. Missing `default_web_plugin` (Go `omitempty`) -> state is "unset" and button is visible
  assert.strictEqual(win.__COLLIE_TOPIC_LANES_CTRL__.getDefaultWebStatus(), "unset");
  const dwBtn = doc.querySelector(".tl-default-web-btn");
  assert.ok(dwBtn, "Expected .tl-default-web-btn button in dock");
  assert.strictEqual(dwBtn.hidden, false);
  assert.strictEqual(dwBtn.disabled, false);

  // 3c. Clicking "设为默认首页" issues PATCH /api/super/settings with ONLY { default_web_plugin: "task-radar" }
  dwBtn.click();
  await flushMicrotasks();

  assert.strictEqual(calls.length, 2);
  assert.strictEqual(calls[1].url, "/api/super/settings");
  assert.strictEqual(calls[1].method, "PATCH");
  assert.deepStrictEqual(JSON.parse(calls[1].body), { default_web_plugin: "task-radar" });
  assert.strictEqual(win.__COLLIE_TOPIC_LANES_CTRL__.getDefaultWebStatus(), "just_set");
}

async function testSettingsPatchFailureNeverFallsBackToPost() {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || "GET", body: init.body });
    if ((init.method || "GET") === "GET") {
      return {
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({ settings: {} }),
      };
    }
    return {
      ok: false,
      status: 500,
      headers: { get: () => "application/json" },
      json: async () => ({ error: "boom" }),
    };
  };

  const { win, doc } = createMiniDom({
    pathname: "/",
    metaPrefix: "",
    fetchImpl,
  });
  await flushMicrotasks();

  assert.strictEqual(win.__COLLIE_TOPIC_LANES_CTRL__.getDefaultWebStatus(), "unset");
  const dwBtn = doc.querySelector(".tl-default-web-btn");
  dwBtn.click();
  await flushMicrotasks();

  assert.deepStrictEqual(calls.map((c) => c.method), ["GET", "PATCH"]);
  assert.strictEqual(win.__COLLIE_TOPIC_LANES_CTRL__.getDefaultWebStatus(), "unset");
  assert.ok(dwBtn.title.includes("collie plugin default-web task-radar"));
}

async function testRenderDockKeyboardFocusWithSharedLocalArchive() {
  // Verify dead functions were removed from topic-lanes.js
  for (const deadFn of ["assignTopicColors", "recordSequenceNeighbors", "addNeighborLink"]) {
    assert.ok(
      !TOPIC_LANES_JS.includes(`function ${deadFn}(`),
      `Dead function ${deadFn} must be removed from topic-lanes.js`
    );
  }

  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => "application/json" },
    json: async () => ({ settings: { default_web_plugin: "task-radar" } }),
  });

  const { win, doc, storageMap } = createMiniDom({
    pathname: "/",
    metaPrefix: "",
    fetchImpl,
  });
  await flushMicrotasks();

  const nowSec = Math.floor(Date.now() / 1000);
  win.__COLLIE_TOPIC_LANES_CTRL__.applyCollectorSnapshot({
    topics: [
      {
        id: "topic:DoneAlpha",
        topic: "DoneAlpha",
        title: "DoneAlpha",
        bucket: "done_unarchived",
        state: "done",
        color_index: 2,
        last_at_ts: nowSec - 120,
        latest_entry_id: "e100",
      },
      {
        id: "topic:DoneBeta",
        topic: "DoneBeta",
        title: "DoneBeta",
        bucket: "done_unarchived",
        state: "done",
        color_index: 5,
        last_at_ts: nowSec - 240,
        latest_entry_id: "e90",
      },
    ],
    topic_colors: { donealpha: 2, donebeta: 5 },
    counts: { pending: 0, running: 0, done: 2, done_unarchived: 2, archived: 0 },
  });

  // Focus the archive close button on DoneAlpha and trigger archive into shared localStorage
  const closeAlpha = doc.querySelector('.tl-chip-close[data-tl-close-root="topic:DoneAlpha"]');
  assert.ok(closeAlpha, "Expected close button for DoneAlpha");
  closeAlpha.focus();
  assert.strictEqual(doc.activeElement, closeAlpha);

  closeAlpha.click();

  // Shared localStorage holds DoneAlpha, and renderDock must move keyboard focus to DoneBeta's chip button
  const stored1 = JSON.parse(storageMap.get("taskRadar.archivedTopics.v1") || "{}");
  assert.ok(stored1.donealpha, "DoneAlpha should be written to shared taskRadar.archivedTopics.v1");
  const betaBtn = doc.querySelector('.tl-chip-topic[data-tl-root="topic:DoneBeta"]');
  assert.ok(betaBtn, "Expected DoneBeta topic button to remain visible");
  assert.strictEqual(
    doc.activeElement,
    betaBtn,
    "Keyboard focus must move cleanly to the remaining visible chip when archiving via shared local archive"
  );

  // Now focus DoneBeta's close button and archive the LAST visible chip -> focus must move to archiveBtn
  const closeBeta = doc.querySelector('.tl-chip-close[data-tl-close-root="topic:DoneBeta"]');
  assert.ok(closeBeta, "Expected close button for DoneBeta");
  closeBeta.focus();
  closeBeta.click();

  const archiveBtn = doc.querySelector(".tl-archive-btn");
  assert.ok(archiveBtn && !archiveBtn.hidden, "Archive button must be visible after archiving all done topics");
  assert.strictEqual(
    doc.activeElement,
    archiveBtn,
    "Keyboard focus must fall back to archiveBtn when no visible lane chips remain"
  );
}

(async () => {
  testProxyPrefixJs();
  await testSettingsOmitEmptyAndPatchUnderProxyPrefix();
  await testSettingsPatchFailureNeverFallsBackToPost();
  await testRenderDockKeyboardFocusWithSharedLocalArchive();
  console.log("PASS: all task-radar frontend regression tests (4/4)");
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
