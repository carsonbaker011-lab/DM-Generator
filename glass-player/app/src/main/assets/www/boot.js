'use strict';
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

const saved = store.get('theme2');
if (saved) applyTheme(saved);
loadTheme();
if (auth.signedIn()) { render(); poll(); } else go('login');
