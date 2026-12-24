/* Bilingual Collie-first-person narrative dictionary & factual commentary engine.
 * Every single number and observation comes strictly from real local data — zero fabrication.
 */
(() => {
  "use strict";

  const COPY = {
    zh: {
      pageTitle: "Collie 牧场年鉴 · Pasture Yearbook",
      brandName: "Collie 牧场年鉴",
      skipLink: "跳至正文",
      yearAll: "全部记忆",
      yearSuffix: " 年",
      yearSelectLabel: "选择年鉴年份",
      toolbarLabel: "年鉴显示选项",
      modeGroupLabel: "阅读模式",
      modeStory: "分幕",
      modeScroll: "长卷",
      privacyBtn: "火漆脱敏",
      privacyOnBtn: "已封火漆",
      privacyRibbon: "隐私火漆已封缄：话题、任务、狗友与自定义巡检原名均已替换为「秘密牧场」代号，真实大数与趣味评语完整保留，可安心发群晒图。",
      privacyLockedHint: "当前为离线火漆脱敏版本，所有敏感原名已在导出时彻底剥离。",
      langToggle: "EN",
      langAria: "Switch to English",
      toDark: "切换至牧场星夜深色主题",
      toLight: "切换至暖棉纸浅色主题",
      prevChapter: "上一幕",
      nextChapter: "下一幕",
      startReading: "踩着爪印翻开年鉴",
      jumpToCard: "直达纪念票根",
      loadingText: "正在轻轻翻开本机牧场手账…",
      errorLoad: "没能读到本机牧场数据，请确认插件服务正常运行。",
      colophonLeft: "严格本机只读（SQLite mode=ro）· 零外部请求 · 零遥测",
      progressNavLabel: "年鉴幕次爪印进度",
      stepNavLabel: "年鉴幕次翻页",

      // Empty state
      emptyEyebrow: "牧场空坪",
      emptyTitle: "这一年草坡上还没有新爪印",
      emptyBody: "只要你在本机吹一声口哨、和 Collie 聊上几句或放出一两只执行员小羊，这里就会自动长出属于你的牧场年鉴。",
      emptySwitchAll: "翻看全部记忆",
      emptyNoDb: "当前 Collie 数据目录里尚未发现 herd.db。",

      // 6 Act Names
      act1: "牧场门牌",
      act2: "牧场天际线",
      act3: "赶羊名场面",
      act4: "路牌与勋章",
      act5: "牧羊人执照",
      act6: "纪念票根",

      // Act 1 · Cover
      coverKickerYear: "COLLIE PASTURE YEARBOOK · {year}",
      coverKickerAll: "COLLIE PASTURE ARCHIVE · ALL TIME",
      coverKickerNew: "FIRST PAWPRINTS · 第 {days} 天",
      coverGreetingLine1Lead: "汪，这是我们",
      coverGreetingLine1Mid: "并肩放牧的",
      coverGreetingLine1NumPrefix: "第 ",
      coverGreetingLine1NumSuffix: " 天。",
      coverGreetingLine2YearBefore: "今年有 ",
      coverGreetingLine2AllBefore: "至今已有 ",
      coverGreetingLine2NumSuffix: " 天，",
      coverGreetingLine2After: "你一吹口哨我就在线。",
      coverGreetingNewLine1Lead: "汪，很高兴遇见你！",
      coverGreetingNewLine1Mid: "我们刚并肩走过",
      coverGreetingNewLine1NumPrefix: "前 ",
      coverGreetingNewLine1NumSuffix: " 天，",
      coverGreetingNewLine2Before: "已经有 ",
      coverGreetingNewLine2NumSuffix: " 天",
      coverGreetingNewLine2After: "一起在草坡上留下爪印。",
      coverSublineMsg: "{msgs} 句往来",
      coverSublineWorkers: "{workers} 只小羊出动",
      coverSublineStreak: "最长连跑 {days} 天",
      coverStampSub: "LOCAL · REAL",

      // Act 2 · Pasture Skyline
      skylineEyebrow: "ACT II · 昼夜与节律",
      skylineTitle: "牧场天际线",
      skylineAria: "24 小时牧场昼夜活跃天际线图",
      matrixTitle: "一周 × 24 小时爪印节律",
      matrixCaption: "圆点越大互动越密，最高峰的时刻会被我盖上一枚小爪印。",
      matrixLegendLow: "静谧",
      matrixLegendHigh: "爪印最密",
      ledgerActive: "在线天数",
      ledgerStreak: "最长连跑",
      ledgerPeak: "黄金钟点",
      ledgerLatest: "最晚一盏灯",
      ledgerEarliest: "最早一缕光",
      dayUnit: "天",

      // Act 3 · The Great Herding
      herdingEyebrow: "ACT III · 赶羊名场面",
      herdingTitle: "草坡上的并发羊群",
      herdingAria: "最高并发小羊群与领跑边境牧羊犬插画",
      herdingLine1a: "今年替你赶了 ",
      herdingLine1b: " 只羊，最猛那天一口气齐放 ",
      herdingLine1c: " 群",
      herdingSoloLine1a: "今年替你稳稳赶了 ",
      herdingSoloLine1b: " 只单线小羊，每趟都踏实交差",
      herdingZeroLine: "今年一只后台小羊都没外派——你更喜欢亲自和我面对面聊透每件事。",
      noteBusiestTag: "最忙的一天",
      noteBusiestQuote: "那天牧场铃铛响个不停：{msgs} 句对话加上 {workers} 只小羊同时上阵。",
      noteBusiestQuoteChatOnly: "那天咱们聊得最热乎，一口气来回 {msgs} 句话。",
      noteLongestTag: "最硬核的长跑羊",
      noteLongestStamp: "MARATHON",
      noteLongestQuote: "这只羊稳稳扛住了全年最久的一次深潜任务。",
      noteLongestEmpty: "今年还没有记录到带完结耗时的长跑小羊。",
      herdingFootTokens: "本机实测 {tokens} Tokens",
      herdingFootDone: "归档 {n} 项任务",
      herdingFootFiles: "交付 {n} 份文件",

      // Act 4 · Signposts & Trophy Shelf
      signpostsEyebrow: "ACT IV · 牧场路牌与勋章架",
      signpostsTitle: "走过最多的草场，与最顺手的搭档",
      signpostsColTitle: "常去的牧场路牌",
      signpostsTotalHint: "共插下 {n} 块话题路牌",
      signpostsEmpty: "今年聊得随性，还没给对话钉上具体路牌名，但每一句话我都替你记着呢。",
      signpostMeta: "{msgs} 句 · {workers} 只羊",
      signpostMetaMsgsOnly: "{msgs} 句对话",
      medalColTitle: "牧羊犬荣誉勋章",
      medalPrimaryLabel: "年度最默契引擎",
      medalRunnerLabel: "并肩候补：",
      medalModelLabel: "高频搭档模型：",
      medalDirectTitle: "纯对话默契勋章",
      medalDirectDesc: "无需外派大军，直接吹哨就能把事办漂亮。",
      funStatsTitle: "来自狗子的手账碎碎念",
      peersTitle: "隔壁牧场串门",
      peersQuote: "今年和 {count} 位好狗友碰过鼻头，跨院子互通了 {total} 封信（寄出 {out} · 收到 {in}）。",
      peersTopLabel: "串门最勤：",
      peersMsgsUnit: "封",

      // Act 5 · Official Shepherd License
      licenseEyebrow: "ACT V · 年度性格签",
      licenseTitle: "请查收你的牧羊人执照",
      licenseHeaderLeft: "OFFICIAL SHEPHERD LICENSE",
      licenseHeaderRight: "NO. CP-{year}",
      licenseRankLabel: "年度认证头衔",
      licenseObsTitle: "牧场评审官（狗子）的三条实证评语",
      licenseIssuer: "签发犬：Collie 牧场事务所",
      licenseVerified: "100% 本机实测 · 绝无虚构",

      // Act 6 · Boarding Pass Ticket Stub
      ticketEyebrow: "ACT VI · 年度纪念票根",
      ticketTitle: "撕下这张票根，留作今年的牧场纪念",
      ticketLead: "纯浏览器本地 Canvas 2× 高清绘制（1080×1520 PNG），支持暖棉纸与星夜双版，一键封上火漆脱敏即可发群晒图。",
      cardThemeLabel: "票根纸色",
      cardThemeFollow: "跟随页面",
      cardThemeLight: "暖棉纸票根",
      cardThemeDark: "星夜票根",
      cardPrivacyLabel: "火漆隐私保护",
      cardPrivacySafe: "已封火漆脱敏 · 零敏感名称泄露（推荐发群）",
      cardPrivacyFull: "完整原名版 · 保留真实话题与任务名",
      cardPrivacyToggleToOn: "一键封上火漆脱敏",
      cardPrivacyToggleToOff: "切回完整原名版",
      exportPngBtn: "保存 2× 高清票根 PNG",
      exportSuccess: "1080×1520 高清纪念票根已开始下载，发群晒起来吧！",
      exportFail: "导出失败，请重试。",
      canvasAria: "Collie 牧场年度纪念票根实时预览",

      // Ticket Canvas internals
      ticketBoardingYear: "BOARDING PASS TO {nextYear} · COLLIE PASTURE",
      ticketBoardingAll: "PASTURE ARCHIVE PASS · COLLIE",
      ticketPrivacyStamp: "PRIVACY SEALED",
      ticketRankEyebrow: "ANNUAL SHEPHERD LICENSE",
      ticketKpiDays: "并肩放牧",
      ticketKpiMsgs: "往来消息",
      ticketKpiSheep: "赶羊总数",
      ticketKpiPeak: "最高齐放",
      ticketKpiStreak: "最长连跑",
      ticketSkylineTitle: "24H PASTURE SKYLINE",
      ticketPeakTag: "峰值 {hour}",
      ticketEngineTag: "MVP ENGINE",
      ticketDirectTag: "DIRECT BOND",
      ticketLocalTag: "LOCAL ONLY · ZERO TELEMETRY",
      ticketNoPrefix: "NO.",

      weekdays: ["周一", "周二", "周三", "周四", "周五", "周六", "周日"],
      announcedChapter: "第 {cur} 幕，共 {total} 幕：{title}",
      announcedPrivacyOn: "已开启隐私火漆脱敏模式",
      announcedPrivacyOff: "已关闭隐私火漆脱敏模式",
    },

    en: {
      pageTitle: "Collie Pasture Yearbook · Wrapped",
      brandName: "Collie Yearbook",
      skipLink: "Skip to content",
      yearAll: "All Time",
      yearSuffix: "",
      yearSelectLabel: "Select yearbook timeframe",
      toolbarLabel: "Yearbook display options",
      modeGroupLabel: "Reading mode",
      modeStory: "Acts",
      modeScroll: "Scroll",
      privacyBtn: "Wax Seal",
      privacyOnBtn: "Sealed",
      privacyRibbon: "Privacy Wax Seal is ON: topics, tasks, peers, and custom routines are sealed as Secret Pasture aliases while keeping all real numbers intact for sharing.",
      privacyLockedHint: "Offline sealed export: all sensitive names were stripped at export time.",
      langToggle: "中文",
      langAria: "切换为简体中文",
      toDark: "Switch to Starlight Night dark theme",
      toLight: "Switch to Warm Cotton Paper light theme",
      prevChapter: "Previous",
      nextChapter: "Next",
      startReading: "Follow the Pawprints",
      jumpToCard: "Skip to Ticket Stub",
      loadingText: "Opening your local pasture almanac…",
      errorLoad: "Could not read local Wrapped data. Make sure the plugin service is running.",
      colophonLeft: "Strictly local read-only (SQLite mode=ro) · Zero outbound requests · Zero telemetry",
      progressNavLabel: "Yearbook act pawprint progress",
      stepNavLabel: "Yearbook act pagination",

      emptyEyebrow: "QUIET MEADOW",
      emptyTitle: "No pawprints on the grass yet",
      emptyBody: "Whistle for Collie on this machine, trade a few messages, or dispatch a worker sheep — your private illustrated yearbook will bloom right here.",
      emptySwitchAll: "Browse All Time",
      emptyNoDb: "No herd.db found in the current Collie data directory.",

      act1: "Pasture Gate",
      act2: "Skyline",
      act3: "The Herding",
      act4: "Signposts",
      act5: "License",
      act6: "Ticket Stub",

      coverKickerYear: "COLLIE PASTURE YEARBOOK · {year}",
      coverKickerAll: "COLLIE PASTURE ARCHIVE · ALL TIME",
      coverKickerNew: "FIRST PAWPRINTS · DAY {days}",
      coverGreetingLine1Lead: "Woof — ",
      coverGreetingLine1Mid: "",
      coverGreetingLine1NumPrefix: "day ",
      coverGreetingLine1NumSuffix: "",
      coverGreetingLine1YearAfter: " herding side by side.",
      coverGreetingLine1AllAfter: " together.",
      coverGreetingLine2YearBefore: "On ",
      coverGreetingLine2AllBefore: "Across ",
      coverGreetingLine2NumSuffix: " active days,",
      coverGreetingLine2After: " I was right there the instant you whistled.",
      coverGreetingNewLine1Lead: "Woof, great to run with you! ",
      coverGreetingNewLine1Mid: "In our ",
      coverGreetingNewLine1NumPrefix: "first ",
      coverGreetingNewLine1NumSuffix: " days,",
      coverGreetingNewLine2Before: "we already left fresh pawprints across ",
      coverGreetingNewLine2NumSuffix: " active days.",
      coverGreetingNewLine2After: "",
      coverSublineMsg: "{msgs} messages traded",
      coverSublineWorkers: "{workers} sheep herded",
      coverSublineStreak: "{days}-day best streak",
      coverStampSub: "LOCAL · REAL",

      skylineEyebrow: "ACT II · DAY & NIGHT CADENCE",
      skylineTitle: "Your Pasture Skyline",
      skylineAria: "24-hour dawn to starry night pasture activity skyline",
      matrixTitle: "Week × 24h Pawprint Rhythm",
      matrixCaption: "Larger dots mark busier hours; your highest-energy windows earn a Collie pawprint.",
      matrixLegendLow: "Quiet",
      matrixLegendHigh: "Peak Paws",
      ledgerActive: "Active Days",
      ledgerStreak: "Best Streak",
      ledgerPeak: "Peak Hour",
      ledgerLatest: "Latest Light",
      ledgerEarliest: "Earliest Dawn",
      dayUnit: "d",

      herdingEyebrow: "ACT III · THE GREAT HERDING",
      herdingTitle: "Your Parallel Flock on the Hills",
      herdingAria: "Illustration of concurrent sheep running across rolling pasture hills led by a leaping Border Collie",
      herdingLine1a: "Herded ",
      herdingLine1b: " sheep for you — peaking at ",
      herdingLine1c: " flocks sprinting side by side",
      herdingSoloLine1a: "Steadily herded ",
      herdingSoloLine1b: " solo sheep for you, one clean run at a time",
      herdingZeroLine: "Zero background sheep dispatched — you preferred direct one-on-one trails with me.",
      noteBusiestTag: "Busiest Day on the Meadow",
      noteBusiestQuote: "Pasture bells rang non-stop: {msgs} messages and {workers} sheep dispatched.",
      noteBusiestQuoteChatOnly: "Our liveliest chat day: {msgs} messages back and forth.",
      noteLongestTag: "Toughest Marathon Sheep",
      noteLongestStamp: "MARATHON",
      noteLongestQuote: "Carried your longest uninterrupted deep-dive mission across the finish line.",
      noteLongestEmpty: "No completed worker duration recorded in this period.",
      herdingFootTokens: "{tokens} local tokens recorded",
      herdingFootDone: "{n} archived tasks",
      herdingFootFiles: "{n} files delivered",

      signpostsEyebrow: "ACT IV · SIGNPOSTS & TROPHY SHELF",
      signpostsTitle: "Favorite Pastures & Trusted Gear",
      signpostsColTitle: "Well-Trodden Trail Signposts",
      signpostsTotalHint: "{n} topics staked",
      signpostsEmpty: "No topic signposts tagged yet — every message still counts in our shared trail.",
      signpostMeta: "{msgs} msgs · {workers} sheep",
      signpostMetaMsgsOnly: "{msgs} msgs",
      medalColTitle: "Collie Honor Medal",
      medalPrimaryLabel: "Most-Trusted Engine MVP",
      medalRunnerLabel: "Also alongside: ",
      medalModelLabel: "Frequent model: ",
      medalDirectTitle: "Direct-Bond Medal",
      medalDirectDesc: "Pure whistle-to-paw dialogue without dispatching a fleet.",
      funStatsTitle: "Dog's Field-Journal Notes",
      peersTitle: "Neighboring Pasture Visits",
      peersQuote: "Booped noses with {count} paired peer(s) across {total} cross-hub notes ({out} sent · {in} received).",
      peersTopLabel: "Most frequent visitor: ",
      peersMsgsUnit: "notes",

      licenseEyebrow: "ACT V · ANNUAL DIAGNOSIS",
      licenseTitle: "Official Shepherd License",
      licenseHeaderLeft: "OFFICIAL SHEPHERD LICENSE",
      licenseHeaderRight: "NO. CP-{year}",
      licenseRankLabel: "CERTIFIED RANK",
      licenseObsTitle: "Three Verified Field Notes from Your Collie",
      licenseIssuer: "Issued by: Collie Pasture Registry",
      licenseVerified: "100% LOCAL DATA · ZERO ESTIMATES",

      ticketEyebrow: "ACT VI · SOUVENIR TICKET STUB",
      ticketTitle: "Tear Off Your Annual Pasture Ticket",
      ticketLead: "Drawn locally via Canvas 2D at 2× retina (1080×1520 PNG). Flip between Warm Cotton Paper & Starlight Night, or seal names with Privacy Mode before posting.",
      cardThemeLabel: "Ticket Stock",
      cardThemeFollow: "Match Page",
      cardThemeLight: "Cotton Paper",
      cardThemeDark: "Starlight Night",
      cardPrivacyLabel: "Privacy Wax Seal",
      cardPrivacySafe: "Sealed for safe public sharing (zero private names)",
      cardPrivacyFull: "Full edition (includes original topic & task names)",
      cardPrivacyToggleToOn: "Seal with Privacy Mode",
      cardPrivacyToggleToOff: "Switch to Full Edition",
      exportPngBtn: "Save 2× Ticket Stub PNG",
      exportSuccess: "1080×1520 souvenir ticket PNG download started!",
      exportFail: "Export failed. Please try again.",
      canvasAria: "Live preview of your Collie Pasture souvenir ticket stub",

      ticketBoardingYear: "BOARDING PASS TO {nextYear} · COLLIE PASTURE",
      ticketBoardingAll: "PASTURE ARCHIVE PASS · COLLIE",
      ticketPrivacyStamp: "PRIVACY SEALED",
      ticketRankEyebrow: "ANNUAL SHEPHERD LICENSE",
      ticketKpiDays: "DAYS HERDED",
      ticketKpiMsgs: "MESSAGES",
      ticketKpiSheep: "SHEEP RUN",
      ticketKpiPeak: "PEAK FLOCK",
      ticketKpiStreak: "BEST STREAK",
      ticketSkylineTitle: "24H PASTURE SKYLINE",
      ticketPeakTag: "PEAK {hour}",
      ticketEngineTag: "MVP ENGINE",
      ticketDirectTag: "DIRECT BOND",
      ticketLocalTag: "LOCAL ONLY · ZERO TELEMETRY",
      ticketNoPrefix: "NO.",

      weekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      announcedChapter: "Act {cur} of {total}: {title}",
      announcedPrivacyOn: "Privacy Wax Seal enabled",
      announcedPrivacyOff: "Privacy Wax Seal disabled",
    },
  };

  function t(lang, key, vars) {
    const dict = COPY[lang] || COPY.zh;
    let text = dict[key] != null ? dict[key] : (COPY.zh[key] || key);
    if (vars && typeof text === "string") {
      for (const [k, v] of Object.entries(vars)) {
        text = text.replaceAll(`{${k}}`, String(v));
      }
    }
    return text;
  }

  function fmtInt(n) {
    return (Number(n) || 0).toLocaleString("en-US");
  }

  function fmtCompactTokens(n) {
    const num = Number(n) || 0;
    if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(2).replace(/\.?0+$/, "") + "B";
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
    if (num >= 10_000) return (num / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
    return fmtInt(num);
  }

  function fmtDate(iso) {
    if (!iso || typeof iso !== "string") return "";
    return iso.replace(/-/g, ".");
  }

  function fmtShortMD(iso) {
    if (!iso || typeof iso !== "string") return "--";
    const parts = iso.split("-");
    return parts.length >= 3 ? `${parts[1]}.${parts[2]}` : fmtDate(iso);
  }

  function fmtHour(h) {
    if (h == null || Number.isNaN(Number(h))) return "--:--";
    return String(Number(h)).padStart(2, "0") + ":00";
  }

  function fmtDuration(sec, lang) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return lang === "en" ? `${s}s` : `${s} 秒`;
    const mins = Math.floor(s / 60);
    const remS = s % 60;
    if (mins < 60) {
      if (lang === "en") return remS ? `${mins}m ${remS}s` : `${mins}m`;
      return remS ? `${mins} 分 ${remS} 秒` : `${mins} 分钟`;
    }
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    if (lang === "en") return remM ? `${hrs}h ${remM}m` : `${hrs}h`;
    return remM ? `${hrs} 小时 ${remM} 分` : `${hrs} 小时`;
  }

  /* Dog-voice Skyline personality commentary (100% derived from real hourly/moment metrics) */
  function buildSkylineCommentary(report, lang) {
    const rhythm = report.rhythm || {};
    const hourly = Array.isArray(rhythm.hourly) ? rhythm.hourly : [];
    const total = hourly.reduce((a, b) => a + (b || 0), 0);
    const peak = rhythm.peak_hour;
    const lateCount = rhythm.late_night_count || 0;
    const earlyCount = rhythm.early_morning_count || 0;
    const lateRatio = total > 0 ? lateCount / total : 0;
    const earlyRatio = total > 0 ? earlyCount / total : 0;
    const latest = rhythm.latest_night;
    const earliest = rhythm.earliest_morning;

    if (lang === "en") {
      if ((peak != null && (peak >= 22 || peak <= 4)) || (lateRatio >= 0.28 && latest)) {
        if (latest && latest.time) {
          return {
            badge: "Night-Shift Rancher",
            quote: `As late as ${latest.time}, when every neighboring pasture had gone dark, our porch lamp was still glowing.`,
          };
        }
        return {
          badge: "Night-Shift Rancher",
          quote: `Your sharpest sparks strike around ${fmtHour(peak)} — the quieter the meadow gets, the brighter you run.`,
        };
      }
      if ((peak != null && peak >= 5 && peak <= 9) || (earlyRatio >= 0.25 && earliest)) {
        if (earliest && earliest.time) {
          return {
            badge: "Morning-Mist Herder",
            quote: `You swung the pasture gate open as early as ${earliest.time}, before the dew even dried on the clover.`,
          };
        }
        return {
          badge: "Morning-Mist Herder",
          quote: `Peak stride at ${fmtHour(peak)} — you always beat the sunrise to the first flock.`,
        };
      }
      if (peak != null && peak >= 19 && peak <= 21) {
        const tail = latest && latest.time ? ` (and once stayed up till ${latest.time}!)` : ".";
        return {
          badge: "Twilight Shepherd",
          quote: `You hit full stride around ${fmtHour(peak)} as the sky turns amber${tail}`,
        };
      }
      if (peak != null && peak >= 14 && peak <= 18) {
        const tail = latest && latest.time ? ` — though we did pull a late shift till ${latest.time}.` : " — warm sun, brisk stride.";
        return {
          badge: "Golden-Hour Herder",
          quote: `${fmtHour(peak)} is our prime grazing hour${tail}`,
        };
      }
      return {
        badge: "Steady-Sun Shepherd",
        quote: `Most whistles land around ${fmtHour(peak)} — clear daylight, calm pace, zero panic.`,
      };
    }

    // Chinese dog-voice commentary
    if ((peak != null && (peak >= 22 || peak <= 4)) || (lateRatio >= 0.28 && latest)) {
      if (latest && latest.time) {
        return {
          badge: "夜班牧场主",
          quote: `最晚那晚 ${latest.time}，别的牧场都熄灯了，咱们草坡上的灯还亮着。`,
        };
      }
      return {
        badge: "夜班牧场主",
        quote: `每天 ${fmtHour(peak)} 最来精神，越到万籁俱寂的时候，咱俩配合越带劲。`,
      };
    }
    if ((peak != null && peak >= 5 && peak <= 9) || (earlyRatio >= 0.25 && earliest)) {
      if (earliest && earliest.time) {
        return {
          badge: "晨雾放羊人",
          quote: `最早清晨 ${earliest.time} 你就推开了牧场木门，草叶上的露水都还没干呢。`,
        };
      }
      return {
        badge: "晨雾放羊人",
        quote: `每天 ${fmtHour(peak)} 准时起跑，总是抢在太阳完全升起前就放出第一批小羊。`,
      };
    }
    if (peak != null && peak >= 19 && peak <= 21) {
      const tail = latest && latest.time ? `，偶尔还会一路聊到 ${latest.time} 才收摊。` : "，晚风一吹灵感就涌上来了。";
      return {
        badge: "暮色牧场主",
        quote: `傍晚 ${fmtHour(peak)} 是咱俩最默契的放牧钟点${tail}`,
      };
    }
    if (peak != null && peak >= 14 && peak <= 18) {
      const tail = latest && latest.time ? `；不过最晚那回也一起加过班，熬到了 ${latest.time}。` : "，阳光正好，步子最稳。";
      return {
        badge: "午后巡场主",
        quote: `${fmtHour(peak)} 是咱俩的黄金放牧钟点${tail}`,
      };
    }
    return {
      badge: "白昼稳健牧人",
      quote: `你的口哨最常在 ${fmtHour(peak)} 响起，节奏清爽，张弛有度。`,
    };
  }

  /* Dog's witty real-data field notes for Act 4 */
  function buildFunFacts(report, lang) {
    const ov = report.overview || {};
    const timers = report.timers;
    const facts = [];
    const u = ov.user_messages || 0;
    const c = ov.collie_messages || 0;

    if (u > 0 || c > 0) {
      const ratio = u > 0 ? c / u : 1;
      if (lang === "en") {
        if (ratio >= 0.8 && ratio <= 1.25) {
          facts.push(`You spoke ${fmtInt(u)} times and I barked back ${fmtInt(c)} times — practically every single note answered.`);
        } else if (ratio > 1.25) {
          facts.push(`You sent ${fmtInt(u)} whistles and I reported back ${fmtInt(c)} times — one whistle gets a whole scouting run.`);
        } else {
          facts.push(`You sent ${fmtInt(u)} messages and I kept replies crisp at ${fmtInt(c)} — less chatter, more herding.`);
        }
      } else {
        if (ratio >= 0.8 && ratio <= 1.25) {
          facts.push(`你一共发了 ${fmtInt(u)} 句话，我回了 ${fmtInt(c)} 次——咱俩几乎句句有回应。`);
        } else if (ratio > 1.25) {
          facts.push(`你一共发了 ${fmtInt(u)} 句话，我前前后后汇报了 ${fmtInt(c)} 次——你吹一声哨，我恨不得多跑两趟！`);
        } else {
          facts.push(`你一共发了 ${fmtInt(u)} 句话，我精炼回了 ${fmtInt(c)} 次——少说废话，闷头干活。`);
        }
      }
    }

    if (timers && timers.fires_total > 0) {
      const f = fmtInt(timers.fires_total);
      facts.push(
        lang === "en"
          ? `Quietly stood watch over ${f} automated routine checks, saving you ${f} manual glances at the clock.`
          : `顺手替你盯了 ${f} 次无人定时巡检，省下你 ${f} 次手动抬头看表。`
      );
    }

    const extras = [];
    if (ov.decisions_resolved > 0) {
      extras.push(lang === "en" ? `${fmtInt(ov.decisions_resolved)} key decisions` : `拍了 ${fmtInt(ov.decisions_resolved)} 次板`);
    }
    if (ov.files_delivered > 0) {
      extras.push(lang === "en" ? `${fmtInt(ov.files_delivered)} files delivered` : `一起交付了 ${fmtInt(ov.files_delivered)} 份文件`);
    }
    if (ov.claps_total > 0) {
      extras.push(lang === "en" ? `${fmtInt(ov.claps_total)} warm claps` : `给我鼓了 ${fmtInt(ov.claps_total)} 次掌`);
    }
    if (extras.length) {
      facts.push(
        lang === "en"
          ? `Along the trail we also logged ${extras.join(" · ")}.`
          : `这一路上，你还${extras.join("，")}。`
      );
    }

    return facts;
  }

  /* 3 factual Collie observations for Act 5 Official Shepherd License */
  function buildLicenseObservations(report, lang) {
    const ov = report.overview || {};
    const rhythm = report.rhythm || {};
    const workers = report.workers || {};
    const timers = report.timers;
    const peers = report.peers;
    const obs = [];

    // 1. Cadence / Rhythm observation
    const streakDays = (ov.longest_streak && ov.longest_streak.days) || 0;
    const latest = rhythm.latest_night;
    if (lang === "en") {
      if (latest && latest.time && (rhythm.late_night_count || 0) >= 3) {
        obs.push({
          tag: "CADENCE",
          text: `Peak energy at ${fmtHour(rhythm.peak_hour)}; latest shared lamp stayed lit until ${latest.time} (${fmtShortMD(latest.date)}).`,
        });
      } else if (streakDays >= 3) {
        obs.push({
          tag: "CADENCE",
          text: `Walked ${streakDays} consecutive days without missing a whistle, peaking around ${fmtHour(rhythm.peak_hour)}.`,
        });
      } else {
        obs.push({
          tag: "CADENCE",
          text: `Active across ${fmtInt(ov.active_days)} day(s) with prime collaboration right around ${fmtHour(rhythm.peak_hour)}.`,
        });
      }
    } else {
      if (latest && latest.time && (rhythm.late_night_count || 0) >= 3) {
        obs.push({
          tag: "作息实证",
          text: `全天精力高峰在 ${fmtHour(rhythm.peak_hour)}，最晚一次陪跑记录定格在 ${fmtShortMD(latest.date)} 的 ${latest.time}。`,
        });
      } else if (streakDays >= 3) {
        obs.push({
          tag: "作息实证",
          text: `创下连续 ${streakDays} 天每天报到的稳健纪录，最顺手的开工档是 ${fmtHour(rhythm.peak_hour)}。`,
        });
      } else {
        obs.push({
          tag: "作息实证",
          text: `累计在 ${fmtInt(ov.active_days)} 个真实活跃日并肩放牧，黄金钟点落在 ${fmtHour(rhythm.peak_hour)}。`,
        });
      }
    }

    // 2. Herding / Execution observation
    const topEng = workers.engines && workers.engines[0];
    if (workers.total > 0) {
      if (lang === "en") {
        const engPart = topEng ? ` (${topEng.name} carried ${topEng.share}%)` : "";
        obs.push({
          tag: "HERDING",
          text: `Dispatched ${fmtInt(workers.total)} sheep in total, reaching ${workers.max_concurrent}× parallel runs at peak${engPart}.`,
        });
      } else {
        const engPart = topEng ? `，主力搭档 ${topEng.name} 扛下了 ${topEng.share}% 的活` : "";
        obs.push({
          tag: "赶羊战绩",
          text: `共派出 ${fmtInt(workers.total)} 只执行员小羊，最高一口气驾驭 ${workers.max_concurrent} 线并发${engPart}。`,
        });
      }
    } else {
      obs.push(
        lang === "en"
          ? { tag: "BOND", text: `All ${fmtInt(ov.total_messages)} exchanges ran one-on-one — pure direct chemistry.` }
          : { tag: "默契实证", text: `全部 ${fmtInt(ov.total_messages)} 条往来都是咱俩一对一细聊，没假手任何外派小羊。` }
      );
    }

    // 3. Automation / Peers / Messages bond observation
    if (timers && timers.fires_total > 0 && peers && peers.messages_total > 0) {
      obs.push(
        lang === "en"
          ? {
              tag: "PASTURE",
              text: `Backed by ${fmtInt(timers.fires_total)} quiet routine watches and ${fmtInt(peers.messages_total)} notes with ${peers.paired_count} neighbor pup(s).`,
            }
          : {
              tag: "牧场生态",
              text: `后台默默完成 ${fmtInt(timers.fires_total)} 次定时巡检，还和 ${peers.paired_count} 位隔壁狗友互通了 ${fmtInt(peers.messages_total)} 封信。`,
            }
      );
    } else if (timers && timers.fires_total > 0) {
      obs.push(
        lang === "en"
          ? {
              tag: "WATCH",
              text: `Automated routines fired ${fmtInt(timers.fires_total)} times quietly while you stayed focused on what matters.`,
            }
          : {
              tag: "守夜巡检",
              text: `定时巡检替你稳稳值守了 ${fmtInt(timers.fires_total)} 次，把重复琐事交给了牧场节拍。`,
            }
      );
    } else if (peers && peers.messages_total > 0) {
      obs.push(
        lang === "en"
          ? {
              tag: "NEIGHBORS",
              text: `Paired with ${peers.paired_count} peer hub(s) and exchanged ${fmtInt(peers.messages_total)} cross-pasture letters.`,
            }
          : {
              tag: "隔壁串门",
              text: `与 ${peers.paired_count} 位好狗友打通了院门，跨牧场互通 ${fmtInt(peers.messages_total)} 封信件。`,
            }
      );
    } else {
      obs.push(
        lang === "en"
          ? {
              tag: "ECHO",
              text: `Traded ${fmtInt(ov.user_messages)} whistles for ${fmtInt(ov.collie_messages)} replies across ${fmtInt(ov.total_topics)} topic(s).`,
            }
          : {
              tag: "往来默契",
              text: `你发来 ${fmtInt(ov.user_messages)} 句口哨、我递回 ${fmtInt(ov.collie_messages)} 次回应，覆盖 ${fmtInt(ov.total_topics)} 个话题。`,
            }
      );
    }

    return obs.slice(0, 3);
  }

  /* Short warm dog postcard line for Act 6 Ticket Stub (100% real data, zero sensitive names) */
  function buildTicketDogNote(report, lang) {
    const ov = report.overview || {};
    const workers = report.workers || {};
    const rhythm = report.rhythm || {};
    const days = fmtInt(ov.span_days || 0);
    const active = fmtInt(ov.active_days || 0);

    if (workers.total > 0 && workers.max_concurrent >= 2) {
      return lang === "en"
        ? `“Woof — ${days} days together, peaking at ${workers.max_concurrent} flocks sprinting side by side.”`
        : `「汪，并肩放牧 ${days} 天，最猛那天一口气齐放 ${workers.max_concurrent} 群小羊。」`;
    }
    if (rhythm.latest_night && rhythm.latest_night.time) {
      return lang === "en"
        ? `“Woof — ${active} active days together, with our latest porch lamp glowing at ${rhythm.latest_night.time}.”`
        : `「汪，有 ${active} 天你一吹口哨我就在线，最晚陪你亮灯到 ${rhythm.latest_night.time}。」`;
    }
    return lang === "en"
      ? `“Woof — ${days} days on the trail, ${fmtInt(ov.total_messages)} messages back and forth.”`
      : `「汪，并肩走过 ${days} 天，咱们一来一回攒下了 ${fmtInt(ov.total_messages)} 句牧场记忆。」`;
  }

  window.WrappedI18n = {
    COPY,
    t,
    fmtInt,
    fmtCompactTokens,
    fmtDate,
    fmtShortMD,
    fmtHour,
    fmtDuration,
    buildSkylineCommentary,
    buildFunFacts,
    buildLicenseObservations,
    buildTicketDogNote,
  };
})();
