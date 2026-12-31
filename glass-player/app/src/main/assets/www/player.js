'use strict';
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

ICONS.prev = '<path d="M5 5v14" /> <path d="M19 5.5v13L8.5 12z" />';
ICONS.next = '<path d="M19 5v14" /> <path d="M5 5.5v13L15.5 12z" />';
const small = (text, sub, ...rest) => el('.tx', null, el('b', null, text), el('span', null, sub), rest);
const playButton = () => button(state.is_playing ? 'Pause' : 'Play', state.is_playing ? 'pause' : 'play', toggle, 'play', true);
const devicesButton = () => button('Devices', 'monitor-speaker', devicesSheet, 'dev');
const controls = () => [
  button('Shuffle', 'shuffle', () => control('PUT', 'shuffle', { state: !state.shuffle_state }, s => { s.shuffle_state = !s.shuffle_state; }), 'mode' + (state.shuffle_state ? '.on' : '')),
  button('Previous', 'prev', prevSong, '', true), playButton(), button('Next', 'next', nextSong, '', true),
  button('Repeat', state.repeat_state === 'track' ? 'repeat-1' : 'repeat', () => { const to = REPEAT[state.repeat_state || 'off']; control('PUT', 'repeat', { state: to }, s => { s.repeat_state = to; }); },
    'mode.rep' + (state.repeat_state && state.repeat_state !== 'off' ? '.on' : ''))];

function drawPlayer() {
  const mini = $('#mini'), now = $('#now');
  mini.hidden = !state;
  document.body.classList.toggle('playing', !!state);
  document.body.classList.toggle('paused', !!state && !state.is_playing);
  glow.follow(state && covers(state.item));
  if (!state) { now.classList.remove('open'); drawSides(); paintPlaying(); return; }
  const t = state.item, by = names(t) || (t.show && t.show.name) || '';
  if (seeking && t.uri === lastTrack) return; // redrawing now would pull the seek bar out from under the finger
  seeking = false;
  if (t.uri !== lastTrack) { lastTrack = t.uri; loadQueue(); }
  mini.onclick = () => now.classList.add('open');
  mini.replaceChildren(art(covers(t), 44), small(t.name, by), heart(t.uri), el('.keys', null, controls()), devicesButton());
  const bar = el('input.seek', { type: 'range', min: 0, max: t.duration_ms, value: progress(), 'aria-label': 'Position',
    oninput: () => { seeking = true; paintTime(+bar.value); }, onchange: () => { seeking = false; const p = +bar.value; control('PUT', 'seek', { position_ms: p }, s => { s.progress_ms = p; }); },
    // A drag that ends where it began sends no change event.
    onpointerup: letGo, onpointercancel: letGo });
  now.replaceChildren(
    el('.top', null, button('Close', 'chevron-down', goBack), el('span', null, 'Now playing'), button('More', 'ellipsis', () => trackMenu(t))),
    art(covers(t), 350, '.cover'),
    el('.body', null, el('.ttl', null, el('div', null, el('h2', null, t.name), el('button.by', { onclick: () => t.artists && go('artist', t.artists[0]) }, by)), heart(t.uri)),
      el('.ctl', null, bar, el('.tm', null, el('span.pos'), el('span', null, time(t.duration_ms))), el('.keys', null, controls()),
        el('button.where', { onclick: devicesSheet }, icon('monitor-speaker'), el('span', null, state.device && state.device.name ? state.device.name : 'Choose a device'))),
      el('div', { id: 'upnext' })));
  drawSides(); paintTime(); paintPlaying(); paintHearts();
  liked.check([t.uri]).then(paintHearts).catch(() => {});
}
let seeking = false;
const letGo = () => setTimeout(() => { if (seeking) { seeking = false; drawPlayer(); } }, 60);
function paintTime(at) {
  if (!state) return;
  const p = at == null ? progress() : at, share = (state.item.duration_ms ? p / state.item.duration_ms * 100 : 0) + '%';
  const seek = $('.seek'), pos = $('.pos');
  if (seek) { if (at == null) seek.value = p; seek.style.setProperty('--at', share); }
  if (pos) pos.textContent = time(p);
}
function paintPlaying() { document.querySelectorAll('.row[data-uri]').forEach(r => r.classList.toggle('on', !!state && r.dataset.uri === state.item.uri)); }
/** The "Next in queue" panel with the first few songs. */
const nextPanel = n => queue.length ? el('.next', { onclick: showQueue }, el('.next-top', null, el('b', null, 'Next in queue'), el('button', { onclick: showQueue }, 'Open queue')),
  queue.slice(0, n).map(queueRow)) : '';
const queueRow = t => el('.qrow', null, art(covers(t), 36), small(t.name, names(t)), el('em', null, time(t.duration_ms)));
function drawSides() {
  const box = $('#upnext'), t = state && state.item;
  if (box) box.replaceChildren(nextPanel(1));
  $('#right').replaceChildren(...(t ? [el('.side-now', { onclick: () => $('#now').classList.add('open') }, art(covers(t), 220),
    el('.side-row', null, small(t.name, names(t)), heart(t.uri), button('More', 'ellipsis', () => trackMenu(t)))), nextPanel(3)] : []));
  paintHearts();
}

// ---------- menus ----------
function sheet(...kids) { $('#sheet').replaceChildren(el('.panel', null, kids)); $('#sheet').classList.add('open'); }
function closeSheet() { $('#sheet').classList.remove('open'); }
$('#sheet').onclick = e => { if (e.target.id === 'sheet') closeSheet(); };
const item = (name, label, click) => el('button.act', { onclick: () => { closeSheet(); click(); } }, icon(name), el('span', null, label));
function trackMenu(t) {
  const link = t.external_urls && t.external_urls.spotify;
  sheet(el('.head', null, art(covers(t), 40), small(t.name, names(t))),
    item('plus', 'Add to queue', async () => {
      try { await api('POST', '/me/player/queue', { uri: t.uri }); toast('Added to queue'); loadQueue(); }
      catch (e) { if (e.status === 404) toast('Play something first, then add to the queue.'); else fail(e); } }),
    t.artists && t.artists[0] && t.artists[0].id && item('user', 'Go to artist', () => go('artist', t.artists[0])),
    t.album && t.album.id && item('disc-3', 'Go to album', () => go('album', t.album)),
    link && item('external-link', 'Open in Spotify', () => Native.openUrl(link)));
}
function showQueue() { sheet(el('h3', null, 'Next in queue'), el('.scroll', null, queue.length ? queue.map(queueRow) : el('p.hint', null, 'Nothing is queued.'))); }
const DEVICE_ICONS = { Smartphone: 'smartphone', Computer: 'laptop' };
ICONS.smartphone = '<rect width="14" height="20" x="5" y="2" rx="2" ry="2" /> <path d="M12 18h.01" />';
ICONS.laptop = '<rect width="18" height="12" x="3" y="4" rx="2" ry="2" /> <path d="M2 20h20" />';
async function devicesSheet() {
  const box = el('.scroll', null, el('p.hint', null, 'Looking for devices...'));
  sheet(el('h3', null, 'Play on'), box, item('external-link', 'Open Spotify on this phone', openSpotify));
  try {
    const list = (await api('GET', '/me/player/devices')).devices.filter(d => d.id && !d.is_restricted);
    box.replaceChildren(...(list.length ? list.map(d => {
      const b = item(DEVICE_ICONS[d.type] || 'monitor-speaker', d.name, () => { if (!d.is_active) moveTo(d); });
      if (d.is_active) { b.classList.add('on'); b.append(icon('check')); }
      return b;
    }) : [el('p.hint', null, 'No devices found. Open Spotify on the device you want to use.')]));
  } catch (e) { if (box.isConnected) closeSheet(); fail(e); }
}
async function moveTo(d) {
  try {
    await api('PUT', '/me/player', null, { device_ids: [d.id] });
    toast('Playing on ' + d.name);
    await wait(700); poll();
  } catch (e) { if (e.status === 404) toast('That device is no longer available.'); else fail(e); }
}
function settings() {
  sheet(el('h3', null, 'Settings'), item('disc-3', 'Check for a new look', async () => { themeChecked = 0; await loadTheme(); toast('Look is up to date'); }),
    item('external-link', 'Open Spotify', openSpotify),
    item('log-out', 'Log out', () => { auth.signOut(); cache.clear(); liked.known.clear(); state = null; drawPlayer(); go('login'); }));
}
