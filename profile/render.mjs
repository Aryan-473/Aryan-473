import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import subsetFont from "subset-font";
import * as SI from "simple-icons";

const HERE = path.dirname(fileURLToPath(import.meta.url)); // profile/
const ROOT = path.resolve(HERE, "..");
const CARDS = path.join(HERE, "cards");
const CYCLE = 12; // 10–14s loop

const cfg = JSON.parse(readFileSync(path.join(HERE, "config.json"), "utf8"));
const dataFile = path.join(HERE, "data", "github.json");
const live = existsSync(dataFile)
  ? JSON.parse(readFileSync(dataFile, "utf8"))
  : null;
const isSample = !live;

const C = {
  light: {
    bg: "#FBF3EC",
    border: "#EAD3CC",
    text: "#1E0B0C",
    sub: "#7A5E5A",
    ramp: ["#F1E2DD", "#F7C6BF", "#F08A80", "#E1141A", "#9A0B10"],
    face: [
      "#F1E2DD",
      "#F7C6BF",
      "#F08A80",
      "#E1141A",
      "#9A0B10",
      "#6B080C",
      "#400507",
    ],
    lang: ["#9A0B10", "#E1141A", "#F08A80", "#F7C6BF", "#7A5E5A", "#D9BEB8"],
  },
  dark: {
    bg: "#140A0B",
    border: "#2E1A1C",
    text: "#FBF3EC",
    sub: "#A98F8B",
    ramp: ["#24100F", "#5A0D12", "#9A1218", "#E1141A", "#FF5A5E"],
    face: [
      "#24100F",
      "#5A0D12",
      "#9A1218",
      "#E1141A",
      "#FF5A5E",
      "#FF8F92",
      "#FFC0C2",
    ],
    lang: ["#FF5A5E", "#E1141A", "#9A1218", "#F08A80", "#A98F8B", "#4A2A28"],
  },
};

/* ---------------- tiny utils ---------------- */
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const mulberry = (a) => () => {
  a |= 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const hash7 = (s) => {
  let h = 5381;
  for (const ch of s) h = ((h << 5) + h + ch.codePointAt(0)) | 0;
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 7);
};
const wrap = (s, n) => {
  const out = [];
  let line = "";
  for (const w of String(s).split(/\s+/)) {
    if ((line + " " + w).trim().length > n) {
      out.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  if (line.trim()) out.push(line.trim());
  return out;
};
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const fmtDate = (iso) => {
  const d = new Date(iso + "T00:00:00Z");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/* 5x7 pixel font */
const PIX = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

/* icons: simple-icons by slug, hand-drawn line fallbacks */
const iconBySlug = new Map();
for (const val of Object.values(SI))
  if (val && val.slug) iconBySlug.set(val.slug, val);
const FALLBACK = { email: "M2 6h20v12H2z M2 7l10 7 10-7" };
const iconNode = (slug, x, y, size, color) => {
  const known = iconBySlug.get(slug);
  const inner = known
    ? `<path d="${known.path}" fill="${color}"/>`
    : `<path d="${FALLBACK[slug] || "M4 4h16v16H4z M4 4l16 16 M20 4L4 20"}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="square"/>`;
  return `<g transform="translate(${x} ${y}) scale(${(size / 24).toFixed(4)})">${inner}</g>`;
};

/* font subsetting (JetBrains Mono, woff2 -> woff2, only chars used by this card) */
const FONT_FILE = path.join(
  ROOT,
  "node_modules",
  "@fontsource",
  "jetbrains-mono",
  "files",
  "jetbrains-mono-latin-400-normal.woff2",
);
const fontCache = new Map();
async function fontBase64(chars) {
  const key = [...new Set(chars)].sort().join("");
  if (!fontCache.has(key)) {
    const buf = await subsetFont(readFileSync(FONT_FILE), key || " ", {
      targetFormat: "woff2",
    });
    fontCache.set(key, buf.toString("base64"));
  }
  return fontCache.get(key);
}

/* ---------------- Card builder ---------------- */
class Card {
  constructor(name, w, h, mode) {
    Object.assign(this, { name, w, h, mode, c: C[mode] });
    this.parts = [];
    this.defs = [];
    this.chars = new Set(" ");
  }
  t(x, y, s, size, fill, o = {}) {
    const { anchor = "start", delay = 0, cls = "p" } = o;
    for (const ch of String(s)) this.chars.add(ch);
    this.parts.push(
      `<text class="${cls}" x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" style="animation-delay:${delay.toFixed(2)}s">${esc(s)}</text>`,
    );
    return this;
  }
  sq(x, y, s, fill, delay, o = {}) {
    const { rx = 0.22, stroke = null, sw = 0 } = o;
    this.parts.push(
      `<rect class="p" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${s}" height="${s}" rx="${(s * rx).toFixed(1)}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ""} style="animation-delay:${delay.toFixed(2)}s"/>`,
    );
    return this;
  }
  rect(x, y, w, h, o = {}) {
    const {
      fill = "none",
      stroke = this.c.border,
      rx = 16,
      sw = 2,
      delay = 0,
    } = o;
    this.parts.push(
      `<rect class="p" x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" style="animation-delay:${delay.toFixed(2)}s"/>`,
    );
    return this;
  }
  raw(xml) {
    this.parts.push(xml);
    return this;
  }
  async svg(aria) {
    const b64 = await fontBase64(this.chars);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(aria)}">
<style>
@font-face{font-family:'JM';src:url(data:font/woff2;base64,${b64}) format('woff2')}
text{font-family:'JM',ui-monospace,SFMono-Regular,monospace}
.p{opacity:0;transform-box:fill-box;transform-origin:50% 50%;animation:pop ${CYCLE}s cubic-bezier(.2,.7,.3,1) infinite}
.f{opacity:0;transform-box:fill-box;transform-origin:50% 50%;animation:flip ${CYCLE}s ease-in-out infinite}
.sweep{opacity:0;animation:sweep ${CYCLE}s ease-in-out infinite}
@keyframes pop{0%{opacity:0;transform:scale(.3)}4%{opacity:1;transform:scale(1.12)}7%{transform:scale(1)}86%{opacity:1;transform:scale(1)}92%{opacity:0;transform:scale(.3)}100%{opacity:0;transform:scale(.3)}}
@keyframes flip{0%{opacity:0;transform:rotateX(85deg)}6%{opacity:1;transform:rotateX(0deg)}86%{opacity:1;transform:rotateX(0deg)}92%{opacity:0;transform:rotateX(85deg)}100%{opacity:0;transform:rotateX(85deg)}}
@keyframes sweep{0%,16%{transform:translateX(0);opacity:0}19%{opacity:.5}32%,100%{transform:translateX(var(--sw,0px));opacity:0}}
@media (prefers-reduced-motion: reduce){.p,.f{animation:none;opacity:1;transform:none}.sweep{animation:none;opacity:0}}
</style>
${this.defs.join("\n")}
<rect x="1" y="1" width="${this.w - 2}" height="${this.h - 2}" rx="18" fill="${this.c.bg}" stroke="${this.c.border}" stroke-width="2"/>
${this.parts.join("\n")}
</svg>`;
  }
}

/* ---------------- data (live or labelled sample) ---------------- */
function sampleCalendar() {
  const rnd = mulberry(473);
  const days = [];
  const end = Date.UTC(2026, 11, 16);
  for (let t = end - 370 * 864e5; t <= end; t += 864e5) {
    const d = new Date(t);
    const wd = d.getUTCDay();
    const active = rnd() < (wd === 0 || wd === 6 ? 0.3 : 0.66);
    days.push({
      date: d.toISOString().slice(0, 10),
      count: active ? 1 + Math.floor(rnd() * 9) : 0,
    });
  }
  return days;
}
function streaksOf(days) {
  let longest = {
      length: 0,
      start: days[0]?.date ?? null,
      end: days[0]?.date ?? null,
    },
    run = 0,
    runStart = null;
  for (const d of days) {
    if (d.count > 0) {
      if (!run) runStart = d.date;
      run++;
      if (run > longest.length)
        longest = { length: run, start: runStart, end: d.date };
    } else run = 0;
  }
  let i = days.length - 1;
  if (days[i]?.count === 0) i--;
  const end = days[i]?.date ?? null;
  let cur = 0;
  while (i >= 0 && days[i].count > 0) {
    cur++;
    i--;
  }
  return {
    current: { length: cur, start: cur ? days[i + 1].date : end, end },
    longest,
  };
}
let D;
if (live) D = live;
else {
  const calendar = sampleCalendar();
  const st = streaksOf(calendar);
  D = {
    commits: 812,
    prs: 46,
    issues: 23,
    stars: 118,
    repos: 32,
    followers: 57,
    totalContributions: calendar.reduce((n, d) => n + d.count, 0),
    current: st.current,
    longest: st.longest,
    calendar,
    languages: {
      PHP: 41,
      Python: 27,
      JavaScript: 14,
      HTML: 9,
      CSS: 6,
      Shell: 3,
    },
  };
}
const sampleTag = (card, x, y, delay = 0.1) => {
  if (isSample)
    card.t(x, y, "sample data", 13, card.c.sub, { anchor: "end", delay });
};

/* photo -> 40x40 buckets (-1 = plain background) */
let photoCache = null;
async function photoBuckets() {
  if (photoCache) return photoCache;
  const file = path.join(HERE, cfg.photo);
  if (!existsSync(file)) {
    // procedural placeholder face
    const g = new Array(1600).fill(-1);
    for (let r = 0; r < 40; r++)
      for (let q = 0; q < 40; q++) {
        const dx = q - 19.5,
          dy = r - 17.5,
          d = Math.hypot(dx, dy * 1.15);
        if (d < 13) g[r * 40 + q] = 3;
        if (d > 12 && d < 14) g[r * 40 + q] = 5;
        if ((Math.abs(q - 14) < 2 || Math.abs(q - 25) < 2) && r > 12 && r < 16)
          g[r * 40 + q] = 6;
        if (r > 21 && r < 25 && Math.abs(q - 19.5) < 6 - Math.abs(r - 23))
          g[r * 40 + q] = 6;
      }
    photoCache = g;
    return g;
  }
  const m = await sharp(file).metadata();
  const side = Math.round(Math.min(m.width, m.height * 0.72));
  const left = Math.round((m.width - side) / 2),
    top = Math.round(m.height * 0.04);
  const { data, info } = await sharp(file)
    .extract({ left, top, width: side, height: side })
    .removeAlpha()
    .resize(40, 40, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px = (q, r) => {
    const i = (r * 40 + q) * info.channels;
    return [data[i], data[i + 1], data[i + 2]];
  };
  const corners = [px(0, 0), px(39, 0), px(20, 0), px(0, 1), px(39, 1)];
  const bgc = [0, 1, 2].map(
    (k) => corners.reduce((n, c) => n + c[k], 0) / corners.length,
  );
  const g = new Array(1600);
  for (let r = 0; r < 40; r++)
    for (let q = 0; q < 40; q++) {
      const [R, G, B] = px(q, r);
      if (
        Math.abs(R - bgc[0]) + Math.abs(G - bgc[1]) + Math.abs(B - bgc[2]) <
        90
      ) {
        g[r * 40 + q] = -1;
        continue;
      }
      const L = 0.2126 * R + 0.7152 * G + 0.0722 * B;
      g[r * 40 + q] = Math.max(
        0,
        Math.min(6, Math.floor(((255 - L) / 256) * 7)),
      );
    }
  photoCache = g;
  return g;
}

/* ---------------- cards ---------------- */
function buildHeader(mode) {
  const c = C[mode];
  const card = new Card("header", 1280, 420, mode);
  return (async () => {
    const g = await photoBuckets();
    const cell = 8,
      s = 6.4,
      x0 = 56,
      y0 = 56;
    for (let r = 0; r < 40; r++)
      for (let q = 0; q < 40; q++)
        card.sq(
          x0 + q * cell,
          y0 + r * cell,
          s,
          g[r * 40 + q] < 0 ? c.ramp[0] : c.face[g[r * 40 + q]],
          (q + r) * 0.012,
          { rx: 0.3 },
        );
    const cols = cfg.shortName.length * 6 - 1,
      nc = 16,
      ns = 13.6,
      nx = 440,
      ny = 64;
    const rnd = mulberry(47);
    for (let r = 0; r < 7; r++)
      for (let q = 0; q < cols; q++)
        card.sq(
          nx + q * nc,
          ny + r * nc,
          ns,
          c.ramp[[0, 1, 1, 2, 1, 0][Math.floor(rnd() * 6)]],
          0.15 + (q + r) * 0.012,
          { rx: 0.25 },
        );
    let col = 0;
    for (const ch of cfg.shortName) {
      const glyph = PIX[ch] || PIX[" "];
      for (let r = 0; r < 7; r++)
        for (let q = 0; q < 5; q++)
          if (glyph[r][q] === "1")
            card.sq(
              nx + (col * 6 + q) * nc,
              ny + r * nc,
              ns,
              c.ramp[4],
              1.4 + (col * 6 + q) * 0.05 + r * 0.012,
              { rx: 0.25 },
            );
      col++;
    }
    card.defs.push(
      `<linearGradient id="sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c.text}" stop-opacity="0"/><stop offset=".5" stop-color="${c.text}" stop-opacity=".45"/><stop offset="1" stop-color="${c.text}" stop-opacity="0"/></linearGradient>`,
    );
    card.raw(
      `<rect class="sweep" x="${nx - 20}" y="${ny - 8}" width="90" height="${7 * nc + 16}" fill="url(#sw)" style="--sw:${cols * nc + 60}px"/>`,
    );
    card.t(440, 240, cfg.role, 26, c.text, { delay: 2.6 });
    card.t(440, 276, cfg.location, 18, c.sub, { delay: 2.8 });
    card.t(440, 308, "@" + cfg.username, 16, c.sub, { delay: 2.9 });
    return card;
  })();
}

function buildAbout(mode) {
  const c = C[mode];
  const card = new Card("about", 1280, 320, mode);
  card.t(64, 64, "$ git log --graph", 18, c.sub, { delay: 0.1 });
  cfg.commits.forEach((cm, i) => {
    const y = 108 + i * 48,
      delay = 0.5 + i * 0.55;
    card.sq(70, y - 14, 14, c.ramp[3], delay, { rx: 0.3 });
    if (i < cfg.commits.length - 1)
      for (let k = 0; k < 3; k++)
        card.sq(75.5, y + 6 + k * 12, 5, c.ramp[2], delay + 0.15 + k * 0.08, {
          rx: 0.4,
        });
    card.t(104, y, hash7(cm.message), 18, c.ramp[3], { delay: delay + 0.1 });
    card.t(200, y, cm.message, 18, c.text, { delay: delay + 0.15 });
    if (i === 0)
      card.t(
        200 + (cm.message.length + 1) * 10.8,
        y,
        "(HEAD -> main)",
        18,
        c.ramp[3],
        { delay: delay + 0.2 },
      );
    card.t(1216, y, cm.date, 18, c.sub, { anchor: "end", delay: delay + 0.2 });
  });
  return card;
}

function buildStack(mode) {
  const c = C[mode];
  const card = new Card("stack", 1280, 400, mode);
  card.t(64, 64, "STACK", 20, c.sub, { delay: 0.1 });
  const tile = 130,
    gap = 12,
    x0 = 78,
    y0 = 92;
  cfg.stack.forEach((tool, i) => {
    const r = Math.floor(i / 8),
      q = i % 8;
    const x = x0 + q * (tile + gap),
      y = y0 + r * (tile + gap + 8),
      delay = 0.4 + i * 0.12;
    for (const ch of tool.name) card.chars.add(ch);
    card.raw(
      `<g class="f" style="animation-delay:${delay.toFixed(2)}s"><rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="16" fill="${c.bg}" stroke="${c.border}" stroke-width="2"/>${iconNode(tool.slug, x + tile / 2 - 22, y + 22, 44, c.text)}<text x="${x + tile / 2}" y="${y + tile - 22}" font-size="14" fill="${c.text}" text-anchor="middle">${esc(tool.name)}</text></g>`,
    );
  });
  return card;
}

function buildStats(mode) {
  const c = C[mode];
  const card = new Card("stats", 630, 420, mode);
  card.t(48, 44, "ACTIVITY", 18, c.sub, { delay: 0.1 });
  sampleTag(card, 582, 44);
  const items = [
    ["commits", D.commits],
    ["PRs", D.prs],
    ["issues", D.issues],
    ["stars", D.stars],
    ["repos", D.repos],
  ];
  const bw = 30,
    bh = 24,
    step = 30,
    base = 340;
  items.forEach(([label, v], i) => {
    const x = 48 + i * 96 + 15;
    const blocks = Math.min(9, Math.max(1, Math.round(Math.log10(v + 1) * 5)));
    for (let b = 0; b < blocks; b++)
      card.parts.push(
        `<rect class="p" x="${x}" y="${base - b * step - bh}" width="${bw}" height="${bh}" rx="6" fill="${c.ramp[1 + Math.min(3, Math.floor(b / 3))]}" style="animation-delay:${(0.3 + i * 0.3 + b * 0.07).toFixed(2)}s"/>`,
      );
    const shown = v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v);
    card.t(x + bw / 2, base - blocks * step - 6, shown, 20, c.text, {
      anchor: "middle",
      delay: 0.5 + i * 0.3,
    });
    card.t(x + bw / 2, base + 30, label, 14, c.sub, {
      anchor: "middle",
      delay: 0.6 + i * 0.3,
    });
  });
  return card;
}

function topLanguages() {
  const entries = Object.entries(D.languages).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((n, [, v]) => n + v, 0) || 1;
  let list = entries
    .slice(0, 5)
    .map(([name, v]) => ({ name, pct: (v / total) * 100 }));
  const rest = 100 - list.reduce((n, e) => n + e.pct, 0);
  if (rest > 0.05) list.push({ name: "Other", pct: rest });
  const counts = list.map((e) => Math.floor(e.pct));
  let left = 100 - counts.reduce((a, b) => a + b, 0);
  list
    .map((e, i) => [e.pct - counts[i], i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        counts[i]++;
        left--;
      }
    });
  return { list, counts };
}

function buildLanguages(mode) {
  const c = C[mode];
  const card = new Card("languages", 630, 420, mode);
  card.t(48, 44, "LANGUAGES", 18, c.sub, { delay: 0.1 });
  sampleTag(card, 582, 44);
  const { list, counts } = topLanguages();
  const sq = 26,
    step = 32,
    gx = 48,
    gy = 76;
  let idx = 0;
  list.forEach((e, li) => {
    for (let k = 0; k < counts[li]; k++) {
      const r = Math.floor(idx / 10),
        q = idx % 10;
      card.sq(
        gx + q * step,
        gy + r * step,
        sq,
        c.lang[li % 6],
        0.3 + idx * 0.028,
        { rx: 0.25 },
      );
      idx++;
    }
  });
  list.forEach((e, li) => {
    const y = 96 + li * 34;
    card.sq(392, y - 14, 18, c.lang[li % 6], 0.6 + li * 0.15, { rx: 0.25 });
    card.t(420, y, e.name, 15, c.text, { delay: 0.65 + li * 0.15 });
    card.t(582, y, e.pct.toFixed(1) + "%", 15, c.sub, {
      anchor: "end",
      delay: 0.7 + li * 0.15,
    });
  });
  return card;
}

function buildStreak(mode) {
  const c = C[mode];
  const card = new Card("streak", 1280, 360, mode);
  card.t(64, 56, "CONTRIBUTIONS — LAST YEAR", 18, c.sub, { delay: 0.1 });
  sampleTag(card, 1216, 56);
  const days = D.calendar;
  const pad = new Date(days[0].date + "T00:00:00Z").getUTCDay();
  const cell = 15,
    s = 12.5,
    gx = 64,
    gy = 84;
  days.forEach((d, i) => {
    const t = pad + i,
      wk = Math.floor(t / 7),
      wd = t % 7;
    if (wk >= 53) return;
    const lvl =
      d.count === 0
        ? 0
        : d.count < 3
          ? 1
          : d.count < 6
            ? 2
            : d.count < 10
              ? 3
              : 4;
    card.sq(gx + wk * cell, gy + wd * cell, s, c.ramp[lvl], 0.2 + t * 0.004, {
      rx: 0.3,
    });
  });
  const ls = D.longest,
    si = days.findIndex((d) => d.date === ls.start);
  for (let k = 0; k < ls.length && si >= 0; k++) {
    const t = pad + si + k,
      wk = Math.floor(t / 7),
      wd = t % 7;
    card.sq(
      gx + wk * cell - 1.5,
      gy + wd * cell - 1.5,
      s + 3,
      "none",
      2.4 + k * 0.06,
      { rx: 0.35, stroke: c.ramp[4], sw: 2 },
    );
  }
  [0, 1, 2, 3, 4].forEach((l) =>
    card.sq(64 + l * 20, 210, 13, c.ramp[l], 2.0 + l * 0.08, { rx: 0.3 }),
  );
  card.t(170, 221, "less", 13, c.sub, { delay: 2.1 });
  card.t(268, 221, "more", 13, c.sub, { delay: 2.1 });
  const px = 900,
    cs = D.current;
  card.t(px, 110, "Total contributions", 16, c.sub, { delay: 1.0 });
  card.t(px, 140, String(D.totalContributions), 30, c.text, { delay: 1.1 });
  card.t(px, 190, "Current streak", 16, c.sub, { delay: 1.3 });
  card.t(px, 220, cs.length + " days", 30, c.text, { delay: 1.4 });
  card.t(px, 244, `${fmtDate(cs.start)} -> ${fmtDate(cs.end)}`, 14, c.sub, {
    delay: 1.5,
  });
  card.t(px, 290, "Longest streak", 16, c.sub, { delay: 1.7 });
  card.t(px, 320, ls.length + " days", 30, c.text, { delay: 1.8 });
  card.t(px, 344, `${fmtDate(ls.start)} -> ${fmtDate(ls.end)}`, 14, c.sub, {
    delay: 1.9,
  });
  return card;
}

function buildProjectsHead(mode) {
  const c = C[mode];
  const card = new Card("projects", 1280, 140, mode);
  const word = "PROJECTS",
    nc = 12,
    ns = 10,
    x0 = 64,
    y0 = 40;
  let col = 0;
  for (const ch of word) {
    const g = PIX[ch] || PIX[" "];
    for (let r = 0; r < 7; r++)
      for (let q = 0; q < 5; q++)
        if (g[r][q] === "1")
          card.sq(
            x0 + (col * 6 + q) * nc,
            y0 + r * nc,
            ns,
            c.ramp[4],
            0.2 + (col * 6 + q) * 0.04 + r * 0.01,
            { rx: 0.25 },
          );
    col++;
  }
  card.t(
    x0 + (word.length * 6 - 1) * nc + 40,
    90,
    "four things I built",
    18,
    c.sub,
    { delay: 1.2 },
  );
  return card;
}

function langColor(name) {
  const i = ["PHP", "Python", "JavaScript", "HTML", "CSS", "Shell"].indexOf(
    name,
  );
  return i < 0 ? C.light.ramp[3] : undefined;
}

function buildProject(mode, p) {
  const c = C[mode];
  const card = new Card("project-" + p.repo, 630, 240, mode);
  card.rect(1, 1, 628, 238, { delay: 0.1 });
  card.t(40, 58, p.repo, 22, c.text, { delay: 0.3 });
  wrap(p.desc, 62)
    .slice(0, 3)
    .forEach((ln, k) =>
      card.t(40, 92 + k * 24, ln, 15, c.sub, { delay: 0.45 + k * 0.12 }),
    );
  const lc =
    langColor(p.language) ||
    c.lang[Math.max(0, ["PHP", "Python", "JavaScript"].indexOf(p.language))] ||
    c.ramp[3];
  card.sq(40, 168, 14, lc, 0.9, { rx: 0.3 });
  card.t(62, 180, p.language, 14, c.sub, { delay: 0.95 });
  let tx = 180;
  p.tags.forEach((tg, k) => {
    const w = tg.length * 8 + 20;
    card.parts.push(
      `<rect class="p" x="${tx}" y="162" width="${w}" height="24" rx="8" fill="${c.ramp[0]}" stroke="${c.border}" stroke-width="1.5" style="animation-delay:${(1.05 + k * 0.12).toFixed(2)}s"/>`,
    );
    card.t(tx + 10, 179, tg, 12, c.sub, { delay: 1.1 + k * 0.12 });
    tx += w + 10;
  });
  return card;
}

function buildLink(mode, l, i) {
  const c = C[mode];
  const card = new Card("link-" + l.key, 280, 90, mode);
  card.rect(1, 1, 278, 88, { rx: 14, delay: 0.05 * i });
  card.raw(iconNode(l.slug, 22, 28, 34, c.text));
  card.t(72, 52, l.label, 18, c.text, { delay: 0.2 + 0.05 * i });
  return card;
}

function buildFooter(mode) {
  const c = C[mode];
  const card = new Card("footer", 1280, 220, mode);
  card.t(64, 84, "$ git push origin main", 20, c.text, { delay: 0.2 });
  for (let i = 0; i < 40; i++)
    card.sq(64 + i * 22, 110, 18, c.ramp[3], 0.6 + i * 0.05, { rx: 0.3 });
  card.t(64, 176, "Everything up-to-date", 16, c.sub, { delay: 3.0 });
  return card;
}

/* ---------------- assemble ---------------- */
const ARIA = {
  header: "Aryan Bane — software developer, Thane India",
  about: "About me as a git log",
  stack: "Technical stack",
  stats: "GitHub activity stats",
  languages: "Language share grid",
  streak: "Contribution streaks",
  projects: "Projects heading",
  footer: "git push origin main — everything up-to-date",
};

async function main() {
  mkdirSync(CARDS, { recursive: true });
  const cards = [
    { name: "header", width: "100%", build: buildHeader, aria: ARIA.header },
    {
      name: "about",
      width: "100%",
      build: () => buildAbout("light") && null,
      aria: ARIA.about,
      both: true,
    },
    { name: "stack", width: "100%", both: true, aria: ARIA.stack },
    { name: "stats", width: "49%", both: true, aria: ARIA.stats },
    { name: "languages", width: "49%", both: true, aria: ARIA.languages },
    { name: "streak", width: "100%", both: true, aria: ARIA.streak },
    { name: "projects", width: "100%", both: true, aria: ARIA.projects },
    ...cfg.projects.map((p) => ({
      name: "project-" + p.repo,
      width: "49%",
      both: true,
      href: p.link,
      aria: p.repo + " project card",
      fn: (m) => buildProject(m, p),
    })),
    ...cfg.links.map((l, i) => ({
      name: "link-" + l.key,
      width: "23%",
      both: true,
      href: l.href,
      aria: l.label,
      fn: (m) => buildLink(m, l, i),
    })),
    { name: "footer", width: "100%", both: true, aria: ARIA.footer },
  ];
  const simple = {
    about: (m) => buildAbout(m),
    stack: (m) => buildStack(m),
    stats: (m) => buildStats(m),
    languages: (m) => buildLanguages(m),
    streak: (m) => buildStreak(m),
    projects: (m) => buildProjectsHead(m),
    footer: (m) => buildFooter(m),
  };

  const manifest = [];
  for (const spec of cards) {
    const build = spec.fn || simple[spec.name] || ((m) => buildHeader(m));
    for (const mode of ["light", "dark"]) {
      const card = await build(mode);
      const svg = await card.svg(spec.aria);
      writeFileSync(path.join(CARDS, `${spec.name}.${mode}.svg`), svg);
    }
    manifest.push({
      name: spec.name,
      width: spec.width,
      href: spec.href || null,
      alt: spec.aria,
    });
    console.log(`✓ ${spec.name} (light+dark)`);
  }
  writeFileSync(
    path.join(CARDS, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );

  /* README.md */
  const pic = (name, alt, width) =>
    `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}.dark.svg"><img alt="${esc(alt)}" width="${width}" src="profile/cards/${name}.light.svg"></picture>`;
  const a = (href, inner) => (href ? `<a href="${href}">${inner}</a>` : inner);
  const get = (n) => manifest.find((m) => m.name === n);
  const line = (...specs) =>
    specs.map((s) => a(s.href, pic(s.name, s.alt, s.width))).join(" ");
  const readme = [
    pic("header", ARIA.header, "100%"),
    "",
    pic("about", ARIA.about, "100%"),
    "",
    pic("stack", ARIA.stack, "100%"),
    "",
    line(get("stats"), get("languages")),
    "",
    pic("streak", ARIA.streak, "100%"),
    "",
    pic("projects", ARIA.projects, "100%"),
    "",
    line(
      get("project-" + cfg.projects[0].repo),
      get("project-" + cfg.projects[1].repo),
    ),
    "",
    line(
      get("project-" + cfg.projects[2].repo),
      get("project-" + cfg.projects[3].repo),
    ),
    "",
    line(...cfg.links.map((l) => get("link-" + l.key))),
    "",
    pic("footer", ARIA.footer, "100%"),
    "",
  ].join("\n");
  writeFileSync(path.join(ROOT, "README.md"), readme);

  /* validate: parse with sharp (librsvg) + GitHub-img safety scan */
  const files = manifest.flatMap((m) => [
    `${m.name}.light.svg`,
    `${m.name}.dark.svg`,
  ]);
  let bad = 0;
  for (const f of files) {
    const buf = readFileSync(path.join(CARDS, f));
    const s = buf.toString("utf8");
    const problems = [];
    try {
      await sharp(buf).metadata();
    } catch (e) {
      problems.push("sharp: " + e.message);
    }
    if (/<script/i.test(s)) problems.push("script tag");
    if (/javascript:/i.test(s)) problems.push("javascript: url");
    if (/\son\w+\s*=/i.test(s)) problems.push("inline event handler");
    if (/url\(http|src="http|href="http/i.test(s))
      problems.push("external reference");
    if (!/prefers-reduced-motion/.test(s))
      problems.push("missing reduced-motion");
    if (!/animation:pop 1[0-4]s/.test(s)) problems.push("cycle out of 10-14s");
    if (problems.length) {
      bad++;
      console.error(`✗ ${f}: ${problems.join(", ")}`);
    }
  }
  console.log(
    bad
      ? `${bad} invalid SVG(s)`
      : `✓ all ${files.length} SVGs valid, self-contained, 12s loop, reduced-motion safe`,
  );
  console.log(
    `✓ README.md written (${manifest.length} pictures, sample data: ${isSample})`,
  );
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
