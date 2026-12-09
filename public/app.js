// SahiNahi frontend, Design E ("Scorecard"): light review-aggregator look. Vanilla ES modules, hash routes.
//   #/                 home: featured scorecard hero, rails, language switcher, Top 10 side column
//   #/browse?q=&lang=&genre=&type=&sort=&certified=1   filtered results
//   #/title/<id>       title page: scorecard, critic quote cards, rating card, audience reviews
//   #/how              how scores work
//   #/account          sign in / sign up / log out and your ratings
import { esc, fmtN, fmtD, fmtAgo, typeLbl, pctTxt, api, ApiError } from './util.js?v=e13';
import { poster } from './poster.js?v=e13';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const SITE = 'SahiNahi — Indian movie and OTT reviews, scored';
const DEFAULT_SORT = 'trending';
const MAXLEN = 280;
const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const NARROW = () => matchMedia('(max-width: 719px)').matches;

const S = {
  meta: { languages: [], genres: [], badge: { minCritic: 85, minAudience: 80, minCriticReviews: 5 } },
  me: null, all: [],
  F: { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false },
  view: null, key: null, titleId: null, lastTitleId: null,
  detail: null, draft: {}, cfilter: 'all', homeLang: null,
  scroll: new Map(), browseCtl: null, booted: false,
};
const live = (msg) => { const el = $('#live'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); };

/* ---------------- icons and small pieces ---------------- */
const ok = (p) => p != null && p >= 60;
const svgUse = (id, vb = 48, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 ${vb} ${vb}" aria-hidden="true" focusable="false"><use href="#i-${id}"/></svg>`;
const cIco = (p, cls) => svgUse(ok(p) ? 'sahi' : 'nahi', 48, cls);
const aIco = (p, cls) => svgUse(ok(p) ? 'asahi' : 'anahi', 48, cls);
const vIco = (v, cls) => svgUse(v === 'sahi' ? 'sahi' : 'nahi', 48, cls);
const certIco = (cls) => svgUse('cert', 64, cls);
const ui = (id, cls) => svgUse(id, 24, cls);
const word = (p) => (p == null ? 'No score' : ok(p) ? 'Sahi' : 'Nahi');
const vpill = (p) => `<span class="vp ${ok(p) ? 's' : 'n'}">${word(p)}</span>`;
const stamp = (v) => `<span class="stamp ${v === 'sahi' ? 's' : 'n'}">${vIco(v)}${v === 'sahi' ? 'Sahi' : 'Nahi'}</span>`;
const metaLine = (t) => `${esc(t.language)} · ${t.year}${t.type === 'show' ? ' · Series' : ''}`;
const cardMeta = (t) => `${esc(t.language)} · ${t.year}`;
// keep short trailing tokens ("Chapter 1", "Stree 2") together on one line
const tt = (s) => esc(s).replace(/ (\S{1,2})$/, '&nbsp;$1');

function pimg(t, { alt = '', eager = false, card = false } = {}) {
  if (t.poster && t.poster.img) return `<img src="${esc(t.poster.img)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  return poster(t, { label: !!alt, pills: !card });
}
function backdrop(t) {
  return `<span class="bd" aria-hidden="true">${t.poster && t.poster.img ? `<img src="${esc(t.poster.img)}" alt="" decoding="async">` : poster(t)}</span>`;
}
function cardLabel(t) {
  return `${t.title}, ${t.language} ${typeLbl(t).toLowerCase()}, ${t.year}. Critics ${pctTxt(t.critic.pct)} Sahi, audience ${pctTxt(t.audience.pct)} Sahi${t.certified ? '. Certified Sahi' : ''}`;
}
const msc = (p) => (p == null ? '' : ok(p) ? ' s' : ' n');
const minis = (t) => `<span class="minis"><span class="ms${msc(t.critic.pct)}" title="Critics' Sahi">${cIco(t.critic.pct)}<b>${pctTxt(t.critic.pct)}</b></span><span class="ms${msc(t.audience.pct)}" title="Audience Sahi">${aIco(t.audience.pct)}<b>${pctTxt(t.audience.pct)}</b></span></span>`;
function card(t, rank = 0) {
  return `<a class="pc" href="#/title/${esc(t.id)}" aria-label="${esc((rank ? `Number ${rank}. ` : '') + cardLabel(t))}">
    <span class="pc-img">${pimg(t, { card: true })}${t.type === 'show' ? `<span class="pc-chip">${t.platform ? esc(t.platform) : 'Series'}</span>` : ''}${t.certified ? `<span class="pc-cert" title="Certified Sahi">${certIco()}</span>` : ''}${rank ? `<span class="pc-rank" aria-hidden="true">${rank}</span>` : ''}</span>
    <span class="pc-body" aria-hidden="true">${minis(t)}<span class="pc-t">${tt(t.title)}</span><span class="pc-m">${t.type === 'show' ? `${esc(t.language)} · Series` : cardMeta(t)}</span></span>
  </a>`;
}
const rail = (id, list, { ranked = false, more = null } = {}) =>
  `<div class="rail-wrap"><div class="rail${ranked ? ' ranked' : ''}" id="${id}" tabindex="-1" data-n="${list.length + (more ? 1 : 0)}">${list.map((t, i) => card(t, ranked ? i + 1 : 0)).join('')}${more ? moreTile(more, list) : ''}</div></div>`;
function moreTile(more, list) {
  const n = more.count ?? list.length;
  return `<a class="pc more" href="${more.href}" aria-label="${esc(`See all: ${more.label}, ${n} titles`)}"><span class="pc-img more-in" aria-hidden="true"><span class="mo-c"><i>${ui('right')}</i><b>See all</b><span>${esc(more.label)}</span></span></span></a>`;
}
const arrows = (id, what) => `<span class="arrows"><button type="button" class="arw" data-scroll="${id}" data-dir="-1" aria-label="Scroll ${what} left">${ui('left')}</button><button type="button" class="arw" data-scroll="${id}" data-dir="1" aria-label="Scroll ${what} right">${ui('right')}</button></span>`;
const shead = (id, title, { all = '', allLbl = 'See all', rail: r = '', what = '', sub = '', tag = 'h2' } = {}) =>
  `<div class="shead${sub ? ' has-sub' : ''}"><div class="sh-l"><${tag} id="${id}"${tag === 'h1' ? ' tabindex="-1"' : ''}>${title}</${tag}></div>${sub ? `<p class="sh-sub">${sub}</p>` : ''}<div class="sh-r">${all ? `<a class="see" href="${all}">${allLbl}<span class="sr"> ${what}</span>${ui('right')}</a>` : ''}${r ? arrows(r, what) : ''}</div></div>`;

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
const filtersActive = (F) => !!(F.q || F.lang || F.genre || F.type || F.certified);
function navigate(hash, { replace = false } = {}) {
  if (location.hash === hash || (hash === '#/' && !location.hash)) return route(true);
  history[replace ? 'replaceState' : 'pushState'](null, '', hash);
  route();
}
const goBrowse = (opts) => { const q = filtersToQuery(S.F); navigate(q ? `#/browse?${q}` : '#/browse', opts); };

async function route(force = false) {
  const key = location.hash || '#/';
  if (!force && key === S.key) return;
  const prevView = S.view, prevKey = S.key;
  if (prevKey) S.scroll.set(prevKey, window.scrollY);
  S.key = key;
  const r = parseHash();
  S.view = r.view;
  if (r.view === 'title' && prevView !== 'title') {
    S.cameFromList = ['home', 'browse', 'account'].includes(prevView);
    S.prevListKey = S.cameFromList ? prevKey : null;
  }
  if (r.view === 'browse') {
    const p = r.params;
    S.F = { q: p.get('q') || '', lang: p.get('lang') || '', genre: p.get('genre') || '', type: p.get('type') || '',
      sort: p.get('sort') || DEFAULT_SORT, certified: p.get('certified') === '1' };
  }
  closeSearch(); closeDrawer();
  if (document.activeElement !== $('#q')) $('#q').value = r.view === 'browse' ? S.F.q : '';
  syncClear();
  setNav(r);
  document.body.dataset.view = r.view;
  const view = $('#view');
  const sameBrowse = prevView === 'browse' && r.view === 'browse' && !force;
  view.setAttribute('aria-busy', 'true');
  try {
    if (r.view === 'title') await renderTitle(r.id);
    else if (r.view === 'browse') await renderBrowse(sameBrowse);
    else if (r.view === 'how') renderHow();
    else if (r.view === 'account') await renderAccount();
    else renderHome();
  } catch (e) {
    if (e.name === 'AbortError') return;
    renderError(e);
  }
  view.setAttribute('aria-busy', 'false');
  wireRails();
  if (!sameBrowse) afterNav(r, prevView, force);
}
function afterNav(r, prevView, force) {
  if (force && prevView === r.view) return;
  window.scrollTo(0, 0);
  if (!S.booted) { S.booted = true; return; }
  if ((r.view === 'home' || r.view === 'browse') && prevView === 'title' && S.lastTitleId) {
    return;
  }
  const h = $('#view h1');
  if (h) h.focus({ preventScroll: true });
}
function setNav(r) {
  let cur = r.view;
  if (r.view === 'browse') cur = S.F.certified && !S.F.type ? 'cert' : S.F.type === 'movie' ? 'movies' : S.F.type === 'show' ? 'shows' : 'browse';
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

/* ---------------- header search with live suggestions ---------------- */
let sgCtl = null, sgT = null, sgItems = [], sgActive = -1;
function syncClear() { $('#s-clear').hidden = !$('#q').value; }
function openSugg() { $('#sugg-wrap').hidden = false; $('#q').setAttribute('aria-expanded', 'true'); }
function closeSugg() { $('#sugg-wrap').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); $('#q').removeAttribute('aria-activedescendant'); sgActive = -1; }
function sgRow(t, i) {
  return `<li role="option" id="sg-${i}" data-id="${esc(t.id)}" aria-selected="false" aria-label="${esc(cardLabel(t))}">
    <span class="sg-img">${pimg(t)}</span>
    <span class="sg-t"><b>${esc(t.title)}</b><small>${metaLine(t)}</small></span>
    ${minis(t)}</li>`;
}
function renderSugg(list, q, total) {
  sgItems = list.map((t) => ({ id: t.id }));
  $('#sugg-h').textContent = q ? (total ? `Titles matching “${q}”` : `No titles match “${q}”`) : 'Trending searches';
  let html = list.map(sgRow).join('');
  if (q) { sgItems.push({ all: true }); html += `<li role="option" id="sg-${list.length}" class="sg-all" data-all="1" aria-selected="false">${ui('search')}<span>${total ? `See all ${total} ${total === 1 ? 'result' : 'results'}` : 'Search all titles'} for “${esc(q)}”</span></li>`; }
  $('#sugg').innerHTML = html;
  sgActive = -1; $('#q').removeAttribute('aria-activedescendant');
  openSugg();
}
async function suggest() {
  const q = $('#q').value.trim();
  if (!q) { renderSugg(trendingList().slice(0, 5), '', 0); return; }
  if (sgCtl) sgCtl.abort();
  sgCtl = new AbortController();
  try {
    const { titles } = await api(`/api/titles?q=${encodeURIComponent(q)}`, { signal: sgCtl.signal });
    if ($('#q').value.trim() !== q) return;
    renderSugg(titles.slice(0, 6), q, titles.length);
  } catch (e) { if (e.name !== 'AbortError') closeSugg(); }
}
function setActive(i) {
  const n = sgItems.length; if (!n) return;
  sgActive = (i + n) % n;
  $$('#sugg [role="option"]').forEach((li, k) => li.setAttribute('aria-selected', String(k === sgActive)));
  const li = $(`#sg-${sgActive}`); $('#q').setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' });
}
function pickSugg(i) {
  const it = sgItems[i]; if (!it) return;
  if (it.all) return submitSearch();
  $('#q').blur(); closeSugg(); closeSearch();
  navigate(`#/title/${it.id}`);
}
function submitSearch() {
  clearTimeout(sgT);
  const q = $('#q').value.trim();
  closeSugg(); $('#q').blur(); closeSearch();
  S.F = { q, lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false };
  goBrowse();
}
function openSearch() {
  document.body.classList.add('s-open');
  $('#search-btn').setAttribute('aria-expanded', 'true');
  $('#q').focus();
}
function closeSearch() {
  if (!document.body.classList.contains('s-open')) return;
  document.body.classList.remove('s-open');
  $('#search-btn').setAttribute('aria-expanded', 'false');
  closeSugg();
}
function wireSearch() {
  const q = $('#q');
  q.addEventListener('focus', () => { suggest(); });
  q.addEventListener('input', () => { syncClear(); clearTimeout(sgT); sgT = setTimeout(suggest, 140); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if ($('#sugg-wrap').hidden) suggest(); else setActive(sgActive + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(sgActive - 1); }
    else if (e.key === 'Enter' && sgActive >= 0 && !$('#sugg-wrap').hidden) { e.preventDefault(); pickSugg(sgActive); }
    else if (e.key === 'Escape') { if (!$('#sugg-wrap').hidden) { e.preventDefault(); closeSugg(); } else if (document.body.classList.contains('s-open')) { closeSearch(); $('#search-btn').focus(); } }
  });
  $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); submitSearch(); });
  $('#sugg').addEventListener('mousedown', (e) => e.preventDefault());
  $('#sugg').addEventListener('click', (e) => { const li = e.target.closest('[role="option"]'); if (li) pickSugg(+li.id.slice(3)); });
  $('#s-clear').addEventListener('click', () => { q.value = ''; syncClear(); q.focus(); suggest(); });
  $('#search-btn').addEventListener('click', openSearch);
  $('#tab-search').addEventListener('click', () => { S.searchOpener = $('#tab-search'); openSearch(); });
  $('#s-close').addEventListener('click', () => { const o = S.searchOpener || $('#search-btn'); S.searchOpener = null; closeSearch(); o.focus(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('#search') && !e.target.closest('#search-btn')) closeSugg(); });
  q.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== q && !NARROW()) closeSugg(); }, 120));
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !/input|textarea|select/i.test(document.activeElement.tagName) && !$('#auth').open && !$('#drawer').open) {
      e.preventDefault(); if (NARROW()) openSearch(); else q.focus();
    }
  });
}

/* ---------------- drawer (phone and tablet menu) ---------------- */
function openDrawer() { const d = $('#drawer'); if (!d.open) { d.showModal(); $('#menu-btn').setAttribute('aria-expanded', 'true'); } }
function closeDrawer() { const d = $('#drawer'); if (d.open) d.close(); }
function wireDrawer() {
  const d = $('#drawer');
  $('#menu-btn').addEventListener('click', openDrawer);
  $('#drawer-close').addEventListener('click', closeDrawer);
  d.addEventListener('close', () => $('#menu-btn').setAttribute('aria-expanded', 'false'));
  d.addEventListener('click', (e) => {
    if (e.target === d) return closeDrawer();
    if (e.target.closest('a')) closeDrawer();
  });
}

/* ---------------- rails: arrow state ---------------- */
function wireRails() {
  $$('#view .rail').forEach((r) => {
    if (r.dataset.w) return; r.dataset.w = '1';
    const upd = () => {
      const btns = $$(`[data-scroll="${r.id}"]`);
      const max = r.scrollWidth - r.clientWidth - 2;
      btns.forEach((b) => { b.disabled = b.dataset.dir === '-1' ? r.scrollLeft <= 2 : r.scrollLeft >= max; });
      const ar = btns[0] && btns[0].closest('.arrows'); if (ar) ar.hidden = max <= 0;
    };
    r.addEventListener('scroll', () => requestAnimationFrame(upd), { passive: true });
    r._upd = upd;
    upd();
  });
}
// a rail that does not overflow ends with a "See all" tile stretched over the free slots, so it never looks half-empty
function fillRail(r) {
  const more = r.querySelector('.pc.more'); if (!more) return;
  more.style.gridColumn = '';
  const cards = r.querySelectorAll('.pc'); if (cards.length < 2) return;
  const step = cards[1].getBoundingClientRect().left - cards[0].getBoundingClientRect().left;
  if (step > 0 && r.scrollWidth <= r.clientWidth + 1) {
    const pad = parseFloat(getComputedStyle(r).paddingRight) || 0;
    const slots = Math.floor((r.clientWidth - pad - (more.getBoundingClientRect().right - r.getBoundingClientRect().left) + (step - more.getBoundingClientRect().width)) / step);
    if (slots > 0) more.style.gridColumn = `span ${slots + 1}`;
  }
}
let rzT = null;
window.addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => $$('#view .rail').forEach((r) => { if (r._upd) r._upd(); }), 150); });

/* ---------------- home ---------------- */
const trendingList = () => S.all.filter((t) => t.trending > 0).sort((a, b) => b.trending - a.trending);
function langCounts() {
  const c = {}; S.all.forEach((t) => { c[t.language] = (c[t.language] || 0) + 1; });
  return S.meta.languages.slice().sort((a, b) => c[b] - c[a] || a.localeCompare(b)).map((l) => [l, c[l]]);
}
const exTxt = (a) => (a.exact != null ? `${Number(a.exact).toFixed(1)}%` : pctTxt(a.pct));
function scorecard(t, { big = false, counts = false, id = '', exact = false, delta = null } = {}) {
  const c = t.critic, a = t.audience;
  const cs = c.pct == null ? 0 : Math.round(c.pct * c.count / 100), as = a.sahi != null ? a.sahi : a.pct == null ? 0 : Math.round(a.pct * a.count / 100);
  const cell = (kind, s) => {
    const p = s.pct, isC = kind === 'c';
    const shown = p;
    const exLine = !isC && exact && s.exact != null ? `${Number(s.exact).toFixed(1)}%<span class="ex-w"> exact</span> · ${fmtN(s.count)} ratings` : null;
    const pctSr = !isC && exact && s.exact != null ? `${Number(s.exact).toFixed(1)}%` : `${p}%`;
    const n = isC ? `${fmtN(s.count)} critic ${s.count === 1 ? 'review' : 'reviews'}` : `${fmtN(s.count)} audience ratings`;
    const nShort = isC ? `${fmtN(s.count)} ${s.count === 1 ? 'review' : 'reviews'}` : `${fmtN(s.count)} ratings`;
    const split = counts ? `<span class="sc-bar" aria-hidden="true"><i style="width:${p || 0}%"></i></span><span class="sc-split"><span class="s">${fmtN(isC ? cs : as)} Sahi</span><span class="n">${fmtN(s.count - (isC ? cs : as))} Nahi</span></span>` : '';
    return `<div class="sc-cell ${ok(p) ? 'is-s' : 'is-n'}"${id ? ` id="${id}-${kind}"` : ''}>
      ${isC ? cIco(p, 'sc-ico') : aIco(p, 'sc-ico')}
      <div class="sc-txt"><span class="sc-num" aria-hidden="true">${shown ?? '—'}<span>%</span></span>
        <span class="sc-lbl"><span class="sc-l">${isC ? 'Critics' : 'Audience'}</span>${vpill(p)}</span>
        <span class="sr">${isC ? 'Critics' : 'Audience'}: ${p == null ? 'no score yet' : `${pctSr} Sahi, ${word(p)}`}, from ${n}.</span>
        <span class="sc-n" aria-hidden="true">${exLine || nShort}</span>${split}${!isC && delta ? `<span class="sc-delta ${delta.to > delta.from ? 'up' : delta.to < delta.from ? 'down' : ''}" aria-hidden="true">${delta.to > delta.from ? '▲' : delta.to < delta.from ? '▼' : '='} ${delta.from.toFixed(1)}% → ${delta.to.toFixed(1)}%</span>` : ''}</div></div>`;
  };
  return `<div class="scorecard${big ? ' big' : ''}">${cell('c', c)}${cell('a', a)}</div>`;
}
function renderHome() {
  document.title = SITE;
  const all = S.all;
  const trend = trendingList().slice(0, 10);
  // featured: the best-loved Certified Sahi title that is not already in this week's Top 10
  const both = (t) => (t.critic.pct ?? 0) + (t.audience.pct ?? 0);
  const lead = all.filter((t) => t.certified && !trend.includes(t)).sort((a, b) => both(b) - both(a) || b.release.localeCompare(a.release))[0] || trend[0];
  const certAll = all.filter((t) => t.certified);
  // every title shows at most twice on the home page; later rows skip what is already shown above
  const use = new Map();
  const seen = (t) => use.get(t.id) || 0;
  const take = (list) => { list.forEach((t) => use.set(t.id, seen(t) + 1)); return list; };
  take([lead]);
  // audience favourites: never a Top 10 title
  const side = take(all.filter((t) => t !== lead && !trend.includes(t)).sort((a, b) => (b.audience.pct ?? 0) - (a.audience.pct ?? 0) || b.release.localeCompare(a.release)).slice(0, 4));
  take(trend);
  // series row is its own category: reserve it before the general rows so it always fills
  const shows = take(all.filter((t) => t.type === 'show' && seen(t) < 2).sort((a, b) => (b.critic.pct ?? 0) - (a.critic.pct ?? 0)));
  // new releases strictly by release date, skipping the hero and anything already above
  const fresh = take(all.filter((t) => !seen(t)).sort((a, b) => b.release.localeCompare(a.release)).slice(0, 8));
  const langs0 = langCounts();
  if (!S.homeLang || !langs0.some(([l]) => l === S.homeLang)) S.homeLang = (langs0.find(([l]) => l === 'Malayalam') || langs0[0] || [''])[0];
  S.homeUse = use; S.langShown = []; S.langShown = take(langList(S.homeLang)).map((t) => t.id);
  const cpool = certAll.filter((t) => seen(t) < 2 && t !== lead && !trend.slice(0, 3).includes(t)).sort((a, b) => seen(a) - seen(b) || b.release.localeCompare(a.release));
  const certs = take(cpool.filter((t, i) => !seen(t) || i < 5).slice(0, 8));
  S.homeUse = use;
  const langs = langCounts();
  if (!S.homeLang || !langs.some(([l]) => l === S.homeLang)) S.homeLang = (langs.find(([l]) => l === 'Malayalam') || langs[0] || [''])[0];
  const leadRank = trend.indexOf(lead) + 1;
  $('#view').innerHTML = `
  <h1 class="sr" id="home-h" tabindex="-1">SahiNahi: critic and audience scores for Indian movies and shows</h1>
  <section class="hero-band" aria-labelledby="feat-h">
    ${backdrop(lead)}
    <div class="hero wrap">
      <article class="feat">
        <a class="feat-media" href="#/title/${esc(lead.id)}" aria-labelledby="feat-h" aria-describedby="feat-k">
          <span class="feat-poster">${pimg(lead, { eager: true })}</span>
          <span class="feat-copy">
            <span class="eyebrow" id="feat-k">${leadRank ? `Featured · #${leadRank} this week` : 'Featured pick'}</span>
            ${lead.certified ? `<span class="cert-mini">${certIco()}Certified Sahi</span>` : ''}
            <h2 class="feat-t" id="feat-h">${tt(lead.title)}</h2>
            <span class="feat-m">${metaLine(lead)} · ${lead.genres.map(esc).join(', ')}</span>
            <span class="feat-d">Directed by ${esc(lead.director)}</span>
            <span class="feat-x" id="feat-x" hidden></span>
            <span class="btn light">See reviews ${ui('right')}</span>
          </span>
        </a>
        <div class="feat-score">
          ${scorecard(lead, { big: true })}
          ${lead.certified ? `<a class="seal" href="#/how" aria-label="Certified Sahi: how the badge works">${certIco('seal-ico')}<span><b>Certified Sahi</b><small>Critics ${S.meta.badge.minCritic}%+ · Audience ${S.meta.badge.minAudience}%+</small></span></a>` : ''}
        </div>
      </article>
      <aside class="feat-side" aria-labelledby="side-h">
        <div class="side-h"><h2 id="side-h">Audience favourites</h2><a class="see" href="#/browse?sort=audience">See all<span class="sr"> titles by audience score</span>${ui('right')}</a></div>
        <ul>${side.map((t) => `<li><a href="#/title/${esc(t.id)}" aria-label="${esc(cardLabel(t))}"><span class="fs-img">${pimg(t)}</span><span class="fs-t" aria-hidden="true"><b>${esc(t.title)}</b><small>${metaLine(t)}</small>${minis(t)}</span></a></li>`).join('')}</ul>
      </aside>
    </div>
  </section>

  <div class="home-cols wrap">
    <section class="sec only-narrow" aria-labelledby="h-trend-r">
      ${shead('h-trend-r', 'Top 10 this week', { all: '#/browse', rail: 'rail-trend', what: 'trending titles', sub: 'Trending on SahiNahi' })}
      ${rail('rail-trend', trend, { ranked: true, more: { href: '#/browse', label: 'All trending', count: all.length } })}
    </section>
    <section class="sec" aria-labelledby="h-new">
      ${shead('h-new', 'New releases', { all: '#/browse?sort=new', rail: 'rail-new', what: 'new releases' })}
      ${rail('rail-new', fresh, { more: { href: '#/browse?sort=new', label: 'By release date', count: all.length } })}
    </section>
    <section class="sec lang-sec" aria-labelledby="h-lang">
      ${shead('h-lang', `Popular in <span id="lang-name">${esc(S.homeLang)}</span>`, { all: `#/browse?lang=${encodeURIComponent(S.homeLang)}`, rail: 'rail-lang', what: 'titles in this language' })}
      <div class="chips" role="group" aria-label="Pick a language">${langs.map(([l, n]) => `<button type="button" class="chip" data-hlang="${esc(l)}" aria-pressed="${l === S.homeLang}">${esc(l)} <small aria-hidden="true">${n}</small><span class="sr">, ${n} titles</span></button>`).join('')}</div>
      <div id="lang-rail">${langRail()}</div>
    </section>
    <section class="sec" aria-labelledby="h-cert">
      ${shead('h-cert', `${certIco('h-ico')}Certified Sahi`, { all: '#/browse?certified=1', rail: 'rail-cert', what: 'Certified Sahi titles', sub: 'Loved by critics and audiences alike' })}
      ${rail('rail-cert', certs, { more: { href: '#/browse?certified=1', label: 'All Certified Sahi', count: certAll.length } })}
    </section>
    <aside class="home-side only-wide" aria-labelledby="h-top">
      <div class="top10">
        <div class="side-h"><div><h2 id="h-top">Top 10 this week</h2><p>Trending on SahiNahi</p></div><a class="see" href="#/browse">See all<span class="sr"> trending titles</span>${ui('right')}</a></div>
        <ol>${trend.map((t, i) => `<li><a href="#/title/${esc(t.id)}" aria-label="${esc(`Number ${i + 1}. ${cardLabel(t)}`)}"><span class="rk" aria-hidden="true">${i + 1}</span><span class="t10-img">${pimg(t)}</span><span class="t10-t" aria-hidden="true"><b>${esc(t.title)}</b><small>${metaLine(t)}</small>${minis(t)}</span></a></li>`).join('')}</ol>
      </div>
      <div class="langcard">
        <div class="side-h"><h2 id="h-langs">Browse by language</h2></div>
        <ul aria-labelledby="h-langs">${langs.map(([l, n]) => `<li><a href="#/browse?lang=${encodeURIComponent(l)}"><span>${esc(l)}</span><small>${n} ${n === 1 ? 'title' : 'titles'}</small>${ui('right')}</a></li>`).join('')}</ul>
      </div>
      <div class="howcard">
        <h2>Sahi or Nahi?</h2>
        <p>Every review is one verdict. The score is the share that said <b>Sahi</b>. Critics and audience are counted separately.</p>
        <a class="see" href="#/how">How scores work${ui('right')}</a>
      </div>
    </aside>
    <section class="sec shows-sec" aria-labelledby="h-shows">
      ${shead('h-shows', 'Series on OTT', { all: '#/browse?type=show', rail: 'rail-shows', what: 'series' })}
      ${rail('rail-shows', shows, { more: { href: '#/browse?type=show', label: 'All series', count: all.filter((t) => t.type === 'show').length } })}
    </section>
    <section class="sec full" aria-labelledby="h-genre">
      ${shead('h-genre', 'Browse by genre')}
      <div class="genres">${S.meta.genres.map((g) => `<a class="gchip" href="#/browse?genre=${encodeURIComponent(g)}">${esc(g)}<small>${all.filter((t) => t.genres.includes(g)).length}</small></a>`).join('')}</div>
    </section>
    <section class="sec full cta" aria-labelledby="h-all">
      <div><h2 id="h-all">All ${all.length} titles in one place</h2><p>Filter by language, genre and type, sort by critics’ or audience Sahi %, or show only Certified Sahi.</p></div>
      <a class="btn primary" href="#/browse">Browse all titles ${ui('right')}</a>
    </section>
  </div>`;
  featExtra(lead);
}
async function featExtra(lead) {
  let d = S.detailCache && S.detailCache[lead.id];
  if (!d) { try { d = await api(`/api/titles/${encodeURIComponent(lead.id)}`); (S.detailCache ||= {})[lead.id] = d; } catch { return; } }
  const x = $('#feat-x'); if (!x || S.view !== 'home') return;
  const list = d.criticReviews || [];
  const q = list.find((r) => r.verdict === 'sahi' && r.gist) || list.find((r) => r.gist);
  x.innerHTML = `${d.synopsis ? `<span class="fx-syn">${esc(d.synopsis)}</span>` : ''}${q ? `<span class="fx-q">${vIco(q.verdict, 'fx-ico')}<span><i>“${esc(q.gist)}”</i><small><b>${esc(q.outlet)}</b>${q.critic ? ` · ${esc(q.critic)}` : ''}</small></span></span>` : ''}`;
  x.hidden = false;
}
function langList(l) {
  // titles used elsewhere on the page twice are skipped (the current language rail's own uses do not count)
  const use = S.homeUse || new Map(), own = new Set(S.langShown || []);
  return S.all.filter((t) => t.language === l && ((use.get(t.id) || 0) - (own.has(t.id) ? 1 : 0)) < 2).sort((a, b) => (b.trending || 0) - (a.trending || 0) || (b.audience.pct ?? 0) - (a.audience.pct ?? 0));
}
function langRail() {
  const l = S.homeLang;
  const list = langList(l);
  const n = S.all.filter((t) => t.language === l).length;
  if (!list.length) return `<p class="lang-empty">Every ${esc(l)} title is already on this page. <a href="#/browse?lang=${encodeURIComponent(l)}">See all ${n} in Browse</a></p>`;
  return rail('rail-lang', list, { more: { href: `#/browse?lang=${encodeURIComponent(l)}`, label: `All ${l}`, count: n } });
}
function switchLang(l) {
  S.homeLang = l;
  $$('[data-hlang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hlang === l)));
  $('#lang-name').textContent = l;
  $('.lang-sec .see').setAttribute('href', `#/browse?lang=${encodeURIComponent(l)}`);
  const use = S.homeUse; if (use) (S.langShown || []).forEach((id) => use.set(id, (use.get(id) || 1) - 1));
  S.langShown = [];
  $('#lang-rail').innerHTML = langRail();
  if (use) { S.langShown = langList(l).map((t) => t.id); S.langShown.forEach((id) => use.set(id, (use.get(id) || 0) + 1)); }
  wireRails();
  live(`Showing popular ${l} titles`);
}

/* ---------------- browse ---------------- */
const SORTS = [['trending', 'Trending'], ['new', 'Newest'], ['critic', 'Critics’ Sahi %'], ['audience', 'Audience Sahi %'], ['title', 'Title A–Z']];
function browseShell() {
  const langs = langCounts();
  return `<section class="wrap browse" aria-labelledby="h-res">
    <div class="b-head">
      <div><p class="eyebrow dark" id="b-kicker">Browse</p><h1 id="h-res" tabindex="-1">All titles</h1><p class="b-sub" id="b-sub"></p></div>
    </div>
    <div class="fbar" role="group" aria-label="Filter and sort titles">
      <div class="fb-row">
        <div class="seg" role="group" aria-label="Type" id="f-type">
          <button type="button" data-type="" aria-pressed="true">All</button><button type="button" data-type="movie" aria-pressed="false">Movies</button><button type="button" data-type="show" aria-pressed="false">Series</button>
        </div>
        <button type="button" class="btn ghost f-open" id="f-open" aria-haspopup="dialog" aria-controls="fsheet">${ui('menu')}Filters<span class="f-count" id="f-count"></span></button>
        <div class="fb-more" id="fb-more">
        <div class="sel"><label for="f-genre">Genre</label><select id="f-genre"><option value="">All genres</option>${S.meta.genres.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('')}</select></div>
        <div class="sel"><label for="f-sort">Sort by</label><select id="f-sort">${SORTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></div>
        <button type="button" class="chip cert-chip" id="f-cert" aria-pressed="false">${certIco()}Certified Sahi only</button>
        </div>
      </div>
      <div class="chips" role="group" aria-label="Language" id="f-langs">
        <button type="button" class="chip" data-lang="" aria-pressed="true">All languages</button>${langs.map(([l, n]) => `<button type="button" class="chip" data-lang="${esc(l)}" aria-pressed="false">${esc(l)} <small aria-hidden="true">${n}</small><span class="sr">, ${n} titles</span></button>`).join('')}
      </div>
      <div class="active-f" id="active-f"></div>
    </div>
    <div id="results"></div>
  </section>`;
}
function syncBrowse() {
  const F = S.F;
  $$('#f-type button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === F.type)));
  $$('#f-langs .chip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === F.lang)));
  $('#f-genre').value = F.genre; $('#f-sort').value = F.sort;
  $('#f-cert').setAttribute('aria-pressed', String(F.certified));
  const nf = (F.genre ? 1 : 0) + (F.sort !== DEFAULT_SORT ? 1 : 0) + (F.certified ? 1 : 0);
  $('#f-count').textContent = nf ? ` · ${nf}` : '';
  const chips = [];
  if (F.q) chips.push(['q', `Search: “${F.q}”`]);
  if (F.lang) chips.push(['lang', F.lang]);
  if (F.genre) chips.push(['genre', F.genre]);
  if (F.type) chips.push(['type', F.type === 'movie' ? 'Movies' : 'Series']);
  if (F.certified) chips.push(['certified', 'Certified Sahi']);
  $('#active-f').innerHTML = chips.length ? chips.map(([k, l]) => `<button type="button" class="afc" data-unset="${k}" aria-label="Remove filter ${esc(l)}">${esc(l)}${ui('x')}</button>`).join('') + '<button type="button" class="linkbtn" data-action="clear">Clear all</button>' : '';
  const row = $('#f-langs'), on = $('#f-langs .chip[aria-pressed="true"]');
  if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 24);
}
function openFilters() {
  const d = $('#fsheet'); $('#fs-slot').innerHTML = ''; $('#fs-slot').appendChild($('#fb-more'));
  if (!d.open) d.showModal();
  const g = $('#f-genre'); if (g) g.focus();
}
function wireFilters() {
  const d = $('#fsheet');
  const close = () => { if (d.open) d.close(); };
  $('#fs-close').addEventListener('click', close);
  $('#fs-done').addEventListener('click', close);
  d.addEventListener('click', (e) => { if (e.target === d) close(); });
  d.addEventListener('close', () => { const m = $('#fb-more'), row = $('.fb-row'); if (m && row) row.appendChild(m); const o = $('#f-open'); if (o && S.view === 'browse') o.focus(); });
}
function wireBrowse() {
  $('#f-open').addEventListener('click', openFilters);
  $('#f-type').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.F.type = b.dataset.type; goBrowse({ replace: true }); } });
  $('#f-langs').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { S.F.lang = b.dataset.lang; goBrowse({ replace: true }); } });
  $('#f-genre').addEventListener('change', (e) => { S.F.genre = e.target.value; goBrowse({ replace: true }); });
  $('#f-sort').addEventListener('change', (e) => { S.F.sort = e.target.value; goBrowse({ replace: true }); });
  $('#f-cert').addEventListener('click', () => { S.F.certified = !S.F.certified; goBrowse({ replace: true }); });
  $('#active-f').addEventListener('click', (e) => {
    const b = e.target.closest('[data-unset]'); if (!b) return;
    const k = b.dataset.unset; S.F[k] = k === 'certified' ? false : '';
    goBrowse({ replace: true });
    requestAnimationFrame(() => { const n = $('#active-f [data-unset]') || $('#h-res'); n.focus(); });
  });
}
async function renderBrowse(same) {
  const F = S.F;
  if (!same || !$('#results')) { $('#view').innerHTML = browseShell(); wireBrowse(); }
  syncBrowse();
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
  const n = titles.length;
  const head = F.q ? `Results for “${esc(F.q)}”` : F.certified && !F.type && !F.lang && !F.genre ? 'Certified Sahi' : F.type === 'movie' ? 'Movies' : F.type === 'show' ? 'Series' : F.lang ? `${esc(F.lang)} titles` : F.genre ? esc(F.genre) : 'All titles';
  $('#h-res').innerHTML = head;
  $('#b-kicker').textContent = F.q ? 'Search' : 'Browse';
  const sortLbl = (SORTS.find(([v]) => v === F.sort) || SORTS[0])[1];
  $('#b-sub').innerHTML = `<b>${n}</b> ${n === 1 ? 'title' : 'titles'} · sorted by ${esc(sortLbl)}`;
  document.title = `${head.replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '"')} (${n}) · SahiNahi`;
  $('#results').innerHTML = n ? `<div class="grid">${titles.map((t) => card(t)).join('')}</div>`
    : `<div class="empty">${svgUse('nahi', 48, 'empty-ico')}<h2>Kuch nahi mila.</h2><p>Nothing matches these filters. Try another language or genre, or search a cast name like “Vijay Sethupathi”.</p><button class="btn primary" type="button" data-action="clear">Clear filters</button></div>`;
  live(n ? `${n} ${n === 1 ? 'title' : 'titles'} found` : 'No titles match these filters');
  $('#fs-done').textContent = n ? `Show ${n} ${n === 1 ? 'title' : 'titles'}` : 'No matches: change filters';
}
function clearFilters() {
  S.F = { q: '', lang: '', genre: '', type: '', sort: DEFAULT_SORT, certified: false };
  $('#q').value = ''; syncClear();
  navigate('#/browse', { replace: S.view === 'browse' });
  live('Filters cleared. Showing all titles.');
}

/* ---------------- title page ---------------- */
function certPanel(t) {
  const b = S.meta.badge;
  return t.certified
    ? `<div class="certrow yes">${certIco('cr-ico')}<div><b>Certified Sahi</b><p>Critics ${b.minCritic}%+ and audience ${b.minAudience}%+, from ${b.minCriticReviews}+ critic reviews. <a href="#/how">How the badge works</a></p></div></div>`
    : `<div class="certrow no"><span class="cr-ico none" aria-hidden="true">${certIco()}</span><div><b>Not Certified Sahi</b><p>Needs critics ≥ ${b.minCritic}%, audience ≥ ${b.minAudience}% and ${b.minCriticReviews}+ critic reviews. Now ${pctTxt(t.critic.pct)} / ${pctTxt(t.audience.pct)} / ${fmtN(t.critic.count)}. <a href="#/how">How it works</a></p></div></div>`;
}
const AVC = ['#14804A', '#B53A24', '#4B3FBF', '#9A6400', '#0E6E82', '#7A3A8C'];
function reviewsHtml(t) {
  if (!t.reviews.length) return `<div class="aud-empty"><span class="ae-ico" aria-hidden="true">${aIco(90)}</span><p><b>No audience reviews yet.</b> Be the first to review ${esc(t.title)}.</p><a class="btn primary sm" href="#rate" data-jump="rate">${ui('pen')}Be the first to review</a></div>`;
  const mine = S.me && S.me.username;
  return `<ul class="aud-list">${t.reviews.map((r) => {
    const col = AVC[[...r.user].reduce((s, c) => s + c.charCodeAt(0), 0) % AVC.length];
    return `<li class="ar${mine && r.user === mine ? ' mine' : ''}"><span class="av" style="background:${col}" aria-hidden="true">${esc(r.user.slice(0, 1).toUpperCase())}</span>
    <div class="ar-b"><div class="ar-top"><b>@${esc(r.user)}</b>${mine && r.user === mine ? '<span class="you">You</span>' : ''}<time datetime="${esc(r.created)}">${esc(fmtAgo(r.created))}</time>${stamp(r.verdict)}</div>
    <p>${esc(r.text)}</p></div></li>`;
  }).join('')}</ul>`;
}
const CF = { all: 'All', sahi: 'Sahi', nahi: 'Nahi' };
function criticHtml(t) {
  const list = t.criticReviews || [];
  const head = `<div class="shead"><div class="sh-l"><h2 id="crit-h">Critic reviews</h2><p class="sh-sub">${list.length ? `${list.length} published reviews, each marked Sahi or Nahi from its overall verdict or star rating. The critics’ score is counted from exactly these.` : ''}</p></div></div>`;
  if (!list.length) return `${head}<p class="muted-box">No published critic reviews linked yet.</p>`;
  const ns = list.filter((r) => r.verdict === 'sahi').length;
  const n = { all: list.length, sahi: ns, nahi: list.length - ns };
  const f = CF[S.cfilter] ? S.cfilter : 'all';
  const shown = f === 'all' ? list : list.filter((r) => r.verdict === f);
  return `${head}
    <div class="seg cf" role="group" aria-label="Show critic reviews">${Object.keys(CF).map((k) => `<button type="button" data-cfilter="${k}" aria-pressed="${k === f}">${k !== 'all' ? vIco(k) : ''}${CF[k]} <small>${n[k]}</small></button>`).join('')}</div>
    ${shown.length ? `<ul class="qcards">${shown.map((r) => `<li class="qc ${r.verdict === 'sahi' ? 's' : 'n'}">
      <div class="qc-top">${vIco(r.verdict, 'qc-ico')}<div class="qc-src"><b>${esc(r.outlet)}</b><span>${r.critic ? esc(r.critic) : 'Staff review'}</span></div><span class="qc-v">${r.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</span></div>
      <blockquote>${esc(r.gist)}</blockquote>
      <div class="qc-foot">${r.rating ? `<span class="qc-r">Rating <b>${esc(r.rating)}</b></span>` : '<span class="qc-r">No star rating</span>'}${/^https?:\/\//.test(r.url || '') ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Read the full review in ${esc(r.outlet)} (opens in a new tab)">Full review ${ui('out')}</a>` : ''}</div>
    </li>`).join('')}</ul>` : `<p class="muted-box">No ${CF[f]} reviews for this title.</p>`}`;
}
function yourRatingHtml(t) {
  if (!t.myRating) return '';
  const v = t.myRating.verdict;
  return `<div class="yours"><span class="yl">Your rating</span>${stamp(v)}${t.myRating.text ? `<q>${esc(t.myRating.text)}</q>` : ''}</div>`;
}
const SKEL_TITLE = `<div class="skel-band"><div class="wrap skel-tp"><span class="sk sk-poster"></span><span class="sk-lines"><span class="sk sk-l1"></span><span class="sk sk-l2"></span><span class="sk sk-l3"></span></span></div></div><div class="wrap"><span class="sk sk-panel"></span></div><p class="sr">Loading title…</p>`;
function tpAside(t) {
  const list = t.criticReviews || [];
  const want = ok(t.critic.pct) ? 'sahi' : 'nahi';
  const q = list.find((r) => r.verdict === want && r.gist) || list[0];
  const quick = [[t.type === 'show' ? 'Premiered' : 'Released', fmtD(t.release)], [t.type === 'show' ? 'Seasons' : 'Runtime', esc(t.runtime)], ['Language', esc(t.language)]];
  return `<aside class="tp-aside" aria-label="At a glance">
    ${q ? `<figure class="tp-quote"><div class="tq-top">${vIco(q.verdict, 'tq-ico')}<span>Critics’ pick</span></div><blockquote>“${esc(q.gist)}”</blockquote><figcaption><b>${esc(q.outlet)}</b>${q.critic ? ` · ${esc(q.critic)}` : ''}${q.rating ? ` · ${esc(q.rating)}` : ''}</figcaption></figure>` : ''}
    <dl class="tp-quick">${quick.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  </aside>`;
}
async function renderTitle(id) {
  if (S.titleId !== id) { S.detail = null; S.cfilter = 'all'; }
  S.titleId = id; S.lastTitleId = id;
  if (!S.detail) $('#view').innerHTML = SKEL_TITLE;
  const t = await api(`/api/titles/${encodeURIComponent(id)}`);
  if (S.view !== 'title' || S.titleId !== id) return;
  S.detail = t;
  document.title = `${t.title} (${t.year}) · SahiNahi`;
  const facts = [['Director', esc(t.director)], ['Cast', t.cast.map(esc).join(', ')], ['Language', esc(t.language)],
    [t.type === 'show' ? 'Premiered' : 'Release date', `<time datetime="${esc(t.release)}">${fmtD(t.release)}</time>`],
    [t.type === 'show' ? 'Seasons' : 'Runtime', esc(t.runtime)], ['Genres', t.genres.map(esc).join(', ')], ['Type', t.type === 'show' ? 'Series' : 'Film']];
  if (t.type === 'show' && t.platform) facts.push(['Streaming on', esc(t.platform)]);
  const draft = S.draft[id] || (t.myRating ? { verdict: t.myRating.verdict, text: t.myRating.text || '' } : { verdict: null, text: '' });
  S.draft[id] = draft;
  const back = S.prevListKey;
  const backLbl = back && back.startsWith('#/browse') ? 'Results' : back === '#/account' ? 'Account' : 'Home';
  $('#view').innerHTML = `<article class="tp" aria-labelledby="d-title">
    <div class="tp-band">
      ${backdrop(t)}
      <div class="wrap tp-head">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="${esc(back || '#/')}"${back ? ' data-back="1"' : ''}>${ui('left')}${backLbl}</a><span aria-hidden="true">/</span><a href="#/browse?lang=${encodeURIComponent(t.language)}">${esc(t.language)}</a><span aria-hidden="true">/</span><span aria-current="page">${esc(t.title)}</span></nav>
        <div class="tp-grid">
          <div class="tp-poster">${pimg(t, { alt: `Poster for ${t.title}`, eager: true })}</div>
          <div class="tp-info">
            <p class="eyebrow">${esc(t.language)} ${t.type === 'show' ? 'series' : 'film'}${t.type === 'show' && t.platform ? ` · on ${esc(t.platform)}` : ''}</p>
            <h1 class="tp-title" id="d-title" tabindex="-1">${tt(t.title)}</h1>
            <p class="tp-meta"><span>${t.year}</span><span>${esc(t.runtime)}</span></p>
            <p class="tp-genres">${t.genres.map((g) => `<a href="#/browse?genre=${encodeURIComponent(g)}">${esc(g)}</a>`).join('')}</p>
            <p class="tp-syn">${esc(t.synopsis)}</p>
            <p class="tp-dir">Directed by <b>${esc(t.director)}</b> · Starring ${t.cast.slice(0, 3).map(esc).join(', ')}</p>
          </div>
          ${tpAside(t)}
        </div>
        <div class="tp-mob"><p class="tp-genres">${t.genres.map((g) => `<a href="#/browse?genre=${encodeURIComponent(g)}">${esc(g)}</a>`).join('')}</p><p>${esc(t.synopsis)}</p><p class="tp-mob-d">Directed by <b>${esc(t.director)}</b> · Starring ${t.cast.slice(0, 3).map(esc).join(', ')}</p></div>
      </div>
    </div>
    <div class="wrap tp-score">
      <section class="panel scorepanel" aria-labelledby="sc-h">
        <h2 class="sr" id="sc-h">Scores</h2>
        <div id="scores">${scorecard(t, { big: true, counts: true, id: 'm', exact: true })}</div>
        <div id="cert">${certPanel(t)}</div>
        <div class="sp-acts"><a class="btn primary" href="#rate" data-jump="rate">${ui('pen')}${t.myRating ? 'Change your rating' : 'Rate it'}</a><a class="btn ghost" href="#crit" data-jump="crit"><span><span class="rd">Read </span>${fmtN((t.criticReviews || []).length)} critic reviews</span></a></div>
      </section>
    </div>
    <div class="wrap tp-body">
      <div class="tp-side">
        <form class="panel rate" id="rate" novalidate aria-labelledby="rate-h">
          <h2 id="rate-h">Rate ${esc(t.title)}</h2>
          <div id="yours">${yourRatingHtml(t)}</div>
          <p class="hint" id="rate-hint">${S.me ? (t.myRating ? 'Changed your mind? Pick again and update.' : 'Your verdict counts toward the audience score.') : 'Pick a verdict. You will need to sign in to post it.'}</p>
          <div class="toggle" role="radiogroup" aria-label="Your verdict" aria-describedby="rate-hint">
            <button type="button" class="vote s" role="radio" data-v="sahi" aria-checked="${draft.verdict === 'sahi'}">${svgUse('sahi')}<span><b>Sahi</b><small>Worth it</small></span></button>
            <button type="button" class="vote n" role="radio" data-v="nahi" aria-checked="${draft.verdict === 'nahi'}">${svgUse('nahi')}<span><b>Nahi</b><small>Skip it</small></span></button>
          </div>
          <label class="f" for="rtxt">Short review <span>(optional)</span></label>
          <textarea id="rtxt" maxlength="${MAXLEN}" rows="3" aria-describedby="cnt" placeholder="One or two lines: what worked, what didn’t?">${esc(draft.text)}</textarea>
          <div class="row"><span class="cnt" id="cnt">${draft.text.length}/${MAXLEN}</span><button class="btn primary" type="submit" id="go">${S.me ? (t.myRating ? 'Update rating' : 'Post rating') : 'Sign in to rate'}</button></div>
          <div class="status" id="st" role="status" aria-live="polite"></div>
        </form>
        <section class="panel facts" aria-labelledby="facts-h">
          <h2 id="facts-h">Details</h2>
          <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        </section>
        ${tpTrend(t)}
      </div>
      <div class="tp-main">
        <section class="crit" id="crit" aria-labelledby="crit-h">${criticHtml(t)}</section>
        <section class="aud" aria-labelledby="rvh">
          <div class="shead has-sub"><div class="sh-l"><h2 id="rvh">Audience reviews</h2></div><p class="sh-sub">Written by SahiNahi members. Ratings without text count in the score but are not listed.</p></div>
          <div id="rvl">${reviewsHtml(t)}</div>
        </section>
      </div>
    </div>
    ${moreLike(t)}
    <div class="ratebar" id="ratebar" hidden><span class="rb-s">${cIco(t.critic.pct)}<b>${pctTxt(t.critic.pct)}</b>${aIco(t.audience.pct)}<b>${pctTxt(t.audience.pct)}</b></span><a class="btn primary sm" href="#rate" data-jump="rate">${ui('pen')}${t.myRating ? 'Change rating' : 'Rate it'}</a></div>
  </article>`;
  wireRate(t);
  wireRatebar();
}
function tpTrend(t) {
  const list = trendingList().filter((x) => x.id !== t.id).slice(0, 5);
  if (!list.length) return '';
  return `<section class="panel tp-trend" aria-labelledby="tt-h"><h2 id="tt-h">Trending this week</h2><ol>${list.map((x, i) => `<li><a href="#/title/${esc(x.id)}" aria-label="${esc(`Number ${i + 1}. ${cardLabel(x)}`)}"><span class="rk" aria-hidden="true">${i + 1}</span><span class="t10-img">${pimg(x)}</span><span aria-hidden="true"><b>${esc(x.title)}</b><small>${metaLine(x)}</small>${minis(x)}</span></a></li>`).join('')}</ol></section>`;
}
function moreLike(t) {
  const genres = new Set(t.genres);
  const list = S.all.filter((x) => x.id !== t.id)
    .map((x) => ({ x, s: (x.language === t.language ? 2 : 0) + x.genres.filter((g) => genres.has(g)).length }))
    .filter((o) => o.s > 0).sort((a, b) => b.s - a.s || (b.x.trending || 0) - (a.x.trending || 0) || (b.x.audience.pct ?? 0) - (a.x.audience.pct ?? 0))
    .slice(0, 12).map((o) => o.x);
  if (!list.length) return '';
  return `<section class="wrap sec more-like" aria-labelledby="h-like">
    ${shead('h-like', 'More like this', { all: `#/browse?lang=${encodeURIComponent(t.language)}`, allLbl: `More in ${esc(t.language)}`, rail: 'rail-like', what: `${esc(t.language)} titles`, sub: `Same language or genre as ${esc(t.title)}` })}
    ${rail('rail-like', list)}
  </section>`;
}
let rbObs = null;
function wireRatebar() {
  if (rbObs) rbObs.forEach((o) => o());
  rbObs = [];
  const bar = $('#ratebar'), sp = $('.scorepanel'), rate = $('#rate');
  if (!bar || !sp || !rate) return;
  // shown only once the whole score card has scrolled up under the header, and never while the rate form is on screen
  const upd = () => {
    if (!document.body.contains(bar)) return;
    const hdr = $('.hdr'), hb = hdr ? hdr.getBoundingClientRect().bottom : 0;
    const tab = $('.tabbar'), tt = tab && tab.offsetHeight ? tab.getBoundingClientRect().top : innerHeight;
    const r = rate.getBoundingClientRect();
    const formVisible = r.bottom > hb && r.top < tt;
    bar.hidden = !(sp.getBoundingClientRect().bottom < hb) || formVisible || innerWidth >= 1100;
  };
  let raf = 0;
  const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; upd(); }); };
  addEventListener('scroll', on, { passive: true }); addEventListener('resize', on);
  rbObs.push(() => { removeEventListener('scroll', on); removeEventListener('resize', on); });
  upd();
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
    const ex = (a) => (a.exact != null ? Number(a.exact) : a.pct);
    const before = ex(S.detail.audience), wasCert = S.detail.certified;
    try {
      const d = await api(`/api/titles/${encodeURIComponent(id)}/rate`, { method: 'POST', body: { verdict: draft.verdict, text: draft.text.slice(0, MAXLEN) } });
      S.detail = d;
      draft.text = d.myRating?.text || ''; ta.value = draft.text; upd();
      const after = ex(d.audience);
      $('#scores').innerHTML = scorecard(d, { big: true, counts: true, id: 'm', exact: true, delta: { from: before, to: after } });
      $('#cert').innerHTML = certPanel(d);
      $('#rvl').innerHTML = reviewsHtml(d);
      $('#yours').innerHTML = yourRatingHtml(d);
      $('#rate-hint').textContent = 'Changed your mind? Pick again and update.';
      const j = $('[data-jump="rate"]'); if (j) j.innerHTML = `${ui('pen')}Change your rating`;
      updateCache(d);
      const certMsg = d.certified !== wasCert ? (d.certified ? ' Now Certified Sahi!' : ' No longer Certified Sahi.') : '';
      st.className = 'status ok';
      st.innerHTML = `Saved. You said <b>${draft.verdict === 'sahi' ? 'Sahi' : 'Nahi'}</b>. Audience Sahi ${after === before ? `holds at <b>${after.toFixed(1)}%</b>` : `moved <b>${before.toFixed(1)}% → ${after.toFixed(1)}%</b>`} from ${fmtN(d.audience.count)} ratings.${certMsg}`;
      const m = $('#m-a'); if (m) m.classList.add('bump');
    } catch (err) {
      if (err.status === 401) { S.me = null; renderAcct(); openAuth({ mode: 'login', why: 'Your session ended. Sign in again to post your rating.', returnTo: id }); }
      st.className = 'status err'; st.textContent = err.message;
    } finally {
      go.disabled = false; go.textContent = S.me ? (S.detail.myRating ? 'Update rating' : 'Post rating') : 'Sign in to rate';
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
  $('#view').innerHTML = `<article class="wrap how" aria-labelledby="how-h">
    <p class="eyebrow dark">The method</p>
    <h1 id="how-h" tabindex="-1">How scores work</h1>
    <p class="how-lead">Sahi (<span lang="hi">सही</span>) means right, fresh, worth your time. Nahi (<span lang="hi">नहीं</span>) means no, rotten, skip it. Every review is one of the two, and a score is simply the share that said Sahi.</p>
    <div class="how-demo panel" aria-hidden="true">
      <div class="sc-cell is-s">${svgUse('sahi', 48, 'sc-ico')}<div class="sc-txt"><span class="sc-num">86<span>%</span></span><span class="sc-lbl"><span class="sc-l">Critics</span>${vpill(86)}</span><span class="sc-n">6 of 7 critics said Sahi</span></div></div>
      <div class="sc-cell is-n">${svgUse('anahi', 48, 'sc-ico')}<div class="sc-txt"><span class="sc-num">43<span>%</span></span><span class="sc-lbl"><span class="sc-l">Audience</span>${vpill(43)}</span><span class="sc-n">3 of 7 members said Sahi</span></div></div>
    </div>
    <div class="how-grid">
      <section class="panel hcard">${svgUse('sahi', 48, 'hico')}<h2>Sahi %</h2><p>A score is the share of verdicts that said <b>Sahi</b>. <b>Critics’ Sahi</b> and <b>Audience Sahi</b> are counted separately and never blended. At 60% or more a title shows the green Sahi mark.</p></section>
      <section class="panel hcard">${svgUse('nahi', 48, 'hico')}<h2>Nahi</h2><p>Nahi is the rest: 100% minus the Sahi share. Under 60% Sahi, a title shows the brick-red Nahi mark with a cross. Critics use the disc mark; audiences use the ticket.</p></section>
      <section class="panel hcard">${certIco('hico')}<h2>Certified Sahi</h2><p>Awarded only when <b>all three</b> hold: critics’ Sahi at <b>${b.minCritic}% or higher</b>, audience Sahi at <b>${b.minAudience}% or higher</b>, and at least <b>${b.minCriticReviews} critic reviews</b>. It updates live as members rate.</p></section>
      <section class="panel hcard">${svgUse('asahi', 48, 'hico')}<h2>Your rating</h2><p>Sign in, pick Sahi or Nahi and, if you like, add a review of up to ${MAXLEN} characters. One rating per title per member; change it any time and the audience score updates straight away.</p></section>
    </div>
    <p class="note-box"><b>Prototype note.</b> Title facts (cast, director, dates, runtimes, platforms) come from public sources. Critics’ Sahi is calculated from the linked published reviews shown on each title page, each marked Sahi or Nahi from its overall verdict or star rating. Audience scores start from demo counts for this prototype, and every rating posted here is real.</p>
    <p><a class="btn primary" href="#/">Back to home</a></p>
  </article>`;
}

/* ---------------- account ---------------- */
async function renderAccount() {
  document.title = 'Your account · SahiNahi';
  if (!S.me) {
    $('#view').innerHTML = `<section class="wrap acct-page" aria-labelledby="acct-h">
      <p class="eyebrow dark">Account</p><h1 id="acct-h" tabindex="-1">Your account</h1>
      <div class="panel acard"><span class="avatar xl" aria-hidden="true">${ui('me')}</span>
        <div><p class="acard-h">You are not signed in.</p><p>Sign in or create a free account to rate titles Sahi or Nahi and write a short review. Your verdict counts toward the audience score straight away.</p>
        <div class="btns"><button type="button" class="btn primary" data-action="signin">Log in</button><button type="button" class="btn ghost" data-action="signup">Sign up</button></div></div></div>
      <p class="muted">Browsing, search and scores work without an account. <a href="#/how">How scores work</a></p>
    </section>`;
    return;
  }
  $('#view').innerHTML = `<section class="wrap acct-page" aria-labelledby="acct-h">
    <p class="eyebrow dark">Account</p><h1 id="acct-h" tabindex="-1">Hi, @${esc(S.me.username)}</h1>
    <div class="panel acard"><span class="avatar xl" aria-hidden="true">${esc(S.me.username.slice(0, 1).toUpperCase())}</span>
      <div><p class="acard-h">Signed in as <b>@${esc(S.me.username)}</b></p><p>Your ratings count toward each title’s audience Sahi %.</p>
      <div class="btns"><button type="button" class="btn ghost" data-action="logout">Log out</button></div></div></div>
    <h2 class="sub-h" id="my-h">Your ratings</h2>
    <div id="my-list" aria-labelledby="my-h"><p class="loading">Loading your ratings…</p></div>
  </section>`;
  const user = S.me.username;
  const ds = await Promise.all(S.all.map((t) => api(`/api/titles/${encodeURIComponent(t.id)}`).catch(() => null)));
  if (S.view !== 'account' || !S.me || S.me.username !== user) return;
  const mine = ds.filter((d) => d && d.myRating);
  ds.forEach((d) => { if (d) updateCache(d); });
  $('#my-list').innerHTML = mine.length
    ? `<ul class="mylist">${mine.map((d) => `<li><a class="panel" href="#/title/${esc(d.id)}"><span class="my-img">${pimg(d)}</span><span class="my-t"><b>${esc(d.title)}</b>${stamp(d.myRating.verdict)}${d.myRating.text ? `<q>${esc(d.myRating.text)}</q>` : ''}<small>Audience now ${pctTxt(d.audience.pct)} Sahi · change it</small></span></a></li>`).join('')}</ul>`
    : '<div class="empty"><h2>No ratings yet.</h2><p>Open any title from <a href="#/">Home</a> or <a href="#/browse">Browse</a> and pick Sahi or Nahi.</p></div>';
}
function renderError(e) {
  const nf = e instanceof ApiError && e.status === 404;
  document.title = (nf ? 'Not found' : 'Error') + ' · SahiNahi';
  $('#view').innerHTML = `<section class="wrap"><div class="empty">${svgUse('nahi', 48, 'empty-ico')}<h1 tabindex="-1">${nf ? 'We could not find that title' : 'Something went wrong'}</h1><p>${esc(e.message)}</p><a class="btn primary" href="#/">Back to home</a></div></section>`;
}

/* ---------------- accounts ---------------- */
function renderAcct() {
  const u = S.me && S.me.username;
  $('#acct').innerHTML = u
    ? `<a class="me-link" href="#/account" id="acct-link" aria-label="Your account, signed in as @${esc(u)}"><span class="avatar" aria-hidden="true">${esc(u.slice(0, 1).toUpperCase())}</span><span class="me-name" aria-hidden="true">@${esc(u)}</span></a><button type="button" class="btn ghost sm logout" id="logout-btn">Log out</button>`
    : `<button type="button" class="btn ghost sm signin" id="signin-btn">Sign in</button><button type="button" class="ibtn me-ico" id="signin-ico" aria-label="Sign in">${ui('me')}</button>`;
  $('#dr-acct').innerHTML = u
    ? `<span class="avatar" aria-hidden="true">${esc(u.slice(0, 1).toUpperCase())}</span><span class="dr-who"><b>@${esc(u)}</b><a href="#/account">Your ratings</a></span><button type="button" class="btn ghost sm" data-action="logout">Log out</button>`
    : `<button type="button" class="btn primary" data-action="signin">Sign in</button><button type="button" class="btn ghost" data-action="signup">Create account</button>`;
}
const visible = (el) => !!(el && el.getClientRects().length);
async function logout() {
  try { await api('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
  closeDrawer();
  S.me = null; renderAcct(); live('Logged out.');
  const b = visible($('#signin-btn')) ? $('#signin-btn') : $('#signin-ico'); if (b) b.focus();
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
  closeDrawer();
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
    if (e.target.closest('#signin-btn, #signin-ico')) openAuth({ mode: 'login' });
    if (e.target.closest('#logout-btn')) logout();
  });
  dlg.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mode]');
    if (m) { setAuthMode(m.dataset.mode); $('#au-user').focus(); return; }
    if (e.target === dlg || e.target.closest('#auth-close')) closeAuth();
  });
  dlg.addEventListener('close', () => {
    const o = authCtx.opener;
    if (!authCtx.done && o && document.contains(o) && visible(o)) o.focus();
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
  if (rid && !(S.view === 'title' && S.titleId === rid)) history.pushState(null, '', `#/title/${rid}`);
  if (S.view === 'title' || rid) {
    await route(true);
    if (rid) {
      const st = $('#st'), go = $('#go'), d = S.draft[rid];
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
    const a = $('#acct-link'); if (a && visible(a)) a.focus();
  }
}

/* ---------------- global clicks ---------------- */
function wireGlobal() {
  document.addEventListener('click', (e) => {
    const back = e.target.closest('a[data-back]');
    if (back && S.cameFromList) { e.preventDefault(); history.back(); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      e.preventDefault();
      const el = document.getElementById(jump.dataset.jump);
      if (el) {
        el.scrollIntoView({ block: 'start', behavior: RM() ? 'auto' : 'smooth' });
        const f = jump.dataset.jump === 'rate' ? ($('.toggle [aria-checked="true"]') || $('.toggle button')) : $('#crit-h');
        if (f) { if (f.id === 'crit-h') f.tabIndex = -1; f.focus({ preventScroll: true }); }
      }
      return;
    }
    const hl = e.target.closest('[data-hlang]');
    if (hl) { switchLang(hl.dataset.hlang); return; }
    const cf = e.target.closest('[data-cfilter]');
    if (cf && S.detail) { S.cfilter = cf.dataset.cfilter; $('#crit').innerHTML = criticHtml(S.detail); const nb = $(`#crit [data-cfilter="${S.cfilter}"]`); if (nb) nb.focus(); live(`Showing ${S.cfilter === 'all' ? 'all' : CF[S.cfilter]} critic reviews`); return; }
    const sc = e.target.closest('[data-scroll]');
    if (sc) { const r = document.getElementById(sc.dataset.scroll); if (r) r.scrollBy({ left: sc.dataset.dir * r.clientWidth * 0.85, behavior: RM() ? 'auto' : 'smooth' }); return; }
    const t = e.target.closest('[data-action]');
    if (!t) return;
    const a = t.dataset.action;
    if (a === 'clear') clearFilters();
    else if (a === 'signin') openAuth({ mode: 'login' });
    else if (a === 'signup') openAuth({ mode: 'signup' });
    else if (a === 'logout') logout();
  });
  window.addEventListener('popstate', () => route());
  window.addEventListener('hashchange', () => route());
  const hdr = $('#hdr');
  const onScroll = () => hdr.classList.toggle('scrolled', window.scrollY > 4);
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
}

/* ---------------- boot ---------------- */
// landscape artwork in a portrait frame: show it whole on a blurred copy of itself
function fitImg(img) {
  if (!img.naturalWidth || img.naturalWidth < img.naturalHeight * 0.9) return;
  const f = img.parentElement; if (!f || f.classList.contains('land') || f.classList.contains('bd')) return;
  f.classList.add('land'); if (img.naturalWidth > img.naturalHeight * 1.4) f.classList.add('wide'); f.style.setProperty('--land', `url("${img.currentSrc || img.src}")`);
}
document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') fitImg(e.target); }, true);
async function boot() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  renderAcct();
  wireGlobal(); wireSearch(); wireDrawer(); wireAuth(); wireFilters();
  try {
    const [meta, me, list] = await Promise.all([api('/api/meta'), api('/api/me'), api('/api/titles?sort=trending')]);
    S.meta = meta; S.me = me.user; S.all = list.titles;
  } catch (e) { renderError(e); $('#view').setAttribute('aria-busy', 'false'); return; }
  const b = S.meta.badge;
  $('#foot-badge').innerHTML = `<b>Certified Sahi</b>: critics ${b.minCritic}%+, audience ${b.minAudience}%+, at least ${b.minCriticReviews} critic reviews`;
  $('#dr-langs').innerHTML = langCounts().map(([l, n]) => `<a href="#/browse?lang=${encodeURIComponent(l)}">${esc(l)}<small>${n}</small></a>`).join('');
  renderAcct();
  await route(true);
}
boot();
