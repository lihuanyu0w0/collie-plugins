/* Collie Task Radar · Synchronous external proxy-prefix bootstrapper (zero inline <script> CSP).
 * Loaded before <head> when behind Collie Hub's /plugins/task-radar/ proxy so
 * window.__colliePluginProxyPrefix is populated before Hub's <head> proxy shim runs.
 */
(function () {
  "use strict";
  if (typeof window === "undefined") return;

  function normalizePrefix(raw) {
    if (typeof raw !== "string") return "";
    var p = raw.trim().replace(/\/+$/, "");
    if (!p || p.charAt(0) !== "/" || p.indexOf("//") === 0) return "";
    return p;
  }

  var existing = normalizePrefix(window.__colliePluginProxyPrefix);
  if (existing) {
    window.__colliePluginProxyPrefix = existing;
    return;
  }

  var prefix = "";
  try {
    var cs = typeof document !== "undefined" ? document.currentScript : null;
    if (cs && typeof cs.getAttribute === "function") {
      prefix = normalizePrefix(cs.getAttribute("data-proxy-prefix"));
    }
    if (!prefix && typeof document !== "undefined" && typeof document.querySelector === "function") {
      var meta = document.querySelector('meta[name="collie-plugin-proxy-prefix"]');
      if (meta && typeof meta.getAttribute === "function") {
        prefix = normalizePrefix(meta.getAttribute("content"));
      }
    }
    if (!prefix && window.location && typeof window.location.pathname === "string") {
      var m = window.location.pathname.match(/^(\/plugins\/[^/]+)(?:\/|$)/);
      if (m) prefix = normalizePrefix(m[1]);
    }
    if (!prefix && cs && typeof cs.src === "string" && cs.src) {
      var baseHref = (window.location && window.location.href) || "http://127.0.0.1:17799/";
      var u = new URL(cs.src, baseHref);
      var idx = u.pathname.indexOf("/_task_radar/");
      if (idx > 0) prefix = normalizePrefix(u.pathname.slice(0, idx));
    }
  } catch (_err) {
    // Fail closed without breaking page load
  }

  if (prefix) {
    window.__colliePluginProxyPrefix = prefix;
  }
})();
