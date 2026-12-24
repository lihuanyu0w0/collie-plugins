/* 《Collie 牧场年鉴》 Six-Act Editorial Yearbook Controller
 * Story (6 Acts) + Long Scroll modes, Pawprint Trail navigation, keyboard + edge wheel +
 * touch swipe navigation, instant Privacy Wax Seal toggle, dark-mode-toggle compliance,
 * and 2x retina Canvas Ticket Stub PNG export.
 */
(() => {
  "use strict";

  const THEME_STORAGE_KEY = "collie-wrapped-color-scheme";
  const I = window.WrappedI18n;
  const Art = window.WrappedArt;
  const Charts = window.WrappedCharts;
  const Card = window.WrappedCard;
  const BOOT = window.__COLLIE_WRAPPED_BOOT__ || null;

  const state = {
    lang: "zh",
    mode: "story", // "story" | "scroll"
    privacy: false,
    privacyLocked: Boolean(BOOT && BOOT.privacyLocked),
    year: (BOOT && BOOT.defaultYear) || "current",
    cardTheme: "follow", // "follow" | "light" | "dark"
    actIdx: 0,
    acts: [],
    report: null,
  };

  const els = {
    skipLink: document.getElementById("skip-link"),
    brandMark: document.getElementById("brand-mark"),
    brandName: document.getElementById("brand-name"),
    loadingMark: document.getElementById("loading-mark"),
    loadingState: document.getElementById("loading-state"),
    loadingText: document.getElementById("loading-text"),
    yearSelect: document.getElementById("year-select"),
    yearSelectLabel: document.getElementById("year-select-label"),
    controlsToolbar: document.getElementById("controls-toolbar"),
    modeSwitch: document.getElementById("mode-switch"),
    btnModeStory: document.getElementById("btn-mode-story"),
    btnModeScroll: document.getElementById("btn-mode-scroll"),
    btnPrivacy: document.getElementById("btn-privacy"),
    iconPrivacy: document.getElementById("icon-privacy"),
    labelPrivacy: document.getElementById("label-privacy"),
    privacyRibbon: document.getElementById("privacy-ribbon"),
    ribbonWax: document.getElementById("ribbon-wax"),
    privacyRibbonText: document.getElementById("privacy-ribbon-text"),
    btnLang: document.getElementById("btn-lang"),
    btnTheme: document.getElementById("btn-theme"),
    iconMoon: document.getElementById("icon-moon"),
    iconSun: document.getElementById("icon-sun"),
    labelToDark: document.getElementById("label-to-dark"),
    labelToLight: document.getElementById("label-to-light"),
    storyProgress: document.getElementById("story-progress"),
    chaptersHost: document.getElementById("chapters-host"),
    storyNav: document.getElementById("story-nav"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    labelPrev: document.getElementById("label-prev"),
    labelNext: document.getElementById("label-next"),
    stepIndicator: document.getElementById("step-indicator"),
    colophonLeft: document.getElementById("colophon-left"),
    liveStatus: document.getElementById("live-status"),
    stage: document.getElementById("main-content"),
  };

  let activeCanvas = null;
  let lastWheelStepAt = 0;

  /* ---------- Safe DOM Builder ---------- */

  function h(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "class") node.className = String(v);
        else if (k === "text") node.textContent = String(v);
        else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, v === true ? "" : String(v));
        }
      }
    }
    if (children) {
      for (const child of children) {
        if (child == null || child === false) continue;
        if (typeof child === "string" || typeof child === "number") {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      }
    }
    return node;
  }

  function announce(msg) {
    if (!els.liveStatus) return;
    els.liveStatus.textContent = "";
    window.setTimeout(() => {
      els.liveStatus.textContent = msg;
    }, 30);
  }

  function displayLabel(item, zhKey, enKey) {
    if (!item) return "";
    if (state.lang === "en" && item[enKey]) return item[enKey];
    return item[zhKey] || item[enKey] || "";
  }

  /* ---------- Theme Management (dark-mode-toggle compliance) ---------- */

  const darkMql = window.matchMedia("(prefers-color-scheme: dark)");

  function getSystemScheme() {
    return darkMql.matches ? "dark" : "light";
  }

  function getStoredScheme() {
    try {
      const v = window.localStorage.getItem(THEME_STORAGE_KEY);
      return v === "light" || v === "dark" ? v : null;
    } catch (_) {
      return null;
    }
  }

  function getResolvedScheme() {
    return getStoredScheme() || getSystemScheme();
  }

  function applyColorSchemeMeta(stored) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute("content", stored || "light dark");
    if (stored === "light" || stored === "dark") {
      document.documentElement.dataset.theme = stored;
    } else {
      delete document.documentElement.dataset.theme;
    }
  }

  function toggleTheme() {
    const target = getResolvedScheme() === "dark" ? "light" : "dark";
    const sys = getSystemScheme();
    try {
      if (target !== sys) {
        window.localStorage.setItem(THEME_STORAGE_KEY, target);
        applyColorSchemeMeta(target);
      } else {
        window.localStorage.removeItem(THEME_STORAGE_KEY);
        applyColorSchemeMeta(null);
      }
    } catch (_) {
      applyColorSchemeMeta(target);
    }
    redrawCardIfPresent();
  }

  if (typeof darkMql.addEventListener === "function") {
    darkMql.addEventListener("change", () => redrawCardIfPresent());
  }

  window.addEventListener("storage", (ev) => {
    if (ev.key === THEME_STORAGE_KEY) {
      applyColorSchemeMeta(getStoredScheme());
      redrawCardIfPresent();
    }
  });

  function resolveCardTheme() {
    if (state.cardTheme === "light" || state.cardTheme === "dark") {
      return state.cardTheme;
    }
    return getResolvedScheme();
  }

  function redrawCardIfPresent() {
    if (activeCanvas && state.report && state.report.has_data) {
      Card.renderCard(activeCanvas, state.report, {
        lang: state.lang,
        theme: resolveCardTheme(),
      });
    }
  }

  /* ---------- Client-side sanitizer for standalone unlocked HTML ---------- */

  function sanitizeClientCopy(report) {
    const data = JSON.parse(JSON.stringify(report));
    data.privacy_mode = true;
    data.assistant_name = "Collie";
    const topicMap = new Map();
    const aliasTopic = (key, raw) => {
      const k = String(key || raw || "").trim().toLowerCase();
      if (!k) return ["", ""];
      if (!topicMap.has(k)) topicMap.set(k, topicMap.size + 1);
      const n = topicMap.get(k);
      return [`秘密牧场 #${n}`, `Secret Pasture #${n}`];
    };
    if (data.topics && Array.isArray(data.topics.top)) {
      data.topics.top.forEach((item, i) => {
        const [zh, en] = aliasTopic(item.key, item.name);
        item.key = `topic-${i + 1}`;
        item.name = zh;
        item.name_en = en;
      });
    }
    if (data.rhythm) {
      for (const mk of ["latest_night", "earliest_morning"]) {
        const m = data.rhythm[mk];
        if (m) {
          const [zh, en] = aliasTopic(m.topic_key, m.topic);
          m.topic_key = "";
          m.topic = zh;
          if (en) m.topic_en = en;
        }
      }
    }
    if (data.workers && data.workers.longest) {
      const lw = data.workers.longest;
      const [zh, en] = aliasTopic(lw.topic_key, lw.topic);
      lw.label = "秘密硬仗 #1";
      lw.label_en = "Secret Mission #1";
      lw.topic_key = "";
      lw.topic = zh;
      if (en) lw.topic_en = en;
    }
    if (data.workers && Array.isArray(data.workers.machines)) {
      data.workers.machines.forEach((m, i) => {
        m.name = `牧场节点 #${i + 1}`;
        m.name_en = `Pasture Node #${i + 1}`;
      });
    }
    if (data.timers && Array.isArray(data.timers.custom_timers)) {
      data.timers.custom_timers.forEach((tm, i) => {
        tm.label = `秘密巡检 #${i + 1}`;
        tm.label_en = `Secret Routine #${i + 1}`;
        tm.spec = "";
      });
    }
    if (data.peers && Array.isArray(data.peers.top_peers)) {
      data.peers.top_peers.forEach((p, i) => {
        p.id = `peer-${i + 1}`;
        p.name = `隔壁狗友 #${i + 1}`;
        p.name_en = `Neighbor Pup #${i + 1}`;
      });
    }
    return data;
  }

  /* ---------- Data Fetching ---------- */

  async function loadConfig() {
    if (BOOT) {
      state.lang = BOOT.defaultLang === "en" ? "en" : "zh";
      state.privacy = Boolean(BOOT.privacyLocked);
      return;
    }
    try {
      const res = await fetch("./api/config", { cache: "no-store" });
      if (res.ok) {
        const cfg = await res.json();
        if (cfg.default_lang === "en" || cfg.default_lang === "zh") {
          state.lang = cfg.default_lang;
        }
        if (typeof cfg.default_privacy_mode === "boolean") {
          state.privacy = cfg.default_privacy_mode;
        }
      }
    } catch (_) {
      /* Ignore and keep defaults */
    }
  }

  async function loadReport(yearKey, privacyFlag) {
    if (BOOT && BOOT.reports) {
      const chosen = BOOT.reports[yearKey] || BOOT.reports[BOOT.defaultYear] || Object.values(BOOT.reports)[0];
      if (!chosen) return null;
      if (privacyFlag && !chosen.privacy_mode) return sanitizeClientCopy(chosen);
      return chosen;
    }
    const qs = new URLSearchParams();
    qs.set("year", yearKey || "current");
    qs.set("privacy", privacyFlag ? "1" : "0");
    const res = await fetch(`./api/wrapped?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  }

  /* ---------- Chrome Sync ---------- */

  function syncChrome() {
    const lang = state.lang;
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
    document.title = I.t(lang, "pageTitle");

    els.skipLink.textContent = I.t(lang, "skipLink");
    els.brandName.textContent = I.t(lang, "brandName");
    els.yearSelectLabel.textContent = I.t(lang, "yearSelectLabel");
    els.controlsToolbar.setAttribute("aria-label", I.t(lang, "toolbarLabel"));
    els.modeSwitch.setAttribute("aria-label", I.t(lang, "modeGroupLabel"));
    els.btnModeStory.textContent = I.t(lang, "modeStory");
    els.btnModeScroll.textContent = I.t(lang, "modeScroll");
    els.btnModeStory.classList.toggle("is-active", state.mode === "story");
    els.btnModeScroll.classList.toggle("is-active", state.mode === "scroll");
    els.btnModeStory.setAttribute("aria-pressed", String(state.mode === "story"));
    els.btnModeScroll.setAttribute("aria-pressed", String(state.mode === "scroll"));

    document.body.classList.toggle("mode-story", state.mode === "story");
    document.body.classList.toggle("mode-scroll", state.mode === "scroll");

    els.btnPrivacy.setAttribute("aria-pressed", String(state.privacy));
    els.btnPrivacy.disabled = state.privacyLocked;
    els.labelPrivacy.textContent = state.privacy ? I.t(lang, "privacyOnBtn") : I.t(lang, "privacyBtn");
    els.privacyRibbon.hidden = !state.privacy;
    els.privacyRibbonText.textContent = state.privacyLocked
      ? I.t(lang, "privacyLockedHint")
      : I.t(lang, "privacyRibbon");

    els.btnLang.textContent = I.t(lang, "langToggle");
    els.btnLang.setAttribute("aria-label", I.t(lang, "langAria"));
    els.labelToDark.textContent = I.t(lang, "toDark");
    els.labelToLight.textContent = I.t(lang, "toLight");

    els.storyProgress.setAttribute("aria-label", I.t(lang, "progressNavLabel"));
    els.storyNav.setAttribute("aria-label", I.t(lang, "stepNavLabel"));
    els.labelPrev.textContent = I.t(lang, "prevChapter");
    els.labelNext.textContent = I.t(lang, "nextChapter");
    els.colophonLeft.textContent = I.t(lang, "colophonLeft");

    populateYearOptions();
  }

  function populateYearOptions() {
    const report = state.report;
    if (!report) return;
    const years = Array.isArray(report.available_years) ? [...report.available_years] : [];
    if (report.year && report.year !== "all" && !years.includes(String(report.year))) {
      years.unshift(String(report.year));
    }
    els.yearSelect.innerHTML = "";
    for (const y of years) {
      els.yearSelect.appendChild(h("option", { value: y, text: `${y}${I.t(state.lang, "yearSuffix")}` }));
    }
    els.yearSelect.appendChild(h("option", { value: "all", text: I.t(state.lang, "yearAll") }));
    els.yearSelect.value = String(report.year || "all");
  }

  /* ---------- Empty State ---------- */

  function buildEmptyAct(report) {
    const lang = state.lang;
    const hasOtherYears = Array.isArray(report.available_years) && report.available_years.length > 0;
    const children = [
      h("div", { class: "cover-hero-wrap" }, [Art.collieSittingWelcomeSvg(I.t(lang, "emptyTitle"))]),
      h("p", { class: "act-eyebrow", text: I.t(lang, "emptyEyebrow") }),
      h("h1", { class: "act-title", text: I.t(lang, "emptyTitle") }),
      h("p", {
        class: "act-lead",
        text: report.db_exists ? I.t(lang, "emptyBody") : I.t(lang, "emptyNoDb"),
      }),
    ];
    if (hasOtherYears && report.year !== "all") {
      children.push(
        h("button", {
          type: "button",
          class: "paw-cta-btn",
          onClick: () => switchYear("all"),
        }, [Art.pawSvg(16), I.t(lang, "emptySwitchAll")])
      );
    }
    return h("section", { class: "act empty-spread is-active" }, children);
  }

  /* ---------- Act 1 · 牧场门牌（Cover） ---------- */

  function buildAct1Cover(report) {
    const lang = state.lang;
    const ov = report.overview || {};
    const workers = report.workers || {};
    const isNew = Boolean(ov.is_new_user) && (ov.span_days || 0) <= 14;
    const yearWatermark = report.year === "all" ? "ALL" : String(report.year || "2026");

    let kicker;
    if (isNew) kicker = I.t(lang, "coverKickerNew", { days: I.fmtInt(ov.span_days) });
    else if (report.year === "all") kicker = I.t(lang, "coverKickerAll");
    else kicker = I.t(lang, "coverKickerYear", { year: report.year });

    const dateSpan = ov.first_date && ov.last_date
      ? `${I.fmtDate(ov.first_date)} — ${I.fmtDate(ov.last_date)}`
      : yearWatermark;

    const spanUnit = (prefix, val, suffix) =>
      h("span", { class: "num-unit" }, [
        prefix || null,
        h("span", { class: "num-accent tabular", text: val }),
        suffix || null,
      ]);

    const stampUnit = (val, suffix) =>
      h("span", { class: "num-unit" }, [
        h("span", { class: "num-accent-stamp tabular", text: val }),
        suffix || null,
      ]);

    let greetingLines;
    if (lang === "en") {
      if (isNew) {
        greetingLines = [
          h("span", { class: "cover-greeting-line" }, [
            I.t(lang, "coverGreetingNewLine1Lead"),
            I.t(lang, "coverGreetingNewLine1Mid"),
            spanUnit(
              I.t(lang, "coverGreetingNewLine1NumPrefix"),
              I.fmtInt(ov.span_days),
              I.t(lang, "coverGreetingNewLine1NumSuffix")
            ),
          ]),
          h("span", { class: "cover-greeting-line" }, [
            I.t(lang, "coverGreetingNewLine2Before"),
            stampUnit(I.fmtInt(ov.active_days), I.t(lang, "coverGreetingNewLine2NumSuffix")),
          ]),
        ];
      } else {
        greetingLines = [
          h("span", { class: "cover-greeting-line" }, [
            I.t(lang, "coverGreetingLine1Lead"),
            spanUnit(
              I.t(lang, "coverGreetingLine1NumPrefix"),
              I.fmtInt(ov.span_days),
              I.t(lang, "coverGreetingLine1NumSuffix")
            ),
            report.year === "all"
              ? I.t(lang, "coverGreetingLine1AllAfter")
              : I.t(lang, "coverGreetingLine1YearAfter"),
          ]),
          h("span", { class: "cover-greeting-line" }, [
            h("span", { class: "cover-clause" }, [
              report.year === "all"
                ? I.t(lang, "coverGreetingLine2AllBefore")
                : I.t(lang, "coverGreetingLine2YearBefore"),
              stampUnit(I.fmtInt(ov.active_days), I.t(lang, "coverGreetingLine2NumSuffix")),
            ]),
            I.t(lang, "coverGreetingLine2After"),
          ]),
        ];
      }
    } else if (isNew) {
      greetingLines = [
        h("span", { class: "cover-greeting-line" }, [
          h("span", { class: "cover-clause", text: I.t(lang, "coverGreetingNewLine1Lead") }),
          h("span", { class: "cover-clause" }, [
            I.t(lang, "coverGreetingNewLine1Mid"),
            spanUnit(
              I.t(lang, "coverGreetingNewLine1NumPrefix"),
              I.fmtInt(ov.span_days),
              I.t(lang, "coverGreetingNewLine1NumSuffix")
            ),
          ]),
        ]),
        h("span", { class: "cover-greeting-line" }, [
          h("span", { class: "cover-clause" }, [
            I.t(lang, "coverGreetingNewLine2Before"),
            stampUnit(I.fmtInt(ov.active_days), I.t(lang, "coverGreetingNewLine2NumSuffix")),
          ]),
          h("span", { class: "cover-clause", text: I.t(lang, "coverGreetingNewLine2After") }),
        ]),
      ];
    } else {
      greetingLines = [
        h("span", { class: "cover-greeting-line" }, [
          h("span", { class: "cover-clause", text: I.t(lang, "coverGreetingLine1Lead") }),
          h("span", { class: "cover-clause" }, [
            I.t(lang, "coverGreetingLine1Mid"),
            spanUnit(
              I.t(lang, "coverGreetingLine1NumPrefix"),
              I.fmtInt(ov.span_days),
              I.t(lang, "coverGreetingLine1NumSuffix")
            ),
          ]),
        ]),
        h("span", { class: "cover-greeting-line" }, [
          h("span", { class: "cover-clause" }, [
            report.year === "all"
              ? I.t(lang, "coverGreetingLine2AllBefore")
              : I.t(lang, "coverGreetingLine2YearBefore"),
            stampUnit(I.fmtInt(ov.active_days), I.t(lang, "coverGreetingLine2NumSuffix")),
          ]),
          h("span", { class: "cover-clause", text: I.t(lang, "coverGreetingLine2After") }),
        ]),
      ];
    }

    const greetingNodes = greetingLines;

    const whispers = [];
    if (ov.total_messages > 0) {
      whispers.push(I.t(lang, "coverSublineMsg", { msgs: I.fmtInt(ov.total_messages) }));
    }
    if (workers.total > 0) {
      whispers.push(I.t(lang, "coverSublineWorkers", { workers: I.fmtInt(workers.total) }));
    }
    if (ov.longest_streak && ov.longest_streak.days >= 2) {
      whispers.push(I.t(lang, "coverSublineStreak", { days: I.fmtInt(ov.longest_streak.days) }));
    }

    const whisperChildren = [];
    whispers.forEach((w, idx) => {
      if (idx > 0) whisperChildren.push(h("span", { class: "whisper-sep", "aria-hidden": "true", text: "✦" }));
      whisperChildren.push(h("span", { text: w }));
    });

    const ticketIdx = state.acts.length - 1;

    return h("section", { class: "act act-cover", "data-act": "cover" }, [
      h("div", { class: "cover-year-watermark tabular", "aria-hidden": "true", text: yearWatermark }),
      h("div", { class: "cover-masthead" }, [
        h("p", { class: "cover-kicker", text: kicker }),
        h("p", { class: "cover-dates tabular", text: dateSpan }),
      ]),
      h("div", { class: "cover-hero-wrap" }, [
        Art.collieSittingWelcomeSvg(I.t(lang, "brandName")),
        h("div", { class: "cover-stamp-wrap" }, [
          Art.postmarkStampSvg(yearWatermark, I.t(lang, "coverStampSub"), "vermilion"),
        ]),
      ]),
      h("h1", { class: "cover-greeting" }, greetingNodes),
      whisperChildren.length ? h("p", { class: "cover-whisper tabular" }, whisperChildren) : null,
      h("div", { class: "cover-actions" }, [
        h("button", {
          type: "button",
          class: "paw-cta-btn",
          id: "btn-start-yearbook",
          onClick: () => goToAct(1),
        }, [Art.pawSvg(17), I.t(lang, "startReading"), " →"]),
        h("button", {
          type: "button",
          class: "text-link-btn",
          onClick: () => goToAct(ticketIdx),
        }, [Art.iconSvg("ticket", 15), I.t(lang, "jumpToCard")]),
      ]),
    ]);
  }

  /* ---------- Act 2 · 牧场天际线（Skyline & Rhythm） ---------- */

  function buildAct2Skyline(report, numStr) {
    const lang = state.lang;
    const ov = report.overview || {};
    const rhythm = report.rhythm || {};
    const comment = I.buildSkylineCommentary(report, lang);
    const streak = ov.longest_streak || { days: 0 };

    const ledgerItems = [
      h("div", { class: "ledger-item" }, [
        h("p", { class: "ledger-label", text: I.t(lang, "ledgerActive") }),
        h("p", { class: "ledger-val tabular", text: `${I.fmtInt(ov.active_days)} ${I.t(lang, "dayUnit")}` }),
        h("p", { class: "ledger-sub tabular", text: `/ ${I.fmtInt(ov.span_days)} ${I.t(lang, "dayUnit")}` }),
      ]),
      h("div", { class: "ledger-item" }, [
        h("p", { class: "ledger-label", text: I.t(lang, "ledgerStreak") }),
        h("p", { class: "ledger-val tabular", text: `${I.fmtInt(streak.days)} ${I.t(lang, "dayUnit")}` }),
        streak.start
          ? h("p", { class: "ledger-sub tabular", text: `${I.fmtShortMD(streak.start)} – ${I.fmtShortMD(streak.end)}` })
          : null,
      ]),
      h("div", { class: "ledger-item" }, [
        h("p", { class: "ledger-label", text: I.t(lang, "ledgerPeak") }),
        h("p", { class: "ledger-val tabular", text: I.fmtHour(rhythm.peak_hour) }),
        rhythm.peak_hour != null
          ? h("p", {
              class: "ledger-sub tabular",
              text: `${I.fmtInt((rhythm.hourly || [])[rhythm.peak_hour] || 0)}×`,
            })
          : null,
      ]),
    ];

    if (rhythm.latest_night && rhythm.latest_night.time) {
      ledgerItems.push(
        h("div", { class: "ledger-item" }, [
          h("p", { class: "ledger-label", text: I.t(lang, "ledgerLatest") }),
          h("p", { class: "ledger-val tabular", text: rhythm.latest_night.time }),
          h("p", { class: "ledger-sub tabular", text: I.fmtShortMD(rhythm.latest_night.date) }),
        ])
      );
    } else if (rhythm.earliest_morning && rhythm.earliest_morning.time) {
      ledgerItems.push(
        h("div", { class: "ledger-item" }, [
          h("p", { class: "ledger-label", text: I.t(lang, "ledgerEarliest") }),
          h("p", { class: "ledger-val tabular", text: rhythm.earliest_morning.time }),
          h("p", { class: "ledger-sub tabular", text: I.fmtShortMD(rhythm.earliest_morning.date) }),
        ])
      );
    }

    return h("section", { class: "act act-skyline", "data-act": "skyline" }, [
      h("div", { class: "act-eyebrow-row" }, [
        h("p", { class: "act-eyebrow", text: I.t(lang, "skylineEyebrow") }),
        h("span", { class: "act-folio tabular", text: numStr }),
      ]),
      h("h2", { class: "act-title", text: I.t(lang, "skylineTitle") }),
      h("div", { class: "skyline-commentary" }, [
        h("span", { class: "persona-pill-tag" }, [Art.pawSvg(12), comment.badge]),
        h("p", { class: "dog-quote", text: comment.quote }),
      ]),
      h("figure", { class: "skyline-figure" }, [
        Charts.buildSkylineSvg(rhythm, lang, I.t(lang, "skylineAria")),
      ]),
      h("div", { class: "editorial-ledger" }, ledgerItems),
      h("figure", { class: "matrix-block" }, [
        h("div", { class: "matrix-head" }, [
          h("h3", { class: "matrix-title", text: I.t(lang, "matrixTitle") }),
          h("div", { class: "matrix-legend", "aria-hidden": "true" }, [
            h("span", { text: I.t(lang, "matrixLegendLow") }),
            h("span", { class: "legend-dot-sm" }),
            h("span", { class: "legend-dot-md" }),
            h("span", { class: "legend-dot-lg" }),
            h("span", { class: "legend-paw-icon" }, [Art.pawSvg(13)]),
            h("span", { text: I.t(lang, "matrixLegendHigh") }),
          ]),
        ]),
        h("div", { class: "chart-scroll-wrap" }, [
          Charts.buildPawRhythmSvg(rhythm.heatmap, lang, I.t(lang, "matrixTitle")),
        ]),
        h("figcaption", { class: "matrix-caption", text: I.t(lang, "matrixCaption") }),
      ]),
    ]);
  }

  /* ---------- Act 3 · 赶羊名场面（Herding & Parallel Sheep） ---------- */

  function buildAct3Herding(report, numStr) {
    const lang = state.lang;
    const ov = report.overview || {};
    const workers = report.workers || { total: 0, max_concurrent: 0 };
    const busiest = ov.busiest_day;
    const longest = workers.longest;
    const tokens = report.tokens;
    const memory = report.memory;

    let headlineNodes;
    if (workers.total <= 0) {
      headlineNodes = [I.t(lang, "herdingZeroLine")];
    } else if ((workers.max_concurrent || 0) >= 2) {
      headlineNodes = [
        I.t(lang, "herdingLine1a"),
        h("span", { class: "num-accent tabular", text: I.fmtInt(workers.total) }),
        I.t(lang, "herdingLine1b"),
        h("span", { class: "num-accent-stamp tabular", text: I.fmtInt(workers.max_concurrent) }),
        I.t(lang, "herdingLine1c"),
      ];
    } else {
      headlineNodes = [
        I.t(lang, "herdingSoloLine1a"),
        h("span", { class: "num-accent tabular", text: I.fmtInt(workers.total) }),
        I.t(lang, "herdingSoloLine1b"),
      ];
    }

    const notes = [];
    if (busiest && busiest.date) {
      const bQuote = busiest.workers > 0
        ? I.t(lang, "noteBusiestQuote", { msgs: I.fmtInt(busiest.messages), workers: I.fmtInt(busiest.workers) })
        : I.t(lang, "noteBusiestQuoteChatOnly", { msgs: I.fmtInt(busiest.messages) });
      notes.push(
        h("article", { class: "torn-note torn-note-left" }, [
          h("div", { class: "note-kicker-row" }, [
            h("p", { class: "note-kicker", text: I.t(lang, "noteBusiestTag") }),
            h("span", { class: "note-stamp-chip tabular", text: I.fmtDate(busiest.date) }),
          ]),
          h("p", { class: "note-big-stat tabular", text: I.fmtShortMD(busiest.date) }),
          h("p", { class: "note-dog-quote", text: bQuote }),
        ])
      );
    }

    if (longest) {
      const lbl = displayLabel(longest, "label", "label_en");
      const meta = [lbl, longest.kind || "", longest.date ? I.fmtShortMD(longest.date) : ""].filter(Boolean).join(" · ");
      notes.push(
        h("article", { class: "torn-note torn-note-right" }, [
          h("div", { class: "note-kicker-row" }, [
            h("p", { class: "note-kicker", text: I.t(lang, "noteLongestTag") }),
            h("span", { class: "note-stamp-chip", text: I.t(lang, "noteLongestStamp") }),
          ]),
          h("p", { class: "note-big-stat tabular", text: I.fmtDuration(longest.duration_sec, lang) }),
          meta
            ? h("p", { class: "note-task-line" }, [
                report.privacy_mode ? Art.waxSealSvg(18) : Art.pawSvg(14),
                h("span", { text: meta }),
              ])
            : null,
          h("p", { class: "note-dog-quote", text: I.t(lang, "noteLongestQuote") }),
        ])
      );
    } else if (workers.total > 0) {
      notes.push(
        h("article", { class: "torn-note torn-note-right" }, [
          h("div", { class: "note-kicker-row" }, [
            h("p", { class: "note-kicker", text: I.t(lang, "noteLongestTag") }),
          ]),
          h("p", { class: "note-dog-quote", text: I.t(lang, "noteLongestEmpty") }),
        ])
      );
    }

    const footParts = [];
    if (tokens && tokens.total_tokens > 0) {
      footParts.push(I.t(lang, "herdingFootTokens", { tokens: I.fmtCompactTokens(tokens.total_tokens) }));
    }
    if (memory && memory.completed_tasks > 0) {
      footParts.push(I.t(lang, "herdingFootDone", { n: I.fmtInt(memory.completed_tasks) }));
    }
    if (ov.files_delivered > 0) {
      footParts.push(I.t(lang, "herdingFootFiles", { n: I.fmtInt(ov.files_delivered) }));
    }

    const footChildren = [];
    footParts.forEach((p, idx) => {
      if (idx > 0) footChildren.push(h("span", { class: "whisper-sep", "aria-hidden": "true", text: "·" }));
      footChildren.push(h("span", { text: p }));
    });

    return h("section", { class: "act act-herding", "data-act": "herding" }, [
      h("div", { class: "act-eyebrow-row" }, [
        h("p", { class: "act-eyebrow", text: I.t(lang, "herdingEyebrow") }),
        h("span", { class: "act-folio tabular", text: numStr }),
      ]),
      h("h2", { class: "herding-headline" }, headlineNodes),
      h("figure", { class: "meadow-figure" }, [
        Charts.buildHerdingMeadowSvg(workers.max_concurrent, workers.total, lang, I.t(lang, "herdingAria")),
      ]),
      notes.length ? h("div", { class: "torn-notes-grid" }, notes) : null,
      footChildren.length ? h("p", { class: "herding-footnote tabular" }, footChildren) : null,
    ]);
  }

  /* ---------- Act 4 · 牧场路牌与勋章架（Topics, Medal, Fun Facts & Peers） ---------- */

  function buildAct4Signposts(report, numStr) {
    const lang = state.lang;
    const topics = report.topics || { total: 0, top: [] };
    const workers = report.workers || { total: 0, engines: [], models: [] };
    const peers = report.peers;
    const topTopics = Array.isArray(topics.top) ? topics.top.slice(0, 6) : [];
    const engines = Array.isArray(workers.engines) ? workers.engines : [];
    const models = Array.isArray(workers.models) ? workers.models : [];

    // Left: Organic staggered Wooden Signpost Plaques
    const signpostList = topTopics.length
      ? h(
          "ol",
          { class: "signpost-cluster", role: "list" },
          topTopics.map((item, idx) => {
            const metaText = item.workers > 0
              ? I.t(lang, "signpostMeta", { msgs: I.fmtInt(item.messages), workers: I.fmtInt(item.workers) })
              : I.t(lang, "signpostMetaMsgsOnly", { msgs: I.fmtInt(item.messages) });
            const cls = `signpost-tag signpost-rank-${idx + 1}${report.privacy_mode ? " is-sealed" : ""}`;
            return h("li", { class: cls }, [
              h("div", { class: "signpost-top" }, [
                report.privacy_mode
                  ? Art.waxSealSvg(idx === 0 ? 24 : 19)
                  : h("span", { class: "signpost-rank-num tabular", text: `#${item.rank}` }),
                h("span", { class: "signpost-name", text: displayLabel(item, "name", "name_en") }),
              ]),
              h("span", { class: "signpost-meta tabular", text: metaText }),
            ]);
          })
        )
      : h("p", { class: "act-lead", text: I.t(lang, "signpostsEmpty") });

    // Right: Honorary Rosette Medal + Collie's Real-Data Fun Notes
    const yearShort = report.year === "all" ? "ALL" : String(report.year || "2026");
    let medalBlock;
    if (engines.length > 0) {
      const mvp = engines[0];
      const runners = engines.slice(1, 4).map((e) => `${e.name} ${e.share}%`).join(" · ");
      const topModel = models[0] ? models[0].name : "";
      medalBlock = h("div", { class: "medal-showcase" }, [
        Art.engineMedalSvg(mvp.name, `${mvp.share}%`, yearShort),
        h("div", null, [
          h("p", { class: "medal-eyebrow", text: I.t(lang, "medalPrimaryLabel") }),
          h("p", { class: "medal-engine-name", text: mvp.name }),
          runners ? h("p", { class: "medal-runners tabular", text: `${I.t(lang, "medalRunnerLabel")}${runners}` }) : null,
          topModel ? h("p", { class: "medal-runners", text: `${I.t(lang, "medalModelLabel")}${topModel}` }) : null,
        ]),
      ]);
    } else {
      medalBlock = h("div", { class: "medal-showcase" }, [
        Art.engineMedalSvg("Collie", "100%", yearShort),
        h("div", null, [
          h("p", { class: "medal-eyebrow", text: I.t(lang, "medalColTitle") }),
          h("p", { class: "medal-engine-name", text: I.t(lang, "medalDirectTitle") }),
          h("p", { class: "medal-runners", text: I.t(lang, "medalDirectDesc") }),
        ]),
      ]);
    }

    const funFacts = I.buildFunFacts(report, lang);
    const factsList = funFacts.length
      ? h(
          "ul",
          { class: "fun-facts-list", role: "list" },
          funFacts.map((txt) =>
            h("li", { class: "fun-fact-item" }, [
              h("span", { class: "fun-fact-paw", "aria-hidden": "true" }, [Art.pawSvg(14)]),
              h("span", { text: txt }),
            ])
          )
        )
      : null;

    // Optional Neighboring Pasture Nose-Boop Vignette (ONLY when real peers exist)
    const hasPeers = Boolean(peers && (peers.paired_count > 0 || peers.messages_total > 0));
    let peersNode = null;
    if (hasPeers) {
      const topPeer = peers.top_peers && peers.top_peers[0];
      peersNode = h("div", { class: "peers-vignette" }, [
        Art.twoColliesNoseBoopSvg(I.t(lang, "peersTitle")),
        h("div", null, [
          h("h3", { class: "peers-title", text: I.t(lang, "peersTitle") }),
          h("p", {
            class: "peers-quote tabular",
            text: I.t(lang, "peersQuote", {
              count: I.fmtInt(peers.paired_count),
              total: I.fmtInt(peers.messages_total),
              out: I.fmtInt(peers.messages_out || 0),
              in: I.fmtInt(peers.messages_in || 0),
            }),
          }),
          topPeer
            ? h("p", { class: "peers-top-line tabular" }, [
                report.privacy_mode ? Art.waxSealSvg(16) : Art.pawSvg(13),
                `${I.t(lang, "peersTopLabel")}${displayLabel(topPeer, "name", "name_en")} · ${I.fmtInt(topPeer.messages)} ${I.t(lang, "peersMsgsUnit")}`,
              ])
            : null,
        ]),
      ]);
    }

    return h("section", { class: "act act-signposts", "data-act": "signposts" }, [
      h("div", { class: "act-eyebrow-row" }, [
        h("p", { class: "act-eyebrow", text: I.t(lang, "signpostsEyebrow") }),
        h("span", { class: "act-folio tabular", text: numStr }),
      ]),
      h("h2", { class: "act-title", text: I.t(lang, "signpostsTitle") }),
      h("div", { class: "spread-two-col" }, [
        h("div", null, [
          h("div", { class: "spread-subhead" }, [
            h("h3", { text: I.t(lang, "signpostsColTitle") }),
            topics.total > 0
              ? h("span", { class: "tabular", text: I.t(lang, "signpostsTotalHint", { n: I.fmtInt(topics.total) }) })
              : null,
          ]),
          signpostList,
        ]),
        h("div", null, [
          h("div", { class: "spread-subhead" }, [
            h("h3", { text: I.t(lang, "medalColTitle") }),
          ]),
          medalBlock,
          factsList,
        ]),
      ]),
      peersNode,
    ]);
  }

  /* ---------- Act 5 · 牧羊人执照（Official Shepherd License） ---------- */

  function buildAct5License(report, numStr) {
    const lang = state.lang;
    const persona = report.persona || {};
    const yearStr = report.year === "all" ? "ALL" : String(report.year || "2026");
    const observations = I.buildLicenseObservations(report, lang);

    const rankTitle = (lang === "en" ? persona.title_en : persona.title_zh) || "Collie Shepherd";
    const rankReason = (lang === "en" ? persona.reason_en : persona.reason_zh) || "";

    return h("section", { class: "act act-license", "data-act": "license" }, [
      h("div", { class: "act-eyebrow-row" }, [
        h("p", { class: "act-eyebrow", text: I.t(lang, "licenseEyebrow") }),
        h("span", { class: "act-folio tabular", text: numStr }),
      ]),
      h("h2", { class: "act-title", text: I.t(lang, "licenseTitle") }),
      h("article", { class: "license-certificate" }, [
        h("div", { class: "license-inner-frame" }, [
          h("div", { class: "license-head" }, [
            h("p", { class: "license-head-left", text: I.t(lang, "licenseHeaderLeft") }),
            h("p", { class: "license-head-right tabular", text: I.t(lang, "licenseHeaderRight", { year: yearStr }) }),
          ]),
          h("div", { class: "license-grid" }, [
            h("div", { class: "license-photo-col" }, [
              Art.collieLicensePortraitSvg(rankTitle),
              h("div", { class: "license-seal-overlay" }, [
                Art.postmarkStampSvg(yearStr, "LICENSED", "vermilion"),
              ]),
            ]),
            h("div", { class: "license-body-col" }, [
              h("p", { class: "license-rank-label", text: I.t(lang, "licenseRankLabel") }),
              h("h3", { class: "license-rank-title", text: rankTitle }),
              rankReason ? h("p", { class: "license-rank-sub", text: rankReason }) : null,
              h("p", { class: "license-obs-heading", text: I.t(lang, "licenseObsTitle") }),
              h(
                "ul",
                { class: "license-obs-list", role: "list" },
                observations.map((o) =>
                  h("li", { class: "license-obs-item" }, [
                    h("span", { class: "obs-tag", text: o.tag }),
                    h("span", { text: o.text }),
                  ])
                )
              ),
            ]),
          ]),
          h("div", { class: "license-footer" }, [
            h("span", { class: "license-issuer" }, [Art.pawSvg(14), I.t(lang, "licenseIssuer")]),
            h("span", { text: I.t(lang, "licenseVerified") }),
          ]),
        ]),
      ]),
    ]);
  }

  /* ---------- Act 6 · 牧场年度纪念票根（Canvas 2x Ticket Stub Studio） ---------- */

  function buildAct6Ticket(report, numStr) {
    const lang = state.lang;
    const canvas = h("canvas", {
      id: "share-card-canvas",
      class: "share-canvas",
      role: "img",
      "aria-label": I.t(lang, "canvasAria"),
    });
    activeCanvas = canvas;

    const feedback = h("p", { class: "export-feedback", id: "export-feedback" });

    const themeBtn = (val, key) =>
      h("button", {
        type: "button",
        class: `seg-btn${state.cardTheme === val ? " is-active" : ""}`,
        "aria-pressed": String(state.cardTheme === val),
        text: I.t(lang, key),
        onClick: () => {
          state.cardTheme = val;
          renderAll();
        },
      });

    const handleExport = async () => {
      const ySlug = report.year === "all" ? "all-time" : String(report.year);
      const privSlug = report.privacy_mode ? "-private" : "";
      const themeSlug = resolveCardTheme() === "dark" ? "-dark" : "-light";
      const filename = `collie-pasture-ticket-${ySlug}${themeSlug}${privSlug}.png`;
      try {
        await Card.exportCanvasPng(canvas, filename);
        feedback.textContent = I.t(lang, "exportSuccess");
        announce(I.t(lang, "exportSuccess"));
      } catch (_) {
        feedback.textContent = I.t(lang, "exportFail");
      }
    };

    const section = h("section", { class: "act act-ticket", "data-act": "ticket" }, [
      h("div", { class: "act-eyebrow-row" }, [
        h("p", { class: "act-eyebrow", text: I.t(lang, "ticketEyebrow") }),
        h("span", { class: "act-folio tabular", text: numStr }),
      ]),
      h("h2", { class: "act-title", text: I.t(lang, "ticketTitle") }),
      h("p", { class: "act-lead", text: I.t(lang, "ticketLead") }),
      h("div", { class: "ticket-studio" }, [
        h("div", { class: "ticket-preview-stage" }, [canvas]),
        h("div", { class: "ticket-controls" }, [
          h("div", { class: "ticket-control-group" }, [
            h("p", { class: "control-label", text: I.t(lang, "cardThemeLabel") }),
            h("div", { class: "seg-group" }, [
              themeBtn("follow", "cardThemeFollow"),
              themeBtn("light", "cardThemeLight"),
              themeBtn("dark", "cardThemeDark"),
            ]),
          ]),
          h("div", { class: "ticket-control-group" }, [
            h("p", { class: "control-label", text: I.t(lang, "cardPrivacyLabel") }),
            h("div", { class: "privacy-control-row" }, [
              h("p", {
                class: "privacy-status-text",
                text: state.privacy ? I.t(lang, "cardPrivacySafe") : I.t(lang, "cardPrivacyFull"),
              }),
              !state.privacyLocked
                ? h("button", {
                    type: "button",
                    class: "seal-toggle-btn",
                    id: "btn-card-privacy-toggle",
                    onClick: () => togglePrivacy(),
                  }, [
                    Art.waxSealSvg(17),
                    state.privacy
                      ? I.t(lang, "cardPrivacyToggleToOff")
                      : I.t(lang, "cardPrivacyToggleToOn"),
                  ])
                : null,
            ]),
          ]),
          h("button", {
            type: "button",
            class: "paw-cta-btn export-btn",
            id: "btn-export-png",
            onClick: handleExport,
          }, [
            Art.iconSvg("download", 18),
            I.t(lang, "exportPngBtn"),
          ]),
          feedback,
        ]),
      ]),
    ]);

    Card.renderCard(canvas, report, { lang, theme: resolveCardTheme() });
    return section;
  }

  /* ---------- Rendering & Six-Act Navigation ---------- */

  function computeActPlan(report) {
    if (!report || !report.has_data) return [];
    return [
      { id: "cover", titleKey: "act1", build: buildAct1Cover },
      { id: "skyline", titleKey: "act2", build: buildAct2Skyline },
      { id: "herding", titleKey: "act3", build: buildAct3Herding },
      { id: "signposts", titleKey: "act4", build: buildAct4Signposts },
      { id: "license", titleKey: "act5", build: buildAct5License },
      { id: "ticket", titleKey: "act6", build: buildAct6Ticket },
    ];
  }

  function renderAll() {
    syncChrome();
    const report = state.report;
    if (!report) return;

    els.loadingState.hidden = true;
    els.chaptersHost.hidden = false;
    els.chaptersHost.innerHTML = "";
    activeCanvas = null;

    if (!report.has_data) {
      state.acts = [];
      els.storyProgress.innerHTML = "";
      els.storyNav.hidden = true;
      els.chaptersHost.appendChild(buildEmptyAct(report));
      return;
    }

    state.acts = computeActPlan(report);
    if (state.actIdx >= state.acts.length) state.actIdx = state.acts.length - 1;
    if (state.actIdx < 0) state.actIdx = 0;

    const total = state.acts.length;
    state.acts.forEach((spec, idx) => {
      const numStr = `${String(idx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
      const node = spec.build(report, numStr);
      if (idx === state.actIdx) node.classList.add("is-active");
      els.chaptersHost.appendChild(node);
    });

    // Build Pawprint Trail Progress Rail
    els.storyProgress.innerHTML = "";
    state.acts.forEach((spec, idx) => {
      const label = I.t(state.lang, spec.titleKey);
      const cls = `paw-step${idx === state.actIdx ? " is-current" : (idx < state.actIdx ? " is-passed" : "")}`;
      const btn = h("button", {
        type: "button",
        class: cls,
        "aria-current": idx === state.actIdx ? "step" : null,
        "aria-label": `${idx + 1}. ${label}`,
        onClick: () => goToAct(idx),
      }, [
        h("span", { class: "paw-step-dot", "aria-hidden": "true" }, [Art.pawSvg(13)]),
        h("span", { class: "paw-step-label", text: label }),
      ]);
      els.storyProgress.appendChild(btn);
    });

    updateStoryNav();
  }

  function updateStoryNav() {
    const total = state.acts.length;
    if (total === 0 || state.mode === "scroll") {
      els.storyNav.hidden = true;
      return;
    }
    els.storyNav.hidden = false;
    els.btnPrev.disabled = state.actIdx <= 0;
    els.btnNext.disabled = state.actIdx >= total - 1;
    els.stepIndicator.textContent = `${String(state.actIdx + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  }

  function goToAct(nextIdx) {
    const total = state.acts.length;
    if (!total) return;
    const clamped = Math.max(0, Math.min(total - 1, nextIdx));
    if (clamped === state.actIdx) return;
    state.actIdx = clamped;

    const nodes = els.chaptersHost.querySelectorAll(".act");
    nodes.forEach((node, idx) => {
      node.classList.toggle("is-active", idx === clamped);
    });

    const segs = els.storyProgress.querySelectorAll(".paw-step");
    segs.forEach((seg, idx) => {
      seg.classList.toggle("is-current", idx === clamped);
      seg.classList.toggle("is-passed", idx < clamped);
      if (idx === clamped) seg.setAttribute("aria-current", "step");
      else seg.removeAttribute("aria-current");
    });

    updateStoryNav();
    if (state.mode === "story") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    const spec = state.acts[clamped];
    if (spec) {
      announce(
        I.t(state.lang, "announcedChapter", {
          cur: clamped + 1,
          total,
          title: I.t(state.lang, spec.titleKey),
        })
      );
      if (spec.id === "ticket") redrawCardIfPresent();
    }
  }

  async function refreshData() {
    try {
      const data = await loadReport(state.year, state.privacy);
      state.report = data;
      if (data && data.year) state.year = String(data.year);
      renderAll();
    } catch (_) {
      els.loadingState.hidden = false;
      els.chaptersHost.hidden = true;
      els.loadingText.textContent = I.t(state.lang, "errorLoad");
    }
  }

  async function switchYear(nextYear) {
    state.year = String(nextYear);
    state.actIdx = 0;
    await refreshData();
  }

  async function togglePrivacy() {
    if (state.privacyLocked) return;
    state.privacy = !state.privacy;
    await refreshData();
    announce(I.t(state.lang, state.privacy ? "announcedPrivacyOn" : "announcedPrivacyOff"));
  }

  function setMode(nextMode) {
    if (nextMode !== "story" && nextMode !== "scroll") return;
    state.mode = nextMode;
    syncChrome();
    updateStoryNav();
    redrawCardIfPresent();
  }

  /* ---------- Event Wiring ---------- */

  function initIcons() {
    els.brandMark.appendChild(Art.collieCrestSvg(24));
    els.loadingMark.appendChild(Art.collieCrestSvg(42));
    els.iconPrivacy.appendChild(Art.waxSealSvg(16));
    els.ribbonWax.appendChild(Art.waxSealSvg(17));
    els.iconMoon.appendChild(Art.iconSvg("moon", 15));
    els.iconSun.appendChild(Art.iconSvg("sun", 15));
  }

  function wireEvents() {
    els.btnModeStory.addEventListener("click", () => setMode("story"));
    els.btnModeScroll.addEventListener("click", () => setMode("scroll"));
    els.btnPrivacy.addEventListener("click", () => togglePrivacy());
    els.btnLang.addEventListener("click", () => {
      state.lang = state.lang === "zh" ? "en" : "zh";
      renderAll();
    });
    els.btnTheme.addEventListener("click", () => toggleTheme());
    els.yearSelect.addEventListener("change", () => switchYear(els.yearSelect.value));
    els.btnPrev.addEventListener("click", () => goToAct(state.actIdx - 1));
    els.btnNext.addEventListener("click", () => goToAct(state.actIdx + 1));

    // Keyboard ← / → / Home / End navigation in Story mode
    window.addEventListener("keydown", (ev) => {
      if (state.mode !== "story" || !state.acts.length) return;
      const tag = (ev.target && ev.target.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === "ArrowRight") {
        ev.preventDefault();
        goToAct(state.actIdx + 1);
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        goToAct(state.actIdx - 1);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        goToAct(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        goToAct(state.acts.length - 1);
      }
    });

    // Edge-aware wheel stepping in Story mode (only triggers at scroll top/bottom edge)
    window.addEventListener("wheel", (ev) => {
      if (state.mode !== "story" || !state.acts.length) return;
      if (Math.abs(ev.deltaY) < 42 || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
      const now = Date.now();
      if (now - lastWheelStepAt < 700) return;
      const docEl = document.documentElement;
      const atTop = window.scrollY <= 2;
      const atBottom = window.scrollY + window.innerHeight >= docEl.scrollHeight - 4;
      if (ev.deltaY > 0 && atBottom && state.actIdx < state.acts.length - 1) {
        lastWheelStepAt = now;
        goToAct(state.actIdx + 1);
      } else if (ev.deltaY < 0 && atTop && state.actIdx > 0) {
        lastWheelStepAt = now;
        goToAct(state.actIdx - 1);
      }
    }, { passive: true });

    // Horizontal touch swipe in Story mode (vertical scroll preserved via touch-action: pan-y)
    let touchStartX = null;
    let touchStartY = null;
    els.stage.addEventListener("touchstart", (ev) => {
      if (state.mode !== "story" || ev.touches.length !== 1) return;
      touchStartX = ev.touches[0].clientX;
      touchStartY = ev.touches[0].clientY;
    }, { passive: true });
    els.stage.addEventListener("touchend", (ev) => {
      if (state.mode !== "story" || touchStartX == null || !ev.changedTouches.length) return;
      const dx = ev.changedTouches[0].clientX - touchStartX;
      const dy = ev.changedTouches[0].clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) goToAct(state.actIdx + 1);
        else goToAct(state.actIdx - 1);
      }
    }, { passive: true });
  }

  /* ---------- Bootstrap ---------- */

  async function boot() {
    initIcons();
    wireEvents();
    await loadConfig();
    syncChrome();
    await refreshData();
  }

  boot();
})();
