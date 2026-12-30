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
const DEFAULT_LAYOUT = { home: ['artist', 'popular', 'recent', 'playlists'] };
let layout = DEFAULT_LAYOUT, themeChecked = 0;

function applyTheme(t) {
  $('#theme').textContent = t.css;
  const home = (t.layout && Array.isArray(t.layout.home) ? t.layout.home : []).filter(s => s in SECTIONS);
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
      store.set('theme', next);
      applyTheme(next);
      if (JSON.stringify(layout) !== before && here().page === 'home') render();
      return;
    } catch (e) { /* offline or a bad file: keep the last good theme */ }
  }
}

// ---------- pages ----------
let stack = [{ page: 'home' }], renderId = 0;
const here = () => stack[stack.length - 1];
function go(page, arg) {
  if (['home', 'search', 'library', 'login'].includes(page)) stack = page === 'home' || page === 'login' ? [{ page }] : [{ page: 'home' }, { page }];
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
async function render() {
  const id = ++renderId, { page, arg } = here(), view = $('#view');
  document.body.classList.toggle('out', page === 'login');
  drawNav();
  const slow = setTimeout(() => { if (id === renderId) view.replaceChildren(el('.loading')); }, 150);
  try {
    const nodes = await PAGES[page](arg);
    if (id !== renderId) return;
    view.replaceChildren(...nodes.filter(Boolean));
    view.scrollTop = 0;
    markLiked();
  } catch (e) {
    if (id !== renderId) return;
    if (!auth.signedIn() && page !== 'login') return go('login');
    view.replaceChildren(el('.empty', null, el('p', null, e instanceof ApiError ? e.message : 'No connection. Check your internet and try again.'),
      el('button.pill', { onclick: render }, 'Try again')));
  } finally { clearTimeout(slow); }
}

const MENU = [['home', 'house', 'Home'], ['search', 'search', 'Search'], ['library', 'library', 'Library']];
function drawNav() {
  const now = here().page, at = p => p === now || (p === 'home' && !['search', 'library'].includes(stack[1] ? stack[1].page : ''));
  const items = () => MENU.map(([p, i, label]) => el('button' + (at(p) ? '.on' : ''), { onclick: () => go(p) }, icon(i), el('span', null, label)));
  $('#nav').replaceChildren(...items());
  $('#side').replaceChildren(el('.brand', null, el('i'), 'Glass'), el('h4', null, 'Menu'), ...items(), el('h4', null, 'Library'),
    el('button', { onclick: () => go('liked') }, icon('heart'), el('span', null, 'Liked songs')), el('div', { id: 'sideLists' }));
  if (auth.signedIn()) read('/me/playlists', { limit: 50 }).then(d => {
    const box = $('#sideLists');
    if (box) box.replaceChildren(...d.items.filter(Boolean).slice(0, 12).map(p => el('button', { onclick: () => go('playlist', p) }, art(p.images, 24), el('span', null, p.name))));
  }).catch(() => {});
}

const header = (title, ...right) => el('header', null, stack.length > 1 && !['search', 'library'].includes(here().page)
  ? button('Back', 'chevron-left', goBack, 'round') : null, el('h1', null, title), ...right);
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

/** A song list. `context` is an album or playlist to keep playing from; without one the list itself is played. */
function songs(tracks, context) {
  const list = tracks.filter(t => t && t.uri && t.type !== 'episode');
  return el('.list.glass', null, list.map((t, i) => songRow(t, () => play(
    context && !t.is_local ? { context_uri: context, offset: { uri: t.uri } } : { uris: list.slice(0, 100).map(x => x.uri), offset: { position: i } }, t))));
}
function songRow(t, click) {
  return el('.row', { 'data-uri': t.uri, onclick: click },
    art(covers(t), 48), el('.tx', null, el('b', null, t.name), el('span', null, names(t))),
    el('em.album', null, (t.album && t.album.name) || ''), el('em', null, time(t.duration_ms)),
    heart(t.uri), button('More', 'ellipsis', () => trackMenu(t), 'more'));
}
const card = (item, sub, click, round) => el('button.card.glass', { onclick: click }, art(item.images, 130, round ? '.circle' : ''), el('b', null, item.name), el('span', null, sub));
const section = (title, body) => body && [el('h3', null, title), body];
const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

async function popular(artist) {
  const d = await read('/search', { q: 'artist:"' + artist.name.replace(/"/g, '') + '"', type: 'track', limit: 10 }, 60);
  return d.tracks.items.filter(t => t && t.artists.some(a => a.id === artist.id));
}
function banner(artist, label, tracks) {
  const follow = el('button.pill.follow', { onclick: e => { e.stopPropagation(); toggleFollow(artist, follow); } }, 'Follow');
  liked.check([artist.uri]).then(() => paintFollow(follow, artist)).catch(() => {});
  return el('.hero.glass', { onclick: () => here().page === 'artist' || go('artist', artist) },
    artist.images && artist.images.length ? art(artist.images, 320, '.cutout') : null,
    el('.info', null, el('small', null, label), el('h2', null, artist.name),
      el('.btns', null, button('Play ' + artist.name, 'play', () => play({ context_uri: artist.uri }), 'play', true), follow)));
}

let homeArtist;
const SECTIONS = {
  async artist() {
    homeArtist = (await read('/me/top/artists', { time_range: 'short_term', limit: 1 }, 60)).items[0];
    return homeArtist && banner(homeArtist, 'Your top artist this month');
  },
  async popular() {
    const a = (await read('/me/top/artists', { time_range: 'short_term', limit: 1 }, 60)).items[0];
    const t = a ? (await popular(a)).slice(0, 4) : [];
    return t.length ? section('Popular', songs(t)) : null;
  },
  async recent() {
    const seen = new Set(), d = await read('/me/player/recently-played', { limit: 30 }, 2);
    const t = d.items.map(i => i.track).filter(x => x && !seen.has(x.uri) && seen.add(x.uri)).slice(0, 5);
    return t.length ? section('Recently played', songs(t)) : null;
  },
  async playlists() {
    const d = await read('/me/playlists', { limit: 50 });
    const p = d.items.filter(Boolean).slice(0, 10);
    return p.length ? section('Your playlists', el('.cards', null, p.map(playlistCard))) : null;
  },
};
const total = p => (p.items || p.tracks || {}).total;
const playlistCard = p => card(p, total(p) == null ? 'Playlist' : count(total(p), 'song'), () => go('playlist', p));

const PAGES = {
  async login() {
    return [el('.login', null, el('i.logo'), el('h1', null, 'Glass Player'), el('p', null, 'Log in with your Spotify account to see your music. Needs Spotify Premium.'),
      el('button.big', { onclick: () => auth.begin().catch(fail) }, 'Log in with Spotify'))];
  },
  async home() {
    let error;
    const parts = await Promise.all(layout.home.map(s => SECTIONS[s]().catch(e => { error = e; })));
    if (error && !parts.some(Boolean)) throw error;
    return [header(greeting(), button('Settings', 'settings', settings, 'round')), ...parts.flat()];
  },
  async search(arg) {
    const out = el('div'), kinds = [['track', 'Songs'], ['artist', 'Artists'], ['album', 'Albums'], ['playlist', 'Playlists']];
    let kind = last.kind, timer, n = 0;
    const run = async () => {
      const q = input.value.trim(), id = ++n;
      last = { q, kind };
      if (!q) return out.replaceChildren(el('p.hint', null, 'Find songs, artists, albums and playlists.'));
      try {
        const d = (await read('/search', { q, type: kind, limit: 10 }))[kind + 's'].items.filter(Boolean);
        if (id !== n) return;
        out.replaceChildren(!d.length ? el('p.hint', null, 'Nothing found for "' + q + '".') : kind === 'track' ? songs(d) : el('.grid', null, d.map(x =>
          kind === 'artist' ? card(x, 'Artist', () => go('artist', x), true) : kind === 'album' ? card(x, names(x), () => go('album', x)) : playlistCard(x))));
        markLiked();
      } catch (e) { if (id === n) fail(e); }
    };
    const input = el('input', { type: 'search', placeholder: 'Search', value: last.q, 'aria-label': 'Search', oninput: () => { clearTimeout(timer); timer = setTimeout(run, 400); },
      onkeydown: e => { if (e.key === 'Enter') { clearTimeout(timer); run(); input.blur(); } } });
    const chips = el('.chips', null, kinds.map(([k, label]) => el('button' + (k === kind ? '.on' : ''), { onclick: e => {
      kind = k; chips.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget)); run(); } }, label)));
    run();
    return [header('Search'), el('label.field.glass', null, icon('search'), input), chips, out];
  },
  async library() {
    const [p, a] = await Promise.all([read('/me/playlists', { limit: 50 }), read('/me/following', { type: 'artist', limit: 50 }).catch(() => null)]);
    const artists = a ? a.artists.items : [];
    return [header('Your library'),
      el('.list.glass', null, el('.row', { onclick: () => go('liked') }, el('span.art.liked', null, icon('heart', true)), el('.tx', null, el('b', null, 'Liked songs'), el('span', null, 'Every song you hearted'))),
        p.items.filter(Boolean).map(x => el('.row', { onclick: () => go('playlist', x) }, art(x.images, 48), el('.tx', null, el('b', null, x.name),
          el('span', null, total(x) == null ? 'Playlist' : count(total(x), 'song')))))),
      ...(artists.length ? section('Artists you follow', el('.cards', null, artists.map(x => card(x, 'Artist', () => go('artist', x), true)))) : [])];
  },
  liked: () => paged('Liked songs', null, null, o => read('/me/tracks', { limit: 50, offset: o }), i => i.track),
  playlist: p => paged(p.name, p, p.uri, o => read('/playlists/' + p.id + '/items', { limit: 100, offset: o }), i => i.item || i.track),
  album: a => paged(a.name, a, a.uri, o => read('/albums/' + a.id + '/tracks', { limit: 50, offset: o }), t => ({ ...t, album: a })),
  async artist(a) {
    const full = a.images ? a : await read('/artists/' + a.id, null, 60);
    const [top, albums] = await Promise.all([popular(full).catch(() => []), read('/artists/' + full.id + '/albums', { include_groups: 'album,single', limit: 10 }, 60).catch(() => null)]);
    return [header('Artist'), banner(full, 'Artist'), ...(top.length ? section('Popular', songs(top)) : []),
      ...(albums && albums.items.length ? section('Albums and singles', el('.cards', null, albums.items.map(x => card(x, (x.release_date || '').slice(0, 4), () => go('album', x))))) : [])];
  },
};
let last = { q: '', kind: 'track' };

async function paged(title, item, context, load, unwrap) {
  let first;
  try { first = await load(0); } catch (e) {
    if (e.status !== 403 && e.status !== 404) throw e;
    // Spotify hides the songs of some playlists from outside apps, but they still play.
    return [header(title), el('.empty', null, art(item && item.images, 180), el('p', null, 'Spotify does not show this list to other apps, but you can still play it.'),
      el('.btns', null, context && button('Play', 'play', () => play({ context_uri: context }), 'play', true)))];
  }
  const all = first.items.map(unwrap).filter(Boolean), box = el('div', null, songs(all, context));
  const top = el('.lead', null, item && art(item.images, 130), el('div', null, el('span', null, count(first.total, 'song')), el('.btns', null,
    button('Play', 'play', () => play(context ? { context_uri: context } : { uris: all.slice(0, 100).map(t => t.uri) }), 'play', true),
    el('button.pill', { onclick: () => shufflePlay(context ? { context_uri: context } : { uris: all.slice(0, 100).map(t => t.uri) }) }, icon('shuffle'), 'Shuffle'))));
  let offset = first.items.length;
  const more = el('button.pill.wide', { onclick: async () => {
    more.disabled = true;
    try {
      const d = await load(offset);
      offset += d.items.length;
      all.push(...d.items.map(unwrap).filter(Boolean));
      box.replaceChildren(songs(all, context));
      markLiked();
      if (!d.next) more.remove();
    } catch (e) { fail(e); }
    more.disabled = false;
  } }, 'Show more');
  return [header(title), top, all.length ? box : el('p.hint', null, 'No songs here yet.'), first.next && more];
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

// ---------- player ----------
let state = null, stateAt = 0, queue = [], pollTimer, lastTrack;
const progress = () => !state ? 0 : Math.min((state.progress_ms || 0) + (state.is_playing ? Date.now() - stateAt : 0), state.item ? state.item.duration_ms : 0);

async function poll() {
  clearTimeout(pollTimer);
  if (document.hidden || !auth.signedIn()) return;
  let next = 8000;
  try {
    const s = await api('GET', '/me/player');
    state = s && s.item ? s : null;
    stateAt = Date.now();
    if (!state || !state.is_playing) next = 15000;
    else next = Math.min(next, state.item.duration_ms - progress() + 900);
  } catch (e) { next = e.status === 429 ? Math.max(15000, blockedUntil - Date.now() + 1000) : 15000; }
  drawPlayer();
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, next);
}

/** Finds a place to play: the active device, else this phone, waking Spotify if it is asleep. */
async function device(wake) {
  const mine = Native.deviceName();
  for (let i = 0; i < (wake ? 7 : 1); i++) {
    const list = (await api('GET', '/me/player/devices')).devices.filter(d => d.id && !d.is_restricted);
    const d = list.find(x => x.is_active) || list.find(x => x.name === mine) || list.find(x => x.type === 'Smartphone');
    if (d) return d.id;
    if (i === 0 && wake) Native.wakeSpotify();
    if (wake) await wait(700);
  }
  return null;
}
let waiting = null;
async function play(body, track) {
  waiting = null;
  try {
    const id = await device(true);
    if (!id) {
      waiting = () => play(body, track); // retried when the user comes back from Spotify
      return toast('Spotify needs to be open to play music. Open it, then come back here.', 'Open Spotify', openSpotify);
    }
    await api('PUT', '/me/player/play', { device_id: id }, body);
    if (track) { state = { ...(state || {}), item: track, is_playing: true, progress_ms: 0 }; stateAt = Date.now(); drawPlayer(); }
    await wait(500);
    poll();
  } catch (e) { fail(e); }
}
function openSpotify() { if (!Native.openSpotify()) toast('Spotify is not installed on this phone.'); }
async function shufflePlay(body) { try { const id = await device(true); if (id) await api('PUT', '/me/player/shuffle', { state: true, device_id: id }); } catch (e) { /* play still works */ } play(body); }

async function control(method, path, query, change) {
  const before = state && { ...state }, at = stateAt;
  if (change && state) { state = { ...state, progress_ms: progress() }; stateAt = Date.now(); change(state); drawPlayer(); }
  try { await api(method, '/me/player/' + path, query); await wait(400); poll(); }
  catch (e) { state = before; stateAt = at; drawPlayer(); if (e.status === 404) toast('Spotify went to sleep. Pick a song to start it again.', 'Open Spotify', openSpotify); else fail(e); }
}
function toggle() {
  if (!state) return;
  if (state.is_playing) return control('PUT', 'pause', null, s => { s.is_playing = false; });
  return play(undefined);
}
const nextSong = () => control('POST', 'next');
const prevSong = () => progress() > 4000 ? control('PUT', 'seek', { position_ms: 0 }, s => { s.progress_ms = 0; }) : control('POST', 'previous');
const REPEAT = { off: 'context', context: 'track', track: 'off' };

async function loadQueue() { try { queue = (await api('GET', '/me/player/queue')).queue.filter(Boolean); } catch (e) { queue = []; } drawSides(); }

const playButton = () => button(state.is_playing ? 'Pause' : 'Play', state.is_playing ? 'pause' : 'play', toggle, 'play', true);
const controls = () => [
  button('Shuffle', 'shuffle', () => control('PUT', 'shuffle', { state: !state.shuffle_state }, s => { s.shuffle_state = !s.shuffle_state; }), state.shuffle_state ? 'on' : ''),
  button('Previous', 'skip-back', prevSong, '', true), playButton(), button('Next', 'skip-forward', nextSong, '', true),
  button('Repeat', state.repeat_state === 'track' ? 'repeat-1' : 'repeat', () => { const to = REPEAT[state.repeat_state || 'off']; control('PUT', 'repeat', { state: to }, s => { s.repeat_state = to; }); },
    state.repeat_state && state.repeat_state !== 'off' ? 'on' : '')];

function drawPlayer() {
  const mini = $('#mini'), now = $('#now');
  mini.hidden = !state;
  document.body.classList.toggle('playing', !!state);
  if (!state) { now.classList.remove('open'); drawSides(); paintPlaying(); return; }
  const t = state.item;
  if (t.uri !== lastTrack) { lastTrack = t.uri; loadQueue(); }
  mini.onclick = () => now.classList.add('open');
  mini.replaceChildren(art(covers(t), 44), el('.tx', null, el('b', null, t.name), el('span', null, names(t) || (t.show && t.show.name) || '')), heart(t.uri),
    el('.keys', null, controls()), el('.line', null, el('i')));
  const bar = el('input.seek', { type: 'range', min: 0, max: t.duration_ms, value: progress(), 'aria-label': 'Position',
    oninput: () => { seeking = true; paintTime(+bar.value); }, onchange: () => { seeking = false; const p = +bar.value; control('PUT', 'seek', { position_ms: p }, s => { s.progress_ms = p; }); } });
  now.replaceChildren(
    el('.top', null, button('Close', 'chevron-down', goBack), el('span', null, state.device && state.device.name ? 'Playing on ' + state.device.name : 'Now playing'), button('More', 'ellipsis', () => trackMenu(t))),
    art(covers(t), 350, '.cover'),
    el('.body', null, el('.ttl', null, el('div', null, el('h2', null, t.name), el('button.by', { onclick: () => t.artists && go('artist', t.artists[0]) }, names(t))), heart(t.uri)),
      el('.ctl.glass', null, bar, el('.tm', null, el('span.pos'), el('span', null, time(t.duration_ms))), el('.keys', null, controls())),
      el('div', { id: 'upnext' })));
  drawSides(); paintTime(); paintPlaying(); paintHearts();
  liked.check([t.uri]).then(paintHearts).catch(() => {});
}
let seeking = false;
function paintTime(at) {
  if (!state) return;
  const p = at == null ? progress() : at, share = (state.item.duration_ms ? p / state.item.duration_ms * 100 : 0) + '%';
  const seek = $('.seek'), pos = $('.pos'), line = $('#mini .line i');
  if (seek) { if (at == null) seek.value = p; seek.style.setProperty('--at', share); }
  if (pos) pos.textContent = time(p);
  if (line) line.style.width = share;
}
function paintPlaying() { document.querySelectorAll('.row[data-uri]').forEach(r => r.classList.toggle('on', !!state && r.dataset.uri === state.item.uri)); }
function drawSides() {
  const up = queue[0], next = up && el('.next.glass', { onclick: showQueue }, icon('list-music'), el('.tx', null, el('span', null, 'Next in queue'), el('b', null, up.name)), art(covers(up), 44));
  const box = $('#upnext');
  if (box) box.replaceChildren(next || '');
  const t = state && state.item;
  $('#right').replaceChildren(...(t ? [el('.side-now.glass', { onclick: () => $('#now').classList.add('open') }, art(covers(t), 220), el('.tx', null, el('b', null, t.name), el('span', null, names(t)))),
    next ? next.cloneNode(true) : ''] : []));
  const copy = $('#right .next');
  if (copy) copy.onclick = showQueue;
}

// ---------- menus ----------
function sheet(...kids) { $('#sheet').replaceChildren(el('.panel.glass', null, kids)); $('#sheet').classList.add('open'); }
function closeSheet() { $('#sheet').classList.remove('open'); }
$('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
const item = (name, label, click) => el('button.item', { onclick: () => { closeSheet(); click(); } }, icon(name), label);
function trackMenu(t) {
  const link = t.external_urls && t.external_urls.spotify;
  sheet(el('.head', null, art(covers(t), 48), el('.tx', null, el('b', null, t.name), el('span', null, names(t)))),
    item('plus', 'Add to queue', async () => {
      try { await api('POST', '/me/player/queue', { uri: t.uri }); toast('Added to queue'); loadQueue(); }
      catch (e) { if (e.status === 404) toast('Play something first, then add to the queue.'); else fail(e); } }),
    t.artists && t.artists[0] && t.artists[0].id && item('user', 'Go to artist', () => go('artist', t.artists[0])),
    t.album && t.album.id && item('disc-3', 'Go to album', () => go('album', t.album)),
    link && item('external-link', 'Open in Spotify', () => Native.openUrl(link)));
}
function showQueue() { sheet(el('h3', null, 'Next in queue'), el('.scroll', null, queue.map(t => el('.row', null, art(covers(t), 48), el('.tx', null, el('b', null, t.name), el('span', null, names(t))), el('em', null, time(t.duration_ms)))))); }
function settings() {
  sheet(el('h3', null, 'Settings'), item('disc-3', 'Check for a new look', async () => { themeChecked = 0; await loadTheme(); toast('Look is up to date'); }),
    item('external-link', 'Open Spotify', openSpotify),
    item('log-out', 'Log out', () => { auth.signOut(); cache.clear(); liked.known.clear(); state = null; drawPlayer(); go('login'); }));
}

// ---------- called by the Android side ----------
window.setInsets = (t, r, b, l) => {
  const s = document.documentElement.style, keyboard = b > 120;
  s.setProperty('--t', t + 'px'); s.setProperty('--r', r + 'px'); s.setProperty('--b', b + 'px'); s.setProperty('--l', l + 'px');
  document.body.classList.toggle('kb', keyboard);
};
window.onLogin = async url => { try { if (await auth.finish(url)) { cache.clear(); go('home'); poll(); } } catch (e) { fail(e); } };

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return clearTimeout(pollTimer);
  loadTheme();
  if (waiting) waiting(); else poll();
});
setInterval(() => { if (!seeking && !document.hidden) paintTime(); }, 500);

const saved = store.get('theme');
if (saved) applyTheme(saved);
loadTheme();
if (auth.signedIn()) { render(); poll(); } else go('login');
