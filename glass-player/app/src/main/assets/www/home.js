'use strict';
// Home and artist pages, song rows and cards.

ICONS['top-badge'] = '<path fill="#3b8cf5" stroke="#3b8cf5" stroke-width="1.5" d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/>' +
  '<path fill="#fff" stroke="#fff" stroke-width="1" d="m12 7.4 1.42 2.88 3.18.46-2.3 2.24.54 3.16L12 14.65l-2.84 1.49.54-3.16-2.3-2.24 3.18-.46z"/>';

const header = title => el('h1', null, title);

/** A song list. `context` is an album or playlist to keep playing from; without one the list itself is played. */
function songs(tracks, context) {
  const list = tracks.filter(t => t && t.uri && t.type !== 'episode'), album = /:album:/.test(context || '');
  // Songs by different people also show who made them, under the title.
  const mixed = !album && new Set(list.map(names)).size > 1;
  return el('.list.glass', null, list.map((t, i) => songRow(t, () => play(
    context && !t.is_local ? { context_uri: context, offset: { uri: t.uri } } : { uris: list.slice(0, 100).map(x => x.uri), offset: { position: i } }, t), album, mixed)));
}
function songRow(t, click, inAlbum, mixed) {
  const second = (!inAlbum && t.album && t.album.name) || names(t);
  const mark = button('Play or pause ' + t.name, 'play', () => row.classList.contains('on') ? toggle() : click(), 'mark', true);
  mark.append(icon('pause', true));
  const row = el('.row.song', { 'data-uri': t.uri, onclick: click }, mark,
    art(covers(t), 30), el('.tx', null, el('b', null, t.name), mixed && el('span', null, names(t))),
    el('em.album', null, second), el('em.time', null, time(t.duration_ms)),
    heart(t.uri), button('More', 'ellipsis', () => trackMenu(t), 'more'));
  return row;
}
const card = (item, sub, click, round) => el('button.card.glass', { onclick: click }, art(item.images, 130, round ? '.circle' : ''), el('b', null, item.name), el('span', null, sub));
const section = (title, body) => body && [el('h3', null, title), body];
const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

async function popular(artist) {
  const d = await read('/search', { q: 'artist:"' + artist.name.replace(/"/g, '') + '"', type: 'track', limit: 10 }, 60);
  return d.tracks.items.filter(t => t && t.artists.some(a => a.id === artist.id));
}
/** How much an artist name must shrink to fit beside the photo, on one line or else on two or three. */
function nameScale(name) {
  const c = document.createElement('canvas').getContext('2d');
  c.font = '700 39px Inter, sans-serif';
  const w = s => c.measureText(s).width * .98, one = 200 / w(name);
  if (one >= .66) return Math.min(1, one);
  const longest = Math.max(...name.split(/\s+/).map(w));
  return Math.max(.5, Math.min(.66, 200 / longest, 330 / w(name)));
}
function banner(artist, label, sub) {
  const follow = el('button.pill.follow', { onclick: e => { e.stopPropagation(); toggleFollow(artist, follow); } }, 'Follow');
  liked.check([artist.uri]).then(() => paintFollow(follow, artist)).catch(() => {});
  const scale = nameScale(artist.name);
  return el('.hero.glass', { onclick: () => here().page === 'artist' || go('artist', artist) },
    artist.images && artist.images.length ? el('.photo', null, art(artist.images, 320, '.cutout')) : null,
    el('.info', null, el('small', null, icon('top-badge'), label), el('h2', { style: '--fit:' + scale.toFixed(3) + ';--lines:' + (scale > .55 ? 2 : 3) }, artist.name),
      sub && el('p', null, sub),
      el('.btns', null, button('Play ' + artist.name, 'play', () => play({ context_uri: artist.uri }), 'play', true), follow)));
}

let homeArtist;
Object.assign(SECTIONS, {
  async artist() {
    homeArtist = (await read('/me/top/artists', { time_range: 'short_term', limit: 1 }, 60)).items[0];
    return homeArtist && banner(homeArtist, 'Your top artist', 'On repeat this month');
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
});
const total = p => (p.items || p.tracks || {}).total;
const playlistCard = p => card(p, total(p) == null ? 'Playlist' : count(total(p), 'song'), () => go('playlist', p));

Object.assign(PAGES, {
  async home() {
    let error;
    const parts = await Promise.all(layout.home.map(s => SECTIONS[s]().catch(e => { error = e; })));
    if (error && !parts.some(Boolean)) throw error;
    const nodes = parts.flat(), a = homeArtist;
    if (a && layout.home.includes('artist')) nodes.crumb = { label: a.name, click: () => go('artist', a) };
    return nodes;
  },
  async artist(a) {
    const full = a.images ? a : await read('/artists/' + a.id, null, 60);
    const [top, albums] = await Promise.all([popular(full).catch(() => []), read('/artists/' + full.id + '/albums', { include_groups: 'album,single', limit: 10 }, 60).catch(() => null)]);
    const nodes = [banner(full, 'Artist', albums && albums.total ? count(albums.total, 'release') : ''), ...(top.length ? section('Popular', songs(top)) : []),
      ...(albums && albums.items.length ? section('Albums and singles', el('.cards', null, albums.items.map(x => card(x, (x.release_date || '').slice(0, 4), () => go('album', x))))) : [])];
    nodes.crumb = { label: full.name };
    return nodes;
  },
});
