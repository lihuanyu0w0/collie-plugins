/* Pure Canvas 2D Vintage Pasture Souvenir Ticket Stub Renderer (1080x1520 @ 2x DPR).
 *
 * ZERO gray KPI boxes, ZERO external images/fonts, pure vector Canvas 2D only.
 * Draws a tactile perforated boarding-pass ticket with a bespoke Border Collie portrait,
 * tilted vermilion circular pawprint postmark, giant serif title, fine-ruled train-ticket
 * numeric ledger, 24h day-to-night mountain skyline silhouette, and Engine MVP stub.
 */
(() => {
  "use strict";

  const LOGICAL_W = 540;
  const LOGICAL_H = 760;
  const EXPORT_DPR = 2; // 1080 x 1520 px crisp retina PNG

  const PALETTES = {
    light: {
      backdrop: "#E7DFD0",
      paper: "#F7F3EB",
      paperHi: "#FBF8F2",
      ink: "#171614",
      ink2: "#4F4B43",
      ink3: "#726C61",
      brand: "#246A46",
      brandInk: "#1B5436",
      brandWash: "rgba(36, 106, 70, 0.14)",
      brandFillTop: "rgba(36, 106, 70, 0.36)",
      brandFillBot: "rgba(36, 106, 70, 0.05)",
      stamp: "#C85A32",
      stampSoft: "rgba(200, 90, 50, 0.12)",
      gold: "#D9A74A",
      goldInk: "#8A6118",
      goldHalo: "rgba(217, 167, 74, 0.17)",
      rule: "rgba(23, 22, 20, 0.15)",
      ruleStrong: "rgba(23, 22, 20, 0.34)",
      coat: "#1E1D1B",
      white: "#FBF8F2",
      earInner: "#D8B6A0",
      tongue: "#D87764",
      hillBack: "#DCEADF",
      grain: "rgba(23, 22, 20, 0.04)",
      starMode: false,
    },
    dark: {
      backdrop: "#080C10",
      paper: "#0F1419",
      paperHi: "#151D26",
      ink: "#F2EDE4",
      ink2: "#BDB6A8",
      ink3: "#8E8A80",
      brand: "#4EC284",
      brandInk: "#6AD69C",
      brandWash: "rgba(78, 194, 132, 0.14)",
      brandFillTop: "rgba(78, 194, 132, 0.36)",
      brandFillBot: "rgba(78, 194, 132, 0.04)",
      stamp: "#E27952",
      stampSoft: "rgba(226, 121, 82, 0.16)",
      gold: "#E6B85C",
      goldInk: "#F0CA7B",
      goldHalo: "rgba(230, 184, 92, 0.14)",
      rule: "rgba(242, 237, 228, 0.14)",
      ruleStrong: "rgba(242, 237, 228, 0.30)",
      coat: "#222B35",
      white: "#F2EDE4",
      earInner: "#8A6B5D",
      tongue: "#E08270",
      hillBack: "#183026",
      grain: "rgba(242, 237, 228, 0.04)",
      starMode: true,
    },
  };

  const FONT_SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, "Times New Roman", serif';
  const FONT_SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Segoe UI", sans-serif';
  const FONT_MONO = 'ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace';

  /* Ticket contour with crisp corners, serrated top/bottom postage scallops & stub cutouts */
  function buildTicketPath(ctx, x, y, w, h, cutY1, cutY2) {
    const r = 11; // semicircle tear notch radius
    const toothR = 5.5;
    const edgePad = 14;
    const toothCount = Math.floor((w - edgePad * 2) / (toothR * 2.55));
    const toothGap = (w - edgePad * 2) / toothCount;

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + edgePad, y);
    // Symmetric postage scallops along top edge
    for (let i = 0; i < toothCount; i++) {
      const cx = x + edgePad + (i + 0.5) * toothGap;
      ctx.lineTo(cx - toothR, y);
      ctx.arc(cx, y, toothR, Math.PI, 0, true);
    }
    ctx.lineTo(x + w, y);
    // Right edge with two semicircle ticket punches
    ctx.lineTo(x + w, cutY1 - r);
    ctx.arc(x + w, cutY1, r, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, cutY2 - r);
    ctx.arc(x + w, cutY2, r, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - edgePad, y + h);
    // Symmetric postage scallops along bottom edge
    for (let i = toothCount - 1; i >= 0; i--) {
      const cx = x + edgePad + (i + 0.5) * toothGap;
      ctx.lineTo(cx + toothR, y + h);
      ctx.arc(cx, y + h, toothR, 0, Math.PI, true);
    }
    ctx.lineTo(x, y + h);
    // Left edge with matching semicircle punches all the way back to (x, y)
    ctx.lineTo(x, cutY2 + r);
    ctx.arc(x, cutY2, r, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, cutY1 + r);
    ctx.arc(x, cutY1, r, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y);
    ctx.closePath();
  }

  /* Pure Canvas 2D Collie Pawprint */
  function drawPaw(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.translate(-12, -12);
    ctx.fillStyle = color;

    const toes = [
      [6.0, 10.0, 2.1, 2.8, -0.34],
      [10.1, 6.7, 2.1, 2.9, -0.12],
      [14.3, 6.8, 2.1, 2.9, 0.14],
      [18.2, 10.2, 2.0, 2.7, 0.36],
    ];
    for (const [tx, ty, rx, ry, rot] of toes) {
      ctx.beginPath();
      ctx.ellipse(tx, ty, rx, ry, rot, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(12, 11.4);
    ctx.bezierCurveTo(9.4, 11.4, 6.9, 13.6, 6.6, 16.2);
    ctx.bezierCurveTo(6.4, 18.1, 7.8, 19.3, 9.5, 19.3);
    ctx.bezierCurveTo(10.6, 19.3, 11.3, 18.9, 12, 18.9);
    ctx.bezierCurveTo(12.7, 18.9, 13.4, 19.3, 14.5, 19.3);
    ctx.bezierCurveTo(16.2, 19.3, 17.6, 18.1, 17.4, 16.2);
    ctx.bezierCurveTo(17.1, 13.6, 14.6, 11.4, 12, 11.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* 4-point star sparkle */
  function drawSparkle(ctx, cx, cy, r, color) {
    const k = r * 0.28;
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy);
    ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r);
    ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy);
    ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /* Pure Canvas 2D Sitting Border Collie Hero Portrait */
  function drawCollieIllustration(ctx, cx, cy, scale, pal) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-160, -124);

    // Halo sun / moon disk behind Collie
    ctx.beginPath();
    ctx.arc(160, 118, 82, 0, Math.PI * 2);
    ctx.fillStyle = pal.goldHalo;
    ctx.fill();

    ctx.save();
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(160, 118, 92, 0, Math.PI * 2);
    ctx.strokeStyle = pal.gold;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    if (pal.starMode) {
      // Crescent moon peeking behind halo in Starlight Night edition
      ctx.save();
      ctx.translate(82, 54);
      ctx.fillStyle = pal.gold;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0.35, Math.PI * 1.65, false);
      ctx.arc(6, -3, 10.5, Math.PI * 1.48, 0.52, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    drawSparkle(ctx, 74, 62, 6, pal.gold);
    drawSparkle(ctx, 246, 72, 5, pal.gold);
    drawSparkle(ctx, 232, 42, 3.2, pal.gold);

    // Rolling meadow knoll beneath Collie
    ctx.beginPath();
    ctx.moveTo(18, 214);
    ctx.quadraticCurveTo(160, 168, 302, 214);
    ctx.lineTo(302, 230);
    ctx.quadraticCurveTo(160, 214, 18, 230);
    ctx.closePath();
    ctx.fillStyle = pal.hillBack;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(10, 220);
    ctx.quadraticCurveTo(160, 186, 310, 220);
    ctx.strokeStyle = pal.brand;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.stroke();

    // Ground shadow
    ctx.beginPath();
    ctx.ellipse(158, 204, 60, 8.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.rule;
    ctx.fill();

    // Feathered Collie tail (black base + white tip)
    ctx.beginPath();
    ctx.moveTo(186, 188);
    ctx.bezierCurveTo(218, 190, 240, 168, 234, 140);
    ctx.bezierCurveTo(231, 127, 220, 128, 218, 140);
    ctx.bezierCurveTo(216, 154, 205, 168, 184, 170);
    ctx.closePath();
    ctx.fillStyle = pal.coat;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(234, 140);
    ctx.bezierCurveTo(231, 127, 220, 128, 218, 140);
    ctx.bezierCurveTo(217, 146, 221, 151, 227, 151);
    ctx.bezierCurveTo(233, 151, 236, 146, 234, 140);
    ctx.closePath();
    ctx.fillStyle = pal.white;
    ctx.fill();

    // Sitting body
    ctx.beginPath();
    ctx.moveTo(136, 116);
    ctx.bezierCurveTo(170, 116, 198, 144, 196, 182);
    ctx.bezierCurveTo(195, 196, 184, 202, 168, 202);
    ctx.lineTo(122, 202);
    ctx.bezierCurveTo(110, 202, 106, 186, 112, 164);
    ctx.bezierCurveTo(116, 144, 120, 118, 136, 116);
    ctx.closePath();
    ctx.fillStyle = pal.coat;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Tucked white hind paw
    ctx.beginPath();
    ctx.ellipse(178, 199, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.white;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Fluffy white Collie chest ruff
    ctx.beginPath();
    ctx.moveTo(116, 116);
    ctx.bezierCurveTo(110, 132, 109, 152, 117, 166);
    ctx.bezierCurveTo(122, 172, 130, 174, 138, 176);
    ctx.bezierCurveTo(148, 174, 157, 166, 160, 152);
    ctx.bezierCurveTo(164, 136, 161, 122, 154, 114);
    ctx.closePath();
    ctx.fillStyle = pal.white;
    ctx.fill();

    // Front legs with white socks
    const drawLeg = (x1, x2, x3, x4) => {
      ctx.beginPath();
      ctx.moveTo(x1, 152);
      ctx.lineTo(x2, 196);
      ctx.quadraticCurveTo(x2, 204, (x2 + x3) / 2, 204);
      ctx.quadraticCurveTo(x3, 204, x3, 196);
      ctx.lineTo(x4, 154);
      ctx.closePath();
      ctx.fillStyle = pal.white;
      ctx.fill();
      ctx.strokeStyle = pal.ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };
    drawLeg(122, 118, 136, 136);
    drawLeg(142, 142, 160, 157);

    // Pasture green kerchief bandana + wheat gold collar tag
    ctx.beginPath();
    ctx.moveTo(116, 114);
    ctx.quadraticCurveTo(138, 127, 161, 114);
    ctx.lineTo(150, 134);
    ctx.quadraticCurveTo(138, 140, 126, 134);
    ctx.closePath();
    ctx.fillStyle = pal.brand;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(138, 132, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = pal.gold;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(138, 132, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = pal.stamp;
    ctx.fill();

    // Head with slight inquisitive tilt
    ctx.save();
    ctx.translate(138, 84);
    ctx.rotate(-0.07);
    ctx.translate(-138, -84);

    // Left perked ear
    ctx.beginPath();
    ctx.moveTo(112, 66);
    ctx.lineTo(98, 34);
    ctx.quadraticCurveTo(104, 24, 118, 34);
    ctx.lineTo(129, 52);
    ctx.closePath();
    ctx.fillStyle = pal.coat;
    ctx.fill();
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(109, 56);
    ctx.lineTo(103, 38);
    ctx.quadraticCurveTo(108, 33, 116, 40);
    ctx.lineTo(122, 52);
    ctx.closePath();
    ctx.fillStyle = pal.earInner;
    ctx.fill();

    // Right semi-tipped ear
    ctx.beginPath();
    ctx.moveTo(156, 54);
    ctx.lineTo(173, 30);
    ctx.quadraticCurveTo(186, 32, 182, 48);
    ctx.lineTo(168, 68);
    ctx.closePath();
    ctx.fillStyle = pal.coat;
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(161, 56);
    ctx.lineTo(172, 40);
    ctx.quadraticCurveTo(178, 41, 175, 49);
    ctx.lineTo(166, 61);
    ctx.closePath();
    ctx.fillStyle = pal.earInner;
    ctx.fill();

    // Head dome
    ctx.beginPath();
    ctx.moveTo(106, 82);
    ctx.bezierCurveTo(106, 58, 122, 48, 140, 48);
    ctx.bezierCurveTo(158, 48, 172, 60, 172, 82);
    ctx.bezierCurveTo(172, 103, 158, 116, 140, 116);
    ctx.bezierCurveTo(122, 116, 106, 103, 106, 82);
    ctx.closePath();
    ctx.fillStyle = pal.coat;
    ctx.fill();
    ctx.stroke();

    // Classic Border Collie white blaze & muzzle
    ctx.beginPath();
    ctx.moveTo(140, 49);
    ctx.bezierCurveTo(136, 60, 135, 70, 128, 79);
    ctx.bezierCurveTo(117, 85, 114, 97, 121, 107);
    ctx.bezierCurveTo(127, 114, 134, 116, 140, 116);
    ctx.bezierCurveTo(146, 116, 153, 114, 159, 107);
    ctx.bezierCurveTo(166, 97, 163, 85, 152, 79);
    ctx.bezierCurveTo(145, 70, 144, 60, 140, 49);
    ctx.closePath();
    ctx.fillStyle = pal.white;
    ctx.fill();

    // Eyes with catchlights
    for (const [ex, px, cx2] of [[124, 124.6, 123.3], [155, 154.4, 153.2]]) {
      ctx.beginPath();
      ctx.arc(ex, 77, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = pal.white;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, 77, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = "#121210";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx2, 75.5, 1.2, 0, Math.PI * 2);
      ctx.fillStyle = pal.white;
      ctx.fill();
    }

    // Eyebrow tan dots
    ctx.fillStyle = pal.gold;
    ctx.beginPath();
    ctx.ellipse(123, 68, 3.2, 1.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(156, 68, 3.2, 1.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Cute nose & happy Collie smile + tiny tongue
    ctx.beginPath();
    ctx.moveTo(134, 88);
    ctx.quadraticCurveTo(140, 85, 146, 88);
    ctx.quadraticCurveTo(146, 94, 140, 95);
    ctx.quadraticCurveTo(134, 94, 134, 88);
    ctx.closePath();
    ctx.fillStyle = "#121210";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(140, 95);
    ctx.lineTo(140, 99);
    ctx.moveTo(132, 100);
    ctx.quadraticCurveTo(136, 105, 140, 99);
    ctx.quadraticCurveTo(144, 105, 148, 100);
    ctx.strokeStyle = "#121210";
    ctx.lineWidth = 1.75;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(136.5, 102.5);
    ctx.quadraticCurveTo(140, 109.5, 143.5, 102.5);
    ctx.closePath();
    ctx.fillStyle = pal.tongue;
    ctx.fill();

    ctx.restore(); // end head tilt

    // Foreground meadow grass blades
    ctx.strokeStyle = pal.brand;
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(54, 214); ctx.quadraticCurveTo(51, 200, 44, 194);
    ctx.moveTo(56, 214); ctx.quadraticCurveTo(58, 202, 64, 196);
    ctx.moveTo(254, 212); ctx.quadraticCurveTo(251, 198, 244, 193);
    ctx.moveTo(256, 212); ctx.quadraticCurveTo(260, 200, 266, 196);
    ctx.stroke();

    ctx.restore();
  }

  /* Curved text around a circular stamp arc */
  function drawArcText(ctx, text, cx, cy, radius, startAngle, endAngle, flipBottom) {
    const chars = String(text || "").split("");
    if (!chars.length) return;
    const totalArc = endAngle - startAngle;
    const step = chars.length > 1 ? totalArc / (chars.length - 1) : 0;
    ctx.save();
    for (let i = 0; i < chars.length; i++) {
      const a = startAngle + i * step;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.rotate(a + (flipBottom ? -Math.PI / 2 : Math.PI / 2));
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(chars[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  /* Tilted Circular Vintage Postmark Stamp with wavy cancellation lines */
  function drawCircularPostmark(ctx, cx, cy, radius, yearStr, subStr, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.19);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.84;

    // 3 wavy postal cancellation lines extending to the right
    ctx.lineWidth = 1.25;
    for (const dy of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(radius + 4, dy);
      ctx.quadraticCurveTo(radius + 13, dy - 4, radius + 22, dy);
      ctx.quadraticCurveTo(radius + 31, dy + 4, radius + 40, dy);
      ctx.stroke();
    }

    // Outer solid + inner dashed + center ring
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([2.5, 2.5]);
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 4.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.49, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = `700 7.2px ${FONT_MONO}`;
    drawArcText(ctx, `COLLIE PASTURE · ${yearStr}`, 0, 0, radius - 11, -Math.PI * 0.90, -Math.PI * 0.10, false);
    ctx.font = `700 6.6px ${FONT_MONO}`;
    drawArcText(ctx, subStr, 0, 0, radius - 11, Math.PI * 0.80, Math.PI * 0.20, true);

    drawPaw(ctx, 0, 0, radius * 0.56, color);
    ctx.restore();
  }

  function fitText(ctx, text, maxWidth) {
    const str = String(text || "");
    if (!str) return "";
    if (ctx.measureText(str).width <= maxWidth) return str;
    let lo = 0;
    let hi = str.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(str.slice(0, mid) + "…").width <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    return lo > 0 ? str.slice(0, lo) + "…" : "…";
  }

  function wrapTwoLines(ctx, text, maxWidth) {
    const str = String(text || "").trim();
    if (!str) return [];
    if (ctx.measureText(str).width <= maxWidth) return [str];
    if (str.includes(" ")) {
      const words = str.split(/\s+/);
      let line1 = "";
      let i = 0;
      for (; i < words.length; i++) {
        const cand = line1 ? `${line1} ${words[i]}` : words[i];
        if (ctx.measureText(cand).width <= maxWidth) line1 = cand;
        else break;
      }
      if (line1) return [line1, fitText(ctx, words.slice(i).join(" "), maxWidth)];
    }
    let cut = 1;
    for (let i = 1; i <= str.length; i++) {
      if (ctx.measureText(str.slice(0, i)).width <= maxWidth) cut = i;
      else break;
    }
    return [str.slice(0, cut), fitText(ctx, str.slice(cut), maxWidth)];
  }

  function renderCard(canvas, report, opts) {
    if (!canvas || !report) return;
    const I = window.WrappedI18n;
    const lang = opts.lang === "en" ? "en" : "zh";
    const theme = opts.theme === "dark" ? "dark" : "light";
    const pal = PALETTES[theme];

    canvas.width = LOGICAL_W * EXPORT_DPR;
    canvas.height = LOGICAL_H * EXPORT_DPR;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(EXPORT_DPR, EXPORT_DPR);
    ctx.textBaseline = "alphabetic";

    // Outer archival mat backdrop
    ctx.fillStyle = pal.backdrop;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Ticket geometry
    const tx = 24;
    const ty = 22;
    const tw = LOGICAL_W - 48;
    const th = LOGICAL_H - 44;
    const cutY1 = 86;
    const cutY2 = 666;
    const innerL = tx + 28;
    const innerR = tx + tw - 28;
    const innerW = innerR - innerL;
    const centerX = LOGICAL_W / 2;

    // Soft cast shadow behind perforated ticket
    ctx.save();
    ctx.shadowColor = theme === "dark" ? "rgba(0,0,0,0.55)" : "rgba(23,22,20,0.16)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    buildTicketPath(ctx, tx, ty, tw, th, cutY1, cutY2);
    ctx.fillStyle = pal.paper;
    ctx.fill();
    ctx.restore();

    // Clip interior for crisp texture, stars, and fine borders
    ctx.save();
    buildTicketPath(ctx, tx, ty, tw, th, cutY1, cutY2);
    ctx.clip();

    // Subtle deterministic paper grain dots (or pinpoint stars in dark theme)
    ctx.fillStyle = pal.grain;
    for (let gy = ty + 14; gy < ty + th - 10; gy += 20) {
      for (let gx = tx + 14; gx < tx + tw - 10; gx += 20) {
        ctx.fillRect(gx + ((gy * 7) % 5), gy + ((gx * 3) % 4), 1.2, 1.2);
      }
    }
    if (pal.starMode) {
      const stars = [
        [74, 134, 1.5], [116, 118, 1.1], [428, 118, 1.8], [462, 152, 1.3],
        [88, 256, 1.2], [452, 268, 1.5], [102, 575, 1.2], [442, 582, 1.4],
      ];
      ctx.fillStyle = pal.gold;
      for (const [sx, sy, sr] of stars) {
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Subtle double hairline frame inside the main body
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 12, cutY1 + 10, tw - 24, cutY2 - cutY1 - 20);

    const ov = report.overview || {};
    const rhythm = report.rhythm || {};
    const workers = report.workers || {};
    const topics = report.topics || {};
    const timers = report.timers || null;
    const tokens = report.tokens || null;
    const persona = report.persona || {};

    const isAll = report.year === "all";
    const yearNum = !isAll && /^\d{4}$/.test(String(report.year)) ? Number(report.year) : 2026;
    const yearShort = isAll ? "ALL" : String(yearNum);

    // ---------- Zone A · Boarding Pass Top Header ----------
    drawPaw(ctx, innerL + 7, 56, 14, pal.brand);
    ctx.fillStyle = pal.ink;
    ctx.font = `700 10px ${FONT_MONO}`;
    ctx.textAlign = "left";
    const boardingStr = isAll
      ? I.t(lang, "ticketBoardingAll")
      : I.t(lang, "ticketBoardingYear", { nextYear: yearNum + 1 });
    ctx.fillText(boardingStr, innerL + 20, 60);

    // Date span right-aligned
    const firstD = I.fmtDate(ov.first_date);
    const lastD = I.fmtDate(ov.last_date);
    const rangeStr = firstD && lastD ? `${firstD} — ${lastD.slice(5)}` : yearShort;
    ctx.textAlign = "right";
    ctx.fillStyle = pal.ink3;
    ctx.font = `600 9.5px ${FONT_MONO}`;
    ctx.fillText(rangeStr, innerR, 60);

    // Perforated dotted tear line #1
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.ruleStrong;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tx + 16, cutY1);
    ctx.lineTo(tx + tw - 16, cutY1);
    ctx.stroke();
    ctx.restore();

    // ---------- Zone B · Border Collie Illustration + Circular Postmark ----------
    drawCollieIllustration(ctx, centerX - 10, 198, 0.78, pal);
    drawCircularPostmark(
      ctx,
      innerR - 58,
      146,
      40,
      yearShort,
      report.privacy_mode ? "PRIVACY SEALED" : "VERIFIED LOCAL",
      report.privacy_mode ? pal.stamp : (theme === "dark" ? pal.brand : pal.stamp)
    );

    if (report.privacy_mode) {
      // Crisp rubber-stamp privacy pill on upper-left of hero area
      ctx.save();
      ctx.translate(innerL + 4, 114);
      ctx.rotate(-0.06);
      const pTxt = I.t(lang, "ticketPrivacyStamp");
      ctx.font = `700 8.5px ${FONT_MONO}`;
      const pw = ctx.measureText(pTxt).width + 14;
      ctx.fillStyle = pal.stampSoft;
      ctx.fillRect(0, 0, pw, 18);
      ctx.strokeStyle = pal.stamp;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(0, 0, pw, 18);
      ctx.fillStyle = pal.stamp;
      ctx.textAlign = "left";
      ctx.fillText(pTxt, 7, 12.2);
      ctx.restore();
    }

    // ---------- Zone C · Giant Serif Annual Title + Dog Postcard Note ----------
    ctx.textAlign = "center";
    ctx.fillStyle = pal.brandInk;
    ctx.font = `700 9.5px ${FONT_MONO}`;
    ctx.fillText(I.t(lang, "ticketRankEyebrow"), centerX, 314);

    const personaTitle = (lang === "en" ? persona.title_en : persona.title_zh) || "Collie Shepherd";
    let titleSize = lang === "en" ? 34 : 42;
    ctx.font = `700 ${titleSize}px ${FONT_SERIF}`;
    while (titleSize > 24 && ctx.measureText(personaTitle).width > innerW - 12) {
      titleSize -= 2;
      ctx.font = `700 ${titleSize}px ${FONT_SERIF}`;
    }
    ctx.fillStyle = pal.ink;
    ctx.fillText(fitText(ctx, personaTitle, innerW), centerX, 360);

    // Subtle botanical ornament rule under title
    ctx.strokeStyle = pal.gold;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(centerX - 46, 374);
    ctx.lineTo(centerX - 10, 374);
    ctx.moveTo(centerX + 10, 374);
    ctx.lineTo(centerX + 46, 374);
    ctx.stroke();
    drawSparkle(ctx, centerX, 374, 3.6, pal.gold);

    // Dog's warm 1-2 line hand-journal caption
    const dogNote = I.buildTicketDogNote(report, lang);
    ctx.fillStyle = pal.ink2;
    ctx.font = `500 12.5px ${FONT_SANS}`;
    const noteLines = wrapTwoLines(ctx, dogNote, innerW - 18);
    let ny = 398;
    for (const line of noteLines) {
      ctx.fillText(line, centerX, ny);
      ny += 18;
    }

    // ---------- Zone D · Fine-Ruled Train-Ticket Ledger (ZERO gray boxes!) ----------
    const ledgerTop = 432;
    const ledgerBot = 516;
    ctx.strokeStyle = pal.ruleStrong;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(innerL, ledgerTop);
    ctx.lineTo(innerR, ledgerTop);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(innerL, ledgerTop + 3);
    ctx.lineTo(innerR, ledgerTop + 3);
    ctx.moveTo(innerL, ledgerBot);
    ctx.lineTo(innerR, ledgerBot);
    ctx.stroke();

    const streakDays = (ov.longest_streak && ov.longest_streak.days) || 0;
    const cols = [
      {
        label: I.t(lang, "ticketKpiDays"),
        val: I.fmtInt(ov.span_days || 0),
        sub: lang === "en" ? `${I.fmtInt(ov.active_days || 0)} active` : `活跃 ${I.fmtInt(ov.active_days || 0)} 天`,
      },
      {
        label: I.t(lang, "ticketKpiMsgs"),
        val: I.fmtInt(ov.total_messages || 0),
        sub: lang === "en" ? `${I.fmtInt(ov.user_messages || 0)} / ${I.fmtInt(ov.collie_messages || 0)}` : `你 ${I.fmtInt(ov.user_messages || 0)} · 狗 ${I.fmtInt(ov.collie_messages || 0)}`,
      },
      workers.total > 0
        ? {
            label: I.t(lang, "ticketKpiSheep"),
            val: I.fmtInt(workers.total),
            sub: lang === "en" ? `${I.fmtInt(workers.completed || 0)} done` : `完赛 ${I.fmtInt(workers.completed || 0)} 只`,
          }
        : {
            label: lang === "en" ? "TOPICS" : "牧场路牌",
            val: I.fmtInt(topics.total || 0),
            sub: lang === "en" ? "tracked" : "独立话题",
          },
      (workers.max_concurrent || 0) >= 2
        ? {
            label: I.t(lang, "ticketKpiPeak"),
            val: `${workers.max_concurrent}×`,
            sub: streakDays >= 2 ? (lang === "en" ? `${streakDays}d streak` : `连跑 ${streakDays} 天`) : (lang === "en" ? "parallel" : "同场齐跑"),
          }
        : {
            label: I.t(lang, "ticketKpiStreak"),
            val: `${streakDays}${lang === "en" ? "d" : "天"}`,
            sub: lang === "en" ? "best run" : "连续相伴",
          },
    ];

    const colW = innerW / cols.length;
    cols.forEach((col, idx) => {
      const cxCol = innerL + colW * idx + colW / 2;
      if (idx > 0) {
        ctx.strokeStyle = pal.rule;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerL + colW * idx, ledgerTop + 12);
        ctx.lineTo(innerL + colW * idx, ledgerBot - 10);
        ctx.stroke();
      }
      ctx.textAlign = "center";
      ctx.fillStyle = pal.ink3;
      ctx.font = `600 9px ${FONT_MONO}`;
      ctx.fillText(col.label, cxCol, ledgerTop + 21);

      let vSize = 25;
      ctx.font = `700 ${vSize}px ${FONT_SERIF}`;
      while (vSize > 16 && ctx.measureText(col.val).width > colW - 10) {
        vSize -= 2;
        ctx.font = `700 ${vSize}px ${FONT_SERIF}`;
      }
      ctx.fillStyle = idx === 3 ? pal.stamp : pal.ink;
      ctx.fillText(col.val, cxCol, ledgerTop + 53);

      ctx.fillStyle = pal.ink3;
      ctx.font = `500 9px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, col.sub, colW - 8), cxCol, ledgerBot - 10);
    });

    // Quiet single-line factual ribbon underneath ledger (timers / busiest / latest / tokens)
    const microNotes = [];
    if (timers && timers.fires_total > 0) {
      microNotes.push(lang === "en" ? `${I.fmtInt(timers.fires_total)} routines` : `巡检 ${I.fmtInt(timers.fires_total)} 次`);
    }
    if (ov.busiest_day && ov.busiest_day.date) {
      microNotes.push(lang === "en" ? `Peak day ${I.fmtShortMD(ov.busiest_day.date)}` : `最忙 ${I.fmtShortMD(ov.busiest_day.date)}`);
    }
    if (rhythm.latest_night && rhythm.latest_night.time) {
      microNotes.push(lang === "en" ? `Late ${rhythm.latest_night.time}` : `最晚 ${rhythm.latest_night.time}`);
    }
    if (tokens && tokens.total_tokens > 0 && microNotes.length < 4) {
      microNotes.push(`${I.fmtCompactTokens(tokens.total_tokens)} tok`);
    }
    if (microNotes.length) {
      ctx.textAlign = "center";
      ctx.fillStyle = pal.ink2;
      ctx.font = `500 10px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, microNotes.join("  ·  "), innerW), centerX, 537);
    }

    // ---------- Zone E · 24-Hour Pasture Mountain Skyline Silhouette ----------
    const skyHeaderY = 562;
    ctx.textAlign = "left";
    ctx.fillStyle = pal.ink3;
    ctx.font = `700 9px ${FONT_MONO}`;
    ctx.fillText(I.t(lang, "ticketSkylineTitle"), innerL, skyHeaderY);

    if (rhythm.peak_hour != null) {
      ctx.textAlign = "right";
      ctx.fillStyle = pal.brandInk;
      ctx.font = `700 9.5px ${FONT_MONO}`;
      ctx.fillText(I.t(lang, "ticketPeakTag", { hour: I.fmtHour(rhythm.peak_hour) }), innerR, skyHeaderY);
    }

    const hourly = Array.isArray(rhythm.hourly) && rhythm.hourly.length === 24
      ? rhythm.hourly
      : new Array(24).fill(0);
    const maxH = Math.max(1, ...hourly);
    const baseLineY = 634;
    const ridgeTopY = 582;

    const pts = [];
    for (let h = 0; h < 24; h++) {
      const px = innerL + (h / 23) * innerW;
      const ratio = (hourly[h] || 0) / maxH;
      const py = baseLineY - 5 - Math.pow(ratio, 0.86) * (baseLineY - 5 - ridgeTopY);
      pts.push([px, py]);
    }

    // Smooth mountain curve path helper
    const traceSpline = () => {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
        const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
        const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
        const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
      }
    };

    const ridgeGrad = ctx.createLinearGradient(0, ridgeTopY, 0, baseLineY);
    ridgeGrad.addColorStop(0, pal.brandFillTop);
    ridgeGrad.addColorStop(1, pal.brandFillBot);

    ctx.beginPath();
    traceSpline();
    ctx.lineTo(innerR, baseLineY);
    ctx.lineTo(innerL, baseLineY);
    ctx.closePath();
    ctx.fillStyle = ridgeGrad;
    ctx.fill();

    ctx.beginPath();
    traceSpline();
    ctx.strokeStyle = pal.brand;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.stroke();

    // Sun or Crescent Moon above peak_hour
    if (rhythm.peak_hour != null && pts[rhythm.peak_hour] && hourly[rhythm.peak_hour] > 0) {
      const [px, py] = pts[rhythm.peak_hour];
      const cySky = Math.max(skyHeaderY + 12, py - 15);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = pal.stamp;
      ctx.fill();

      const isNight = rhythm.peak_hour >= 19 || rhythm.peak_hour <= 5;
      ctx.save();
      ctx.translate(px, cySky);
      ctx.fillStyle = pal.gold;
      if (isNight) {
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0.35, Math.PI * 1.65, false);
        ctx.arc(3, -1.5, 5, Math.PI * 1.48, 0.52, true);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Horizon baseline + ticks
    ctx.strokeStyle = pal.rule;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerL, baseLineY);
    ctx.lineTo(innerR, baseLineY);
    ctx.stroke();

    ctx.fillStyle = pal.ink3;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    for (const tk of [0, 6, 12, 18, 23]) {
      const lx = innerL + (tk / 23) * innerW;
      ctx.textAlign = tk === 0 ? "left" : (tk === 23 ? "right" : "center");
      ctx.fillText(String(tk).padStart(2, "0"), lx, baseLineY + 13);
    }

    // ---------- Zone F · Perforated Bottom Ticket Stub ----------
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.ruleStrong;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tx + 16, cutY2);
    ctx.lineTo(tx + tw - 16, cutY2);
    ctx.stroke();
    ctx.restore();

    // Left stub: Engine MVP emblem + local-only colophon
    const engines = Array.isArray(workers.engines) ? workers.engines : [];
    ctx.textAlign = "left";
    if (engines.length > 0) {
      const mvp = engines[0];
      ctx.fillStyle = pal.goldInk;
      ctx.font = `700 8.5px ${FONT_MONO}`;
      ctx.fillText(I.t(lang, "ticketEngineTag"), innerL, 690);
      ctx.fillStyle = pal.ink;
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillText(fitText(ctx, `${mvp.name} · ${mvp.share}%`, innerW * 0.55), innerL, 707);
    } else {
      ctx.fillStyle = pal.brandInk;
      ctx.font = `700 9px ${FONT_MONO}`;
      ctx.fillText(I.t(lang, "ticketDirectTag"), innerL, 694);
    }
    ctx.fillStyle = pal.ink3;
    ctx.font = `500 8.5px ${FONT_MONO}`;
    ctx.fillText(I.t(lang, "ticketLocalTag"), innerL, 723);

    // Right stub: Vintage decorative mini-barcode + bold NO. 2026
    const bcWidths = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2];
    let bx = innerR - 46;
    ctx.fillStyle = pal.ink;
    ctx.globalAlpha = 0.72;
    for (let i = 0; i < bcWidths.length; i++) {
      if (i % 2 === 0) ctx.fillRect(bx, 681, bcWidths[i], 14);
      bx += bcWidths[i] + 1.4;
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = "right";
    ctx.fillStyle = pal.stamp;
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillText(`${I.t(lang, "ticketNoPrefix")} ${yearShort}`, innerR, 717);

    ctx.restore(); // end interior clip

    // Crisp outer ticket edge stroke
    buildTicketPath(ctx, tx, ty, tw, th, cutY1, cutY2);
    ctx.strokeStyle = pal.ruleStrong;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.restore();
  }

  function exportCanvasPng(canvas, filename) {
    return new Promise((resolve, reject) => {
      if (!canvas) {
        reject(new Error("missing canvas"));
        return;
      }
      const trigger = (url, revoke) => {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => {
          a.remove();
          if (revoke) URL.revokeObjectURL(url);
        }, 1500);
        resolve(true);
      };

      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((blob) => {
          if (!blob || blob.size === 0) {
            try {
              trigger(canvas.toDataURL("image/png"), false);
            } catch (err) {
              reject(err);
            }
            return;
          }
          const url = URL.createObjectURL(blob);
          trigger(url, true);
        }, "image/png");
      } else {
        try {
          trigger(canvas.toDataURL("image/png"), false);
        } catch (err) {
          reject(err);
        }
      }
    });
  }

  window.WrappedCard = {
    LOGICAL_W,
    LOGICAL_H,
    EXPORT_DPR,
    renderCard,
    exportCanvasPng,
  };
})();
