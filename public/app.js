// SahiNahi frontend: vanilla ES modules, hash routes.
//   #/                 home (lead, Sahi Index, trending, new releases, all titles)
//   #/browse?q=&lang=&genre=&type=&sort=&certified=1   filtered results
//   #/title/<id>       title page with Rate it box
//   #/how              how scores work
import { esc, fmtN, fmtD, fmtAgo, typeLbl, icon, pctTxt, api, ApiError } from './util.js';
import { poster } from './poster.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const SITE = "SahiNahi — India's Review Index";
const DEFAULT_SORT = 'trending';
const MAXLEN = 280;

const S = {
  meta: { languages: [], genres: [], badge: { minCritic: 85, minAudience: 80, minCriticReviews: 30 } },
  me: null,
  all: [],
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
  navigate(q ? `#/browse?${q}` : '#/', { replace });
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
    S.cameFromList = prevView === 'home' || prevView === 'browse';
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
  const sameBrowse = prevView === 'browse' && r.view === 'browse';
  const view = $('#view');
  view.setAttribute('aria-busy', 'true');
  try {
    if (r.view === 'title') await renderTitle(r.id);
    else if (r.view === 'browse') await renderBrowse();
    else if (r.view === 'how') renderHow();
    else renderHome();
  } catch (e) {
    if (e.name === 'AbortError') return;
    renderError(e);
  }
  view.setAttribute('aria-busy', 'false');
  if (!sameBrowse || force) afterNav(r, prevView, force);
}
function afterNav(r, prevView, force) {
  if (force && prevView === r.view) return; // re-render in place (e.g. after login)
  const saved = S.scroll.get(S.key);
  if (r.view === 'title' || r.view === 'how') window.scrollTo(0, 0);
  else window.scrollTo(0, saved || 0);
  if (!S.booted) { S.booted = true; return; }
  // move focus sensibly for keyboard and screen-reader users
  if ((r.view === 'home' || r.view === 'browse') && prevView === 'title' && S.lastTitleId) {
    const a = $(`#view a[href="#/title/${S.lastTitleId}"]`);
    if (a) { a.focus({ preventScroll: !!saved }); return; }
  }
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.filters, .search')) return;
  const h = $('#view h1');
  if (h) h.focus({ preventScroll: true });
}

/* ---------------- controls ---------------- */
function buildControls() {
  const count = (l) => S.all.filter((t) => !l || t.language === l).length;
  $('#langs').innerHTML = ['', ...S.meta.languages].map((l) =>
    `<button type="button" class="chip" data-lang="${esc(l)}" aria-pressed="false">${l ? esc(l) : 'All languages'}<small aria-hidden="true">${count(l)}</small><span class="sr">, ${count(l)} titles</span></button>`).join('');
  $('#genre').innerHTML = '<option value="">All genres</option>' + S.meta.genres.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  $('#strap-langs').textContent = S.meta.languages.join(' · ') + ' · OTT';
  const b = S.meta.badge;
  $('#foot-badge').textContent = `Critics ${b.minCritic}% or higher, audience ${b.minAudience}% or higher, and at least ${b.minCriticReviews} critic reviews.`;
}
function syncControls() {
  const F = S.F;
  if (document.activeElement !== $('#q')) $('#q').value = F.q;
  $$('.seg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === F.type)));
  $$('#langs .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === F.lang)));
  $('#genre').value = F.genre;
  $('#sort').value = F.sort;
  $('#cert-only').setAttribute('aria-pressed', String(F.certified));
  $('#clear-top').hidden = !filtersActive(F);
}
function clearFilters() {
  S.F = { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false };
  $('#q').value = '';
  navigate('#/');
  live('Filters cleared. Showing the homepage.');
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
  $('.seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.F.type = b.dataset.type; goBrowse(); } });
  $('#langs').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { S.F.lang = b.dataset.lang; goBrowse(); } });
  $('#genre').addEventListener('change', (e) => { S.F.genre = e.target.value; goBrowse(); });
  $('#sort').addEventListener('change', (e) => { S.F.sort = e.target.value; goBrowse(); });
  $('#cert-only').addEventListener('click', () => { S.F.certified = !S.F.certified; goBrowse(); });
  $('#clear-top').addEventListener('click', clearFilters);
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const a = t.dataset.action;
    if (a === 'clear') clearFilters();
    else if (a === 'signin') openAuth({ mode: 'login' });
    else if (a === 'change-rating') { const f = $('#rate'); if (f) { f.scrollIntoView({ block: 'center' }); const sel = $('.toggle [aria-checked="true"]') || $('.toggle button'); sel.focus(); } }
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
const certBadge = (small) => `<span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cert"/></svg>Certified Sahi${small ? '' : '<span class="deva" lang="hi">प्रमाणित</span>'}</span>`;
function cardLabel(t) {
  return `${t.title}, ${t.language} ${typeLbl(t).toLowerCase()}, ${t.year}. Critics ${pctTxt(t.critic.pct)} Sahi, audience ${pctTxt(t.audience.pct)} Sahi${t.certified ? '. Certified Sahi' : ''}`;
}
function card(t, rank) {
  return `<a class="card" href="#/title/${esc(t.id)}" aria-label="${esc(cardLabel(t))}">
    ${rank ? `<span class="rank" aria-hidden="true">${String(rank).padStart(2, '0')}</span>` : ''}
    <span class="poster">${poster(t)}</span>
    <span class="ct">${esc(t.title)}</span>
    <span class="cm">${esc(t.language)} · ${t.year} · ${typeLbl(t)}${t.type === 'show' && t.platform ? ` · ${esc(t.platform)}` : ''}</span>
    <span class="scores" aria-hidden="true">
      <span><span class="sv">${icon(t.critic.pct)}<span class="num">${pctTxt(t.critic.pct)}</span></span><span class="sl">Critics</span></span>
      <span><span class="sv">${icon(t.audience.pct)}<span class="num">${pctTxt(t.audience.pct)}</span></span><span class="sl">Audience</span></span>
    </span>
    ${t.certified ? `<span aria-hidden="true" class="badge-row">${certBadge()}</span>` : '<span class="nobadge" aria-hidden="true"></span>'}
  </a>`;
}
const grid = (list, cls = '', ranked = false) => `<div class="grid ${cls}">${list.map((t, i) => card(t, ranked ? i + 1 : 0)).join('')}</div>`;
const secHead = (no, id, title, dek, tag = 'h2') => `<div class="sec-head"><span class="sec-no">${no}</span><${tag} id="${id}"${tag === 'h1' ? ' tabindex="-1"' : ''}>${title}</${tag}>${dek ? `<span class="dek">${dek}</span>` : ''}</div>`;

/* ---------------- home ---------------- */
function renderHome() {
  document.title = SITE;
  const all = S.all;
  const byCritic = [...all].sort((a, b) => (b.critic.pct ?? -1) - (a.critic.pct ?? -1) || (b.audience.pct ?? -1) - (a.audience.pct ?? -1));
  const trending = all.filter((t) => t.trending > 0).sort((a, b) => b.trending - a.trending).slice(0, 8);
  const fresh = [...all].sort((a, b) => b.release.localeCompare(a.release)).slice(0, 10);
  const lead = trending.find((t) => t.certified) || byCritic[0];
  const az = [...all].sort((a, b) => a.title.localeCompare(b.title));
  const leadRank = trending.indexOf(lead) + 1;
  $('#view').innerHTML = `
  <h1 class="sr" tabindex="-1">SahiNahi: Indian movies and shows, rated Sahi or Nahi</h1>
  ${lead ? `<section class="lead" aria-labelledby="lead-h">
    <a class="lead-story" href="#/title/${esc(lead.id)}">
      <span class="poster">${poster(lead)}</span>
      <span class="ls-text">
        <span class="ls-head"><span class="kicker">Lead verdict${leadRank ? ` · Trending #${leadRank}` : ''} · ${esc(lead.language)}</span>
        <h2 id="lead-h">${esc(lead.title)}</h2>
        <span class="lead-deck">${esc(lead.year)} ${typeLbl(lead).toLowerCase()}${lead.type === 'show' && lead.platform ? ` on ${esc(lead.platform)}` : ''}. ${lead.genres.map(esc).join(', ')}.</span></span>
        <span class="lead-scores">
          <span><span class="bigscore">${icon(lead.critic.pct)}<span class="num">${lead.critic.pct ?? '—'}<sup>%</sup></span></span><span class="lbl"><b>Critics</b> · ${fmtN(lead.critic.count)} reviews</span></span>
          <span><span class="bigscore">${icon(lead.audience.pct)}<span class="num">${lead.audience.pct ?? '—'}<sup>%</sup></span></span><span class="lbl"><b>Audience</b> · ${fmtN(lead.audience.count)} ratings</span></span>
        </span>
        <span class="lead-byline">${lead.certified ? certBadge(true) : ''}<span class="more">Read the full verdict →</span></span>
      </span>
    </a>
    <div class="index">
      <span class="kicker">The Sahi Index</span>
      <h2 class="h3">Highest critic scores</h2>
      <p class="small">Ranked by critics' Sahi %, all languages</p>
      <ol>${byCritic.slice(0, 7).map((t, i) => `<li><a href="#/title/${esc(t.id)}" aria-label="${i + 1}. ${esc(t.title)}, critics ${pctTxt(t.critic.pct)} Sahi"><span class="rk" aria-hidden="true">${i + 1}</span><span><span class="t">${esc(t.title.split(':')[0])}</span><span class="m">${esc(t.language)} · ${typeLbl(t)}</span></span><span class="sc">${icon(t.critic.pct)}${pctTxt(t.critic.pct)}</span></a></li>`).join('')}</ol>
    </div>
  </section>` : ''}
  <section class="sec" aria-labelledby="h-trend">
    ${secHead('Section A', 'h-trend', 'Trending this week', 'Most-viewed verdicts on SahiNahi · <span class="deva" lang="hi">चर्चा में</span>')}
    ${grid(trending, 'trend', true)}
  </section>
  <section class="sec" aria-labelledby="h-new">
    ${secHead('Section B', 'h-new', 'New releases', 'Latest in theatres and on OTT · <span class="deva" lang="hi">नई रिलीज़</span>')}
    ${grid(fresh)}
  </section>
  <section class="sec" aria-labelledby="h-all">
    ${secHead('Section C', 'h-all', 'All titles', `${all.length} films and series, A–Z · <a href="#/browse?sort=critic">Sort by score</a>`)}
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
  const bits = [F.type ? (F.type === 'movie' ? 'Movies' : 'Shows') : '', F.lang, F.genre, F.certified ? 'Certified Sahi' : '', F.q ? `“${esc(F.q)}”` : ''].filter(Boolean);
  const n = titles.length;
  document.title = `${n} ${n === 1 ? 'title' : 'titles'} · SahiNahi`;
  $('#view').innerHTML = `<section class="sec" aria-labelledby="h-res">
    ${secHead('Browse', 'h-res', `${n} ${n === 1 ? 'title' : 'titles'}`, `${bits.length ? bits.map(esc).join(' · ').replace(/&amp;ldquo;|&amp;rdquo;/g, '') + ' · ' : 'All titles · '}sorted by ${esc(sortLbl)} · <button class="linkbtn" type="button" data-action="clear">Clear filters</button>`, 'h1')}
    ${n ? grid(titles) : `<div class="empty"><p class="empty-h">Nothing matches, sahi mein.</p><p>Try another language or genre, or search a cast name like “Vijay Sethupathi”.</p><p><button class="submit" type="button" data-action="clear">Clear filters</button></p></div>`}
  </section>`;
  live(n ? `${n} ${n === 1 ? 'title' : 'titles'} found` : 'No titles match these filters');
}

/* ---------------- title page ---------------- */
function meter(kind, p, n) {
  const unit = kind === 'c' ? 'critic reviews' : 'audience ratings';
  const nahi = p == null ? null : 100 - p;
  return `<div class="meter" id="meter-${kind}"><div class="bigscore">${icon(p)}<span class="num">${p ?? '—'}<sup>%</sup></span></div>
  <div class="lbl"><b>${kind === 'c' ? "Critics' Sahi" : 'Audience Sahi'}</b> · <span class="deva" lang="hi">${p != null && p >= 60 ? 'सही' : 'नहीं'}</span></div>
  <div class="bar" role="img" aria-label="${p == null ? 'No ratings yet' : `${p}% Sahi from ${fmtN(n)} ${unit}`}"><span class="fill" style="width:${p || 0}%"></span><i style="left:60%" data-l="60"></i></div>
  <div class="counts"><span class="s"><b>${pctTxt(p)}</b> Sahi</span><span class="n"><b>${pctTxt(nahi)}</b> Nahi</span><span><b>${fmtN(n)}</b> ${unit}</span></div></div>`;
}
function certLine(t) {
  const b = S.meta.badge;
  return t.certified
    ? `<span class="stamp"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cert"/></svg>Certified Sahi <span class="deva" lang="hi">प्रमाणित सही</span></span><span>Critics ${b.minCritic}%+ and audience ${b.minAudience}%+, from ${b.minCriticReviews}+ critic reviews. <a href="#/how">How scores work</a></span>`
    : `<span>Not Certified Sahi: needs critics ≥ ${b.minCritic}%, audience ≥ ${b.minAudience}% and at least ${b.minCriticReviews} critic reviews (now ${pctTxt(t.critic.pct)} / ${pctTxt(t.audience.pct)} / ${fmtN(t.critic.count)}). <a href="#/how">How scores work</a></span>`;
}
function reviewsHtml(t) {
  if (!t.reviews.length) return '<p class="rv-empty">No audience reviews yet — be the first.</p>';
  const mine = S.me && S.me.username;
  return t.reviews.map((r) => `<article class="rv${mine && r.user === mine ? ' mine' : ''}">${icon(r.verdict === 'sahi' ? 100 : 0)}<div>
    <blockquote>${esc(r.text)}</blockquote>
    <div class="who"><b>@${esc(r.user)}</b>${mine && r.user === mine ? ' (you)' : ''} · <time datetime="${esc(r.created)}">${esc(fmtAgo(r.created))}</time> <span class="tag ${r.verdict === 'sahi' ? 's' : 'n'}">${r.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</span></div></div></article>`).join('');
}
function yourRatingHtml(t) {
  if (!t.myRating) return '';
  const v = t.myRating.verdict;
  return `<div class="yours"><span class="yl">Your rating</span><span class="tag ${v === 'sahi' ? 's' : 'n'}">${icon(v === 'sahi' ? 100 : 0)}${v === 'sahi' ? 'Sahi' : 'Nahi'}</span>${t.myRating.text ? `<q>${esc(t.myRating.text)}</q>` : ''}<button type="button" class="linkbtn" data-action="change-rating">Change it</button></div>`;
}
async function renderTitle(id) {
  if (S.titleId !== id) S.detail = null;
  S.titleId = id; S.lastTitleId = id;
  if (!S.detail) $('#view').innerHTML = '<p class="loading">Loading…</p>';
  const t = await api(`/api/titles/${encodeURIComponent(id)}`);
  if (S.view !== 'title' || S.titleId !== id) return;
  S.detail = t;
  document.title = `${t.title} (${t.year}) · SahiNahi`;
  const facts = [['Director', esc(t.director)], ['Cast', t.cast.map(esc).join(', ')], ['Language', esc(t.language)],
    [t.type === 'show' ? 'Premiered' : 'Released', `<time datetime="${esc(t.release)}">${fmtD(t.release)}</time>`], ['Genres', t.genres.map(esc).join(', ')],
    [t.type === 'show' ? 'Seasons' : 'Runtime', esc(t.runtime)]];
  if (t.type === 'show' && t.platform) facts.push(['Streaming on', esc(t.platform)]);
  const draft = S.draft[id] || (t.myRating ? { verdict: t.myRating.verdict, text: t.myRating.text || '' } : { verdict: null, text: '' });
  S.draft[id] = draft;
  const back = S.prevListKey || '#/';
  $('#view').innerHTML = `<article class="sheet page" aria-labelledby="d-title">
    <div class="sheet-top"><a class="back" href="${esc(back)}" data-back="1"><span aria-hidden="true">←</span> ${S.prevListKey && S.prevListKey.startsWith('#/browse') ? 'Back to results' : 'All titles'}</a><span class="crumb">${esc(t.language)} · ${typeLbl(t)}</span></div>
    <div class="d-body">
      <div class="d-hero">
        <div class="poster">${poster(t, { label: true })}</div>
        <div class="d-main">
          <span class="kicker">${esc(t.language)} ${typeLbl(t)} · ${t.year}${t.type === 'show' && t.platform ? ' · ' + esc(t.platform) : ''}</span>
          <h1 class="d-title" id="d-title" tabindex="-1">${esc(t.title)}</h1>
          <p class="d-syn">${esc(t.synopsis)}</p>
          <div class="d-rest"><dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></div>
        </div>
      </div>
      <h2 class="sr">Scores</h2>
      <div class="meters" id="meters">${meter('c', t.critic.pct, t.critic.count)}${meter('a', t.audience.pct, t.audience.count)}</div>
      <div class="d-badge" id="cert">${certLine(t)}</div>
      <div class="d-lower">
        <form class="rate" id="rate" novalidate aria-labelledby="rate-h">
          <h2 class="h3" id="rate-h">Rate it <span class="deva" lang="hi">आपकी राय</span></h2>
          <div id="yours">${yourRatingHtml(t)}</div>
          <p class="hint" id="rate-hint">${S.me ? (t.myRating ? 'Changed your mind? Pick again and update.' : 'Your verdict counts toward the audience score.') : 'Pick a verdict. You will need to sign in to post it.'}</p>
          <div class="toggle" role="radiogroup" aria-label="Your verdict" aria-describedby="rate-hint">
            <button type="button" role="radio" data-v="sahi" aria-checked="${draft.verdict === 'sahi'}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-sahi"/></svg><span class="deva" lang="hi">सही</span> Sahi</button>
            <button type="button" role="radio" data-v="nahi" aria-checked="${draft.verdict === 'nahi'}"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-nahi"/></svg><span class="deva" lang="hi">नहीं</span> Nahi</button>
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
  </article>`;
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
      $('#meter-a').classList.add('flash');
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
  $('#view').innerHTML = `<article class="sec how" aria-labelledby="how-h">
    ${secHead('Explainer', 'how-h', 'How scores work', '<span class="deva" lang="hi">सही या नहीं?</span>', 'h1')}
    <div class="how-grid">
      <section><h2 class="h3">${icon(100)} Sahi %</h2><p>Every review is a simple verdict: <b>Sahi</b> (fresh: worth your time) or <b>Nahi</b> (rotten: skip it). A score is the share of verdicts that said Sahi. <b>Critics' Sahi</b> and <b>Audience Sahi</b> are counted separately and never blended.</p></section>
      <section><h2 class="h3">${icon(0)} Nahi</h2><p>Nahi is the rest: 100% minus the Sahi share. On cards, a saffron seal means 60% or more said Sahi; an indigo diamond means under 60%.</p></section>
      <section><h2 class="h3"><svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-cert"/></svg> Certified Sahi</h2><p>Awarded only when <b>all three</b> hold: critics' Sahi at <b>${b.minCritic}% or higher</b>, audience Sahi at <b>${b.minAudience}% or higher</b>, and at least <b>${b.minCriticReviews} critic reviews</b>. It updates live as members rate.</p></section>
      <section><h2 class="h3">Your rating</h2><p>Sign in, pick Sahi or Nahi and, if you like, add a review of up to ${MAXLEN} characters. One rating per title per member; you can change it any time and the audience score updates straight away.</p></section>
    </div>
    <p class="demo-note"><b>Prototype note:</b> title facts (cast, director, dates, runtimes, platforms) come from public sources. Critic counts and the starting audience counts are <b>demo data</b> made up for this prototype; they are not real reviews. Only ratings that members post here are real.</p>
    <p><a class="submit linkish" href="#/">← Back to the index</a></p>
  </article>`;
}

function renderError(e) {
  const nf = e instanceof ApiError && e.status === 404;
  document.title = (nf ? 'Not found' : 'Error') + ' · SahiNahi';
  $('#view').innerHTML = `<section class="sec"><div class="sec-head"><span class="sec-no">${nf ? '404' : 'Error'}</span><h1 tabindex="-1">${nf ? 'We could not find that title' : 'Something went wrong'}</h1></div>
    <div class="empty"><p>${esc(e.message)}</p><p><a class="submit linkish" href="#/">Back to the index</a></p></div></section>`;
}

/* ---------------- accounts ---------------- */
function renderAcct() {
  const el = $('#acct');
  el.innerHTML = S.me
    ? `<span class="who-am-i">Signed in as <b>@${esc(S.me.username)}</b></span><button type="button" class="acct-btn" id="logout-btn">Log out</button>`
    : '<button type="button" class="acct-btn" id="signin-btn">Sign in</button>';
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
  $('#acct').addEventListener('click', async (e) => {
    if (e.target.closest('#signin-btn')) openAuth({ mode: 'login' });
    if (e.target.closest('#logout-btn')) {
      try { await api('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
      S.me = null; renderAcct(); live('Logged out.');
      $('#signin-btn').focus();
      if (S.view === 'title') { S.detail = null; delete S.draft[S.titleId]; route(true); }
    }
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
  } else {
    const b = $('#logout-btn'); if (b) b.focus();
  }
}

/* ---------------- boot ---------------- */
async function boot() {
  $('#dateline').innerHTML = `<b>Review Index</b><span class="dl-date"> · ${esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</span>`;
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
  renderAcct(); buildControls();
  await route(true);
}
boot();
