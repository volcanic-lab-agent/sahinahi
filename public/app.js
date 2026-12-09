// SahiNahi frontend, Direction C ("Masala pop streaming app"): vanilla ES modules, hash routes.
//   #/                 home (Certified lead, trending rail, Sahi Index, new releases rail, all titles)
//   #/browse?q=&lang=&genre=&type=&sort=&certified=1   filtered results
//   #/title/<id>       title page (slide-up sheet on phones, grid on desktop) with Rate it box
//   #/how              how scores work
//   #/account          sign in / sign up / log out and your ratings
import { esc, fmtN, fmtD, fmtAgo, typeLbl, icon as icon0, pctTxt, api, ApiError } from './util.js';
import { poster } from './poster.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const SITE = "SahiNahi — India's Review Index";
const DEFAULT_SORT = 'trending';
const MAXLEN = 280;
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// sticker icons use a 48-unit viewBox
const icon = (p) => icon0(p).replace('viewBox="0 0 24 24"', 'viewBox="0 0 48 48"');
const certIco = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><use href="#i-cert"/></svg>';

const S = {
  meta: { languages: [], genres: [], badge: { minCritic: 85, minAudience: 80, minCriticReviews: 5 } },
  me: null,
  all: [],
  dir: {}, // id -> director (full name), used for poster credits
  F: { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false },
  view: null, key: null, titleId: null, lastTitleId: null,
  detail: null, draft: {}, // draft[id] = {verdict,text}
  scroll: new Map(), browseCtl: null, booted: false,
};

const live = (msg) => { const el = $('#live'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); };

/* ---------------- routing ---------------- */
function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = h.split('?');
  const m = /^\/title\/([a-z0-9-]{1,60})\/?$/.exec(path);
  if (m) return { view: 'title', id: m[1] };
  if (path === '/browse') return { view: 'browse', params: new URLSearchParams(qs) };
  if (path === '/how') return { view: 'how' };
  if (path === '/account') return { view: 'account' };
  return { view: 'home' };
}
function filtersToQuery(F) {
  const p = new URLSearchParams();
  if (F.q) p.set('q', F.q);
  if (F.lang) p.set('lang', F.lang);
  if (F.genre) p.set('genre', F.genre);
  if (F.type) p.set('type', F.type);
  if (F.sort && F.sort !== DEFAULT_SORT) p.set('sort', F.sort);
  if (F.certified) p.set('certified', '1');
  return p.toString();
}
const filtersActive = (F) => !!filtersToQuery(F);
function navigate(hash, { replace = false } = {}) {
  if (location.hash === hash || (hash === '#/' && !location.hash)) return route(true);
  history[replace ? 'replaceState' : 'pushState'](null, '', hash);
  route();
}
function goBrowse({ replace = false } = {}) {
  const q = filtersToQuery(S.F);
  navigate(q ? `#/browse?${q}` : (S.view === 'browse' ? '#/browse' : '#/'), { replace });
}

async function route(force = false) {
  const key = location.hash || '#/';
  if (!force && key === S.key) return;
  const prevView = S.view, prevKey = S.key;
  if (prevKey) S.scroll.set(prevKey, window.scrollY);
  S.key = key;
  const r = parseHash();
  S.view = r.view;
  if (r.view === 'title' && prevView !== 'title') {
    S.cameFromList = prevView === 'home' || prevView === 'browse' || prevView === 'account';
    S.prevListKey = S.cameFromList ? prevKey : '#/';
  }
  if (r.view === 'browse') {
    const p = r.params;
    S.F = { q: p.get('q') || '', lang: p.get('lang') || '', genre: p.get('genre') || '', type: p.get('type') || '',
      sort: p.get('sort') || DEFAULT_SORT, certified: p.get('certified') === '1' };
  } else if (r.view === 'home') {
    S.F = { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false };
  }
  syncControls();
  setNav(r.view);
  const sameBrowse = prevView === 'browse' && r.view === 'browse';
  // park the filter block outside #view before the view is replaced (keeps its listeners and focus)
  const fl = $('#filters'), focused = fl.contains(document.activeElement) ? document.activeElement : null;
  if (fl.parentElement !== $('#filter-home')) $('#filter-home').appendChild(fl);
  fl.hidden = !(r.view === 'home' || r.view === 'browse');
  document.body.dataset.view = r.view;
  const view = $('#view');
  view.setAttribute('aria-busy', 'true');
  try {
    if (r.view === 'title') await renderTitle(r.id);
    else if (r.view === 'browse') await renderBrowse();
    else if (r.view === 'how') renderHow();
    else if (r.view === 'account') await renderAccount();
    else renderHome();
  } catch (e) {
    if (e.name === 'AbortError') return;
    renderError(e);
  }
  if (r.view === 'home' && $('#filter-slot')) $('#filter-slot').appendChild(fl);
  if (focused && !fl.hidden && document.activeElement !== focused) focused.focus({ preventScroll: true });
  view.setAttribute('aria-busy', 'false');
  if (!sameBrowse || force) afterNav(r, prevView, force);
}
function afterNav(r, prevView, force) {
  if (force && prevView === r.view) return; // re-render in place (e.g. after login)
  const saved = S.scroll.get(S.key);
  if (r.view === 'title' || r.view === 'how' || r.view === 'account') window.scrollTo(0, 0);
  else window.scrollTo(0, saved || 0);
  if (!S.booted) { S.booted = true; return; }
  // move focus sensibly for keyboard and screen-reader users
  if ((r.view === 'home' || r.view === 'browse') && prevView === 'title' && S.lastTitleId) {
    const a = $(`#view a.card[href="#/title/${S.lastTitleId}"]`) || $(`#view a[href="#/title/${S.lastTitleId}"]`);
    if (a) { a.focus({ preventScroll: !!saved }); if (!saved) a.scrollIntoView({ block: 'center', inline: 'nearest' }); return; }
  }
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.filters, .search')) return;
  const h = $('#view h1');
  if (h) h.focus({ preventScroll: true });
}
function setNav(view) {
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

/* ---------------- controls ---------------- */
function buildControls() {
  const count = (l) => S.all.filter((t) => !l || t.language === l).length;
  $('#langs').innerHTML = ['', ...S.meta.languages].map((l) =>
    `<button type="button" class="chip" data-lang="${esc(l)}" aria-pressed="false">${l ? esc(l) : 'All languages'}<small aria-hidden="true">${count(l)}</small><span class="sr">, ${count(l)} titles</span></button>`).join('');
  $('#genre').innerHTML = '<option value="">All genres</option>' + S.meta.genres.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  const b = S.meta.badge;
  $('#foot-badge').textContent = `Shown only when critics are at ${b.minCritic}% or higher, audience at ${b.minAudience}% or higher, from at least ${b.minCriticReviews} critic reviews.`;
}
function syncControls() {
  const F = S.F;
  if (document.activeElement !== $('#q')) $('#q').value = F.q;
  $$('.filters .seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === F.type)));
  $$('#langs .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === F.lang)));
  $('#genre').value = F.genre;
  $('#sort').value = F.sort;
  $('#cert-only').setAttribute('aria-pressed', String(F.certified));
  $('#clear-top').hidden = !filtersActive(F);
  // keep the selected language chip visible in the swipe row on phones
  const row = $('#langs'), on = $('#langs .chip[aria-pressed="true"]');
  if (on && row.scrollWidth > row.clientWidth) requestAnimationFrame(() => { row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 24); });
}
function clearFilters() {
  const inBrowse = S.view === 'browse';
  S.F = { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false };
  $('#q').value = '';
  navigate(inBrowse ? '#/browse' : '#/');
  live(inBrowse ? 'Filters cleared. Showing all titles.' : 'Filters cleared. Showing the homepage.');
}
function wireControls() {
  let qT;
  $('#q').addEventListener('input', (e) => {
    clearTimeout(qT);
    qT = setTimeout(() => { S.F.q = e.target.value.trim(); goBrowse({ replace: S.view === 'browse' }); }, 250);
  });
  $('#search-form').addEventListener('submit', (e) => {
    e.preventDefault(); clearTimeout(qT);
    S.F.q = $('#q').value.trim(); goBrowse({ replace: S.view === 'browse' });
  });
  $('.filters .seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.F.type = b.dataset.type; goBrowse(); } });
  $('#langs').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { S.F.lang = b.dataset.lang; goBrowse(); } });
  $('#genre').addEventListener('change', (e) => { S.F.genre = e.target.value; goBrowse(); });
  $('#sort').addEventListener('change', (e) => { S.F.sort = e.target.value; goBrowse(); });
  $('#cert-only').addEventListener('click', () => { S.F.certified = !S.F.certified; goBrowse(); });
  $('#clear-top').addEventListener('click', clearFilters);
  document.addEventListener('click', (e) => {
    const cf = e.target.closest('[data-cfilter]');
    if (cf && S.detail) { S.cfilter = cf.dataset.cfilter; $('#crit').innerHTML = criticHtml(S.detail); const nb = $(`#crit [data-cfilter="${S.cfilter}"]`); if (nb) nb.focus(); live(`Showing ${S.cfilter === 'all' ? 'all' : CF[S.cfilter]} critic reviews`); return; }
    const sc = e.target.closest('[data-scroll]');
    if (sc) { const r = document.getElementById(sc.dataset.scroll); if (r) r.scrollBy({ left: sc.dataset.dir * r.clientWidth * 0.8, behavior: RM() ? 'auto' : 'smooth' }); return; }
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const a = t.dataset.action;
    if (a === 'clear') clearFilters();
    else if (a === 'signin') openAuth({ mode: 'login' });
    else if (a === 'signup') openAuth({ mode: 'signup' });
    else if (a === 'logout') logout();
    else if (a === 'change-rating') { const f = $('#rate'); if (f) { f.scrollIntoView({ block: 'center', behavior: RM() ? 'auto' : 'smooth' }); const sel = $('.toggle [aria-checked="true"]') || $('.toggle button'); sel.focus({ preventScroll: true }); } }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(document.activeElement.tagName) && !$('#auth').open) {
      e.preventDefault(); $('#q').focus();
    }
  });
  window.addEventListener('popstate', () => route());
  window.addEventListener('hashchange', () => route());
}

/* ---------------- shared pieces ---------------- */
const certPill = (big) => `<span class="cert${big ? ' big' : ''}">${certIco}<span>Certified Sahi</span>${big ? '<span class="deva" lang="hi">प्रमाणित</span>' : ''}</span>`;
const scPill = (p, label, n, unit = '') => `<span class="sc ${p != null && p >= 60 ? 'sahi' : 'nahi'}">${icon(p)}<b>${pctTxt(p)}</b><small>${label}${n != null ? ` · ${fmtN(n)}${unit ? ' ' + unit : ''}` : ''}</small></span>`;
function cardLabel(t) {
  return `${t.title}, ${t.language} ${typeLbl(t).toLowerCase()}, ${t.year}. Critics ${pctTxt(t.critic.pct)} Sahi, audience ${pctTxt(t.audience.pct)} Sahi${t.certified ? '. Certified Sahi' : ''}`;
}
function card(t, rank) {
  return `<a class="card" href="#/title/${esc(t.id)}" aria-label="${esc(cardLabel(t))}">
    ${rank ? `<span class="rank${rank > 9 ? ' r2' : ''}" aria-hidden="true">${rank}</span>` : ''}
    <span class="poster">${poster(t, { director: S.dir[t.id] })}</span>
    <span class="cinfo" aria-hidden="true">
      <span class="ct">${esc(t.title)}</span>
      <span class="cm">${esc(t.language)} · ${t.year} · ${typeLbl(t)}${t.type === 'show' && t.platform ? ` · ${esc(t.platform)}` : ''}</span>
      <span class="scores">${scPill(t.critic.pct, 'critics')}${scPill(t.audience.pct, 'audience')}</span>
      ${t.certified ? certPill() : ''}
    </span>
  </a>`;
}
const grid = (list) => `<div class="grid">${list.map((t) => card(t, 0)).join('')}</div>`;
const rail = (id, list, ranked) => `<div class="rail${ranked ? ' ranked' : ''}" id="${id}">${list.map((t, i) => card(t, ranked ? i + 1 : 0)).join('')}</div>`;
const arrows = (id, what) => `<div class="arrows"><button type="button" data-scroll="${id}" data-dir="-1" aria-label="Scroll ${what} left"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-left"/></svg></button><button type="button" data-scroll="${id}" data-dir="1" aria-label="Scroll ${what} right"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-right"/></svg></button></div>`;
const bhead = (id, title, { pip = '', pipCls = '', dek = '', tag = 'h2', side = '' } = {}) =>
  `<div class="bhead"><div class="bh-l"><${tag} id="${id}"${tag === 'h1' ? ' tabindex="-1"' : ''}>${pip ? `<span class="pip ${pipCls}" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-${pip}"/></svg></span>` : ''}${title}</${tag}>${dek ? `<p class="dek">${dek}</p>` : ''}</div>${side}</div>`;

/* ---------------- home ---------------- */
function renderHome() {
  document.title = SITE;
  const all = S.all;
  const byCritic = [...all].sort((a, b) => (b.critic.pct ?? -1) - (a.critic.pct ?? -1) || (b.audience.pct ?? -1) - (a.audience.pct ?? -1));
  const trending = all.filter((t) => t.trending > 0).sort((a, b) => b.trending - a.trending).slice(0, 8);
  const fresh = [...all].sort((a, b) => b.release.localeCompare(a.release)).slice(0, 10);
  // the lead always features a Certified Sahi title (from the API flag), newest release first
  const lead = [...all].filter((t) => t.certified).sort((a, b) => b.release.localeCompare(a.release))[0] || byCritic[0];
  const az = [...all].sort((a, b) => a.title.localeCompare(b.title));
  const leadRank = trending.indexOf(lead) + 1;
  const langs = S.meta.languages;
  $('#view').innerHTML = `
  <section class="hello wrap" aria-labelledby="home-h">
    <div class="hello-text">
      <h1 id="home-h" tabindex="-1">Aaj kya dekhein? <em>Sahi ya Nahi?</em></h1>
      <p>Critic and audience verdicts on ${langs.length ? esc(langs.slice(0, -1).join(', ')) + ' and ' + esc(langs[langs.length - 1]) : 'Indian'} films and OTT shows, each counted into one plain number: the share who said Sahi.</p>
    </div>
    ${lead ? `<a class="spot" href="#/title/${esc(lead.id)}" aria-labelledby="lead-h lead-k">
      <span class="poster">${poster(lead, { director: S.dir[lead.id] })}</span>
      <span class="spot-text">
        <span class="k" id="lead-k"><i aria-hidden="true"></i>${lead.certified ? 'Certified Sahi pick' : 'Top verdict'}${leadRank ? ` · Trending #${leadRank}` : ''}</span>
        <h2 id="lead-h">${esc(lead.title)}</h2>
        <span class="meta">${esc(lead.language)} · ${esc(lead.year)} ${typeLbl(lead).toLowerCase()}${lead.type === 'show' && lead.platform ? ` on ${esc(lead.platform)}` : ''} · ${lead.genres.map(esc).join(', ')}</span>
        <span class="scores">${scPill(lead.critic.pct, 'critics', lead.critic.count, lead.critic.count === 1 ? 'review' : 'reviews')}${scPill(lead.audience.pct, 'audience', lead.audience.count, 'ratings')}</span>
        <span class="spot-foot">${lead.certified ? certPill(true) : ''}<span class="cta">See the verdict <span aria-hidden="true">→</span></span></span>
      </span>
    </a>` : ''}
  </section>
  <div id="filter-slot"></div>
  <section class="block wrap" aria-labelledby="h-trend">
    ${bhead('h-trend', 'Trending this week', { pip: 'flame', pipCls: 'pink', side: arrows('rail-trend', 'trending') })}
    ${rail('rail-trend', trending, true)}
  </section>
  <section class="block wrap" aria-labelledby="h-index">
    ${bhead('h-index', 'The Sahi Index', { pip: 'trophy', pipCls: 'mango', dek: "Highest critics' Sahi %, all languages" })}
    <ol class="index">${byCritic.slice(0, 7).map((t, i) => `<li><a href="#/title/${esc(t.id)}" aria-label="${i + 1}. ${esc(t.title)}, critics ${pctTxt(t.critic.pct)} Sahi"><span class="rk" aria-hidden="true">${i + 1}</span><span class="ix-t"><span class="t">${esc(t.title.split(':')[0])}</span><span class="m">${esc(t.language)} · ${typeLbl(t)}</span></span><span class="ix-sc">${icon(t.critic.pct)}${pctTxt(t.critic.pct)}</span></a></li>`).join('')}</ol>
  </section>
  <section class="block wrap" aria-labelledby="h-new">
    ${bhead('h-new', 'New releases', { pip: 'spark', pipCls: 'teal', side: arrows('rail-new', 'new releases') })}
    ${rail('rail-new', fresh, false)}
  </section>
  <section class="block wrap" aria-labelledby="h-all">
    ${bhead('h-all', 'All titles', { pip: 'grid', pipCls: 'mango', dek: `${all.length} films and series, A–Z · <a href="#/browse?sort=critic">Sort by score</a>` })}
    ${grid(az)}
  </section>`;
}

/* ---------------- browse ---------------- */
async function renderBrowse() {
  const F = S.F;
  if (S.browseCtl) S.browseCtl.abort();
  S.browseCtl = new AbortController();
  const p = new URLSearchParams();
  if (F.q) p.set('q', F.q);
  if (F.lang) p.set('lang', F.lang);
  if (F.genre) p.set('genre', F.genre);
  if (F.type) p.set('type', F.type);
  p.set('sort', F.sort || DEFAULT_SORT);
  if (F.certified) p.set('certified', '1');
  const { titles } = await api(`/api/titles?${p}`, { signal: S.browseCtl.signal });
  const sortLbl = $('#sort').selectedOptions[0]?.textContent || 'Trending';
  const bits = [F.type ? (F.type === 'movie' ? 'Movies' : 'Shows') : '', F.lang, F.genre, F.certified ? 'Certified Sahi' : '', F.q ? `“${F.q}”` : ''].filter(Boolean);
  const n = titles.length;
  document.title = `${n} ${n === 1 ? 'title' : 'titles'} · SahiNahi`;
  $('#view').innerHTML = `<section class="block wrap browse" aria-labelledby="h-res">
    ${bhead('h-res', `${n} ${n === 1 ? 'title' : 'titles'}`, { tag: 'h1', pip: 'explore', pipCls: 'teal',
      dek: `${bits.length ? bits.map(esc).join(' · ') + ' · ' : 'All titles · '}sorted by ${esc(sortLbl)}${filtersActive(F) ? ' · <button class="linkbtn" type="button" data-action="clear">Clear filters</button>' : ''}` })}
    ${n ? grid(titles) : `<div class="empty"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-nahi"/></svg><p class="empty-h">Kuch nahi mila. Nothing matches, sahi mein.</p><p>Try another language or genre, or search a cast name like “Vijay Sethupathi”.</p><p><button class="submit" type="button" data-action="clear">Clear filters</button></p></div>`}
  </section>`;
  live(n ? `${n} ${n === 1 ? 'title' : 'titles'} found` : 'No titles match these filters');
}

/* ---------------- title page ---------------- */
function meter(kind, p, n) {
  const unit = kind === 'c' ? 'critic reviews' : 'audience ratings';
  const nahi = p == null ? null : 100 - p;
  const ok = p != null && p >= 60;
  return `<div class="meter ${ok ? 'is-sahi' : 'is-nahi'}" id="meter-${kind}">
  <h3 class="mh">${kind === 'c' ? "Critics' Sahi" : 'Audience Sahi'}</h3>
  <div class="ring" style="--p:${p || 0}" role="img" aria-label="${p == null ? 'No ratings yet' : `${p}% Sahi from ${fmtN(n)} ${unit}`}"><div>${icon(p)}<b class="num">${p ?? '—'}<sup>%</sup></b></div></div>
  <div class="verdict">${ok ? 'Sahi' : 'Nahi'} <span class="deva" lang="hi">${ok ? 'सही' : 'नहीं'}</span></div>
  <div class="counts"><span class="s"><b>${pctTxt(p)}</b> Sahi</span><span class="n"><b>${pctTxt(nahi)}</b> Nahi</span><span class="tot"><b>${fmtN(n)}</b> ${unit}</span></div></div>`;
}
function certLine(t) {
  const b = S.meta.badge;
  return t.certified
    ? `${certPill(true)}<span>Critics ${b.minCritic}%+ and audience ${b.minAudience}%+, from ${b.minCriticReviews}+ critic reviews. <a href="#/how">How scores work</a></span>`
    : `<span>Not Certified Sahi: needs critics ≥ ${b.minCritic}%, audience ≥ ${b.minAudience}% and at least ${b.minCriticReviews} critic reviews (now ${pctTxt(t.critic.pct)} / ${pctTxt(t.audience.pct)} / ${fmtN(t.critic.count)}). <a href="#/how">How scores work</a></span>`;
}
const AVC = ['#FFC53D', '#18E0C5', '#FF7AB0', '#B9A3FF'];
function reviewsHtml(t) {
  if (!t.reviews.length) return '<p class="rv-empty">No audience reviews yet — be the first.</p>';
  const mine = S.me && S.me.username;
  return t.reviews.map((r, i) => `<article class="rv${mine && r.user === mine ? ' mine' : ''}"><header><span class="av" style="background:${AVC[i % 4]}" aria-hidden="true">${esc(r.user.slice(0, 1).toUpperCase())}</span><span class="who"><b>@${esc(r.user)}</b>${mine && r.user === mine ? ' (you)' : ''}<small><time datetime="${esc(r.created)}">${esc(fmtAgo(r.created))}</time></small></span><span class="stamp ${r.verdict === 'sahi' ? 'sahi' : 'nahi'}">${icon(r.verdict === 'sahi' ? 100 : 0)}${r.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</span></header>
    <blockquote>${esc(r.text)}</blockquote></article>`).join('');
}
const CF = { all: 'All', sahi: 'Sahi', nahi: 'Nahi' };
function criticHtml(t) {
  const list = t.criticReviews || [];
  if (!list.length) return '<h2 class="h3" id="crit-h">Critic reviews</h2><p class="rv-empty">No published critic reviews linked yet.</p>';
  const ns = list.filter((r) => r.verdict === 'sahi').length, nn = list.length - ns;
  const f = CF[S.cfilter] ? S.cfilter : 'all';
  const shown = f === 'all' ? list : list.filter((r) => r.verdict === f);
  const n = { all: list.length, sahi: ns, nahi: nn };
  return `<div class="crit-head">
      <h2 class="h3" id="crit-h">Critic reviews <span class="deva" lang="hi">समीक्षक</span></h2>
      <p class="crit-sum"><b>${list.length}</b> critics · <span class="s"><b>${ns}</b> Sahi</span> · <span class="n"><b>${nn}</b> Nahi</span></p>
    </div>
    <div class="seg crit-tabs" role="group" aria-label="Show critic reviews">${Object.keys(CF).map((k) => `<button type="button" data-cfilter="${k}" aria-pressed="${k === f}">${CF[k]} <small>${n[k]}</small></button>`).join('')}</div>
    <p class="note">Published reviews, each marked Sahi or Nahi from its overall verdict or star rating. Critics' Sahi above is counted from exactly these.</p>
    <ul class="crit-list">${shown.map((r) => `<li class="cr ${r.verdict === 'sahi' ? 'sahi' : 'nahi'}">
      <div class="cr-top"><span class="cr-src"><b>${esc(r.outlet)}</b>${r.critic ? `<small>${esc(r.critic)}</small>` : ''}</span><span class="stamp ${r.verdict === 'sahi' ? 'sahi' : 'nahi'}">${icon(r.verdict === 'sahi' ? 100 : 0)}${r.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</span></div>
      <p class="cr-g">${esc(r.gist)}</p>
      <div class="cr-foot">${r.rating ? `<span class="cr-rt">Rated ${esc(r.rating)}</span>` : ''}${/^https?:\/\//.test(r.url || '') ? `<a class="cr-a" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Read review in ${esc(r.outlet)} (opens in a new tab)">Read review <span aria-hidden="true">↗</span></a>` : ''}</div>
    </li>`).join('')}</ul>`;
}
function yourRatingHtml(t) {
  if (!t.myRating) return '';
  const v = t.myRating.verdict;
  return `<div class="yours"><span class="yl">Your rating</span><span class="stamp ${v === 'sahi' ? 'sahi' : 'nahi'}">${icon(v === 'sahi' ? 100 : 0)}${v === 'sahi' ? 'Sahi' : 'Nahi'}</span>${t.myRating.text ? `<q>${esc(t.myRating.text)}</q>` : ''}<button type="button" class="linkbtn" data-action="change-rating">Change it</button></div>`;
}
async function renderTitle(id) {
  if (S.titleId !== id) { S.detail = null; S.cfilter = 'all'; }
  S.titleId = id; S.lastTitleId = id;
  if (!S.detail) $('#view').innerHTML = '<p class="loading wrap">Loading…</p>';
  const t = await api(`/api/titles/${encodeURIComponent(id)}`);
  if (S.view !== 'title' || S.titleId !== id) return;
  S.detail = t;
  S.dir[t.id] = t.director;
  document.title = `${t.title} (${t.year}) · SahiNahi`;
  const facts = [['Director', esc(t.director)], ['Cast', t.cast.map(esc).join(', ')], ['Language', esc(t.language)],
    [t.type === 'show' ? 'Premiered' : 'Released', `<time datetime="${esc(t.release)}">${fmtD(t.release)}</time>`], ['Genres', t.genres.map(esc).join(', ')],
    [t.type === 'show' ? 'Seasons' : 'Runtime', esc(t.runtime)]];
  if (t.type === 'show' && t.platform) facts.push(['Streaming on', esc(t.platform)]);
  const draft = S.draft[id] || (t.myRating ? { verdict: t.myRating.verdict, text: t.myRating.text || '' } : { verdict: null, text: '' });
  S.draft[id] = draft;
  const back = S.prevListKey || '#/';
  const backLbl = S.prevListKey && S.prevListKey.startsWith('#/browse') ? 'Back to results' : S.prevListKey === '#/account' ? 'Back to account' : 'All titles';
  $('#view').innerHTML = `<div class="sheet-wrap wrap"><article class="sheet page" aria-labelledby="d-title">
    <div class="grab" aria-hidden="true"><i></i></div>
    <div class="sheet-top"><a class="back" href="${esc(back)}" data-back="1"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-left"/></svg>${backLbl}</a><span class="crumb">${esc(t.language)} · ${typeLbl(t)}</span></div>
    <div class="d-body">
      <div class="d-poster"><div class="poster">${poster(t, { label: true })}</div></div>
      <div class="d-head">
        <h1 class="d-title" id="d-title" tabindex="-1">${esc(t.title)}</h1>
        <div class="tags"><span class="tag l">${esc(t.language)}</span><span class="tag">${typeLbl(t)} · ${t.year}</span>${t.type === 'show' && t.platform ? `<span class="tag p">on ${esc(t.platform)}</span>` : ''}${t.genres.map((g) => `<span class="tag">${esc(g)}</span>`).join('')}</div>
      </div>
      <div class="d-main">
        <h2 class="sr">Scores</h2>
        <div class="meters" id="meters">${meter('c', t.critic.pct, t.critic.count)}${meter('a', t.audience.pct, t.audience.count)}</div>
        <div class="d-badge" id="cert">${certLine(t)}</div>
        <section class="crit" aria-labelledby="crit-h" id="crit">${criticHtml(t)}</section>
        <p class="d-syn">${esc(t.synopsis)}</p>
        <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
        <form class="rate" id="rate" novalidate aria-labelledby="rate-h">
          <h2 class="h3" id="rate-h">Rate it <span class="deva" lang="hi">आपकी राय</span></h2>
          <div id="yours">${yourRatingHtml(t)}</div>
          <p class="hint" id="rate-hint">${S.me ? (t.myRating ? 'Changed your mind? Pick again and update.' : 'Your verdict counts toward the audience score.') : 'Pick a verdict. You will need to sign in to post it.'}</p>
          <div class="toggle" role="radiogroup" aria-label="Your verdict" aria-describedby="rate-hint">
            <button type="button" class="vote s" role="radio" data-v="sahi" aria-checked="${draft.verdict === 'sahi'}"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-sahi"/></svg><span>Sahi <span class="deva" lang="hi">सही</span></span></button>
            <button type="button" class="vote n" role="radio" data-v="nahi" aria-checked="${draft.verdict === 'nahi'}"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-nahi"/></svg><span>Nahi <span class="deva" lang="hi">नहीं</span></span></button>
          </div>
          <label class="f" for="rtxt">Short review (optional)</label>
          <textarea id="rtxt" maxlength="${MAXLEN}" aria-describedby="cnt" placeholder="One or two lines: what worked, what didn't?">${esc(draft.text)}</textarea>
          <div class="row"><span class="cnt" id="cnt">${draft.text.length}/${MAXLEN}</span><button class="submit" type="submit" id="go">${S.me ? (t.myRating ? 'Update rating' : 'Submit rating') : 'Sign in to rate'}</button></div>
          <div class="status" id="st" role="status" aria-live="polite"></div>
        </form>
        <section class="reviews" aria-labelledby="rvh">
          <h2 class="h3" id="rvh">Audience reviews <span class="deva" lang="hi">समीक्षाएँ</span></h2>
          <p class="note">Written by SahiNahi members. Ratings without text count in the score but are not listed.</p>
          <div id="rvl">${reviewsHtml(t)}</div>
        </section>
      </div>
    </div>
  </article></div>`;
  wireRate(t);
}
function wireRate(t) {
  const id = t.id, draft = S.draft[id];
  const btns = $$('.toggle button');
  const setSel = (v, focus) => {
    draft.verdict = v;
    btns.forEach((b) => { const on = b.dataset.v === v; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  };
  btns.forEach((b) => { b.tabIndex = (draft.verdict ? b.dataset.v === draft.verdict : b === btns[0]) ? 0 : -1; });
  btns.forEach((b) => {
    b.addEventListener('click', () => setSel(b.dataset.v));
    b.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setSel(btns.find((x) => x !== b).dataset.v, true); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setSel(b.dataset.v); }
    });
  });
  const ta = $('#rtxt'), cnt = $('#cnt');
  const upd = () => { draft.text = ta.value; cnt.textContent = `${ta.value.length}/${MAXLEN}`; cnt.classList.toggle('near', ta.value.length > MAXLEN - 20); };
  ta.addEventListener('input', upd);
  const st = $('#st');
  $('#rate').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!S.me) {
      st.className = 'status'; st.textContent = '';
      openAuth({ mode: 'login', why: `Sign in or sign up to rate ${t.title}. ${draft.verdict ? 'Your verdict and review are kept, and you' : 'You'} come right back here.`, returnTo: id });
      return;
    }
    if (!draft.verdict) { st.className = 'status err'; st.textContent = 'Pick Sahi or Nahi first.'; btns[0].focus(); return; }
    const go = $('#go'); go.disabled = true; go.textContent = 'Saving…';
    const before = S.detail.audience.pct, wasCert = S.detail.certified;
    try {
      const d = await api(`/api/titles/${encodeURIComponent(id)}/rate`, { method: 'POST', body: { verdict: draft.verdict, text: draft.text.slice(0, MAXLEN) } });
      S.detail = d;
      draft.text = d.myRating?.text || ''; ta.value = draft.text; upd();
      $('#meters').innerHTML = meter('c', d.critic.pct, d.critic.count) + meter('a', d.audience.pct, d.audience.count);
      $('#cert').innerHTML = certLine(d);
      $('#rvl').innerHTML = reviewsHtml(d);
      $('#yours').innerHTML = yourRatingHtml(d);
      $('#rate-hint').textContent = 'Changed your mind? Pick again and update.';
      updateCache(d);
      const after = d.audience.pct;
      const certMsg = d.certified !== wasCert ? (d.certified ? ' Now Certified Sahi!' : ' No longer Certified Sahi.') : '';
      st.className = 'status ok';
      st.innerHTML = `Saved. You said <b>${draft.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</b>. Audience Sahi ${after === before ? `holds at <b>${pctTxt(after)}</b>` : `moved <b>${pctTxt(before)} → ${pctTxt(after)}</b>`} from ${fmtN(d.audience.count)} ratings.${certMsg}`;
      $('#meter-a').classList.add('bump');
    } catch (err) {
      if (err.status === 401) { S.me = null; renderAcct(); openAuth({ mode: 'login', why: 'Your session ended. Sign in again to post your rating.', returnTo: id }); }
      st.className = 'status err'; st.textContent = err.message;
    } finally {
      go.disabled = false; go.textContent = S.me ? (S.detail.myRating ? 'Update rating' : 'Submit rating') : 'Sign in to rate';
    }
  });
}
function updateCache(d) {
  const i = S.all.findIndex((x) => x.id === d.id);
  if (i >= 0) S.all[i] = { ...S.all[i], critic: d.critic, audience: d.audience, certified: d.certified };
}

/* ---------------- how scores work ---------------- */
function renderHow() {
  const b = S.meta.badge;
  document.title = 'How scores work · SahiNahi';
  $('#view').innerHTML = `<article class="block wrap how" aria-labelledby="how-h">
    ${bhead('how-h', 'How scores work', { tag: 'h1', pip: 'info', pipCls: 'pink', dek: '<span class="deva" lang="hi">सही या नहीं?</span> Sahi or Nahi: one verdict per review, counted plainly.' })}
    <div class="how-grid">
      <section class="hcard"><span class="hico">${icon(100)}</span><h2 class="h3">Sahi %</h2><p>Every review is a simple verdict: <b>Sahi</b> (fresh: worth your time) or <b>Nahi</b> (rotten: skip it). A score is the share of verdicts that said Sahi. <b>Critics' Sahi</b> and <b>Audience Sahi</b> are counted separately and never blended.</p></section>
      <section class="hcard"><span class="hico">${icon(0)}</span><h2 class="h3">Nahi</h2><p>Nahi is the rest: 100% minus the Sahi share. On cards, the fresh marigold sticker means 60% or more said Sahi; the wilted pink marigold means under 60%.</p></section>
      <section class="hcard"><span class="hico">${certIco}</span><h2 class="h3">Certified Sahi</h2><p>Awarded only when <b>all three</b> hold: critics' Sahi at <b>${b.minCritic}% or higher</b>, audience Sahi at <b>${b.minAudience}% or higher</b>, and at least <b>${b.minCriticReviews} critic reviews</b>. It updates live as members rate.</p></section>
      <section class="hcard"><span class="hico"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-me"/></svg></span><h2 class="h3">Your rating</h2><p>Sign in, pick Sahi or Nahi and, if you like, add a review of up to ${MAXLEN} characters. One rating per title per member; you can change it any time and the audience score updates straight away.</p></section>
    </div>
    <p class="demo-note"><b>Prototype note:</b> title facts (cast, director, dates, runtimes, platforms) come from public sources. Critic Sahi% is calculated from the linked published reviews shown on each title page (each marked Sahi or Nahi from its overall verdict or star rating). Audience scores start from demo counts for this prototype and every rating posted here is real.</p>
    <p><a class="submit linkish" href="#/">← Back to the index</a></p>
  </article>`;
}

/* ---------------- account ---------------- */
async function renderAccount() {
  document.title = 'Your account · SahiNahi';
  const head = bhead('acct-h', S.me ? `Hi, @${esc(S.me.username)}` : 'Your account', { tag: 'h1', pip: 'me', pipCls: 'teal' });
  if (!S.me) {
    $('#view').innerHTML = `<section class="block wrap acct-page" aria-labelledby="acct-h">${head}
      <div class="acard"><span class="avatar big" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-me"/></svg></span>
        <div class="acard-t"><p class="acard-h">You are not signed in.</p><p>Sign in or create a free account to rate titles Sahi or Nahi and write a short review. Your verdict counts toward the audience score straight away.</p>
        <div class="btns"><button type="button" class="submit" data-action="signin">Log in</button><button type="button" class="ghost" data-action="signup">Sign up</button></div></div></div>
      <p class="small-note">Browsing, search and scores work without an account. <a href="#/how">How scores work</a></p>
    </section>`;
    return;
  }
  $('#view').innerHTML = `<section class="block wrap acct-page" aria-labelledby="acct-h">${head}
    <div class="acard"><span class="avatar big" aria-hidden="true">${esc(S.me.username.slice(0, 1).toUpperCase())}</span>
      <div class="acard-t"><p class="acard-h">Signed in as <b>@${esc(S.me.username)}</b></p><p>Your ratings count toward each title's audience Sahi %.</p>
      <div class="btns"><button type="button" class="ghost" data-action="logout">Log out</button></div></div></div>
    <h2 class="h3 sub-h" id="my-h">Your ratings</h2>
    <div id="my-list" aria-labelledby="my-h"><p class="loading">Loading your ratings…</p></div>
  </section>`;
  const user = S.me.username;
  const ds = await Promise.all(S.all.map((t) => api(`/api/titles/${encodeURIComponent(t.id)}`).catch(() => null)));
  if (S.view !== 'account' || !S.me || S.me.username !== user) return;
  const mine = ds.filter((d) => d && d.myRating);
  ds.forEach((d) => { if (d) { S.dir[d.id] = d.director; updateCache(d); } });
  $('#my-list').innerHTML = mine.length
    ? `<ul class="mylist">${mine.map((d) => `<li><a href="#/title/${esc(d.id)}"><span class="poster mini">${poster(d)}</span><span class="my-t"><span class="t">${esc(d.title)}</span><span class="stamp ${d.myRating.verdict === 'sahi' ? 'sahi' : 'nahi'}">${icon(d.myRating.verdict === 'sahi' ? 100 : 0)}${d.myRating.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</span>${d.myRating.text ? `<q>${esc(d.myRating.text)}</q>` : ''}<span class="m">Audience now ${pctTxt(d.audience.pct)} Sahi · change it</span></span></a></li>`).join('')}</ul>`
    : '<div class="empty"><p class="empty-h">No ratings yet.</p><p>Open any title from <a href="#/">Home</a> or <a href="#/browse">Browse</a> and pick Sahi or Nahi.</p></div>';
}

function renderError(e) {
  const nf = e instanceof ApiError && e.status === 404;
  document.title = (nf ? 'Not found' : 'Error') + ' · SahiNahi';
  $('#view').innerHTML = `<section class="block wrap">${bhead('err-h', nf ? 'We could not find that title' : 'Something went wrong', { tag: 'h1' })}
    <div class="empty"><svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-nahi"/></svg><p>${esc(e.message)}</p><p><a class="submit linkish" href="#/">Back to the index</a></p></div></section>`;
}

/* ---------------- accounts ---------------- */
function renderAcct() {
  const el = $('#acct');
  el.innerHTML = S.me
    ? `<a class="avatar" href="#/account" id="acct-link" aria-label="Your account, signed in as @${esc(S.me.username)}">${esc(S.me.username.slice(0, 1).toUpperCase())}</a><span class="who-am-i">@${esc(S.me.username)}</span><button type="button" class="acct-btn" id="logout-btn">Log out</button>`
    : '<button type="button" class="acct-btn" id="signin-btn">Sign in</button>';
}
const visible = (el) => !!(el && el.getClientRects().length);
async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
  S.me = null; renderAcct(); live('Logged out.');
  $('#signin-btn').focus();
  if (S.view === 'title') { S.detail = null; delete S.draft[S.titleId]; route(true); }
  else if (S.view === 'account') route(true);
}
let authCtx = {};
function setAuthMode(mode) {
  authCtx.mode = mode;
  const su = mode === 'signup';
  $('#auth-title').textContent = su ? 'Create your account' : 'Sign in';
  $$('.auth-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('#auth-go').textContent = su ? 'Sign up' : 'Log in';
  $('#au-pass').autocomplete = su ? 'new-password' : 'current-password';
  $('#auth-switch').innerHTML = su ? 'Have an account? <button type="button" class="linkbtn" data-mode="login">Log in</button>' : 'New here? <button type="button" class="linkbtn" data-mode="signup">Create an account</button>';
  $('#auth-err').textContent = '';
}
function openAuth({ mode = 'login', why = '', returnTo = null } = {}) {
  const dlg = $('#auth');
  authCtx = { mode, returnTo, opener: document.activeElement };
  setAuthMode(mode);
  $('#auth-why').hidden = !why; $('#auth-why').textContent = why;
  $('#au-pass').value = '';
  if (!dlg.open) dlg.showModal();
  $('#au-user').focus();
}
function closeAuth() { const d = $('#auth'); if (d.open) d.close(); }
function wireAuth() {
  const dlg = $('#auth');
  $('#acct').addEventListener('click', (e) => {
    if (e.target.closest('#signin-btn')) openAuth({ mode: 'login' });
    if (e.target.closest('#logout-btn')) logout();
  });
  dlg.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { setAuthMode(m.dataset.mode); $('#au-user').focus(); return; }
    if (e.target === dlg || e.target.closest('#auth-close')) closeAuth();
  });
  dlg.addEventListener('close', () => {
    const o = authCtx.opener;
    if (!authCtx.done && o && document.contains(o)) o.focus();
  });
  $('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#auth-err'), go = $('#auth-go');
    const username = $('#au-user').value.trim(), password = $('#au-pass').value;
    if (!username || !password) { err.textContent = 'Enter a username and password.'; (username ? $('#au-pass') : $('#au-user')).focus(); return; }
    if (authCtx.mode === 'signup') {
      if (!/^[a-z0-9_]{3,20}$/i.test(username)) { err.textContent = 'Username: 3-20 letters, numbers or _'; $('#au-user').focus(); return; }
      if (password.length < 8) { err.textContent = 'Password: at least 8 characters'; $('#au-pass').focus(); return; }
    }
    err.textContent = ''; go.disabled = true;
    const label = go.textContent; go.textContent = 'Please wait…';
    try {
      const r = await api(authCtx.mode === 'signup' ? '/api/signup' : '/api/login', { method: 'POST', body: { username, password } });
      S.me = r.user; renderAcct();
      authCtx.done = true; closeAuth();
      live(`Signed in as ${r.user.username}.`);
      await afterAuth();
    } catch (ex) {
      err.textContent = ex.message;
      $('#au-pass').focus();
    } finally { go.disabled = false; go.textContent = label; }
  });
}
async function afterAuth() {
  const rid = authCtx.returnTo;
  if (rid && !(S.view === 'title' && S.titleId === rid)) { history.pushState(null, '', `#/title/${rid}`); }
  if (S.view === 'title' || rid) {
    await route(true);
    if (rid) {
      const st = $('#st'), go = $('#go');
      const d = S.draft[rid];
      if (st && go) {
        st.className = 'status ok';
        st.textContent = d && d.verdict ? `Signed in as @${S.me.username}. Your draft is kept: press “${go.textContent}” to post it.` : `Signed in as @${S.me.username}. Pick Sahi or Nahi to rate.`;
        $('#rate').scrollIntoView({ block: 'center' });
        (d && d.verdict ? go : $('.toggle button')).focus({ preventScroll: true });
      }
    }
  } else if (S.view === 'account') {
    await route(true);
    const b = $('#view [data-action="logout"]'); if (b) b.focus();
  } else {
    const b = $('#logout-btn');
    if (visible(b)) b.focus(); else { const a = $('#acct-link'); if (a) a.focus(); }
  }
}

/* ---------------- boot ---------------- */
async function boot() {
  renderAcct();
  wireControls(); wireAuth();
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-back]');
    if (a && S.cameFromList) { e.preventDefault(); history.back(); }
  });
  try {
    const [meta, me, list] = await Promise.all([api('/api/meta'), api('/api/me'), api('/api/titles?sort=trending')]);
    S.meta = meta; S.me = me.user; S.all = list.titles;
  } catch (e) { renderError(e); $('#view').setAttribute('aria-busy', 'false'); return; }
  // director credits for the posters (full names, from each title's facts); non-fatal if any fail
  S.all.forEach((t) => { if (t.director) S.dir[t.id] = t.director; });
  renderAcct(); buildControls();
  await route(true);
}
boot();
