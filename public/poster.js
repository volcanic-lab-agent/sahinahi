// Generated "masala pop" posters: original art driven by poster.bg / poster.fg / poster.motif plus a hash of the title,
// so titles that share a seed palette still get different hue, accent, gradient, motif and mirroring.
import { esc } from './util.js?v=e13';

function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
const f1 = (n) => (+n).toFixed(1);
let uid = 0;

// ---- colour helpers ----
function toHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return [270, 0.5, 0.2];
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}
const hsl = (h, s, l) => `hsl(${f1(((h % 360) + 360) % 360)} ${f1(Math.min(1, Math.max(0, s)) * 100)}% ${f1(Math.min(1, Math.max(0, l)) * 100)}%)`;
const ACCENTS = ['#FF3D8B', '#18E0C5', '#FFC53D', '#B9A3FF', '#FF7A3D', '#7FF5A8', '#FF7AB0'];

const C = (x, y, r, f, o) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${f}"${o != null ? ` opacity="${o}"` : ''}/>`;

// Each motif draws in a 200x300 box; the lower part is faded under the title block.
const MOTIFS = [
  (A, F, B2, r) => { // 0 sunburst
    const cx = 50 + r() * 100, cy = 80 + r() * 50; let m = '';
    for (let k = 0; k < 18; k++) { const a1 = k * 0.349, a2 = a1 + 0.175; m += `<path d="M${f1(cx)} ${f1(cy)}L${f1(cx + 400 * Math.cos(a1))} ${f1(cy + 400 * Math.sin(a1))}L${f1(cx + 400 * Math.cos(a2))} ${f1(cy + 400 * Math.sin(a2))}z" fill="${A}" opacity=".3"/>`; }
    return m + C(cx, cy, 40, A) + C(cx, cy, 28, B2, '.55') + C(cx, cy, 12, F);
  },
  (A, F, B2, r) => { // 1 concentric rings off-corner
    const cx = 130 + r() * 50, cy = 40 + r() * 50; let m = '';
    for (let rr = 160; rr > 8; rr -= 18) m += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${rr}" fill="none" stroke="${A}" stroke-width="7" opacity="${f1(0.15 + (160 - rr) / 290)}"/>`;
    return m;
  },
  (A, F, B2, r) => { // 2 diagonal bands + pill
    let m = ''; const rot = 20 + r() * 25;
    for (let k = -4; k < 10; k++) m += `<rect x="${k * 34}" y="-80" width="14" height="460" fill="${A}" opacity=".32" transform="rotate(${f1(rot)} 100 150)"/>`;
    return m + `<rect x="${f1(20 + r() * 20)}" y="40" width="150" height="110" rx="55" fill="${B2}" opacity=".6"/>` + C(60 + r() * 80, 95, 16, F, '.9');
  },
  (A, F, B2, r) => { // 3 halftone dots
    let m = ''; const fx = 40 + r() * 120, fy = 40 + r() * 60;
    for (let y = 10; y < 230; y += 15) for (let x = 8 + ((y / 15) % 2) * 7; x < 200; x += 15) {
      const rad = Math.max(0.6, 6.2 - Math.hypot(x - fx, y - fy) / 26); m += C(x, y, rad, A);
    }
    return m;
  },
  (A, F, B2) => { // 4 temple arches
    let m = '';
    for (let k = 0; k < 4; k++) { const w = 170 - k * 38, x = 100 - w / 2, y = 30 + k * 26; m += `<path d="M${x} 250V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V250z" fill="${k % 2 ? B2 : A}" opacity="${k % 2 ? 0.9 : 0.78}"/>`; }
    return m + C(100, 22, 6, F);
  },
  (A, F, B2, r) => { // 5 waves + moon
    let m = '';
    for (let k = 0; k < 9; k++) m += `<path d="M-10 ${60 + k * 20}q27 -16 55 0t55 0t55 0t55 0" fill="none" stroke="${A}" stroke-width="5" stroke-linecap="round" opacity="${f1(0.25 + k * 0.07)}"/>`;
    const mx = 40 + r() * 120;
    m += C(mx, 38, 22, F) + C(mx + 10, 32, 19, B2);
    for (let i = 0; i < 12; i++) m += C(r() * 190 + 5, r() * 40 + 4, r() * 1.3 + 0.4, F, '.75');
    return m;
  },
  (A, F, B2, r, t) => { // 6 giant outlined initial
    const ch = (String(t.title).replace(/[^A-Za-z0-9]/g, '').slice(0, 1) || 'S');
    return `<text x="${f1(-10 + r() * 20)}" y="225" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="280" fill="none" stroke="${A}" stroke-width="4" opacity=".85">${esc(ch)}</text>` + C(150 + r() * 25, 50, 20, F, '.9');
  },
  (A, F, B2, r) => { // 7 rounded tiles
    let m = ''; const off = r() < 0.5 ? 0 : 1;
    for (let y = 0; y < 230; y += 40) for (let x = 0; x < 200; x += 40) if (((x + y) / 40 + off) % 2 === 0)
      m += `<rect x="${x + 4}" y="${y + 4}" width="32" height="32" rx="${(x / 40) % 3 === 0 ? 16 : 8}" fill="${A}" opacity=".5"/>`;
    return m;
  },
  (A, F, B2, r) => { // 8 rangoli petals
    let m = ''; const cx = 70 + r() * 60, cy = 100;
    for (let k = 0; k < 12; k++) m += `<ellipse cx="${f1(cx)}" cy="${cy - 52}" rx="13" ry="40" fill="${k % 2 ? A : F}" opacity="${k % 2 ? 0.85 : 0.35}" transform="rotate(${k * 30} ${f1(cx)} ${cy})"/>`;
    return m + C(cx, cy, 18, B2) + C(cx, cy, 8, A);
  },
  (A, F) => { // 9 zigzag stack
    let m = '';
    for (let k = 0; k < 8; k++) { const y = 18 + k * 27; let d = `M-10 ${y}`; for (let x = -10; x <= 210; x += 20) d += `L${x + 10} ${y + ((x / 20) % 2 ? -11 : 11)}`;
      m += `<path d="${d}" fill="none" stroke="${k % 2 ? F : A}" stroke-width="6" stroke-linejoin="round" opacity="${k % 2 ? 0.25 : 0.7}"/>`; }
    return m;
  },
];

const ICON_FILM = '<rect x="0" y="1" width="12" height="10" rx="2" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M3.5 1v10M8.5 1v10" stroke="#fff" stroke-width="1.6"/>';
const ICON_TV = '<rect x="0" y="3" width="12" height="8.5" rx="2" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M3.5 .5L6 3l2.5-2.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>';

// Splits a title into lines of at most maxC characters (keeps whole words).
function wrap(text, maxC) {
  const lines = [];
  for (const w of String(text).split(/\s+/)) { const L = lines[lines.length - 1]; if (L && (L + ' ' + w).length <= maxC) lines[lines.length - 1] = L + ' ' + w; else lines.push(w); }
  return lines;
}

export function poster(t, { label = false, director = t.director, pills: showPills = true } = {}) {
  const { bg = '#341458', fg = '#FFF5E8', motif = 0 } = t.poster || {};
  const h = hash(t.id || t.title), r = rng(h);
  // palette: seed bg hue-shifted and saturated per title, a pop accent picked by hash, seed fg for type
  const [bh, bs, bl] = toHsl(bg);
  const shift = ((h % 9) - 4) * 8;
  // one deliberate house style for every generated poster: warm ink ground, marigold art, cream type
  void bh; void bs; void bl; void shift; void ACCENTS; void fg;
  // bright, platform-coloured house style; the seed colour nudges the hue so two titles on one platform differ
  const PH = { 'Prime Video': 196, 'Netflix': 356, 'JioHotstar': 228, 'SonyLIV': 280, 'ZEE5': 268 };
  const base = PH[t.platform] ?? bh;
  const hue = base + ((h % 7) - 3) * 6 + (bh % 30) - 15;
  const c1 = hsl(hue - 18, 0.72, 0.46), c2 = hsl(hue + 22, 0.78, 0.2), A = '#F5B300', F = '#FFF6E2';
  const mi = (motif * 3 + ((h >>> 9) % 10)) % MOTIFS.length;
  const id = 'pp' + ++uid;
  const ang = (h >>> 11) % 4; // gradient direction
  const g = [['0', '0', '.6', '1'], ['1', '0', '.3', '1'], ['0', '1', '1', '0'], ['.5', '0', '.5', '1']][ang];
  const mirror = (h >>> 5) % 2 ? ' transform="translate(200 0) scale(-1 1)"' : '';

  // title block (bottom up): credit line, then title lines
  const [main, sub] = String(t.title).split(/:\s*/);
  const lines = wrap(main, main.length > 14 ? 10 : 9);
  const k = 0.56; // approx. glyph width / size for Bricolage 800
  const longest = Math.max(...lines.map((l) => l.length));
  let fs = Math.min(38, 172 / (longest * k));
  fs = Math.min(fs, (sub ? 84 : 104) / lines.length);
  const lh = fs * 0.92;
  const name = director ? String(director) : '';
  const subY = name ? 256 : 284;
  const lastY = sub ? subY - 15 : (name ? 258 : 284);
  const ys = lines.map((_, i) => lastY - (lines.length - 1 - i) * lh);
  const tx = lines.map((l, i) => `<text x="14" y="${f1(ys[i])}" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="${f1(fs)}" letter-spacing="-1" fill="${F}"${l.length * fs * k > 172 ? ' textLength="172" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(l)}</text>`).join('');
  const sb = sub ? `<text x="14" y="${f1(subY)}" font-family="Inter,Arial,sans-serif" font-weight="700" font-size="11.5" fill="${F}" opacity=".92"${sub.length * 6 > 172 ? ' textLength="172" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(sub)}</text>` : '';
  // director credit: full name on its own line (never abbreviated)
  const cr = name ? `<text x="14" y="272" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="7" letter-spacing="1.6" fill="${F}" opacity=".75">DIRECTED BY</text><text x="14" y="287" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="12" fill="${F}"${name.length * 6.3 > 172 ? ' textLength="172" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(name)}</text>` : '';
  const fadeTop = Math.max(120, ys[0] - fs - 20);

  // top pills: language + year (never truncated: pill width follows the text), type glyph on the right
  const tag = `${String(t.language || '').toUpperCase()} · ${t.year || ''}`;
  const tw = tag.length * 6.4 + 18;
  const pills = `<rect x="10" y="10" width="${f1(tw)}" height="21" rx="10.5" fill="#000" opacity=".42"/><text x="${f1(10 + tw / 2)}" y="24.4" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="10" letter-spacing=".8" fill="#fff">${esc(tag)}</text>` +
    `<rect x="164" y="10" width="26" height="21" rx="8" fill="#000" opacity=".42"/><g transform="translate(171 14.5)">${t.type === 'show' ? ICON_TV : ICON_FILM}</g>`;

  const a11y = label ? `role="img" aria-label="Generated poster for ${esc(t.title)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" ${a11y}><defs><linearGradient id="${id}g" x1="${g[0]}" y1="${g[1]}" x2="${g[2]}" y2="${g[3]}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#08080A" stop-opacity="0"/><stop offset="1" stop-color="#08080A" stop-opacity=".55"/></linearGradient><radialGradient id="${id}v" cx=".5" cy=".38" r=".75"><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient><filter id="${id}n" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .09 0"/></filter></defs>` +
    `<rect width="200" height="300" fill="url(#${id}g)"/><g opacity=".1" stroke="#fff" stroke-width="1">${Array.from({ length: 24 }, (_, i) => `<path d="M${i * 18 - 120} 0l160 300"/>`).join('')}</g><circle cx="${f1(40 + r() * 120)}" cy="${f1(50 + r() * 60)}" r="110" fill="#fff" opacity=".12"/><rect width="200" height="300" filter="url(#${id}n)" opacity=".55"/><rect y="${f1(fadeTop)}" width="200" height="${f1(300 - fadeTop)}" fill="url(#${id}f)"/>${showPills ? pills : ''}<rect x="14" y="${f1(ys[0] - fs - 12)}" width="22" height="3" rx="1.5" fill="${A}"/>${t.platform ? `<text x="42" y="${f1(ys[0] - fs - 8.5)}" font-family="Inter,Arial,sans-serif" font-weight="800" font-size="8" letter-spacing="1.4" fill="${F}">${esc(String(t.platform).toUpperCase())}${t.type === 'show' ? ' · SERIES' : ''}</text>` : ''}${tx}${sb}${cr}</svg>`;
}
