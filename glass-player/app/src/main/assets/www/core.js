'use strict';
const $ = s => document.querySelector(s);
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- building blocks ----------
/** Creates an element. Text is always set as text, so names from Spotify can never become markup. */
function el(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name || 'div');
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'style') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}
function icon(name, fill) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'ic' + (fill ? ' fill' : ''));
  s.innerHTML = ICONS[name];
  return s;
}
const button = (label, name, click, cls = '', fill) =>
  el('button' + (cls && '.' + cls), { 'aria-label': label, onclick: e => { e.stopPropagation(); click(e); } }, icon(name, fill));
/** Spotify lists images widest first. Takes the smallest one that is still sharp. */
function art(images, size, cls = '') {
  const want = size * (window.devicePixelRatio || 1), list = images || [];
  const pick = [...list].reverse().find(i => (i.width || 640) >= want) || list[0];
  return pick ? el('img.art' + cls, { src: pick.url, alt: '', loading: 'lazy' }) : el('span.art.blank' + cls, null, icon('disc-3'));
}
const time = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const names = t => (t.artists || []).map(a => a.name).join(', ');
const covers = t => (t.album && t.album.images) || t.images || [];

let toastTimer;
function toast(text, label, click) {
  const t = $('#toast');
  t.replaceChildren(el('span', null, text), label ? el('button', { onclick: () => { t.className = ''; click(); } }, label) : '');
  t.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, label ? 8000 : 3500);
}
function fail(e) {
  if (!auth.signedIn() && here().page !== 'login') go('login');
  toast(e instanceof ApiError ? e.message : 'No connection. Check your internet and try again.');
}

// ---------- theme ----------
// The look lives in glass-player/theme in the repository, so it can change without a new app version.
const THEME_URLS = ['claude/spotify-android-visual-app-i780cw', 'main']
  .map(b => 'https://raw.githubusercontent.com/carsonbaker011-lab/DM-Generator/' + b + '/glass-player/theme/');
const SECTIONS = {}, PAGES = {}; // filled in by home.js and browse.js
const DEFAULT_LAYOUT = { home: ['artist', 'popular', 'recent', 'playlists'] };
let layout = DEFAULT_LAYOUT, themeChecked = 0;

function applyTheme(t) {
  $('#theme').textContent = t.css;
  const home = (t.layout && Array.isArray(t.layout.home) ? t.layout.home : []).filter(s => s in SECTIONS);
  const plain = !!(t.layout && t.layout.glow === 'off');
  if (glow.on === plain) { glow.on = !plain; if (state) glow.follow(covers(state.item)); }
  layout = home.length ? { home } : DEFAULT_LAYOUT;
}
async function loadTheme() {
  if (Date.now() - themeChecked < 60000) return;
  themeChecked = Date.now();
  for (const base of THEME_URLS) {
    try {
      const bust = '?t=' + themeChecked;
      const [j, c] = await Promise.all([fetch(base + 'theme.json' + bust), fetch(base + 'theme.css' + bust)]);
      if (!j.ok || !c.ok) continue;
      const next = { layout: await j.json(), css: await c.text() }, before = JSON.stringify(layout);
      store.set('theme2', next);
      applyTheme(next);
      if (JSON.stringify(layout) !== before && here().page === 'home') render();
      return;
    } catch (e) { /* offline or a bad file: keep the last good theme */ }
  }
}

// ---------- pages ----------
const ROOTS = ['home', 'search', 'library', 'create', 'login'];
let stack = [{ page: 'home' }], renderId = 0;
const here = () => stack[stack.length - 1];
function go(page, arg) {
  if (ROOTS.includes(page)) stack = page === 'home' || page === 'login' ? [{ page }] : [{ page: 'home' }, { page }];
  else stack.push({ page, arg });
  $('#now').classList.remove('open');
  closeSheet();
  render();
}
window.goBack = () => {
  if ($('#sheet').classList.contains('open')) { closeSheet(); return true; }
  if ($('#now').classList.contains('open')) { $('#now').classList.remove('open'); return true; }
  if (stack.length > 1) { stack.pop(); render(); return true; }
  return false;
};
/** The logo row and breadcrumb above every page. A page can set nodes.crumb = { label, click } for the second part. */
const TITLES = { search: 'Search', library: 'Your library', create: 'Create', liked: 'Liked songs' };
const brand = () => el('.brand', null, logo());
/** The Lilt name drawn as sound bars. The app icon is its first three letters. */
function logo() {
  const s = icon('logo');
  s.setAttribute('viewBox', '0 0 31 24');
  s.setAttribute('class', 'wordmark');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', 'Lilt');
  return s;
}
function topRow() {
  const me = el('button.round.me', { 'aria-label': 'Settings', onclick: () => settings() }, icon('user'));
  if (auth.signedIn()) read('/me', null, 60).then(d => {
    const letter = [...((d && d.display_name) || '').trim()][0];
    if (letter) me.replaceChildren(letter.toUpperCase());
  }).catch(() => {});
  return el('.top-row', null, brand(), button('Search', 'search', () => go('search'), 'round'), me);
}
function crumbs(crumb) {
  const { page, arg } = here(), c = crumb || { label: TITLES[page] || (arg && arg.name) };
  return el('.crumbs', null, el('button.home', { onclick: () => go('home') }, icon('house'), el('span', null, 'Home')),
    c.label && icon('chevron-right'), c.label && el(c.click ? 'button.at' : 'span.at', { onclick: c.click }, c.label));
}
const frame = (page, nodes, crumb) => page === 'login' ? nodes : [topRow(), crumbs(crumb), ...nodes];

async function render() {
  const id = ++renderId, { page, arg } = here(), view = $('#view');
  document.body.classList.toggle('out', page === 'login');
  drawNav();
  const slow = setTimeout(() => { if (id === renderId) view.replaceChildren(...frame(page, [el('.loading')])); }, 150);
  try {
    const nodes = await PAGES[page](arg);
    if (id !== renderId) return;
    view.replaceChildren(...frame(page, nodes.filter(Boolean), nodes.crumb));
    view.scrollTop = 0;
    markLiked();
  } catch (e) {
    if (id !== renderId) return;
    if (!auth.signedIn() && page !== 'login') return go('login');
    view.replaceChildren(...frame(page, [el('.empty', null, el('p', null, e instanceof ApiError ? e.message : 'No connection. Check your internet and try again.'),
      el('button.pill', { onclick: render }, 'Try again'))]));
  } finally { clearTimeout(slow); }
}

const MENU = [['home', 'house', 'Home'], ['search', 'search', 'Search'], ['library', 'library', 'Your Library'], ['create', 'create', 'Create']];
function drawNav() {
  const now = here().page, at = p => p === now || (p === 'home' && !['search', 'library', 'create'].includes(stack[1] ? stack[1].page : ''));
  const items = () => MENU.map(([p, i, label]) => el('button' + (at(p) ? '.on' : ''), { onclick: () => go(p) }, icon(at(p) && i === 'house' ? 'house-fill' : i), el('span', null, label)));
  $('#nav').replaceChildren(...items());
  $('#side').replaceChildren(brand(), el('h4', null, 'Menu'), ...items(), el('h4', null, 'Library'),
    el('button', { onclick: () => go('liked') }, icon('heart'), el('span', null, 'Liked songs')), el('div', { id: 'sideLists' }));
  if (auth.signedIn()) read('/me/playlists', { limit: 50 }).then(d => {
    const box = $('#sideLists');
    if (box) box.replaceChildren(...d.items.filter(Boolean).slice(0, 12).map(p => el('button', { onclick: () => go('playlist', p) }, art(p.images, 24), el('span', null, p.name))));
  }).catch(() => {});
}

// ---------- hearts and follows ----------
const liked = {
  known: new Map(),
  async check(uris) {
    const need = [...new Set(uris)].filter(u => !this.known.has(u) && !u.startsWith('spotify:local'));
    for (let i = 0; i < need.length; i += 40) {
      const part = need.slice(i, i + 40), d = await api('GET', '/me/library/contains', { uris: part.join(',') });
      part.forEach((u, k) => this.known.set(u, d[k]));
    }
  },
  async toggle(uri) {
    const on = !this.known.get(uri);
    this.known.set(uri, on);
    try { await api(on ? 'PUT' : 'DELETE', '/me/library', { uris: uri }); cache.delete('/me/tracks' + JSON.stringify({ limit: 50, offset: 0 })); }
    catch (e) { this.known.set(uri, !on); fail(e); }
  },
};
const heart = uri => el('button.heart', { 'aria-label': 'Like', 'data-heart': uri, onclick: async e => {
  e.stopPropagation(); const p = liked.toggle(uri); paintHearts(); await p; paintHearts(); } }, icon('heart'));
function paintHearts() {
  document.querySelectorAll('[data-heart]').forEach(b => { const on = !!liked.known.get(b.dataset.heart); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function markLiked() {
  paintHearts(); paintPlaying();
  liked.check([...document.querySelectorAll('[data-heart]')].map(b => b.dataset.heart)).then(paintHearts).catch(() => {});
}
function paintFollow(b, a) { const on = !!liked.known.get(a.uri); b.classList.toggle('on', on); b.replaceChildren(on ? icon('check') : '', on ? 'Following' : 'Follow'); }
async function toggleFollow(a, b) { const p = liked.toggle(a.uri); paintFollow(b, a); await p; paintFollow(b, a); }
