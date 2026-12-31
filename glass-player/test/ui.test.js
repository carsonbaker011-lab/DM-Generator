// Drives the real interface against a fake Spotify. Run: node test/ui.test.js [screenshot folder]
const assert = require('assert'), OUT = process.argv[2];

/** Runs in the page: lists anything that overlaps, spills sideways or is too small to read. */
function layoutProblems(checkSize) {
  const out = [], shown = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const text = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  const name = e => e.tagName.toLowerCase() + (e.className && e.className.baseVal == null ? '.' + e.className : '') + ' "' + (e.getAttribute('aria-label') || e.textContent).slice(0, 18) + '"';
  const view = document.querySelector('#view');
  if (view.scrollWidth > view.clientWidth) out.push('page is wider than the screen by ' + (view.scrollWidth - view.clientWidth));
  if (document.documentElement.scrollWidth > innerWidth) out.push('document scrolls sideways');
  for (const box of document.querySelectorAll('#view .row, #view .item, #mini, #right .qrow, #right .side-row, .top-row')) {
    if (!shown(box)) continue;
    // Text and buttons, without wrappers that contain another of them.
    const parts = [...box.querySelectorAll('*')].filter(e => shown(e) && (e.tagName === 'BUTTON' || e.tagName === 'IMG' || (text(e) && !e.closest('button'))));
    const edge = box.getBoundingClientRect();
    parts.forEach((a, i) => {
      const p = a.getBoundingClientRect();
      if (p.right > edge.right + 1 || p.left < edge.left - 1) out.push(name(a) + ' sticks out of ' + box.className + '#' + box.id);
      if (checkSize && (box.classList.contains('row') || box.classList.contains('item')) && text(a) && parseFloat(getComputedStyle(a).fontSize) < 10.95) out.push(name(a) + ' text is ' + getComputedStyle(a).fontSize);
      for (const b of parts.slice(i + 1)) {
        // Buttons may have an enlarged hit area, so compare what is drawn: the icon.
        const q = r => (r.tagName === 'BUTTON' && r.querySelector('svg') || r).getBoundingClientRect(), m = q(a), n = q(b);
        if (Math.min(m.right, n.right) - Math.max(m.left, n.left) > 1 && Math.min(m.bottom, n.bottom) - Math.max(m.top, n.top) > 1) out.push(name(a) + ' overlaps ' + name(b));
      }
    });
    // Text must be cut off with dots inside its own box, not squeezed to nothing.
    for (const t of parts.filter(e => text(e) && e.tagName !== 'BUTTON')) if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).overflow === 'visible' && getComputedStyle(t).display !== 'inline') out.push(name(t) + ' text spills out of its box');
    const title = box.querySelector('b'); if (title && shown(title) && title.getBoundingClientRect().width < 40) out.push(name(title) + ' has only ' + Math.round(title.getBoundingClientRect().width) + 'px');
  }
  return out;
}

(async () => {
  const { app, close } = await require('./mock')(OUT);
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
      for (const k of ['Artists', 'Albums', 'Playlists']) { await a.p.click('.chips >> text=' + k); await a.p.waitForSelector('#view .item'); }
      await a.p.click('#view .item >> nth=0'); await a.p.waitForSelector('.lead'); await a.shot('playlist');
      await a.p.click('.row >> nth=2'); await a.p.waitForTimeout(300); assert(a.called('"context_uri":"spotify:playlist:p0"'));
      await a.p.click('#nav >> text=Your Library'); await a.p.waitForSelector('text=Artists you follow'); await a.shot('library');
      await a.p.click('#view .item >> text=Morning Run'); await a.p.waitForSelector('text=does not show this list');
      await a.p.click('#nav >> text=Your Library'); await a.p.click('.face >> text=Mira Vale'); await a.p.waitForSelector('text=Albums and singles'); await a.shot('artist');
      await a.p.click('.follow'); await a.p.waitForSelector('text=Following'); return a;
    },
    async sideways() {
      const a = await app(side, true);
      await a.p.waitForSelector('.row'); await a.p.click('.row >> nth=0'); await a.p.waitForSelector('#right .next'); await a.shot('side');
      const box = async s => a.p.locator(s).boundingBox(), v = await box('#view'), r = await box('#right');
      assert(v.x + v.width <= r.x + 1, 'columns must not overlap');
      await a.p.click('#mini .tx'); await a.p.waitForFunction(() => document.querySelector('#now').getBoundingClientRect().top === 0); await a.shot('side-now');
      for (const x of ['#upnext', '#now .cover', '#now .ttl', '#now .ctl']) { const u = await box(x); assert(u.y >= 0 && u.y + u.height <= 412, x + ' must fit sideways'); }
      assert(await a.p.evaluate(() => { const r = document.querySelector('.top-row .me').getBoundingClientRect(); return !!document.elementFromPoint(r.x + 9, r.y + 9).closest('#now'); }), 'nothing may show through now playing');
      assert(!await a.p.locator('#nav').isVisible(), 'no tab bar sideways'); return a;
    },
    async chrome() {
      const a = await app(phone, true);
      await a.p.waitForSelector('.top-row'); await a.p.waitForSelector('.crumbs >> text=Home');
      assert.deepEqual((await a.p.locator('#nav button').allInnerTexts()).map(x => x.trim()), ['Home', 'Search', 'Your Library', 'Create']);
      await a.p.waitForFunction(() => [...document.querySelectorAll('.top-row button')].some(b => b.textContent.trim() === 'A'));
      await a.p.locator('.top-row button', { hasText: /^A$/ }).click(); await a.p.waitForSelector('#sheet.open >> text=Log out'); await a.p.evaluate(() => goBack());
      await a.p.evaluate(() => go('liked')); await a.p.waitForSelector('.crumbs >> text=Liked songs'); await a.p.waitForSelector('#view .row');
      await a.p.click('.crumbs >> text=Home'); await a.p.waitForSelector('.hero'); return a;
    },
    async createPlaylist() {
      const a = await app(phone, true);
      await a.p.waitForSelector('.row'); await a.p.click('#nav >> text=Create');
      await a.p.waitForSelector('text=Create a playlist'); await a.shot('create');
      await a.p.locator('#view input').fill('Rainy Tuesday'); await a.p.locator('#view button', { hasText: /^Create/ }).click();
      await a.p.waitForSelector('.crumbs >> text=Rainy Tuesday');
      const sent = a.s.calls.filter(x => x.startsWith('POST /me/playlists'));
      assert.equal(sent.length, 1); assert.deepEqual(JSON.parse(sent[0].slice(sent[0].indexOf('{'))), { name: 'Rainy Tuesday', public: false }, 'new playlists are private');
      await a.p.click('#nav >> text=Your Library'); await a.p.waitForSelector('#view .item >> text=Rainy Tuesday'); return a;
    },
    async devices() {
      const a = await app(phone, true);
      await a.p.click('.row >> nth=0'); await a.p.waitForSelector('#mini:not([hidden])');
      await a.p.evaluate(() => devicesSheet()); await a.p.waitForSelector('#sheet.open >> text=TV'); await a.shot('devices'); await a.p.evaluate(() => goBack());
      await a.p.locator('#mini button[aria-label*="evice"]').click(); await a.p.click('#sheet.open >> text=TV'); await a.p.waitForTimeout(300);
      assert(a.called('PUT /me/player  {"device_ids":["tv"]')); assert.equal(a.s.player.device.id, 'tv'); return a;
    },
    async longNamesAndWidths() {
      const a = await app(phone, true, true, true), problems = [];
      await a.p.waitForSelector('.row'); await a.p.click('.row >> nth=0'); await a.p.waitForSelector('#mini:not([hidden])');
      for (const [w, h] of [[360, 740], [393, 852], [412, 915], [480, 1000], [800, 1280], [915, 412], [1280, 800]]) {
        await a.p.setViewportSize({ width: w, height: h });
        for (const page of ['home', 'liked', 'library', 'search', 'create']) {
          await a.p.evaluate(x => { last.q = 'glass'; go(x); }, page); await a.p.waitForSelector(page === 'create' ? '#view input' : page === 'library' ? '#view .item' : '#view .row'); await a.p.waitForTimeout(250);
          if (page === 'home' || page === 'liked') await a.shot('long-' + page + '-' + w);
          problems.push(...(await a.p.evaluate(layoutProblems, w === 360)).map(x => w + ' ' + page + ': ' + x));
        }
      }
      if (problems.length) throw Error(problems.length + ' layout problems\n' + [...new Set(problems)].join('\n')); return a;
    },
    async glow() {
      const a = await app(phone, true), bg = () => a.p.evaluate(() => document.documentElement.style.getPropertyValue('--bg'));
      await a.p.waitForSelector('.row'); assert.equal(await bg(), '', 'nothing playing keeps the normal background');
      await a.p.locator('.row').first().click(); await a.p.waitForFunction(() => document.body.classList.contains('tinted'));
      const one = await bg(); assert(one.startsWith('url(blob:'));
      await a.p.evaluate(() => drawPlayer()); assert.equal(await bg(), one, 'the same song is not drawn again');
      await a.p.locator('.row').nth(1).click(); await a.p.waitForFunction(o => document.documentElement.style.getPropertyValue('--bg') !== o, one);
      const images = await a.p.evaluate(() => { document.querySelector('#now').classList.add('open'); return [['#bg'], ['#nav', '::before'], ['#cap', '::before'], ['#cap', '::after'], ['#mini', '::before'], ['#now']].map(([s, x]) => { const c = getComputedStyle(document.querySelector(s), x); return c.transitionProperty.includes('background-image') && c.transitionDuration.includes('0.9s'); }); });
      assert(images.every(Boolean), 'every layer fades together ' + images);
      const same = await a.p.evaluate(async () => { const w = glow.url; const c = await glow.make(w), d = await glow.make(w); return c === d; }); assert(same, 'pictures are reused');
      // White text must stay readable on the brightest spot, for covers of every hue as well as plain white, black and grey.
      const worst = await a.p.evaluate(async () => {
        const out = [], lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
        for (const fill of [...Array(12)].map((_, i) => `hsl(${i * 30},95%,55%)`).concat('#fff', '#000', '#777')) {
          const k = document.createElement('canvas'); k.width = k.height = 48; const x = k.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, 48, 48);
          const i = await loadImage(URL.createObjectURL(await glow.paint(palette(k), 206, 458))), o = document.createElement('canvas'); o.width = 206; o.height = 458; const y = o.getContext('2d'); y.drawImage(i, 0, 0);
          const d = y.getImageData(0, 0, 206, 458).data; let top = 0; for (let n = 0; n < d.length; n += 4) top = Math.max(top, .2126 * lin(d[n]) + .7152 * lin(d[n + 1]) + .0722 * lin(d[n + 2]));
          out.push([fill, 1.05 / (top + .05)]);
        }
        return out.sort((p, q) => p[1] - q[1])[0];
      });
      console.log('     lowest contrast', worst[0], worst[1].toFixed(1)); assert(worst[1] >= 7, 'contrast ' + worst);
      a.s.json = '{"home":["recent"],"glow":"off"}'; await a.p.evaluate(async () => { themeChecked = 0; await loadTheme(); }); assert.equal(await bg(), '', 'the live theme can turn it off');
      return a;
    },
    async glowFallback() {
      const a = await app(phone, true); await a.p.route('**/i.scdn.co/**', r => r.abort());
      await a.p.waitForSelector('.row'); await a.p.locator('.row').first().click(); await a.p.waitForSelector('#mini:not([hidden])'); await a.p.waitForTimeout(400);
      assert.equal(await a.p.evaluate(() => document.body.className.includes('tinted')), false); a.s.errors = a.s.errors.filter(e => !/ERR_FAILED/.test(e)); return a;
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
    catch (e) { bad++; console.log('FAIL', n, e.message.split('\n').slice(0, 40).join('\n  ')); }
  }));
  await close(); process.exit(bad ? 1 : 0);
})();
