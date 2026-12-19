import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

process.chdir(new URL('..', import.meta.url).pathname);
const require = createRequire(import.meta.url);
const cfg = JSON.parse(await readFile('profile/config.json'));
const fonts = {};
for (const w of [400, 700]) fonts[w] = await readFile(require.resolve(`@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`));

// ---------- data ----------
let seed = 473;
const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
function sampleData() {
  const end = Date.UTC(2026, 11, 17);
  const days = Array.from({ length: 368 }, (_, i) => {
    const level = rand() < .45 ? 0 : 1 + Math.floor(rand() * rand() * 4);
    return { date: new Date(end - (367 - i) * 864e5).toISOString().slice(0, 10), level, count: level * 2 };
  });
  return { sample: true, commits: 420, prs: 18, issues: 7, stars: 5, repos: 7, followers: 3,
    languages: { PHP: 42, Python: 27, JavaScript: 16, CSS: 9, HTML: 6 }, days, total: days.reduce((s, d) => s + d.count, 0) };
}
const data = existsSync('profile/data/github.json') ? JSON.parse(await readFile('profile/data/github.json')) : sampleData();

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const themes = {
  light: { card: '#FBF3EC', border: '#EAD3CC', text: '#1E0B0C', sub: '#7A5E5A', sq: cfg.accent.light },
  dark: { card: '#140A0B', border: '#2E1A1C', text: '#FBF3EC', sub: '#A98F8B', sq: cfg.accent.dark },
};
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" width="${+w.toFixed(2)}" height="${+h.toFixed(2)}" rx="${+Math.min(w * .22, 10).toFixed(2)}" fill="${fill}" ${extra}/>`;
const anim = (cls, delay) => `class="${cls}" style="animation-delay:${delay.toFixed(2)}s"`;
const CSS = `
.pop,.drop,.flip,.fade,.noise,.draw,.sweep{animation:12s ease-out infinite backwards}
.pop,.drop,.flip{transform-box:fill-box;transform-origin:center}
.pop{animation-name:pop}.drop{animation-name:drop}.flip{animation-name:flip}.fade{animation-name:fade}
.noise{animation-name:noise;opacity:0}.draw{animation-name:draw;stroke-dasharray:1}.sweep{animation-name:sweep;opacity:0}
@keyframes pop{0%{opacity:0;transform:scale(0)}3%{opacity:1;transform:scale(1.18)}5%,90%{opacity:1;transform:scale(1)}94%,100%{opacity:0;transform:scale(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-120px)}6%,90%{opacity:1;transform:translateY(0)}94%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}5%,90%{opacity:1;transform:scaleX(1)}94%,100%{opacity:0;transform:scaleX(0)}}
@keyframes fade{0%{opacity:0}4%,90%{opacity:1}94%,100%{opacity:0}}
@keyframes noise{0%,8%{opacity:1}24%,94%{opacity:0}100%{opacity:1}}
@keyframes draw{0%{stroke-dashoffset:1}18%,90%{stroke-dashoffset:0}94%,100%{stroke-dashoffset:1}}
@keyframes sweep{0%,30%{opacity:0;transform:translateX(0)}32%{opacity:.7}55%{opacity:.7;transform:translateX(var(--d))}57%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

async function card(name, W, H, draw) {
  for (const [mode, c] of Object.entries(themes)) {
    seed = 473;
    const used = { 400: new Set(), 700: new Set() };
    const text = (x, y, s, size = 18, fill = c.text, weight = 400, extra = '') => {
      for (const ch of String(s)) used[weight].add(ch);
      return `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${extra}>${esc(s)}</text>`;
    };
    const body = draw({ c, mode, text });
    let faces = '';
    for (const w of [400, 700]) if (used[w].size) {
      const f = await subsetFont(fonts[w], [...used[w]].join(''), { targetFormat: 'woff2' });
      faces += `@font-face{font-family:J;font-weight:${w};src:url(data:font/woff2;base64,${f.toString('base64')}) format("woff2")}`;
    }
    await writeFile(`profile/cards/${name}-${mode}.svg`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="J,monospace"><style>${faces}${CSS}</style>` +
      `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="18" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>${body}</svg>`);
  }
}
const sampleTag = (text, c, W) => data.sample ? text(W - 24, 30, 'Sample data', 14, c.sub, 400, 'text-anchor="end"') : '';

// ---------- logos ----------
const slug = { HTML: 'html5' };
function logo(label, x, y, size, color) {
  const key = (slug[label] ?? label).toLowerCase().replace(/[^a-z0-9]/g, '');
  const icon = icons['si' + key[0]?.toUpperCase() + key.slice(1)];
  const inner = icon ? `<path d="${icon.path}" fill="${color}"/>`
    : `<g fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round">${
      label === 'LinkedIn' ? '<rect x="2" y="2" width="20" height="20" rx="4"/><path d="M7 10v7M7 7v.1M11 17v-7M11 13c0-4 6-4 6 0v4"/>'
      : label === 'Email' ? '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>'
      : '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>'}</g>`;
  return `<g transform="translate(${x} ${y}) scale(${size / 24})">${inner}</g>`;
}

// ---------- photo: 40x40 cells, null = background ----------
async function portrait() {
  if (!cfg.photo || !existsSync(cfg.photo)) return null;
  let img = sharp(await sharp(cfg.photo).rotate().toBuffer());
  if (cfg.photoCrop) img = img.extract(cfg.photoCrop); // {left, top, width, height} in pixels
  const px = await img.resize(40, 40, { fit: 'cover', position: sharp.strategy.attention })
    .flatten({ background: '#ffffff' }).toColourspace('srgb').raw().toBuffer();
  const rgb = i => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];
  const bg = [0, 1, 2].map(k => [0, 39, 40, 79].reduce((s, i) => s + rgb(i)[k], 0) / 4);
  const empty = new Set(), queue = [];
  for (let i = 0; i < 40; i++) queue.push(i, i * 40, i * 40 + 39); // flood from top and sides
  while (queue.length) {
    const i = queue.pop();
    if (empty.has(i) || Math.hypot(...rgb(i).map((v, k) => v - bg[k])) > 48) continue;
    empty.add(i);
    if (i % 40) queue.push(i - 1);
    if (i % 40 < 39) queue.push(i + 1);
    if (i >= 40) queue.push(i - 40);
    if (i < 1560) queue.push(i + 40);
  }
  const lum = Array.from({ length: 1600 }, (_, i) => .299 * px[i * 3] + .587 * px[i * 3 + 1] + .114 * px[i * 3 + 2]);
  const sorted = lum.filter((_, i) => !empty.has(i)).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * .02)], hi = sorted[Math.floor(sorted.length * .98)];
  return lum.map((v, i) => empty.has(i) ? null : Math.min(1, Math.max(0, (v - lo) / (hi - lo || 1))));
}
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const face = await portrait();

const FONT = { A:'01110,10001,10001,11111,10001,10001,10001',B:'11110,10001,10001,11110,10001,10001,11110',C:'01111,10000,10000,10000,10000,10000,01111',D:'11110,10001,10001,10001,10001,10001,11110',E:'11111,10000,10000,11110,10000,10000,11111',F:'11111,10000,10000,11110,10000,10000,10000',G:'01111,10000,10000,10111,10001,10001,01111',H:'10001,10001,10001,11111,10001,10001,10001',I:'11111,00100,00100,00100,00100,00100,11111',J:'00111,00010,00010,00010,00010,10010,01100',K:'10001,10010,10100,11000,10100,10010,10001',L:'10000,10000,10000,10000,10000,10000,11111',M:'10001,11011,10101,10101,10001,10001,10001',N:'10001,11001,10101,10011,10001,10001,10001',O:'01110,10001,10001,10001,10001,10001,01110',P:'11110,10001,10001,11110,10000,10000,10000',Q:'01110,10001,10001,10001,10101,10010,01101',R:'11110,10001,10001,11110,10100,10010,10001',S:'01111,10000,10000,01110,00001,00001,11110',T:'11111,00100,00100,00100,00100,00100,00100',U:'10001,10001,10001,10001,10001,10001,01110',V:'10001,10001,10001,10001,10001,01010,00100',W:'10001,10001,10001,10101,10101,11011,10001',X:'10001,10001,01010,00100,01010,10001,10001',Y:'10001,10001,01010,00100,00100,00100,00100',Z:'11111,00001,00010,00100,01000,10000,11111' };

// ---------- cards ----------
await rm('profile/cards', { recursive: true, force: true });
await mkdir('profile/cards', { recursive: true });

await card('header', 1280, 420, ({ c, mode, text }) => {
  let out = '';
  // 7 shades. Light mode: dark pixels get strong squares. Dark mode: bright pixels do.
  const s = c.sq, shades = [s[1], mix(s[1], s[2], .5), s[2], mix(s[2], s[3], .5), s[3], mix(s[3], s[4], .5), s[4]];
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    let v;
    if (face) v = face[y * 40 + x];
    else { // placeholder silhouette until profile/photo.jpg exists
      const head = Math.hypot(x - 19.5, y - 15) < 9, body = Math.hypot((x - 19.5) / 1.3, y - 42) < 15;
      v = head || body ? .55 : null;
    }
    const fill = v === null ? s[0] : shades[Math.round((mode === 'light' ? 1 - v : v) * 6)];
    out += rect(30 + x * 9, 30 + y * 9, 7.6, 7.6, fill, anim('pop', (x + y) * .03));
  }
  const name = [...cfg.name.toUpperCase()].filter(ch => FONT[ch]).slice(0, 8);
  const cols = name.length * 6 - 1 + 2, p = Math.min(22, 800 / cols), ox = 430, oy = 70, lit = [];
  for (let x = 0; x < cols; x++) for (let y = 0; y < 9; y++) {
    const col = x - 1, letter = FONT[name[Math.floor(col / 6)]]?.split(',');
    const on = col >= 0 && col % 6 < 5 && letter?.[y - 1]?.[col % 6] === '1';
    const X = ox + x * p, Y = oy + y * p, w = p * .82;
    out += rect(X, Y, w, w, c.sq[0]) + rect(X, Y, w, w, c.sq[Math.floor(rand() * 5)], anim('noise', x * .02 + rand() * .4));
    if (on) { out += rect(X, Y, w, w, c.sq[4], anim('pop', 1.4 + x * .06)); lit.push(rect(X, Y, w, w, '#000')); }
  }
  out += `<clipPath id="n">${lit.join('')}</clipPath><g clip-path="url(#n)"><rect x="${ox - 90}" y="${oy}" width="70" height="${9 * p}" fill="#fff" class="sweep" style="--d:${cols * p + 120}px"/></g>`;
  return out + `<g ${anim('fade', 2.4)}>${text(ox, 320, cfg.role, 30, c.text, 700)}${text(ox, 360, cfg.location, 22, c.sub)}</g>`;
});

await card('about', 1280, 70 + cfg.about.length * 56, ({ c, text }) => {
  let out = text(40, 42, 'git log --graph', 18, c.sub);
  out += `<path d="M54 82V${82 + (cfg.about.length - 1) * 56}" stroke="${c.sq[2]}" stroke-width="4" pathLength="1" class="draw"/>`;
  cfg.about.forEach((a, i) => {
    const y = 82 + i * 56, hash = createHash('sha1').update(a.message).digest('hex').slice(0, 7);
    const head = i ? '' : '(HEAD -> main) ';
    out += rect(45, y - 9, 18, 18, c.sq[i ? 3 : 4], anim('pop', i * .5));
    out += `<g ${anim('fade', i * .5 + .15)}>${text(88, y + 6, hash, 18, c.sq[3], 700)}${head ? text(186, y + 6, head, 18, c.sq[4], 700) : ''}${text(186 + head.length * 10.8, y + 6, a.message)}${text(1240, y + 6, a.date, 16, c.sub, 400, 'text-anchor="end"')}</g>`;
  });
  return out;
});

await card('stack', 1280, 40 + Math.ceil(cfg.stack.length / 8) * 136 - 16 + 40, ({ c, text }) => cfg.stack.slice(0, 16).map((tool, i) => {
  const x = 40 + (i % 8) * 152, y = 40 + Math.floor(i / 8) * 136;
  return `<g ${anim('flip', i * .14)}>${rect(x, y, 136, 120, c.sq[0])}${logo(tool, x + 46, y + 20, 44, c.sq[3])}${text(x + 68, y + 98, tool, 15, c.text, 400, 'text-anchor="middle"')}</g>`;
}).join(''));

await card('stats', 630, 380, ({ c, text }) => {
  const items = [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const top = Math.log10(Math.max(1, ...items.map(i => i[1])) + 1);
  let out = text(32, 42, 'GitHub stats', 22, c.text, 700) + sampleTag(text, c, 630);
  items.forEach(([label, v], i) => {
    const x = 48 + i * 112, n = v ? Math.max(1, Math.round(Math.log10(v + 1) / top * 9)) : 0;
    out += rect(x, 308, 70, 4, c.sq[1]);
    for (let k = 0; k < n; k++) out += rect(x + 12, 284 - k * 23, 46, 20, c.sq[2 + (k * 3 / n | 0)], anim('drop', i * .25 + k * .09));
    out += `<g ${anim('fade', i * .25 + n * .09)}>${text(x + 35, 296 - n * 23 - (n ? 4 : 0), v, 20, c.text, 700, 'text-anchor="middle"')}</g>` + text(x + 35, 334, label, 15, c.sub, 400, 'text-anchor="middle"');
  });
  return out + text(315, 362, `commits: last 12 months, log scale, followers: ${data.followers}`, 13, c.sub, 400, 'text-anchor="middle"');
});

await card('languages', 630, 380, ({ c, text }) => {
  let list = Object.entries(data.languages).filter(([n]) => !cfg.hideLanguages.includes(n)).sort((a, b) => b[1] - a[1]);
  if (list.length > 6) list = [...list.slice(0, 5), ['Other', list.slice(5).reduce((s, l) => s + l[1], 0)]];
  const sum = list.reduce((s, l) => s + l[1], 0);
  let out = text(32, 42, 'Languages', 22, c.text, 700) + sampleTag(text, c, 630);
  if (!sum) return out + text(32, 90, 'No public code yet', 18, c.sub);
  const parts = list.map(([n, v]) => ({ n, exact: v / sum * 100 }));
  parts.forEach(p => p.k = Math.floor(p.exact));
  [...parts].sort((a, b) => (b.exact % 1) - (a.exact % 1)).slice(0, 100 - parts.reduce((s, p) => s + p.k, 0)).forEach(p => p.k++);
  const colors = [c.sq[4], c.sq[3], c.sq[2], c.sq[1], c.sub, c.text];
  const cells = parts.flatMap((p, i) => Array(p.k).fill(colors[i]));
  cells.forEach((fill, i) => out += rect(32 + (i % 10) * 28, 72 + Math.floor(i / 10) * 28, 24, 24, fill, anim('pop', i * .03)));
  parts.forEach((p, i) => {
    const y = 92 + i * 40;
    out += `<g ${anim('fade', .4 + i * .3)}>${rect(340, y - 14, 16, 16, colors[i])}${text(368, y, p.n, 17)}${text(598, y, p.exact.toFixed(1) + '%', 17, c.sub, 400, 'text-anchor="end"')}</g>`;
  });
  return out;
});

await card('streak', 1280, 300, ({ c, text }) => {
  const days = data.days;
  let best = [0, 0], run = 0;
  days.forEach((d, i) => { run = d.count ? run + 1 : 0; if (run > best[1]) best = [i - run + 1, run]; });
  let end = days.length - 1; if (!days[end].count) end--;
  let cur = 0; while (days[end - cur]?.count) cur++;
  const fmt = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const range = (i, n) => n ? `${fmt(days[i].date)} – ${fmt(days[i + n - 1].date)}` : 'no active streak';
  const offset = new Date(days[0].date + 'T00:00:00Z').getUTCDay();
  const pos = i => [32 + Math.floor((i + offset) / 7) * 16, 90 + ((i + offset) % 7) * 16];
  let out = text(32, 50, 'The last year', 22, c.text, 700) + (data.sample ? text(880, 50, 'Sample data', 14, c.sub, 400, 'text-anchor="end"') : '');
  days.forEach((d, i) => { const [x, y] = pos(i); out += rect(x, y, 13, 13, c.sq[d.level], anim('pop', Math.floor((i + offset) / 7) * .04)); });
  for (let k = 0; k < best[1]; k++) { const [x, y] = pos(best[0] + k); out += rect(x, y, 13, 13, 'none', `stroke="${c.text}" stroke-width="2" ` + anim('pop', 2.6 + k * Math.min(.15, 3 / best[1]))); }
  out += text(32, 236, 'Outlined squares: longest streak', 14, c.sub);
  [['Total contributions', data.total, `${fmt(days[0].date)} – ${fmt(days.at(-1).date)}`], ['Current streak', `${cur} ${cur === 1 ? 'day' : 'days'}`, range(end - cur + 1, cur)], ['Longest streak', `${best[1]} ${best[1] === 1 ? 'day' : 'days'}`, range(...best)]].forEach(([label, v, when], i) => {
    const y = 58 + i * 80;
    out += `<g ${anim('fade', 1 + i * .5)}>${text(930, y, label, 15, c.sub)}${text(930, y + 32, v, 28, c.sq[3], 700)}${text(930, y + 52, when, 13, c.sub)}</g>`;
  });
  return out;
});

await card('projects-title', 1280, 96, ({ c, text }) =>
  [0, 1, 2].map(i => rect(36 + i * 28, 38, 20, 20, c.sq[2 + i], anim('pop', i * .2))).join('') + text(136, 58, 'Projects', 28, c.text, 700));

const dots = { PHP: '#4F5D95', Python: '#3572A5', JavaScript: '#F1E05A', CSS: '#663399', HTML: '#E34C26' };
const wrap = (s, n) => s.split(' ').reduce((l, w) => { if (l.length && (l.at(-1) + ' ' + w).length <= n) l[l.length - 1] += ' ' + w; else l.push(w); return l; }, []);
for (const [i, p] of cfg.projects.entries()) await card(`project-${i + 1}`, 630, 250, ({ c, text }) => {
  let out = [0, 1, 2, 3, 4].map(k => rect(32 + k * 18, 28, 13, 13, c.sq[k], anim('pop', k * .1))).join('');
  out += `<g ${anim('fade', .4)}>${text(32, 82, p.name, 26, c.text, 700)}${wrap(p.description, 52).slice(0, 3).map((l, k) => text(32, 118 + k * 26, l, 17, c.sub)).join('')}`;
  out += `<circle cx="39" cy="213" r="7" fill="${dots[p.language] ?? c.sq[3]}"/>${text(54, 219, p.language, 16)}</g>`;
  let x = 180;
  p.tags.forEach((t, k) => { const w = t.length * 9 + 22; out += `<g ${anim('pop', .7 + k * .15)}>${rect(x, 199, w, 28, c.sq[0])}${text(x + 11, 218, t, 15)}</g>`; x += w + 10; });
  return out;
});

const links = [['Instagram', 'instagram'], ['GitHub', 'github'], ['LinkedIn', 'linkedin'], ['Email', 'email']].filter(([, k]) => cfg.links[k]);
for (const [label, key] of links) await card(`link-${key}`, 300, 88, ({ c, text }) =>
  `<g ${anim('pop', .1)}>${rect(20, 20, 48, 48, c.sq[0])}${logo(label, 30, 30, 28, c.sq[3])}</g><g ${anim('fade', .4)}>${text(88, 52, label, 24, c.text, 700)}</g>`);

await card('footer', 1280, 170, ({ c, text }) => {
  let out = text(40, 50, '$ git push origin main', 22, c.text, 700);
  for (let i = 0; i < 50; i++) out += rect(40 + i * 24, 74, 20, 20, c.sq[0]) + rect(40 + i * 24, 74, 20, 20, c.sq[3], anim('pop', .6 + i * .07));
  return out + `<g ${anim('fade', 4.4)}>${text(40, 136, 'Everything up-to-date', 20, c.sub)}</g>`;
});

// ---------- README ----------
const pic = (name, width, alt) => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const a = (href, inner) => `<a href="${esc(href)}">${inner}</a>`;
const note = data.sample ? ' (sample data)' : '';
const projects = cfg.projects.map((p, i) => a(p.url, pic(`project-${i + 1}`, '49%', `${p.name}: ${p.description} (${p.language})`)));
const blocks = [
  pic('header', '100%', `${cfg.name}, ${cfg.role}, ${cfg.location}`),
  pic('about', '100%', 'About: ' + cfg.about.map(x => `${x.date}: ${x.message}`).join('; ')),
  pic('stack', '100%', 'Stack: ' + cfg.stack.join(', ')),
  pic('stats', '49%', `GitHub stats${note}: ${data.commits} commits, ${data.prs} pull requests, ${data.issues} issues, ${data.stars} stars, ${data.repos} repos`) + '\n' + pic('languages', '49%', `Most used languages${note}`),
  pic('streak', '100%', `Contribution graph and streaks${note}: ${data.total} contributions in the last year`),
  pic('projects-title', '100%', 'Projects'),
  projects.join('\n'),
  links.map(([label, k]) => a(k === 'email' ? `mailto:${cfg.links.email}` : cfg.links[k], pic(`link-${k}`, '23%', label))).join('\n'),
  pic('footer', '100%', 'git push origin main: Everything up-to-date'),
];
await writeFile('README.md', blocks.map(b => `<p align="center">\n${b}\n</p>`).join('\n') + '\n');
console.log(`Rendered cards${data.sample ? ' with sample data' : ''}${face ? '' : ' (no photo: placeholder portrait)'}`);
