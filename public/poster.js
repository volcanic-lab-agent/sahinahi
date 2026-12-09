// Generated typographic posters: original art driven by poster.bg / poster.fg / poster.motif and the title text.
import { esc } from './util.js';

function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
const f1 = (n) => (+n).toFixed(1);
let uid = 0;

const P = 196; // art area height (title block below)
const C = (x, y, r, f, o) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="${f}"${o ? ` opacity="${o}"` : ''}/>`;

const MOTIFS = [
  // 0 sunburst
  (bg, fg, r) => {
    const cx = 60 + r() * 80, cy = 90 + r() * 40, n = 20 + 4 * Math.floor(r() * 3); let m = '';
    for (let i = 0; i < n; i += 2) {
      const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832;
      m += `<path d="M${f1(cx)} ${f1(cy)}L${f1(cx + 300 * Math.cos(a))} ${f1(cy + 300 * Math.sin(a))}L${f1(cx + 300 * Math.cos(b))} ${f1(cy + 300 * Math.sin(b))}Z" fill="${fg}" opacity=".28"/>`;
    }
    return m + C(cx, cy, 42, fg) + C(cx, cy, 29, bg) + C(cx, cy, 15, fg);
  },
  // 1 descending rings
  (bg, fg, r) => {
    const cx = 80 + r() * 40; let m = '';
    for (let k = 0; k < 8; k++) m += `<ellipse cx="${f1(cx)}" cy="${26 + k * 20}" rx="${96 - k * 11}" ry="${f1(22 - k * 1.6)}" fill="none" stroke="${fg}" stroke-width="${f1(2.6 - k * 0.2)}" opacity="${f1(0.95 - k * 0.08)}"/>`;
    return m + C(cx, 180, 5, fg) + `<path d="M${f1(cx)} 0V175" stroke="${fg}" stroke-width="1.2" stroke-dasharray="3 4" opacity=".7"/>`;
  },
  // 2 nested arches
  (bg, fg, r) => {
    const s = 0.85 + r() * 0.3;
    return `<g transform="translate(100 ${P}) scale(${f1(s)}) translate(-100 -${P})"><path d="M30 ${P}V100A70 70 0 0 1 170 100V${P}Z" fill="${fg}"/><path d="M52 ${P}V108A48 48 0 0 1 148 108V${P}Z" fill="${bg}"/><path d="M68 ${P}V116A32 32 0 0 1 132 116V${P}Z" fill="${fg}" opacity=".55"/></g>` +
      C(40 + r() * 120, 30 + r() * 20, 7, fg) + `<path d="M0 ${P - 14}H200" stroke="${fg}" stroke-width="1" opacity=".5"/>`;
  },
  // 3 stacked diamonds + bunting
  (bg, fg, r) => {
    let m = ''; const cy = 96 + r() * 14;
    [84, 64, 46, 30, 16].forEach((s, i) => { m += `<rect x="${100 - s}" y="${f1(cy - s)}" width="${s * 2}" height="${s * 2}" transform="rotate(45 100 ${f1(cy)})" fill="${i % 2 ? bg : fg}" opacity="${i % 2 ? 1 : 0.9}"/>`; });
    for (let i = 0; i < 10; i++) m += `<path d="M${i * 22} 0l11 14l11-14z" fill="${fg}" opacity=".45"/>`;
    return m;
  },
  // 4 rising bars with a line
  (bg, fg, r) => {
    let m = ''; const pts = [];
    for (let i = 0; i < 10; i++) {
      const h = 26 + i * 12 + r() * 30 - (r() < 0.15 ? 50 : 0);
      m += `<rect x="${i * 20 + 3}" y="${f1(P - h)}" width="14" height="${f1(h)}" fill="${fg}" opacity="${f1(0.25 + i * 0.05)}"/>`;
      pts.push(`${i * 20 + 10},${f1(P - h - 8)}`);
    }
    for (let y = 30; y < P; y += 30) m += `<path d="M0 ${y}H200" stroke="${fg}" stroke-width=".5" opacity=".3"/>`;
    return m + `<polyline points="${pts.join(' ')}" fill="none" stroke="${fg}" stroke-width="2.2"/>`;
  },
  // 5 waves + moon
  (bg, fg, r) => {
    let m = '';
    for (let i = 0; i < 9; i++) m += `<path d="M-10 ${50 + i * 17}q25 -12 50 0t50 0t50 0t50 0t50 0" stroke="${fg}" stroke-width="1.6" fill="none" opacity="${f1(0.2 + i * 0.08)}"/>`;
    const mx = 50 + r() * 100;
    m += C(mx, 40, 22, fg) + C(mx + 10, 34, 19, bg);
    for (let i = 0; i < 14; i++) m += C(r() * 190 + 5, r() * 40 + 4, r() * 1.2 + 0.4, fg, '.7');
    return m;
  },
];

export function poster(t, { label = false } = {}) {
  const { bg = '#333', fg = '#eee', motif = 0 } = t.poster || {};
  const h = hash(t.id || t.title);
  const r = rng(h);
  const art = (MOTIFS[motif % MOTIFS.length] || MOTIFS[0])(bg, fg, r);
  const up = (h >> 3) % 2 === 0; // sans caps or serif, varied per title
  const [main, sub] = String(t.title).split(/:\s*/);
  const words = (up ? main.toUpperCase() : main).split(' ');
  const maxC = up ? 9 : 11; const lines = [];
  for (const w of words) { const L = lines[lines.length - 1]; if (L && (L + ' ' + w).length <= maxC) lines[lines.length - 1] = L + ' ' + w; else lines.push(w); }
  const k = up ? 0.74 : 0.56;
  const longest = Math.max(...lines.map((l) => l.length));
  let fs = Math.min(up ? 40 : 44, 172 / (longest * k)); fs = Math.min(fs, (sub ? 58 : 66) / lines.length);
  const lh = fs * 0.98, block = lines.length * lh;
  const y0 = P + 16 + fs * 0.82 + Math.max(0, (64 - block - (sub ? 14 : 0)) / 2);
  const tx = lines.map((l, i) => `<text x="14" y="${f1(y0 + i * lh)}" font-family="${up ? 'Inter,Arial,sans-serif' : 'Fraunces,Georgia,serif'}" font-weight="${up ? 800 : 700}" font-size="${f1(fs)}" letter-spacing="${up ? -0.5 : -0.8}" fill="${fg}"${l.length * fs * k > 172 ? ' textLength="172" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(l)}</text>`).join('');
  const sb = sub ? `<text x="14" y="${f1(y0 + (lines.length - 1) * lh + 15)}" font-family="Fraunces,Georgia,serif" font-style="italic" font-size="10.5" fill="${fg}" opacity=".9">${esc(sub)}</text>` : '';
  const tag = `${String(t.language || '').toUpperCase()} · ${t.year || ''}${t.type === 'show' && t.platform ? ' · ' + t.platform.toUpperCase() : ''}`;
  const id = 'pc' + ++uid;
  const a11y = label ? `role="img" aria-label="Typographic poster for ${esc(t.title)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg viewBox="0 0 200 300" ${a11y}><rect width="200" height="300" fill="${bg}"/><clipPath id="${id}"><rect width="200" height="${P}"/></clipPath><g clip-path="url(#${id})"><g${(h >> 5) % 2 ? ' transform="translate(200 0) scale(-1 1)"' : ''}>${art}</g></g><path d="M14 ${P + 4}H186" stroke="${fg}" stroke-width="1" opacity=".6"/>${tx}${sb}<text x="14" y="289" font-family="Inter,Arial,sans-serif" font-weight="600" font-size="7.6" letter-spacing="1.4" fill="${fg}" opacity=".85">${esc(tag)}</text></svg>`;
}
