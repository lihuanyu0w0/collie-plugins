/* Illustrated Data Storytelling SVG Scenes for Collie Pasture Yearbook.
 * 1. buildSkylineSvg: 24-hour Dawn -> Noon -> Dusk -> Starry Night curved meadow skyline
 *    with Sun or Crescent Moon perched over your real peak hour.
 * 2. buildPawRhythmSvg: Organic 7 x 24 dot & micro-pawprint rhythm constellation
 *    (replaces generic GitHub square grid).
 * 3. buildHerdingMeadowSvg: Rolling pasture hills with N real bounding sheep (max_concurrent)
 *    led by a leaping Border Collie!
 */
(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v != null) node.setAttribute(k, String(v));
      }
    }
    if (children) {
      for (const child of children) {
        if (typeof child === "string") {
          node.appendChild(document.createTextNode(child));
        } else if (child) {
          node.appendChild(child);
        }
      }
    }
    return node;
  }

  /* Smooth Catmull-Rom spline through points [(x, y), ...] */
  function smoothCurvePath(pts) {
    if (!pts.length) return "";
    if (pts.length === 1) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }

  let gradSeq = 0;

  /* ---------------- 1. 24-Hour Pasture Skyline Landscape ---------------- */
  function buildSkylineSvg(rhythm, lang, titleText) {
    gradSeq += 1;
    const skyGradId = `sky-grad-${gradSeq}`;
    const hillGradId = `hill-grad-${gradSeq}`;

    const hourly = Array.isArray(rhythm && rhythm.hourly) && rhythm.hourly.length === 24
      ? rhythm.hourly
      : new Array(24).fill(0);
    const peakHour = rhythm ? rhythm.peak_hour : null;
    const maxVal = Math.max(1, ...hourly);

    const W = 900;
    const H = 232;
    const padL = 34;
    const padR = 34;
    const baseY = 192;
    const peakCeilY = 82;
    const spanW = W - padL - padR;

    const svg = el("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "chart-svg skyline-svg",
      role: "img",
      "aria-label": titleText,
    }, [el("title", null, [titleText])]);

    // Defs: subtle dawn -> day -> dusk -> starry sky wash + meadow hill gradient
    svg.appendChild(
      el("defs", null, [
        el("linearGradient", { id: skyGradId, x1: "0%", y1: "0%", x2: "100%", y2: "0%" }, [
          el("stop", { offset: "0%", class: "sky-stop-night" }),
          el("stop", { offset: "24%", class: "sky-stop-dawn" }),
          el("stop", { offset: "54%", class: "sky-stop-noon" }),
          el("stop", { offset: "78%", class: "sky-stop-dusk" }),
          el("stop", { offset: "100%", class: "sky-stop-night" }),
        ]),
        el("linearGradient", { id: hillGradId, x1: "0%", y1: "0%", x2: "0%", y2: "100%" }, [
          el("stop", { offset: "0%", class: "hill-stop-top" }),
          el("stop", { offset: "100%", class: "hill-stop-bot" }),
        ]),
      ])
    );

    // Atmospheric curved sky canopy (subtle arched editorial vignette, NOT a hard box!)
    svg.appendChild(
      el("path", {
        d: `M ${padL} ${baseY} L ${padL} 38 Q ${W / 2} 6 ${W - padR} 38 L ${W - padR} ${baseY} Z`,
        fill: `url(#${skyGradId})`,
        class: "sky-canopy",
      })
    );

    // Subtle twilight & starry dots in early-night (0..4) and late-night (20..23) sky zones
    const starPts = [
      [68, 52, 1.5], [108, 38, 2.0], [148, 60, 1.3], [176, 44, 1.4],
      [738, 46, 1.6], [776, 32, 2.2], [818, 56, 1.5], [848, 40, 1.9],
    ];
    for (const [sx, sy, sr] of starPts) {
      svg.appendChild(el("circle", { cx: sx, cy: sy, r: sr, class: "sky-star" }));
    }

    // Subtle time-of-day band labels at the very top
    const bandLabels = lang === "en"
      ? [[padL + spanW * 0.08, "NIGHT"], [padL + spanW * 0.30, "DAWN"], [padL + spanW * 0.54, "AFTERNOON"], [padL + spanW * 0.78, "DUSK"], [padL + spanW * 0.93, "LATE"]]
      : [[padL + spanW * 0.08, "子夜"], [padL + spanW * 0.30, "晨光"], [padL + spanW * 0.54, "午后"], [padL + spanW * 0.78, "暮色"], [padL + spanW * 0.93, "星夜"]];
    for (const [bx, lbl] of bandLabels) {
      svg.appendChild(el("text", { x: bx.toFixed(1), y: "26", "text-anchor": "middle", class: "sky-band-label" }, [lbl]));
    }

    // Compute 24 hour points along the pasture ridge
    const mainPts = [];
    const backPts = [];
    for (let h = 0; h < 24; h++) {
      const x = padL + (h / 23) * spanW;
      const ratio = (hourly[h] || 0) / maxVal;
      const y = baseY - 12 - Math.pow(ratio, 0.85) * (baseY - 12 - peakCeilY);
      mainPts.push([x, y]);
      // Gentle rolling background hill echo
      const backRatio = 0.25 + ratio * 0.55;
      const by = baseY - 10 - backRatio * 62;
      backPts.push([x, by]);
    }

    // Background distant pasture ridge
    const backCurve = smoothCurvePath(backPts);
    svg.appendChild(
      el("path", {
        d: `${backCurve} L ${(W - padR).toFixed(1)} ${baseY} L ${padL} ${baseY} Z`,
        class: "skyline-hill-back",
      })
    );

    // Foreground real-data pasture skyline fill + crisp ink-botanical ridge
    const mainCurve = smoothCurvePath(mainPts);
    svg.appendChild(
      el("path", {
        d: `${mainCurve} L ${(W - padR).toFixed(1)} ${baseY} L ${padL} ${baseY} Z`,
        fill: `url(#${hillGradId})`,
        class: "skyline-hill-main",
      })
    );
    svg.appendChild(el("path", { d: mainCurve, class: "skyline-ridge-stroke" }));

    // Interactive invisible hit-circles + subtle data pearls on each hour
    for (let h = 0; h < 24; h++) {
      const [px, py] = mainPts[h];
      const val = hourly[h] || 0;
      const isPeak = peakHour === h && val > 0;
      if (val > 0) {
        svg.appendChild(
          el("circle", {
            cx: px.toFixed(1),
            cy: py.toFixed(1),
            r: isPeak ? "5.2" : "2.6",
            class: isPeak ? "skyline-dot-peak" : "skyline-dot",
          }, [el("title", null, [`${String(h).padStart(2, "0")}:00 · ${val}`])])
        );
      }
    }

    // Sun or Crescent Moon perched directly above the real peak_hour!
    if (peakHour != null && mainPts[peakHour] && hourly[peakHour] > 0) {
      const [px, py] = mainPts[peakHour];
      const celestialY = Math.max(44, py - 40);
      const isNightPeak = peakHour >= 19 || peakHour <= 5;

      // Vertical dotted beacon ray connecting celestial body to peak ridge
      svg.appendChild(el("line", {
        x1: px.toFixed(1),
        y1: (celestialY + 19).toFixed(1),
        x2: px.toFixed(1),
        y2: (py - 7).toFixed(1),
        class: "skyline-beacon",
      }));

      if (isNightPeak) {
        // Glowing Crescent Moon + twin tiny stars
        const mg = el("g", { transform: `translate(${px.toFixed(1)} ${celestialY.toFixed(1)})` });
        mg.appendChild(el("circle", { cx: "0", cy: "0", r: "22", class: "celestial-glow-moon" }));
        mg.appendChild(el("path", {
          d: "M 5 -13 A 14 14 0 1 0 14 8 A 11 11 0 1 1 5 -13 Z",
          class: "celestial-moon",
        }));
        mg.appendChild(window.WrappedArt.starSparkle(16, -10, 4.2, "ill-sparkle"));
        mg.appendChild(el("circle", { cx: "-17", cy: "-8", r: "1.6", class: "ill-sparkle" }));
        svg.appendChild(mg);
      } else {
        // Warm Wheat-Gold Sun with delicate editorial rays
        const sg = el("g", { transform: `translate(${px.toFixed(1)} ${celestialY.toFixed(1)})` });
        sg.appendChild(el("circle", { cx: "0", cy: "0", r: "24", class: "celestial-glow-sun" }));
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          sg.appendChild(el("line", {
            x1: (Math.cos(a) * 14.5).toFixed(1),
            y1: (Math.sin(a) * 14.5).toFixed(1),
            x2: (Math.cos(a) * 19.5).toFixed(1),
            y2: (Math.sin(a) * 19.5).toFixed(1),
            class: "celestial-sun-ray",
          }));
        }
        sg.appendChild(el("circle", { cx: "0", cy: "0", r: "11", class: "celestial-sun" }));
        svg.appendChild(sg);
      }

      // Crisp peak callout pill anchored smartly so it never clips left/right edge
      const anchorX = px > W - 180 ? px - 26 : (px < 180 ? px + 26 : px + 26);
      const anchorAlign = px > W - 180 ? "end" : "start";
      const peakStr = lang === "en"
        ? `Peak ${String(peakHour).padStart(2, "0")}:00 · ${hourly[peakHour]}`
        : `峰值 ${String(peakHour).padStart(2, "0")}:00 · ${hourly[peakHour]} 次`;
      svg.appendChild(el("text", {
        x: anchorX.toFixed(1),
        y: (celestialY + 4).toFixed(1),
        "text-anchor": anchorAlign,
        class: "skyline-peak-label",
      }, [peakStr]));
    }

    // Horizon baseline + clean hour ticks
    svg.appendChild(el("line", { x1: padL, y1: baseY, x2: W - padR, y2: baseY, class: "chart-baseline" }));
    for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 23]) {
      const tx = padL + (h / 23) * spanW;
      svg.appendChild(el("line", { x1: tx.toFixed(1), y1: baseY, x2: tx.toFixed(1), y2: baseY + 6, class: "chart-tick" }));
      svg.appendChild(el("text", {
        x: tx.toFixed(1),
        y: baseY + 23,
        "text-anchor": "middle",
        class: "chart-axis-text",
      }, [`${String(h).padStart(2, "0")}:00`]));
    }

    // Tiny sitting watchdog silhouette on the quietest shoulder of the pasture
    const dogHour = peakHour != null && peakHour > 12 ? 5 : 19;
    const [dx, dy] = mainPts[dogHour] || [padL + 140, baseY - 20];
    svg.appendChild(
      el("g", { transform: `translate(${dx.toFixed(1)} ${(dy - 2).toFixed(1)}) scale(0.46)`, class: "skyline-tiny-dog" }, [
        el("path", { d: "M -14 0 C -16 -14 -4 -22 6 -16 C 14 -12 16 0 12 4 L -12 4 Z", class: "ill-coat" }),
        el("path", { d: "M 0 -22 L -4 -34 Q 2 -36 7 -26 Z", class: "ill-coat" }),
        el("path", { d: "M 9 -22 L 15 -33 Q 19 -30 14 -20 Z", class: "ill-coat" }),
        el("circle", { cx: "6", cy: "-20", r: "10", class: "ill-coat" }),
        el("circle", { cx: "8", cy: "-18", r: "5.2", class: "ill-white" }),
        el("circle", { cx: "11", cy: "-20", r: "1.4", class: "ill-eye-pupil" }),
        el("path", { d: "M -12 0 C -22 0 -26 -8 -22 -14", fill: "none", stroke: "var(--dog-coat)", "stroke-width": "3.2", "stroke-linecap": "round" }),
      ])
    );

    return svg;
  }

  /* ---------------- 2. Organic 7×24 Pawprint & Dot Rhythm Matrix ---------------- */
  function buildPawRhythmSvg(heatmap, lang, titleText) {
    const weekdays = window.WrappedI18n.COPY[lang].weekdays;
    const rows = 7;
    const cols = 24;
    const leftPad = 46;
    const topPad = 20;
    const stepX = 27;
    const stepY = 21;
    const W = leftPad + cols * stepX + 12;
    const H = topPad + rows * stepY + 8;

    let maxVal = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = (heatmap && heatmap[r] && heatmap[r][c]) || 0;
        if (v > maxVal) maxVal = v;
      }
    }

    const svg = el("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "chart-svg paw-matrix-svg",
      role: "img",
      "aria-label": titleText,
    }, [el("title", null, [titleText])]);

    // Subtle horizontal staff lines (like musical sheet / field journal ledger)
    for (let r = 0; r < rows; r++) {
      const cy = topPad + r * stepY + stepY / 2;
      svg.appendChild(el("line", {
        x1: leftPad,
        y1: cy.toFixed(1),
        x2: (W - 14).toFixed(1),
        y2: cy.toFixed(1),
        class: "matrix-staff-line",
      }));
      svg.appendChild(el("text", {
        x: leftPad - 10,
        y: (cy + 4).toFixed(1),
        "text-anchor": "end",
        class: "chart-axis-text",
      }, [weekdays[r]]));
    }

    // Hour header ticks
    for (const h of [0, 3, 6, 9, 12, 15, 18, 21, 23]) {
      const cx = leftPad + h * stepX + stepX / 2;
      svg.appendChild(el("text", {
        x: cx.toFixed(1),
        y: "14",
        "text-anchor": "middle",
        class: "chart-axis-text",
      }, [String(h).padStart(2, "0")]));
    }

    // Organic sized dots & micro-pawprints for top-intensity hours!
    for (let r = 0; r < rows; r++) {
      const cy = topPad + r * stepY + stepY / 2;
      for (let c = 0; c < cols; c++) {
        const val = (heatmap && heatmap[r] && heatmap[r][c]) || 0;
        const cx = leftPad + c * stepX + stepX / 2;
        const tip = `${weekdays[r]} ${String(c).padStart(2, "0")}:00 · ${val}`;

        if (val <= 0 || maxVal <= 0) {
          svg.appendChild(el("circle", {
            cx: cx.toFixed(1),
            cy: cy.toFixed(1),
            r: "2.1",
            class: "pm-dot-0",
          }, [el("title", null, [tip])]));
          continue;
        }

        const ratio = val / maxVal;
        if (ratio >= 0.78) {
          // Top tier: charming miniature Collie pawprint!
          const pg = el("g", {
            transform: `translate(${(cx - 8.5).toFixed(1)} ${(cy - 8.5).toFixed(1)}) scale(0.71)`,
            class: "pm-paw-4",
          }, [
            el("title", null, [tip]),
            el("ellipse", { cx: "6.0", cy: "10.0", rx: "2.1", ry: "2.8", transform: "rotate(-20 6 10)", fill: "currentColor" }),
            el("ellipse", { cx: "10.1", cy: "6.7", rx: "2.1", ry: "2.9", transform: "rotate(-7 10.1 6.7)", fill: "currentColor" }),
            el("ellipse", { cx: "14.3", cy: "6.8", rx: "2.1", ry: "2.9", transform: "rotate(8 14.3 6.8)", fill: "currentColor" }),
            el("ellipse", { cx: "18.2", cy: "10.2", rx: "2.0", ry: "2.7", transform: "rotate(21 18.2 10.2)", fill: "currentColor" }),
            el("path", {
              d: "M12 11.4c-2.6 0-5.1 2.2-5.4 4.8-.2 1.9 1.2 3.1 2.9 3.1 1.1 0 1.8-.4 2.5-.4s1.4.4 2.5.4c1.7 0 3.1-1.2 2.9-3.1-.3-2.6-2.8-4.8-5.4-4.8z",
              fill: "currentColor",
            }),
          ]);
          svg.appendChild(pg);
        } else {
          let cls = "pm-dot-1";
          let rad = 4.2;
          if (ratio >= 0.48) {
            cls = "pm-dot-3";
            rad = 7.6;
          } else if (ratio >= 0.22) {
            cls = "pm-dot-2";
            rad = 5.8;
          }
          svg.appendChild(el("circle", {
            cx: cx.toFixed(1),
            cy: cy.toFixed(1),
            r: rad.toFixed(1),
            class: cls,
          }, [el("title", null, [tip])]));
        }
      }
    }

    return svg;
  }

  /* ---------------- 3. Panoramic Herding Meadow (N Real Sheep + Leaping Collie!) ---------------- */
  function buildHerdingMeadowSvg(maxConcurrent, workersTotal, lang, titleText) {
    const Art = window.WrappedArt;
    const W = 920;
    const H = 252;
    const svg = el("svg", {
      viewBox: `0 0 ${W} ${H}`,
      class: "chart-svg meadow-svg",
      role: "img",
      "aria-label": titleText,
    }, [el("title", null, [titleText])]);

    // Delicate sky clouds & sparkles
    svg.appendChild(el("path", {
      d: "M 92 48 Q 106 34 124 44 Q 138 38 148 48 Z",
      class: "meadow-cloud",
    }));
    svg.appendChild(el("path", {
      d: "M 692 40 Q 708 26 728 36 Q 744 30 756 40 Z",
      class: "meadow-cloud",
    }));
    svg.appendChild(Art.starSparkle(486, 36, 4.5, "ill-sparkle-soft"));
    svg.appendChild(Art.starSparkle(846, 56, 3.8, "ill-sparkle-soft"));

    // 3 Layered botanical rolling pasture hills (clean monotonic curves, zero edge loop)
    svg.appendChild(el("path", {
      d: `M 0 166 Q 230 116 460 144 Q 690 168 ${W} 138 L ${W} ${H} L 0 ${H} Z`,
      class: "meadow-hill-far",
    }));
    svg.appendChild(el("path", {
      d: `M 0 186 Q 230 148 460 172 Q 690 192 ${W} 164 L ${W} ${H} L 0 ${H} Z`,
      class: "meadow-hill-mid",
    }));
    svg.appendChild(el("path", {
      d: `M 0 212 Q 230 188 460 206 Q 690 220 ${W} 198 L ${W} ${H} L 0 ${H} Z`,
      class: "meadow-hill-near",
    }));
    svg.appendChild(el("path", {
      d: `M 0 212 Q 230 188 460 206 Q 690 220 ${W} 198`,
      class: "ill-hill-line",
    }));

    // Subtle meadow grass tufts
    for (const [gx, gy] of [[70, 224], [240, 212], [430, 206], [620, 218], [860, 214]]) {
      svg.appendChild(el("path", {
        d: `M ${gx} ${gy} Q ${gx - 3} ${gy - 10} ${gx - 8} ${gy - 13} M ${gx + 2} ${gy} Q ${gx + 5} ${gy - 9} ${gx + 10} ${gy - 11}`,
        class: "ill-botanical",
      }));
    }

    const nReal = Math.max(0, Number(maxConcurrent) || 0);
    if (workersTotal <= 0 || nReal === 0) {
      // Peaceful solo meadow with Collie resting happily
      svg.appendChild(
        el("g", { transform: "translate(380 18) scale(0.92)" }, [
          Art.collieSittingWelcomeSvg(titleText),
        ])
      );
      return svg;
    }

    // Draw ALL N real sheep (up to 28 individual sheep across perspective hill tiers!)
    const visualCount = Math.min(nReal, 28);
    const overflow = Math.max(0, nReal - visualCount);

    // Reserve right side (x ~ 760..845) for the leading leaping Border Collie!
    const flockMinX = 56;
    const flockMaxX = 678;

    const placements = [];
    if (visualCount <= 8) {
      // Single lush staggered row — big, crisp, playful sheep!
      const scale = visualCount <= 4 ? 1.28 : (visualCount <= 6 ? 1.14 : 1.0);
      for (let i = 0; i < visualCount; i++) {
        const t = visualCount === 1 ? 0.55 : i / (visualCount - 1);
        const x = flockMinX + 44 + t * (flockMaxX - flockMinX - 68);
        // Follow gentle hillside arc + lively stagger
        const hillY = 186 - Math.sin(t * Math.PI) * 18 + (i % 2 === 0 ? -7 : 7);
        placements.push({ x, y: hillY, scale, variant: i % 4 });
      }
    } else if (visualCount <= 16) {
      // Two perspective tiers (back meadow + foreground meadow)
      const backN = Math.floor(visualCount / 2);
      const frontN = visualCount - backN;
      for (let i = 0; i < backN; i++) {
        const t = backN === 1 ? 0.5 : i / (backN - 1);
        const x = flockMinX + 36 + t * (flockMaxX - flockMinX - 50);
        const y = 148 - Math.sin(t * Math.PI) * 12 + (i % 2 === 0 ? -4 : 4);
        placements.push({ x, y, scale: 0.78, variant: (i + 1) % 4 });
      }
      for (let i = 0; i < frontN; i++) {
        const t = frontN === 1 ? 0.5 : i / (frontN - 1);
        const x = flockMinX + 16 + t * (flockMaxX - flockMinX - 18);
        const y = 194 - Math.sin(t * Math.PI) * 14 + (i % 2 === 0 ? -5 : 5);
        placements.push({ x, y, scale: 0.96, variant: i % 4 });
      }
    } else {
      // 17..28 sheep: 3 glorious perspective tiers (far ridge -> mid hill -> foreground sprint)
      const farN = Math.floor(visualCount * 0.34);
      const midN = Math.floor(visualCount * 0.34);
      const nearN = visualCount - farN - midN;
      const tiers = [
        { count: farN, yBase: 132, scale: 0.62, padL: 48, padR: 54 },
        { count: midN, yBase: 166, scale: 0.76, padL: 24, padR: 30 },
        { count: nearN, yBase: 202, scale: 0.90, padL: 12, padR: 16 },
      ];
      tiers.forEach((tier, tIdx) => {
        for (let i = 0; i < tier.count; i++) {
          const u = tier.count === 1 ? 0.5 : i / (tier.count - 1);
          const x = flockMinX + tier.padL + u * (flockMaxX - flockMinX - tier.padL - tier.padR);
          const y = tier.yBase - Math.sin(u * Math.PI) * 10 + ((i + tIdx) % 2 === 0 ? -4 : 4);
          placements.push({ x, y, scale: tier.scale, variant: (i + tIdx) % 4 });
        }
      });
    }

    // Painter's order: sort by y ascending so closer sheep overlap cleanly in front
    placements.sort((a, b) => a.y - b.y);
    for (const p of placements) {
      svg.appendChild(Art.fluffySheepGroup(p.x, p.y, p.scale, p.variant));
    }

    // Overflow trail sign only if >28 concurrent sheep
    if (overflow > 0) {
      svg.appendChild(el("g", { transform: "translate(52 104)" }, [
        el("rect", { x: "0", y: "0", width: "54", height: "24", rx: "4", class: "ill-sign-plaque" }),
        el("text", { x: "27", y: "16", "text-anchor": "middle", class: "ill-sign-text" }, [`+${overflow}`]),
      ]));
    }

    // Leaping Border Collie leading the whole flock on the right!
    svg.appendChild(Art.collieLeapingGroup(776, 170, 1.18));

    // Tiny subtle counter annotation on the hill
    const badgeTxt = lang === "en"
      ? `${nReal}× PARALLEL FLOCK`
      : `最高齐跑 · ${nReal} 只羊`;
    svg.appendChild(el("text", {
      x: "884",
      y: "238",
      "text-anchor": "end",
      class: "meadow-caption-stamp",
    }, [badgeTxt]));

    return svg;
  }

  window.WrappedCharts = {
    buildSkylineSvg,
    buildPawRhythmSvg,
    buildHerdingMeadowSvg,
  };
})();
