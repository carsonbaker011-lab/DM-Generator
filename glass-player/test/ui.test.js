// Drives the real interface against a fake Spotify. Run: node test/ui.test.js [screenshot folder]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), assert = require('assert');
const WWW = path.join(__dirname, '../app/src/main/assets/www'), THEME = path.join(__dirname, '../theme'), OUT = process.argv[2];
const PAL = [['#ffd1a1', '#ff5f8f', '#5a1a8c'], ['#0d1b4c', '#2f7de0', '#c6f1ff'], ['#ffe66b', '#f0743a', '#6d1230'], ['#1b0b3b', '#8a3ffc', '#ff8ad1'], ['#c9f7c4', '#1f9d72', '#06302c'], ['#ff9a62', '#c22a5a', '#1d0f2e']];
const img = n => [640, 300, 64].map(w => ({ url: `https://i.scdn.co/image/${n % 6}`, width: w, height: w }));
const artist = (id, name, n) => ({ id, name, type: 'artist', uri: 'spotify:artist:' + id, images: img(n) });
const A = [artist('a1', 'Mira Vale', 0), artist('a2', 'Paper Lakes', 1), artist('a3', 'Noa Finch', 2), artist('a4', 'Violet Hours', 3)];
const track = (i, name, a, ms) => ({ id: 't' + i, uri: 'spotify:track:t' + i, type: 'track', name, duration_ms: ms, artists: [a], album: { id: 'b' + i, name: name + ' LP', images: img(i), artists: [a], uri: 'spotify:album:b' + i }, external_urls: { spotify: 'https://open.spotify.com/track/t' + i } });
const T = [track(0, 'Honey Static', A[0], 221000), track(1, 'Slow Orbit', A[0], 252000), track(2, 'Glasshouse', A[0], 178000), track(3, 'Afterglow Drive', A[0], 207000), track(4, 'Tidewater', A[1], 245000), track(5, '<img src=x onerror=window.pwned=1>', A[2], 199000), track(6, 'Lilac Room', A[3], 230000)];
const lists = ['Late Drives', 'Morning Run', 'Soft Focus', 'Kitchen Dancing'].map((name, i) => ({ id: 'p' + i, name, uri: 'spotify:playlist:p' + i, images: img(5 - i), items: { total: 68 - i * 9 } }));

(async () => {
  const b = await chromium.launch();
  async function app(viewport, signedIn, device = true) {
    const c = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage();
    const s = { calls: [], errors: [], player: null, active: device, expired: false, css: fs.readFileSync(THEME + '/theme.css', 'utf8'), json: fs.readFileSync(THEME + '/theme.json', 'utf8'), likes: new Set(['spotify:track:t0']) };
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
      if (u.host === 'i.scdn.co') { const q = PAL[+u.pathname.split('/').pop()]; return r.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><radialGradient id="g" cx=".32" cy=".25" r="1"><stop stop-color="${q[0]}"/><stop offset=".45" stop-color="${q[1]}"/><stop offset="1" stop-color="${q[2]}"/></radialGradient><rect width="640" height="640" fill="url(#g)"/></svg>` }); }
      if (u.host === 'raw.githubusercontent.com') return u.pathname.includes('/main/') ? r.fulfill({ status: 404, headers: cors }) : r.fulfill({ headers: cors, contentType: 'text/plain', body: u.pathname.endsWith('json') ? s.json : s.css });
      if (u.host === 'accounts.spotify.com') { s.calls.push('token ' + r.request().postData()); return json({ access_token: 'new', refresh_token: 'r2', expires_in: 3600 }); }
      const e = u.pathname.replace('/v1', ''), q = Object.fromEntries(u.searchParams);
      if (m !== 'GET') s.calls.push(m + ' ' + e + ' ' + u.search + ' ' + (r.request().postData() || ''));
      if (s.expired && r.request().headers().authorization === 'Bearer x') return json({ error: { status: 401, message: 'expired' } }, 401);
      const pg = (items, total) => json({ items, total: total || items.length, next: null });
      if (e === '/me/top/artists') return pg([A[0]]);
      if (e === '/me/following') return json({ artists: { items: A } });
      if (e === '/search') return +q.limit > 10 ? json({ error: { status: 400, message: 'Invalid limit' } }, 400) : json({ [q.type + 's']: { items: q.type === 'track' ? T : q.type === 'artist' ? A : q.type === 'playlist' ? [null, ...lists] : T.map(t => t.album) } });
      if (e === '/me/player/recently-played') return json({ items: [T[4], T[5], T[6], T[4]].map(t => ({ track: t })) });
      if (e === '/me/playlists') return pg(lists);
      if (e === '/playlists/p1/items') return json({ error: { status: 403, message: 'Forbidden' } }, 403);
      if (/^\/playlists\/.*\/items$/.test(e)) return pg(T.map(t => ({ item: t })), 68);
      if (/^\/artists\/.*\/albums$/.test(e)) return pg(T.slice(0, 4).map(t => ({ ...t.album, release_date: '2024-05-01' })));
      if (/^\/albums\/.*\/tracks$/.test(e)) return pg(T.map(({ album, ...t }) => t));
      if (e === '/me/tracks') return pg(T.map(t => ({ track: t })));
      if (e === '/me/library/contains') return json(q.uris.split(',').map(x => s.likes.has(x)));
      if (e === '/me/library') { s.likes[m === 'PUT' ? 'add' : 'delete'](q.uris); return json(null); }
      if (e === '/me/player/devices') return json({ devices: s.active ? [{ id: 'tv', name: 'TV', type: 'TV', is_active: false }, { id: 'ph', name: 'My Phone', type: 'Smartphone', is_active: false }] : [] });
      if (e === '/me/player/queue' && m === 'GET') return json({ queue: [T[3], T[4], T[1]] });
      if (e === '/me/player/play') { const d = r.request().postData(); if (d) { const o = JSON.parse(d), uri = o.offset && o.offset.uri || (o.uris || [])[o.offset ? o.offset.position : 0]; s.player = { item: T.find(t => t.uri === uri) || T[0], is_playing: true, progress_ms: 92000, shuffle_state: false, repeat_state: 'off', device: { name: 'My Phone' } }; } else s.player.is_playing = true; return r.fulfill({ status: 204, headers: cors }); }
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
  const phone = { width: 412, height: 915 }, side = { width: 915, height: 412 };
  const tests = {
    async login() {
      const a = await app(phone, false);
      await a.shot('login');
      await a.p.click('text=Log in with Spotify'); await a.p.waitForTimeout(200);
      let url = new URL(a.s.calls[0].split(' ')[1]);
      assert.equal(url.searchParams.get('redirect_uri'), 'glassplayer://callback');
      await a.p.evaluate(() => onLogin('glassplayer://callback?code=evil&state=wrong'));
      assert(!a.called('token'), 'a login with the wrong state must be ignored');
      await a.p.evaluate(s => onLogin('glassplayer://callback?error=access_denied&state=' + s), url.searchParams.get('state'));
      await a.p.waitForSelector('#toast.show >> text=Login was cancelled');
      await a.p.click('text=Log in with Spotify'); await a.p.waitForTimeout(200);
      url = new URL(a.s.calls[1].split(' ')[1]);
      await a.p.evaluate(s => onLogin('glassplayer://callback?code=good&state=' + s), url.searchParams.get('state'));
      await a.p.waitForSelector('.hero');
      assert(a.called('code_verifier=')); return a;
    },
    async homeAndPlay() {
      const a = await app(phone, true, false);
      await a.p.waitForSelector('text=Recently played');
      assert.equal(await a.p.evaluate(() => window.pwned), undefined, 'song names must not run as code');
      assert.equal(await a.p.locator('.row').count(), 7, 'repeats are removed from recently played');
      await a.p.click('.row >> nth=1'); await a.p.waitForSelector('#mini:not([hidden])');
      assert(a.called('wakeSpotify')); assert(a.called('device_id=ph')); assert(a.called('"position":1'));
      await a.p.waitForSelector('.row.on'); await a.shot('home');
      await a.p.click('#mini .tx'); await a.p.waitForSelector('#now.open #upnext .next'); await a.shot('now');
      await a.p.click('#now .play'); await a.p.waitForSelector('#now [aria-label=Play]'); assert(a.called('/me/player/pause'));
      await a.p.click('#now .play'); await a.p.waitForSelector('#now [aria-label=Pause]');
      await a.p.locator('.seek').fill('100000'); await a.p.waitForTimeout(100); assert(a.called('position_ms=100000'));
      await a.p.click('#now .heart'); await a.p.waitForTimeout(100); assert(a.s.likes.has('spotify:track:t1'));
      await a.p.click('#now [aria-label=More]'); await a.p.waitForSelector('text=Add to queue'); await a.shot('menu');
      assert(await a.p.evaluate(() => goBack())); assert(await a.p.evaluate(() => goBack()));
      assert.equal(await a.p.evaluate(() => goBack()), false, 'back from home leaves the app'); return a;
    },
    async searchAndLists() {
      const a = await app(phone, true);
      await a.p.click('#nav >> text=Search'); await a.p.fill('input[type=search]', 'glass'); await a.p.waitForSelector('.row'); await a.shot('search');
      for (const k of ['Artists', 'Albums', 'Playlists']) { await a.p.click('.chips >> text=' + k); await a.p.waitForSelector('.grid .card'); }
      await a.p.click('.grid .card >> nth=0'); await a.p.waitForSelector('.lead'); await a.shot('playlist');
      await a.p.click('.row >> nth=2'); await a.p.waitForTimeout(300); assert(a.called('"context_uri":"spotify:playlist:p0"'));
      await a.p.click('#nav >> text=Library'); await a.p.waitForSelector('text=Artists you follow'); await a.shot('library');
      await a.p.click('.row >> text=Morning Run'); await a.p.waitForSelector('text=does not show this list');
      await a.p.click('#nav >> text=Library'); await a.p.click('.card >> text=Mira Vale'); await a.p.waitForSelector('text=Albums and singles'); await a.shot('artist');
      await a.p.click('.follow'); await a.p.waitForSelector('text=Following'); return a;
    },
    async sideways() {
      const a = await app(side, true);
      await a.p.waitForSelector('.row'); await a.p.click('.row >> nth=0'); await a.p.waitForSelector('#right .next'); await a.shot('side');
      const box = async s => a.p.locator(s).boundingBox(), v = await box('#view'), r = await box('#right');
      assert(v.x + v.width <= r.x + 1, 'columns must not overlap');
      await a.p.click('#mini .tx'); await a.p.waitForFunction(() => document.querySelector('#now').getBoundingClientRect().top === 0); await a.shot('side-now');
      const u = await box('#upnext'); assert(u.y + u.height <= 412, 'now playing must fit sideways'); return a;
    },
    async refreshAndTheme() {
      const a = await app(phone, true);
      await a.p.waitForSelector('.row'); a.s.expired = true;
      await a.p.evaluate(() => { cache.clear(); go('library'); }); await a.p.waitForSelector('text=Artists you follow');
      assert.equal(a.s.calls.filter(x => x.startsWith('token')).length, 1, 'only one refresh at a time');
      a.s.css = ':root{--accent:#6be3ff}'; a.s.json = '{"home":["playlists","recent"]}';
      await a.p.evaluate(async () => { go('home'); themeChecked = 0; await loadTheme(); }); await a.p.waitForSelector('text=Your playlists');
      assert.equal(await a.p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent')), '#6be3ff');
      await a.p.waitForTimeout(200); assert.equal(await a.p.locator('.hero').count(), 0);
      a.s.json = 'broken'; await a.p.evaluate(async () => { themeChecked = 0; await loadTheme(); });
      assert.equal(await a.p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent')), '#6be3ff', 'a broken theme keeps the last good one'); a.s.errors = []; return a;
    },
  };
  let bad = 0;
  await Promise.all(Object.entries(tests).map(async ([n, f]) => {
    try { const a = await f(); const e = a.s.errors.filter(x => !/40[134]/.test(x)); assert.deepEqual(e, []); console.log('PASS', n); }
    catch (e) { bad++; console.log('FAIL', n, e.message.split('\n').slice(0, 6).join('\n  ')); }
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
