// SahiNahi server - zero-dependency Node (>= 20) web app: JSON API + static frontend.
// Data lives in data/db.json (created from seed/titles.json on first run).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8931);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PUBLIC = path.join(ROOT, 'public');
const SECURE_COOKIE = process.env.INSECURE_COOKIE ? '' : '; Secure';

// ---------- scoring rules ----------
export const BADGE = { minCritic: 85, minAudience: 80, minCriticReviews: 5 };
const pct = (s, n) => (n ? Math.round((s / n) * 100) : null);

// ---------- storage ----------
function seedDb() {
  const titles = JSON.parse(fs.readFileSync(path.join(ROOT, 'seed', 'titles.json'), 'utf8'));
  return { version: 1, titles, users: [], ratings: [], sessions: {} };
}
fs.mkdirSync(DATA_DIR, { recursive: true });
let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : seedDb();
// Titles are static seed data: refresh them on every start (accounts, sessions and ratings are kept).
db.titles = seedDb().titles;
// Real poster images (posters/<id>.jpg, from each title's Wikipedia infobox) where available.
const POSTERS = path.join(ROOT, 'posters');
for (const t of db.titles) if (fs.existsSync(path.join(POSTERS, t.id + '.jpg'))) t.poster = { ...t.poster, img: `/posters/${t.id}.jpg` };
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 200);
}
save();

// ---------- domain ----------
function audienceCounts(t) {
  let s = t.seedAudience.sahi, n = t.seedAudience.sahi + t.seedAudience.nahi;
  for (const r of db.ratings) if (r.titleId === t.id) { n++; if (r.verdict === 'sahi') s++; }
  return { sahi: s, total: n };
}
function summary(t) {
  const c = t.critics, a = audienceCounts(t);
  const criticPct = pct(c.sahi, c.sahi + c.nahi), audiencePct = pct(a.sahi, a.total);
  const certified = criticPct >= BADGE.minCritic && audiencePct >= BADGE.minAudience && c.sahi + c.nahi >= BADGE.minCriticReviews;
  return {
    id: t.id, title: t.title, type: t.type, platform: t.platform || null, language: t.language, year: t.year,
    release: t.release, genres: t.genres, director: t.director, poster: t.poster, trending: t.trending,
    critic: { pct: criticPct, count: c.sahi + c.nahi }, audience: { pct: audiencePct, exact: a.total ? Math.round((a.sahi / a.total) * 1000) / 10 : null, sahi: a.sahi, count: a.total }, certified,
  };
}
function detail(t, userId) {
  const reviews = db.ratings.filter((r) => r.titleId === t.id && r.text)
    .sort((x, y) => y.created.localeCompare(x.created)).slice(0, 30)
    .map((r) => ({ user: (db.users.find((u) => u.id === r.userId) || {}).username || 'deleted', verdict: r.verdict, text: r.text, created: r.created }));
  const mine = userId ? db.ratings.find((r) => r.titleId === t.id && r.userId === userId) : null;
  return { ...summary(t), director: t.director, cast: t.cast, runtime: t.runtime, synopsis: t.synopsis,
    criticReviews: t.criticReviews || [], reviews, myRating: mine ? { verdict: mine.verdict, text: mine.text } : null };
}

// ---------- auth ----------
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
function newSession(userId) {
  const sid = crypto.randomBytes(32).toString('hex');
  db.sessions[sid] = { userId, created: Date.now() };
  save();
  return sid;
}
function currentUser(req) {
  const m = /(?:^|;\s*)sn_sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  const s = m && db.sessions[m[1]];
  if (!s || Date.now() - s.created > 30 * 86400e3) return null;
  return db.users.find((u) => u.id === s.userId) || null;
}
const cookie = (sid, maxAge) => `sn_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${SECURE_COOKIE}`;

// ---------- tiny rate limiter ----------
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(), b = buckets.get(key) || { n: 0, t: now };
  if (now - b.t > windowMs) { b.n = 0; b.t = now; }
  b.n++; buckets.set(key, b);
  return b.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now - b.t > 3600e3) buckets.delete(k); }, 600e3).unref();

// ---------- http helpers ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; form-action 'self'",
};
function send(res, code, obj, extra = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SEC_HEADERS, ...extra });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', (d) => { b += d; if (b.length > 16384) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { reject(new Error('bad json')); } });
  });
}
const ip = (req) => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
// Design previews: /d/, /e/, /f/ serve public-d, public-e, public-f (same API and data). Root = live skin.
const SKINS = { d: path.join(ROOT, 'public-d'), e: path.join(ROOT, 'public-e'), f: path.join(ROOT, 'public-f') };
function serveStatic(req, res, p) {
  let BASE = PUBLIC;
  if (p.startsWith('/posters/')) { BASE = POSTERS; p = p.slice(8); }
  else { const m = /^\/([def])(\/.*)?$/.exec(p); if (m && fs.existsSync(SKINS[m[1]])) { if (!m[2]) { res.writeHead(301, { Location: `/${m[1]}/` }); return res.end(); } BASE = SKINS[m[1]]; p = m[2]; } }
  let file = path.normalize(path.join(BASE, decodeURIComponent(p)));
  if (!file.startsWith(BASE)) { res.writeHead(403); return res.end(); }
  if (BASE === POSTERS && !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(BASE, 'index.html');
  const ext = path.extname(file);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600', ...SEC_HEADERS });
  fs.createReadStream(file).pipe(res);
}

// ---------- routes ----------
async function api(req, res, url) {
  const user = currentUser(req);
  const p = url.pathname;
  if (req.method === 'GET' && p === '/api/health') return send(res, 200, { ok: true, titles: db.titles.length });
  if (req.method === 'GET' && p === '/api/meta') {
    return send(res, 200, {
      languages: [...new Set(db.titles.map((t) => t.language))].sort(),
      genres: [...new Set(db.titles.flatMap((t) => t.genres))].sort(), badge: BADGE,
    });
  }
  if (req.method === 'GET' && p === '/api/titles') {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const lang = url.searchParams.get('lang'), genre = url.searchParams.get('genre'), type = url.searchParams.get('type');
    const sort = url.searchParams.get('sort') || 'trending';
    let list = db.titles.filter((t) =>
      (!q || [t.title, t.director, ...t.cast, t.language, ...t.genres].join(' ').toLowerCase().includes(q)) &&
      (!lang || t.language === lang) && (!genre || t.genres.includes(genre)) && (!type || t.type === type)).map(summary);
    const by = { trending: (a, b) => (b.trending || 0) - (a.trending || 0), new: (a, b) => b.release.localeCompare(a.release),
      critic: (a, b) => b.critic.pct - a.critic.pct, audience: (a, b) => b.audience.pct - a.audience.pct, title: (a, b) => a.title.localeCompare(b.title) };
    list.sort(by[sort] || by.trending);
    if (url.searchParams.get('certified') === '1') list = list.filter((t) => t.certified);
    return send(res, 200, { titles: list });
  }
  let m = /^\/api\/titles\/([a-z0-9-]{1,60})$/.exec(p);
  if (req.method === 'GET' && m) {
    const t = db.titles.find((x) => x.id === m[1]);
    return t ? send(res, 200, detail(t, user && user.id)) : send(res, 404, { error: 'Title not found' });
  }
  m = /^\/api\/titles\/([a-z0-9-]{1,60})\/rate$/.exec(p);
  if (req.method === 'POST' && m) {
    if (!user) return send(res, 401, { error: 'Sign in to rate' });
    if (limited('rate:' + user.id, 30, 60e3)) return send(res, 429, { error: 'Slow down a little' });
    const t = db.titles.find((x) => x.id === m[1]);
    if (!t) return send(res, 404, { error: 'Title not found' });
    const b = await body(req);
    if (!['sahi', 'nahi'].includes(b.verdict)) return send(res, 400, { error: 'Pick Sahi or Nahi' });
    const text = String(b.text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
    const existing = db.ratings.find((r) => r.titleId === t.id && r.userId === user.id);
    if (existing) Object.assign(existing, { verdict: b.verdict, text, created: new Date().toISOString() });
    else db.ratings.push({ id: crypto.randomUUID(), titleId: t.id, userId: user.id, verdict: b.verdict, text, created: new Date().toISOString() });
    save();
    return send(res, 200, detail(t, user.id));
  }
  if (req.method === 'GET' && p === '/api/me') return send(res, 200, { user: user ? { username: user.username } : null });
  if (req.method === 'POST' && (p === '/api/signup' || p === '/api/login')) {
    if (limited('auth:' + ip(req), 20, 15 * 60e3)) return send(res, 429, { error: 'Too many attempts, try again later' });
    const b = await body(req);
    const username = String(b.username || '').trim().toLowerCase(), password = String(b.password || '');
    if (p === '/api/signup') {
      if (!/^[a-z0-9_]{3,20}$/.test(username)) return send(res, 400, { error: 'Username: 3-20 letters, numbers or _' });
      if (password.length < 8 || password.length > 200) return send(res, 400, { error: 'Password: at least 8 characters' });
      if (db.users.some((u) => u.username === username)) return send(res, 409, { error: 'That username is taken' });
      const salt = crypto.randomBytes(16).toString('hex');
      const u = { id: crypto.randomUUID(), username, salt, hash: hashPw(password, salt), created: new Date().toISOString() };
      db.users.push(u);
      return send(res, 201, { user: { username } }, { 'Set-Cookie': cookie(newSession(u.id), 30 * 86400) });
    }
    const u = db.users.find((x) => x.username === username);
    const ok = u && crypto.timingSafeEqual(Buffer.from(hashPw(password, u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
    if (!ok) return send(res, 401, { error: 'Wrong username or password' });
    return send(res, 200, { user: { username } }, { 'Set-Cookie': cookie(newSession(u.id), 30 * 86400) });
  }
  if (req.method === 'POST' && p === '/api/logout') {
    const mm = /(?:^|;\s*)sn_sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    if (mm) { delete db.sessions[mm[1]]; save(); }
    return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
  }
  return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (req.method === 'POST' && req.headers.origin && process.env.ORIGIN && req.headers.origin !== process.env.ORIGIN) return send(res, 403, { error: 'Bad origin' });
      return await api(req, res, url);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    return send(res, 400, { error: e.message === 'too large' || e.message === 'bad json' ? 'Bad request' : 'Something went wrong' });
  }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, HOST, () => console.log(`SahiNahi on http://${HOST}:${PORT}`));
export { server, summary };
