// A fake Spotify and Android bridge for driving the real interface in a browser.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const WWW = path.join(__dirname, '../app/src/main/assets/www'), THEME = path.join(__dirname, '../theme');
const PAL = [['#ffd1a1', '#ff5f8f', '#5a1a8c'], ['#0d1b4c', '#2f7de0', '#c6f1ff'], ['#ffe66b', '#f0743a', '#6d1230'], ['#1b0b3b', '#8a3ffc', '#ff8ad1'], ['#c9f7c4', '#1f9d72', '#06302c'], ['#ff9a62', '#c22a5a', '#1d0f2e']];
const img = n => [640, 300, 64].map(w => ({ url: `https://i.scdn.co/image/${n % 6}`, width: w, height: w }));
const artist = (id, name, n) => ({ id, name, type: 'artist', uri: 'spotify:artist:' + id, images: img(n) });
const A = [artist('a1', 'Mira Vale', 0), artist('a2', 'Paper Lakes', 1), artist('a3', 'Noa Finch', 2), artist('a4', 'Violet Hours', 3)];
const track = (i, name, a, ms) => ({ id: 't' + i, uri: 'spotify:track:t' + i, type: 'track', name, duration_ms: ms, artists: [a], album: { id: 'b' + i, type: 'album', album_type: 'album', total_tracks: 9 + i, release_date: '2024-05-01', name: name + ' LP', images: img(i), artists: [a], uri: 'spotify:album:b' + i }, external_urls: { spotify: 'https://open.spotify.com/track/t' + i } });
const SONGS = [track(0, 'Honey Static', A[0], 221000), track(1, 'Slow Orbit', A[0], 252000), track(2, 'Glasshouse', A[0], 178000), track(3, 'Afterglow Drive', A[0], 207000), track(4, 'Tidewater', A[1], 245000), track(5, '<img src=x onerror=window.pwned=1>', A[2], 199000), track(6, 'Lilac Room', A[3], 230000)];
const lists = ['Late Drives', 'Morning Run', 'Soft Focus', 'Kitchen Dancing'].map((name, i) => ({ id: 'p' + i, name, uri: 'spotify:playlist:p' + i, images: img(5 - i), items: { total: 68 - i * 9 } }));

module.exports = async OUT => {
  const b = await chromium.launch();
  // `long` gives every song and artist a very long name, to prove nothing overlaps.
  async function app(viewport, signedIn, device = true, long = false) {
    const stretch = long ? x => x + ' and the Extraordinarily Long Winded Orchestra of the Northern Hemisphere (Live at the Lake, Extended Remaster)' : x => x;
    const T = SONGS.map(t => long ? { ...t, name: stretch(t.name), artists: t.artists.map(a => ({ ...a, name: stretch(a.name) })), album: { ...t.album, name: stretch(t.album.name) } } : t);
    const c = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage();
    const s = { calls: [], errors: [], player: null, active: device, expired: false, css: fs.readFileSync(THEME + '/theme.css', 'utf8'), json: fs.readFileSync(THEME + '/theme.json', 'utf8'), likes: new Set(['spotify:track:t0']), lists: [...lists], on: null };
    p.on('pageerror', e => s.errors.push(e.message)); p.on('console', m => m.type() === 'error' && s.errors.push(m.text()));
    await p.exposeFunction('nativeCall', (n, a) => { s.calls.push(n + (a ? ' ' + a : '')); if (n === 'wakeSpotify') setTimeout(() => { s.active = true; }, 900); });
    await p.addInitScript(on => {
      window.Native = { clientId: () => 'cid', deviceName: () => 'My Phone', openUrl: u => { nativeCall('openUrl', u); return true; }, wakeSpotify: () => { nativeCall('wakeSpotify'); }, openSpotify: () => { nativeCall('openSpotify'); return true; } };
      if (on && !localStorage.tokens) localStorage.tokens = JSON.stringify({ access: 'x', refresh: 'r', expires: Date.now() + 1e6 });
    }, signedIn);
    await c.route('**/*', async r => {
      const u = new URL(r.request().url()), m = r.request().method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      const json = (d, status = 200) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: d == null ? '' : JSON.stringify(d) });
      if (u.host === 'glass.player.local') { const f = u.pathname.slice(1), t = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' }[f.split('.').pop()]; return r.fulfill({ contentType: t, body: fs.readFileSync(path.join(WWW, f)) }); }
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
      if (u.host === 'i.scdn.co') { const q = PAL[+u.pathname.split('/').pop()]; return r.fulfill({ headers: cors, contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><radialGradient id="g" cx=".32" cy=".25" r="1"><stop stop-color="${q[0]}"/><stop offset=".45" stop-color="${q[1]}"/><stop offset="1" stop-color="${q[2]}"/></radialGradient><rect width="640" height="640" fill="url(#g)"/></svg>` }); }
      if (u.host === 'raw.githubusercontent.com') return u.pathname.includes('/main/') ? r.fulfill({ status: 404, headers: cors }) : r.fulfill({ headers: cors, contentType: 'text/plain', body: u.pathname.endsWith('json') ? s.json : s.css });
      if (u.host === 'accounts.spotify.com') { s.calls.push('token ' + r.request().postData()); return json({ access_token: 'new', refresh_token: 'r2', expires_in: 3600 }); }
      const e = u.pathname.replace('/v1', ''), q = Object.fromEntries(u.searchParams);
      if (m !== 'GET') s.calls.push(m + ' ' + e + ' ' + u.search + ' ' + (r.request().postData() || ''));
      if (s.expired && r.request().headers().authorization === 'Bearer x') return json({ error: { status: 401, message: 'expired' } }, 401);
      const pg = (items, total) => json({ items, total: total || items.length, next: null });
      if (e === '/me') return json({ id: 'alex', display_name: 'Alex Doe', images: [], product: 'premium' });
      if (e === '/me/top/artists') return pg([A[0]]);
      if (e === '/me/following') return json({ artists: { items: A } });
      if (e === '/search') return +q.limit > 10 ? json({ error: { status: 400, message: 'Invalid limit' } }, 400) : json({ [q.type + 's']: { items: q.type === 'track' ? T : q.type === 'artist' ? A : q.type === 'playlist' ? [null, ...lists] : T.map(t => t.album) } });
      if (e === '/me/player/recently-played') return json({ items: [T[4], T[5], T[6], T[4]].map(t => ({ track: t })) });
      if (e === '/me/playlists' && m === 'POST') { const o = JSON.parse(r.request().postData()), made = { id: 'new' + s.lists.length, name: o.name, public: o.public, uri: 'spotify:playlist:new' + s.lists.length, images: null, items: { total: 0 } }; s.lists.unshift(made); return json(made, 201); }
      if (e === '/me/playlists') return pg(s.lists);
      if (e === '/playlists/p1/items') return json({ error: { status: 403, message: 'Forbidden' } }, 403);
      if (/^\/playlists\/new\d+\/items$/.test(e)) return pg([]);
      if (/^\/playlists\/.*\/items$/.test(e)) return pg(T.map(t => ({ item: t })), 68);
      if (/^\/artists\/.*\/albums$/.test(e)) return pg(T.slice(0, 4).map(t => ({ ...t.album, release_date: '2024-05-01' })));
      if (/^\/albums\/.*\/tracks$/.test(e)) return pg(T.map(({ album, ...t }) => t));
      if (e === '/me/tracks') return pg(T.map(t => ({ track: t })));
      if (e === '/me/library/contains') return json(q.uris.split(',').map(x => s.likes.has(x)));
      if (e === '/me/library') { s.likes[m === 'PUT' ? 'add' : 'delete'](q.uris); return json(null); }
      if (e === '/me/player/devices') return json({ devices: s.active ? [{ id: 'tv', name: 'TV', type: 'TV', is_active: s.on === 'tv' }, { id: 'ph', name: 'My Phone', type: 'Smartphone', is_active: s.on === 'ph' }] : [] });
      if (e === '/me/player/queue' && m === 'GET') return json({ queue: [T[3], T[4], T[1]] });
      if (e === '/me/player' && m === 'PUT') { s.on = JSON.parse(r.request().postData()).device_ids[0]; if (s.player) s.player.device = { id: s.on, name: s.on === 'tv' ? 'TV' : 'My Phone' }; return r.fulfill({ status: 204, headers: cors }); }
      if (e === '/me/player/play') { s.on = q.device_id || s.on; const d = r.request().postData(); if (d) { const o = JSON.parse(d), uri = o.offset && o.offset.uri || (o.uris || [])[o.offset ? o.offset.position : 0]; s.player = { item: T.find(t => t.uri === uri) || T[0], is_playing: true, progress_ms: 92000, shuffle_state: false, repeat_state: 'off', device: { id: s.on, name: s.on === 'tv' ? 'TV' : 'My Phone' } }; } else s.player.is_playing = true; return r.fulfill({ status: 204, headers: cors }); }
      if (e === '/me/player' && m === 'GET') return s.player ? json(s.player) : r.fulfill({ status: 204, headers: cors });
      if (e === '/me/player/pause') s.player.is_playing = false;
      if (e === '/me/player/seek') s.player.progress_ms = +q.position_ms;
      if (e === '/me/player/shuffle' && s.player) s.player.shuffle_state = q.state === 'true';
      if (e.startsWith('/me/player')) return r.fulfill({ status: 204, headers: cors });
      return json({ error: { status: 404, message: 'No route ' + e } }, 404);
    });
    await p.goto('https://glass.player.local/index.html');
    await p.evaluate(() => setInsets(28, 0, 16, 0));
    return { p, s, c, shot: async n => { if (OUT) { await p.waitForTimeout(450); await p.screenshot({ path: path.join(OUT, n + '.png') }); } }, called: t => s.calls.some(x => x.includes(t)) };
  }
  return { app, close: () => b.close() };
};
