/* Bespoke hand-crafted Border Collie & Pasture Yearbook SVG illustrations.
 * Pure inline SVG DOM builders — zero external assets, adaptive to light cotton-paper
 * & dark starlight-night CSS variables, zero native color emoji.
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

  /* Classic Collie Pawprint — crisp organic pads */
  function pawSvg(size = 18, extraClass = "") {
    return el("svg", {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      "aria-hidden": "true",
      class: `svg-ico${extraClass ? " " + extraClass : ""}`,
    }, [
      el("ellipse", { cx: "6.0", cy: "10.0", rx: "2.1", ry: "2.8", transform: "rotate(-20 6 10)", fill: "currentColor" }),
      el("ellipse", { cx: "10.1", cy: "6.7", rx: "2.1", ry: "2.9", transform: "rotate(-7 10.1 6.7)", fill: "currentColor" }),
      el("ellipse", { cx: "14.3", cy: "6.8", rx: "2.1", ry: "2.9", transform: "rotate(8 14.3 6.8)", fill: "currentColor" }),
      el("ellipse", { cx: "18.2", cy: "10.2", rx: "2.0", ry: "2.7", transform: "rotate(21 18.2 10.2)", fill: "currentColor" }),
      el("path", {
        d: "M12 11.4c-2.6 0-5.1 2.2-5.4 4.8-.2 1.9 1.2 3.1 2.9 3.1 1.1 0 1.8-.4 2.5-.4s1.4.4 2.5.4c1.7 0 3.1-1.2 2.9-3.1-.3-2.6-2.8-4.8-5.4-4.8z",
        fill: "currentColor",
      }),
    ]);
  }

  /* Brand Collie Crest (small navbar mark) */
  function collieCrestSvg(size = 22) {
    return el("svg", {
      viewBox: "0 0 64 64",
      width: size,
      height: size,
      "aria-hidden": "true",
      class: "svg-ico",
    }, [
      el("path", { d: "M17 28 L12 12 Q19 9 26 20 Z", fill: "var(--dog-coat)" }),
      el("path", { d: "M47 28 L52 12 Q45 9 38 20 Z", fill: "var(--dog-coat)" }),
      el("ellipse", { cx: "32", cy: "34", rx: "16.5", ry: "15", fill: "var(--dog-coat)" }),
      el("path", {
        d: "M32 19 C30 25 29 29 24 34 C20 38 22 47 32 48 C42 47 44 38 40 34 C35 29 34 25 32 19 Z",
        fill: "var(--dog-white)",
      }),
      el("circle", { cx: "24.5", cy: "32", r: "2.1", fill: "var(--dog-white)" }),
      el("circle", { cx: "24.8", cy: "32", r: "1.2", fill: "var(--dog-coat)" }),
      el("circle", { cx: "39.5", cy: "32", r: "2.1", fill: "var(--dog-white)" }),
      el("circle", { cx: "39.2", cy: "32", r: "1.2", fill: "var(--dog-coat)" }),
      el("ellipse", { cx: "32", cy: "38.2", rx: "3.2", ry: "2.3", fill: "var(--dog-coat)" }),
      el("path", {
        d: "M28.2 42.4 Q32 45.6 35.8 42.4",
        fill: "none",
        stroke: "var(--dog-coat)",
        "stroke-width": "1.7",
        "stroke-linecap": "round",
      }),
      el("path", { d: "M20 48 Q32 54 44 48 L36 56 Q32 58 28 56 Z", fill: "var(--brand)" }),
      el("circle", { cx: "32", cy: "53.2", r: "2.1", fill: "var(--stamp)" }),
    ]);
  }

  /* 4-point decorative star sparkle helper */
  function starSparkle(cx, cy, r, cls) {
    const k = r * 0.28;
    const d = [
      `M ${cx} ${cy - r}`,
      `Q ${cx + k} ${cy - k} ${cx + r} ${cy}`,
      `Q ${cx + k} ${cy + k} ${cx} ${cy + r}`,
      `Q ${cx - k} ${cy + k} ${cx - r} ${cy}`,
      `Q ${cx - k} ${cy - k} ${cx} ${cy - r} Z`,
    ].join(" ");
    return el("path", { d, class: cls });
  }

  /* Act 1 Hero: Sitting Border Collie welcoming you on a botanical pasture knoll */
  function collieSittingWelcomeSvg(label) {
    return el("svg", {
      viewBox: "0 0 320 248",
      class: "illus-svg illus-cover-collie",
      role: "img",
      "aria-label": label || "Border Collie sitting on a meadow hill",
    }, [
      el("title", null, [label || "Border Collie sitting on a meadow hill"]),
      // Warm sun / moon halo behind Collie
      el("circle", { cx: "160", cy: "118", r: "84", class: "ill-halo" }),
      el("circle", { cx: "160", cy: "118", r: "94", class: "ill-halo-ring" }),

      // Twinkling botanical / starlight accents
      starSparkle(74, 62, 6, "ill-sparkle"),
      starSparkle(248, 72, 5, "ill-sparkle"),
      starSparkle(232, 42, 3.2, "ill-sparkle-soft"),
      el("circle", { cx: "88", cy: "42", r: "2", class: "ill-sparkle-soft" }),
      el("circle", { cx: "260", cy: "106", r: "1.8", class: "ill-sparkle-soft" }),

      // Rolling meadow knolls
      el("path", { d: "M 18 214 Q 160 166 302 214 L 302 234 Q 160 218 18 234 Z", class: "ill-hill-back" }),
      el("path", { d: "M 8 220 Q 160 186 312 220", class: "ill-hill-line" }),

      // Ground shadow under Collie
      el("ellipse", { cx: "158", cy: "204", rx: "62", ry: "9", class: "ill-shadow" }),

      // Feathered Border Collie tail (black base + fluffy white tip)
      el("path", {
        d: "M 186 188 C 218 190 240 168 234 140 C 231 127 220 128 218 140 C 216 154 205 168 184 170 Z",
        class: "ill-coat",
      }),
      el("path", {
        d: "M 234 140 C 231 127 220 128 218 140 C 217 146 221 151 227 151 C 233 151 236 146 234 140 Z",
        class: "ill-white",
      }),
      el("path", {
        d: "M 186 188 C 218 190 240 168 234 140 C 231 127 220 128 218 140 C 216 154 205 168 184 170",
        class: "ill-ink-stroke",
      }),

      // Sitting body & back haunch (black Collie coat)
      el("path", {
        d: "M 136 116 C 170 116 198 144 196 182 C 195 196 184 202 168 202 L 122 202 C 110 202 106 186 112 164 C 116 144 120 118 136 116 Z",
        class: "ill-coat",
      }),
      // Tucked hind leg contour + white hind paw
      el("path", {
        d: "M 164 156 C 180 158 190 174 186 192",
        class: "ill-coat-highlight",
      }),
      el("ellipse", { cx: "178", cy: "199", rx: "11", ry: "5.5", class: "ill-white-stroke" }),

      // Lush white Border Collie chest ruff / mane
      el("path", {
        d: "M 116 116 C 110 132 109 152 117 166 C 122 172 130 174 138 176 C 148 174 157 166 160 152 C 164 136 161 122 154 114 Z",
        class: "ill-white",
      }),
      // Delicate fur-ruff strokes
      el("path", {
        d: "M 115 138 Q 123 145 119 154 M 156 136 Q 149 144 153 152",
        class: "ill-ink-thin",
      }),

      // Left front leg (upper black + white Collie sock + paw)
      el("path", {
        d: "M 122 152 L 118 196 Q 118 204 128 204 Q 136 204 136 196 L 136 156",
        class: "ill-white-stroke",
      }),
      // Right front leg
      el("path", {
        d: "M 142 154 L 142 196 Q 142 204 152 204 Q 160 204 160 196 L 157 154",
        class: "ill-white-stroke",
      }),
      // Toe ticks
      el("path", {
        d: "M 123 200 L 123 203 M 128 200 L 128 203 M 148 200 L 148 203 M 153 200 L 153 203",
        class: "ill-ink-thin",
      }),

      // Pasture Green bandana kerchief + Vermilion/Gold collar tag
      el("path", {
        d: "M 116 114 Q 138 127 161 114 L 150 134 Q 138 140 126 134 Z",
        class: "ill-bandana",
      }),
      el("path", {
        d: "M 118 115 Q 138 125 159 115",
        class: "ill-bandana-trim",
      }),
      el("circle", { cx: "138", cy: "132", r: "4.4", class: "ill-gold-medal" }),
      el("circle", { cx: "138", cy: "132", r: "1.6", class: "ill-stamp-fill" }),

      // Head group (slight charming head tilt!)
      el("g", { transform: "rotate(-4 138 84)" }, [
        // Left perked semi-tipped Border Collie ear
        el("path", {
          d: "M 112 66 L 98 34 Q 104 24 118 34 L 129 52 Z",
          class: "ill-coat",
        }),
        el("path", {
          d: "M 109 56 L 103 38 Q 108 33 116 40 L 122 52 Z",
          class: "ill-ear-inner",
        }),
        // Right inquisitive slightly folded Collie ear
        el("path", {
          d: "M 156 54 L 173 30 Q 186 32 182 48 L 168 68 Z",
          class: "ill-coat",
        }),
        el("path", {
          d: "M 161 56 L 172 40 Q 178 41 175 49 L 166 61 Z",
          class: "ill-ear-inner",
        }),

        // Head dome (black Border Collie mask)
        el("path", {
          d: "M 106 82 C 106 58 122 48 140 48 C 158 48 172 60 172 82 C 172 103 158 116 140 116 C 122 116 106 103 106 82 Z",
          class: "ill-coat",
        }),

        // Classic white forehead blaze widening into fluffy muzzle & cheeks
        el("path", {
          d: "M 140 49 C 136 60 135 70 128 79 C 117 85 114 97 121 107 C 127 114 134 116 140 116 C 146 116 153 114 159 107 C 166 97 163 85 152 79 C 145 70 144 60 140 49 Z",
          class: "ill-white",
        }),
        // Subtle fluffy cheek tufts
        el("path", {
          d: "M 107 88 Q 102 93 108 97 M 171 88 Q 176 93 170 97",
          class: "ill-ink-stroke",
        }),

        // Warm intelligent eyes with white sclera ring & bright catchlight
        el("circle", { cx: "124", cy: "77", r: "4.6", class: "ill-white" }),
        el("circle", { cx: "124.6", cy: "77", r: "3.1", class: "ill-eye-pupil" }),
        el("circle", { cx: "123.3", cy: "75.5", r: "1.2", class: "ill-white" }),

        el("circle", { cx: "155", cy: "77", r: "4.6", class: "ill-white" }),
        el("circle", { cx: "154.4", cy: "77", r: "3.1", class: "ill-eye-pupil" }),
        el("circle", { cx: "153.2", cy: "75.5", r: "1.2", class: "ill-white" }),

        // Expressive little tan/gold eyebrow dots (signature Collie charm)
        el("ellipse", { cx: "123", cy: "68", rx: "3.2", ry: "1.6", transform: "rotate(-12 123 68)", class: "ill-brow-dot" }),
        el("ellipse", { cx: "156", cy: "68", rx: "3.2", ry: "1.6", transform: "rotate(12 156 68)", class: "ill-brow-dot" }),

        // Cute soft pink/vermilion cheek blush hints
        el("ellipse", { cx: "121", cy: "94", rx: "4.4", ry: "2.2", class: "ill-blush" }),
        el("ellipse", { cx: "159", cy: "94", rx: "4.4", ry: "2.2", class: "ill-blush" }),

        // Nose & gentle happy smile
        el("path", {
          d: "M 134 88 Q 140 85 146 88 Q 146 94 140 95 Q 134 94 134 88 Z",
          class: "ill-eye-pupil",
        }),
        el("ellipse", { cx: "138.5", cy: "88.5", rx: "1.5", ry: "0.8", class: "ill-nose-shine" }),
        el("path", {
          d: "M 140 95 L 140 99 M 132 100 Q 136 105 140 99 Q 144 105 148 100",
          class: "ill-ink-mouth",
        }),
        // Tiny joyful tongue peek
        el("path", {
          d: "M 136.5 102.5 Q 140 109.5 143.5 102.5 Z",
          class: "ill-tongue",
        }),
      ]),

      // Foreground botanical grass blades & tiny meadow clover flowers
      el("g", { class: "ill-botanical" }, [
        el("path", { d: "M 54 214 Q 51 200 44 194 M 56 214 Q 58 202 64 196 M 55 214 L 55 198" }),
        el("path", { d: "M 254 212 Q 251 198 244 193 M 256 212 Q 260 200 266 196" }),
        el("path", { d: "M 92 208 Q 90 198 86 194 M 94 208 Q 97 200 100 196" }),
      ]),
      // Tiny meadow daisies
      el("circle", { cx: "76", cy: "205", r: "3.2", class: "ill-white-stroke-thin" }),
      el("circle", { cx: "76", cy: "205", r: "1.2", class: "ill-gold-fill" }),
      el("circle", { cx: "238", cy: "204", r: "2.8", class: "ill-white-stroke-thin" }),
      el("circle", { cx: "238", cy: "204", r: "1.1", class: "ill-gold-fill" }),
    ]);
  }

  /* Reusable group: Fluffy Cloud Sheep (placed at x,y with scale & pose variant 0..3) */
  function fluffySheepGroup(x, y, scale, variant) {
    const hopDy = variant % 2 === 0 ? -4 : 0;
    const tilt = variant === 1 ? -4 : (variant === 2 ? 3 : (variant === 3 ? -2 : 1));
    const g = el("g", {
      transform: `translate(${x.toFixed(1)} ${(y + hopDy).toFixed(1)}) scale(${scale.toFixed(2)}) rotate(${tilt})`,
      class: "ill-sheep",
    });

    // Subtle ground hop shadow
    g.appendChild(el("ellipse", { cx: "0", cy: String(22 - hopDy * 0.6), rx: "18", ry: "3.6", class: "ill-shadow-soft" }));

    // Tiny speed dust puff behind bounding sheep
    if (variant === 0 || variant === 3) {
      g.appendChild(el("circle", { cx: "-25", cy: "15", r: "2.6", class: "ill-dust" }));
      g.appendChild(el("circle", { cx: "-30", cy: "17", r: "1.7", class: "ill-dust" }));
    }

    // 4 lively trotting/bounding legs
    const legs = variant % 2 === 0
      ? [[-12, 11, -16, 20], [-5, 12, -2, 21], [5, 12, 10, 20], [11, 10, 17, 18]]
      : [[-11, 11, -9, 21], [-4, 12, -8, 20], [6, 12, 4, 21], [12, 11, 15, 20]];
    for (const [x1, y1, x2, y2] of legs) {
      g.appendChild(el("line", {
        x1, y1, x2, y2,
        class: "ill-sheep-leg",
      }));
    }

    // Fluffy scalloped cloud wool body
    g.appendChild(el("path", {
      d: "M -18 2 C -22 -4 -17 -12 -10 -11 C -7 -17 2 -18 6 -12 C 13 -15 20 -9 17 -2 C 21 3 17 11 10 10 C 6 14 -3 14 -7 10 C -14 12 -21 7 -18 2 Z",
      class: "ill-sheep-wool",
    }));
    // Inner wool curl detail
    g.appendChild(el("path", {
      d: "M -8 -3 Q -4 -7 0 -3 M 2 2 Q 6 -1 9 2",
      class: "ill-sheep-curl",
    }));

    // Cute charcoal sheep head & floppy ears facing right
    g.appendChild(el("ellipse", { cx: "16", cy: "-4", rx: "4.6", ry: "2.2", transform: "rotate(-32 16 -4)", class: "ill-sheep-face" }));
    g.appendChild(el("ellipse", { cx: "24", cy: "-2", rx: "4.2", ry: "2.0", transform: "rotate(26 24 -2)", class: "ill-sheep-face" }));
    g.appendChild(el("ellipse", { cx: "20", cy: "0", rx: "6.8", ry: "5.8", class: "ill-sheep-face" }));
    // Forehead wool puff
    g.appendChild(el("circle", { cx: "18.5", cy: "-5.5", r: "3.2", class: "ill-sheep-wool-puff" }));
    // Bright dot eye
    g.appendChild(el("circle", { cx: "22.2", cy: "-0.8", r: "1.15", class: "ill-white" }));

    return g;
  }

  /* Reusable group: Dynamic Leaping Border Collie herding forward (facing right) */
  function collieLeapingGroup(x, y, scale) {
    const g = el("g", {
      transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${scale.toFixed(2)})`,
      class: "ill-leaping-collie",
    });

    // Motion ground shadow & breeze lines
    g.appendChild(el("ellipse", { cx: "0", cy: "34", rx: "44", ry: "6.5", class: "ill-shadow" }));
    g.appendChild(el("path", { d: "M -66 10 L -50 10 M -72 18 L -56 18", class: "ill-breeze" }));

    // Streaming feathered tail (black + white tip)
    g.appendChild(el("path", {
      d: "M -34 2 C -54 -4 -66 2 -68 12 C -58 14 -45 12 -32 9 Z",
      class: "ill-coat",
    }));
    g.appendChild(el("path", {
      d: "M -58 3 C -64 4 -67 8 -68 12 C -62 13 -56 12 -52 10 Z",
      class: "ill-white",
    }));

    // Back legs pushing off
    g.appendChild(el("path", { d: "M -28 8 L -44 26 L -38 29 L -20 14", class: "ill-coat" }));
    g.appendChild(el("ellipse", { cx: "-42", cy: "28", rx: "4.8", ry: "2.8", class: "ill-white-stroke-thin" }));
    g.appendChild(el("path", { d: "M -18 11 L -26 28 L -19 29 L -11 13", class: "ill-coat" }));
    g.appendChild(el("ellipse", { cx: "-23", cy: "29", rx: "4.6", ry: "2.6", class: "ill-white-stroke-thin" }));

    // Stretched agile Collie torso
    g.appendChild(el("path", {
      d: "M -34 4 C -20 -10 8 -10 26 -4 C 34 0 34 12 24 16 C 8 20 -18 18 -34 12 Z",
      class: "ill-coat",
    }));
    // White underside & fluffy neck ruff
    g.appendChild(el("path", {
      d: "M 8 -2 C 20 -4 32 0 32 10 C 28 18 14 20 4 14 Z",
      class: "ill-white",
    }));

    // Front legs leaping forward with white socks
    g.appendChild(el("path", { d: "M 22 10 L 42 22 L 38 26 L 16 16", class: "ill-white-stroke-thin" }));
    g.appendChild(el("path", { d: "M 26 6 L 48 12 L 45 17 L 23 12", class: "ill-white-stroke-thin" }));

    // Fluttering Vermilion bandana
    g.appendChild(el("path", {
      d: "M 18 -5 Q 28 3 34 -3 L 22 11 L 12 4 Z",
      class: "ill-stamp-fill",
    }));
    g.appendChild(el("path", {
      d: "M 14 -3 L 2 -8 L 6 -1 Z",
      class: "ill-stamp-fill",
    }));

    // Alert Collie head facing right
    g.appendChild(el("path", {
      d: "M 24 -14 L 16 -28 Q 22 -32 30 -20 Z",
      class: "ill-coat",
    }));
    g.appendChild(el("path", {
      d: "M 32 -16 L 28 -30 Q 35 -31 39 -18 Z",
      class: "ill-coat",
    }));
    g.appendChild(el("path", {
      d: "M 24 -8 C 24 -20 38 -22 47 -15 L 58 -10 Q 60 -5 54 -2 L 42 2 C 32 4 24 0 24 -8 Z",
      class: "ill-coat",
    }));
    // White muzzle & blaze
    g.appendChild(el("path", {
      d: "M 42 -13 L 58 -10 Q 60 -5 54 -2 L 40 1 Q 36 -5 42 -13 Z",
      class: "ill-white",
    }));
    // Eye, nose, happy open run grin
    g.appendChild(el("circle", { cx: "39.5", cy: "-11.5", r: "2.3", class: "ill-white" }));
    g.appendChild(el("circle", { cx: "40.1", cy: "-11.5", r: "1.3", class: "ill-eye-pupil" }));
    g.appendChild(el("circle", { cx: "57.5", cy: "-8.2", r: "2.5", class: "ill-eye-pupil" }));
    g.appendChild(el("path", { d: "M 47 -3 Q 51 1 54 -3", class: "ill-tongue" }));

    return g;
  }

  /* Act 4 Peer Vignette: Two Collies touching noses over a wooden pasture fence */
  function twoColliesNoseBoopSvg(label) {
    return el("svg", {
      viewBox: "0 0 360 154",
      class: "illus-svg illus-peers-boop",
      role: "img",
      "aria-label": label || "Two Border Collies touching noses across a pasture fence",
    }, [
      el("title", null, [label || "Two Border Collies touching noses across a pasture fence"]),
      // Soft rolling pasture ground
      el("path", { d: "M 12 138 Q 180 120 348 138", class: "ill-hill-line" }),
      // Low wooden pasture fence in the center
      el("rect", { x: "174", y: "94", width: "12", height: "42", rx: "2.5", class: "ill-wood-post" }),
      el("path", { d: "M 136 106 L 224 106 M 136 120 L 224 120", class: "ill-wood-rail" }),

      // Sparkle & floating envelope above their touching noses!
      starSparkle(180, 42, 6.5, "ill-sparkle"),
      starSparkle(164, 52, 3.2, "ill-sparkle-soft"),
      starSparkle(196, 52, 3.2, "ill-sparkle-soft"),
      el("g", { transform: "translate(167 16) rotate(-4)" }, [
        el("rect", { x: "0", y: "0", width: "26", height: "17", rx: "2.5", class: "ill-letter" }),
        el("path", { d: "M 1 2 L 13 10 L 25 2", class: "ill-ink-thin" }),
        el("circle", { cx: "13", cy: "10", r: "2.2", class: "ill-stamp-fill" }),
      ]),

      // Left Collie (leaning right, Pasture Green kerchief)
      el("g", { transform: "translate(106 86)" }, [
        // Wagging tail
        el("path", { d: "M -44 36 C -64 30 -70 14 -62 4 C -56 10 -50 22 -38 26 Z", class: "ill-coat" }),
        el("path", { d: "M -62 4 C -66 9 -65 15 -61 17 C -57 14 -57 8 -62 4 Z", class: "ill-white" }),
        // Body
        el("path", { d: "M -44 46 C -48 16 -26 2 4 4 C 24 6 32 22 28 46 Z", class: "ill-coat" }),
        // White ruff & front paw
        el("path", { d: "M 4 6 C 22 8 30 22 26 46 L 6 46 C 4 30 0 18 4 6 Z", class: "ill-white" }),
        el("ellipse", { cx: "22", cy: "46", rx: "9", ry: "4.5", class: "ill-white-stroke-thin" }),
        // Kerchief
        el("path", { d: "M 6 6 Q 18 14 28 8 L 19 22 Z", class: "ill-bandana" }),
        // Ear + Head leaning toward center
        el("path", { d: "M 14 -14 L 4 -34 Q 14 -38 24 -22 Z", class: "ill-coat" }),
        el("path", { d: "M 8 -2 C 8 -20 26 -24 40 -14 L 62 -8 Q 66 -2 58 3 L 36 8 C 20 10 8 8 8 -2 Z", class: "ill-coat" }),
        el("path", { d: "M 36 -11 L 62 -8 Q 66 -2 58 3 L 34 6 Q 31 -2 36 -11 Z", class: "ill-white" }),
        el("circle", { cx: "31", cy: "-9", r: "2.8", class: "ill-white" }),
        el("circle", { cx: "31.8", cy: "-9", r: "1.6", class: "ill-eye-pupil" }),
        el("circle", { cx: "62.5", cy: "-5.5", r: "3.2", class: "ill-eye-pupil" }),
        el("path", { d: "M 48 1 Q 53 4 57 1", class: "ill-ink-mouth" }),
      ]),

      // Right Neighbor Collie (mirrored, Wheat Gold kerchief)
      el("g", { transform: "translate(254 86) scale(-1 1)" }, [
        el("path", { d: "M -44 36 C -64 30 -70 14 -62 4 C -56 10 -50 22 -38 26 Z", class: "ill-coat" }),
        el("path", { d: "M -62 4 C -66 9 -65 15 -61 17 C -57 14 -57 8 -62 4 Z", class: "ill-white" }),
        el("path", { d: "M -44 46 C -48 16 -26 2 4 4 C 24 6 32 22 28 46 Z", class: "ill-coat" }),
        el("path", { d: "M 4 6 C 22 8 30 22 26 46 L 6 46 C 4 30 0 18 4 6 Z", class: "ill-white" }),
        el("ellipse", { cx: "22", cy: "46", rx: "9", ry: "4.5", class: "ill-white-stroke-thin" }),
        el("path", { d: "M 6 6 Q 18 14 28 8 L 19 22 Z", class: "ill-gold-medal" }),
        el("path", { d: "M 14 -14 L 4 -34 Q 14 -38 24 -22 Z", class: "ill-coat" }),
        el("path", { d: "M 8 -2 C 8 -20 26 -24 40 -14 L 62 -8 Q 66 -2 58 3 L 36 8 C 20 10 8 8 8 -2 Z", class: "ill-coat" }),
        el("path", { d: "M 36 -11 L 62 -8 Q 66 -2 58 3 L 34 6 Q 31 -2 36 -11 Z", class: "ill-white" }),
        el("circle", { cx: "31", cy: "-9", r: "2.8", class: "ill-white" }),
        el("circle", { cx: "31.8", cy: "-9", r: "1.6", class: "ill-eye-pupil" }),
        el("circle", { cx: "62.5", cy: "-5.5", r: "3.2", class: "ill-eye-pupil" }),
        el("path", { d: "M 48 1 Q 53 4 57 1", class: "ill-ink-mouth" }),
      ]),
    ]);
  }

  /* Act 4 Engine MVP Honorary Rosette Medal */
  function engineMedalSvg(engineName, shareText, yearText, label) {
    // 16-scallop rosette rim
    const scallops = [];
    const cx = 76;
    const cy = 68;
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const sx = cx + Math.cos(a) * 44;
      const sy = cy + Math.sin(a) * 44;
      scallops.push(el("circle", { cx: sx.toFixed(1), cy: sy.toFixed(1), r: "8.5", class: "ill-medal-rim" }));
    }

    return el("svg", {
      viewBox: "0 0 152 168",
      class: "illus-svg illus-engine-medal",
      role: "img",
      "aria-label": label || `Engine MVP medal: ${engineName}`,
    }, [
      el("title", null, [label || `Engine MVP medal: ${engineName}`]),
      // Twin swallowtail ribbons
      el("path", { d: "M 54 102 L 42 158 L 58 148 L 70 160 L 76 106 Z", class: "ill-ribbon-left" }),
      el("path", { d: "M 98 102 L 110 158 L 94 148 L 82 160 L 76 106 Z", class: "ill-ribbon-right" }),
      // Scalloped rosette
      ...scallops,
      el("circle", { cx, cy, r: "43", class: "ill-medal-body" }),
      el("circle", { cx, cy, r: "36", class: "ill-medal-inner-ring" }),
      // Miniature proud Collie paw crest inside medal
      el("g", { transform: "translate(62 34) scale(1.15)", class: "ill-medal-paw" }, [
        el("ellipse", { cx: "6.0", cy: "10.0", rx: "2.0", ry: "2.6", transform: "rotate(-20 6 10)", fill: "currentColor" }),
        el("ellipse", { cx: "10.1", cy: "6.8", rx: "2.0", ry: "2.7", transform: "rotate(-7 10.1 6.8)", fill: "currentColor" }),
        el("ellipse", { cx: "14.3", cy: "6.9", rx: "2.0", ry: "2.7", transform: "rotate(8 14.3 6.9)", fill: "currentColor" }),
        el("ellipse", { cx: "18.2", cy: "10.2", rx: "1.9", ry: "2.5", transform: "rotate(21 18.2 10.2)", fill: "currentColor" }),
        el("path", {
          d: "M12 11.4c-2.5 0-4.9 2.1-5.2 4.6-.2 1.8 1.2 3.0 2.8 3.0 1.0 0 1.7-.4 2.4-.4s1.4.4 2.4.4c1.6 0 3.0-1.2 2.8-3.0-.3-2.5-2.7-4.6-5.2-4.6z",
          fill: "currentColor",
        }),
      ]),
      el("text", { x: cx, y: "83", "text-anchor": "middle", class: "ill-medal-sub" }, ["MVP · " + String(yearText || "2026")]),
      el("text", { x: cx, y: "98", "text-anchor": "middle", class: "ill-medal-share" }, [String(shareText || "")]),
    ]);
  }

  /* Act 5 Shepherd License Vintage Portrait: Proud Collie with both ears perked up */
  function collieLicensePortraitSvg(label) {
    return el("svg", {
      viewBox: "0 0 160 188",
      class: "illus-svg illus-license-portrait",
      role: "img",
      "aria-label": label || "Official Shepherd License Border Collie Portrait",
    }, [
      el("title", null, [label || "Official Shepherd License Border Collie Portrait"]),
      // Archival photo mat background
      el("rect", { x: "6", y: "6", width: "148", height: "176", rx: "6", class: "ill-photo-bg" }),
      el("rect", { x: "12", y: "12", width: "136", height: "164", rx: "3", class: "ill-photo-inner" }),
      // Subtle sunburst rays behind portrait
      el("circle", { cx: "80", cy: "92", r: "54", class: "ill-halo" }),

      // Collie shoulders & fluffy chest ruff
      el("path", {
        d: "M 28 174 C 32 136 52 122 80 122 C 108 122 128 136 132 174 Z",
        class: "ill-coat",
      }),
      el("path", {
        d: "M 54 124 C 48 144 54 162 80 172 C 106 162 112 144 106 124 Z",
        class: "ill-white",
      }),
      // Pasture Green bandana + gold badge
      el("path", {
        d: "M 52 122 Q 80 138 108 122 L 94 146 Q 80 154 66 146 Z",
        class: "ill-bandana",
      }),
      el("circle", { cx: "80", cy: "141", r: "5.2", class: "ill-gold-medal" }),

      // Proud perked ears!
      el("path", { d: "M 50 76 L 34 32 Q 44 22 62 42 L 68 62 Z", class: "ill-coat" }),
      el("path", { d: "M 49 66 L 41 40 Q 47 35 56 45 L 61 60 Z", class: "ill-ear-inner" }),
      el("path", { d: "M 110 76 L 126 32 Q 116 22 98 42 L 92 62 Z", class: "ill-coat" }),
      el("path", { d: "M 111 66 L 119 40 Q 113 35 104 45 L 99 60 Z", class: "ill-ear-inner" }),

      // Head & classic Collie markings
      el("ellipse", { cx: "80", cy: "88", rx: "36", ry: "35", class: "ill-coat" }),
      el("path", {
        d: "M 80 54 C 76 66 75 76 66 86 C 54 93 53 108 62 118 C 68 124 74 125 80 125 C 86 125 92 124 98 118 C 107 108 106 93 94 86 C 85 76 84 66 80 54 Z",
        class: "ill-white",
      }),

      // Bright proud eyes
      el("circle", { cx: "64", cy: "84", r: "4.6", class: "ill-white" }),
      el("circle", { cx: "64.6", cy: "84", r: "3.1", class: "ill-eye-pupil" }),
      el("circle", { cx: "63.2", cy: "82.4", r: "1.2", class: "ill-white" }),
      el("circle", { cx: "96", cy: "84", r: "4.6", class: "ill-white" }),
      el("circle", { cx: "95.4", cy: "84", r: "3.1", class: "ill-eye-pupil" }),
      el("circle", { cx: "94.2", cy: "82.4", r: "1.2", class: "ill-white" }),

      // Eyebrow dots
      el("ellipse", { cx: "63", cy: "75", rx: "3.2", ry: "1.5", transform: "rotate(-10 63 75)", class: "ill-brow-dot" }),
      el("ellipse", { cx: "97", cy: "75", rx: "3.2", ry: "1.5", transform: "rotate(10 97 75)", class: "ill-brow-dot" }),

      // Nose & proud smile
      el("path", { d: "M 73 96 Q 80 93 87 96 Q 87 103 80 104 Q 73 103 73 96 Z", class: "ill-eye-pupil" }),
      el("path", { d: "M 80 104 L 80 108 M 71 109 Q 75.5 114 80 108 Q 84.5 114 89 109", class: "ill-ink-mouth" }),

      // Corner vintage photo mount triangles
      el("path", { d: "M 6 22 L 6 6 L 22 6 Z", class: "ill-photo-corner" }),
      el("path", { d: "M 138 6 L 154 6 L 154 22 Z", class: "ill-photo-corner" }),
      el("path", { d: "M 6 166 L 6 182 L 22 182 Z", class: "ill-photo-corner" }),
      el("path", { d: "M 138 182 L 154 182 L 154 166 Z", class: "ill-photo-corner" }),
    ]);
  }

  /* Circular Vintage Postmark Stamp (COLLIE PASTURE · 2026 + embossed pawprint) */
  let stampSeq = 0;
  function postmarkStampSvg(yearText, subtitleText, variant = "vermilion") {
    stampSeq += 1;
    const topId = `pm-top-${stampSeq}`;
    const botId = `pm-bot-${stampSeq}`;
    const yr = String(yearText || "2026").toUpperCase();
    const sub = String(subtitleText || "VERIFIED LOCAL").toUpperCase();

    return el("svg", {
      viewBox: "0 0 132 132",
      class: `svg-postmark svg-postmark-${variant}`,
      "aria-hidden": "true",
    }, [
      el("defs", null, [
        el("path", { id: topId, d: "M 20 72 A 46 46 0 1 1 112 72" }),
        el("path", { id: botId, d: "M 110 68 A 44 44 0 1 1 22 68" }),
      ]),
      // Outer & inner stamp rings
      el("circle", { cx: "66", cy: "66", r: "59", fill: "none", stroke: "currentColor", "stroke-width": "2.2" }),
      el("circle", { cx: "66", cy: "66", r: "53.5", fill: "none", stroke: "currentColor", "stroke-width": "1", "stroke-dasharray": "3 3" }),
      el("circle", { cx: "66", cy: "66", r: "31", fill: "none", stroke: "currentColor", "stroke-width": "1.2" }),
      // Curved top & bottom stamp text
      el("text", { class: "postmark-text" }, [
        el("textPath", { href: `#${topId}`, startOffset: "50%", "text-anchor": "middle" }, [`COLLIE PASTURE · ${yr}`]),
      ]),
      el("text", { class: "postmark-text-sm" }, [
        el("textPath", { href: `#${botId}`, startOffset: "50%", "text-anchor": "middle" }, [sub]),
      ]),
      // Center pawprint
      el("g", { transform: "translate(50 50) scale(1.33)" }, [
        el("ellipse", { cx: "6.0", cy: "10.0", rx: "2.0", ry: "2.6", transform: "rotate(-20 6 10)", fill: "currentColor" }),
        el("ellipse", { cx: "10.1", cy: "6.8", rx: "2.0", ry: "2.7", transform: "rotate(-7 10.1 6.8)", fill: "currentColor" }),
        el("ellipse", { cx: "14.3", cy: "6.9", rx: "2.0", ry: "2.7", transform: "rotate(8 14.3 6.9)", fill: "currentColor" }),
        el("ellipse", { cx: "18.2", cy: "10.2", rx: "1.9", ry: "2.5", transform: "rotate(21 18.2 10.2)", fill: "currentColor" }),
        el("path", {
          d: "M12 11.4c-2.5 0-4.9 2.1-5.2 4.6-.2 1.8 1.2 3.0 2.8 3.0 1.0 0 1.7-.4 2.4-.4s1.4.4 2.4.4c1.6 0 3.0-1.2 2.8-3.0-.3-2.5-2.7-4.6-5.2-4.6z",
          fill: "currentColor",
        }),
      ]),
    ]);
  }

  /* Tactile Vermilion Wax Seal SVG for Privacy Mode tags ("秘密牧场 #1") */
  function waxSealSvg(size = 24) {
    return el("svg", {
      viewBox: "0 0 36 36",
      width: size,
      height: size,
      class: "svg-ico svg-wax-seal",
      "aria-hidden": "true",
    }, [
      el("path", {
        d: "M 18 2.5 C 21.5 2 24.5 4.2 27.2 5.4 C 30.2 6.8 33 9.5 32.8 13 C 34.4 15.8 34.4 19.6 32.6 22.6 C 32.8 26.2 30.4 29.5 27.2 30.6 C 24.6 32.8 21 34 18 33.2 C 14.5 34.2 10.8 32.8 8.8 30.2 C 5.4 29 3 26 3.4 22.5 C 1.8 19.4 2 15.6 3.8 12.8 C 3.8 9.2 6.4 6.5 9.6 5.4 C 12.2 3.4 15 2.8 18 2.5 Z",
        class: "wax-body",
      }),
      el("circle", { cx: "18", cy: "18", r: "10.8", class: "wax-ring" }),
      el("g", { transform: "translate(10.8 10.6) scale(0.6)", class: "wax-emboss" }, [
        el("ellipse", { cx: "6.0", cy: "10.0", rx: "2.1", ry: "2.8", transform: "rotate(-20 6 10)", fill: "currentColor" }),
        el("ellipse", { cx: "10.1", cy: "6.7", rx: "2.1", ry: "2.9", transform: "rotate(-7 10.1 6.7)", fill: "currentColor" }),
        el("ellipse", { cx: "14.3", cy: "6.8", rx: "2.1", ry: "2.9", transform: "rotate(8 14.3 6.8)", fill: "currentColor" }),
        el("ellipse", { cx: "18.2", cy: "10.2", rx: "2.0", ry: "2.7", transform: "rotate(21 18.2 10.2)", fill: "currentColor" }),
        el("path", {
          d: "M12 11.4c-2.6 0-5.1 2.2-5.4 4.8-.2 1.9 1.2 3.1 2.9 3.1 1.1 0 1.8-.4 2.5-.4s1.4.4 2.5.4c1.7 0 3.1-1.2 2.9-3.1-.3-2.6-2.8-4.8-5.4-4.8z",
          fill: "currentColor",
        }),
      ]),
    ]);
  }

  /* Monochrome editorial UI icons (shield, moon, sun, download, clock, sunrise) */
  function iconSvg(name, size = 16) {
    const common = {
      viewBox: "0 0 24 24",
      width: size,
      height: size,
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.75",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      class: "svg-ico",
    };
    if (name === "shield" || name === "seal") {
      return el("svg", common, [
        el("circle", { cx: "12", cy: "12", r: "8.5" }),
        el("path", { d: "M9.2 12.2l1.9 1.9 3.8-4" }),
      ]);
    }
    if (name === "moon") {
      return el("svg", common, [
        el("path", { d: "M20 14.5A8.5 8.5 0 0 1 9.5 4a7.5 7.5 0 1 0 10.5 10.5z" }),
      ]);
    }
    if (name === "sun") {
      return el("svg", common, [
        el("circle", { cx: "12", cy: "12", r: "4" }),
        el("path", { d: "M12 2.5v2.2M12 19.3v2.2M4.7 4.7l1.6 1.6M17.7 17.7l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.7 19.3l1.6-1.6M17.7 6.3l1.6-1.6" }),
      ]);
    }
    if (name === "download") {
      return el("svg", common, [
        el("path", { d: "M12 4v11" }),
        el("path", { d: "M7.5 11.5L12 16l4.5-4.5" }),
        el("path", { d: "M4.5 19.5h15" }),
      ]);
    }
    if (name === "sunrise") {
      return el("svg", common, [
        el("path", { d: "M4 17h16" }),
        el("path", { d: "M7.5 17a4.5 4.5 0 0 1 9 0" }),
        el("path", { d: "M12 5v4M6.5 9.5l1.5 1.5M17.5 9.5L16 11" }),
      ]);
    }
    if (name === "ticket") {
      return el("svg", common, [
        el("path", { d: "M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7z" }),
        el("path", { d: "M10 5v14", "stroke-dasharray": "2 2.5" }),
      ]);
    }
    return pawSvg(size);
  }

  window.WrappedArt = {
    el,
    pawSvg,
    collieCrestSvg,
    starSparkle,
    collieSittingWelcomeSvg,
    fluffySheepGroup,
    collieLeapingGroup,
    twoColliesNoseBoopSvg,
    engineMedalSvg,
    collieLicensePortraitSvg,
    postmarkStampSvg,
    waxSealSvg,
    iconSvg,
  };
})();
