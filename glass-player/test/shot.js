// Screenshots one screen. Run: node test/shot.js <out.png> <home|artist|search|library|playlist|liked|login|now|menu|create> [width height]
const [out, page, w = 393, h = 852] = process.argv.slice(2);
(async () => {
  const { app, close } = await require('./mock')();
  const { p, s } = await app({ width: +w, height: +h }, page !== 'login'), wide = +w > +h;
  await p.evaluate(x => setInsets(...x), wide ? [0, 0, 20, 47] : [47, 0, 34, 0]);
  if (page !== 'login') {
    await p.waitForSelector('.row'); await p.locator('.row').first().click(); await p.waitForSelector('#mini:not([hidden])');
    if (page === 'artist') await p.evaluate(() => go('artist', state.item.artists[0]));
    else if (page === 'playlist') { await p.evaluate(async () => go('playlist', (await read('/me/playlists', { limit: 50 })).items[0])); }
    else if (page === 'search') { await p.evaluate(() => { last.q = 'glass'; go('search'); }); }
    else if (page === 'now' || page === 'menu') { await p.evaluate(() => document.querySelector('#now').classList.add('open')); if (page === 'menu') await p.evaluate(() => trackMenu(state.item)); }
    else if (page !== 'home') await p.evaluate(x => go(x), page);
  }
  await p.waitForTimeout(900); await p.screenshot({ path: out });
  if (s.errors.length) console.log('PAGE ERRORS', s.errors);
  await close();
})();
