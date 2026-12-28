// Phone side: reads tilt, sends steering. Works held flat or upright, either landscape way round.
import { Pad } from './net.js';
const $ = s => document.querySelector(s), code = (new URLSearchParams(location.search).get('r') || '').toUpperCase(), D = Math.PI / 180; let pad, g = null, zero = null, cur = { r: 0, p: 0 }, live = false, lock;
if (!/^[A-Z2-9]{5}$/.test(code)) { $('#ask').hidden = false; $('#start').hidden = true; } $('#go').addEventListener('submit', e => { e.preventDefault(); location.search = '?r=' + encodeURIComponent($('#c').value.trim().toUpperCase()); });
const angle = () => ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0);
function onTilt(e) {
  if (e.beta == null || e.gamma == null) return; if (!g) $('#msg').hidden = true; const b = e.beta * D, c = e.gamma * D; // gravity in phone axes, then turned to match the screen
  const x = Math.cos(b) * Math.sin(c), y = -Math.sin(b), z = -Math.cos(b) * Math.cos(c), a = angle() * D, s = Math.sin(a), k = Math.cos(a); g = { x: x * k - y * s, y: x * s + y * k, z }; 
}
// steer = roll of the screen's long axis against the horizon; climb = tipping the top edge toward or away from you
const read = () => ({ r: Math.asin(Math.max(-1, Math.min(1, g.x))), p: Math.atan2(-g.y, -g.z) });
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); function center() { if (g) { zero = read(); cur = { r: 0, p: 0 }; navigator.vibrate?.(18); } }
$('#start').addEventListener('click', async () => {
  // ask for everything while the tap still counts as a user gesture; only the missing tilt data itself is treated as a failure
  const full = document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => { }), ask = window.DeviceOrientationEvent?.requestPermission?.()?.catch(() => 'denied'); let denied = false;
  if (!window.isSecureContext) return fail('Tilt needs a secure link. Open the https address shown on the big screen.');
  denied = ask ? await Promise.race([ask, new Promise(r => setTimeout(r, 20000))]) === 'denied' : false; addEventListener('deviceorientation', onTilt); try { await Promise.race([full, new Promise(r => setTimeout(r, 1200))]); await screen.orientation?.lock?.('landscape'); } catch { } wake(); document.body.dataset.s = 'fly'; pad ||= new Pad(code, { link(ok) { live = ok; $('#link').textContent = ok ? 'Connected' : 'Looking for the big screen'; document.body.classList.toggle('on', ok); if (ok) setTimeout(center, 350); }, msg(m) { if (m.t === 'crash') navigator.vibrate?.([90, 40, 160]); if (m.t === 'center') center(); if (m.t === 'state') $('#where').textContent = m.s === 'fly' ? m.name : m.s === 'load' ? 'Loading ' + (m.name || '') : 'Pick a place on the big screen'; } });
  setTimeout(() => { if (!g) fail(denied ? 'Motion access was turned down. Reload this page and choose Allow.' : 'This phone is not sending tilt data. In Chrome, open Site settings and allow Motion sensors, then reload.'); else if (!zero) center(); }, 1600);
});
const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { } }; document.addEventListener('visibilitychange', () => { if (!document.hidden && document.body.dataset.s === 'fly') wake(); });
screen.orientation?.addEventListener('change', () => setTimeout(center, 450)); $('#center').addEventListener('click', center);
function fail(t) { $('#msg').textContent = t; $('#msg').hidden = false; }
const horizon = $('#hz'); let lastSend = 0; (function loop(t) { requestAnimationFrame(loop); if (!g || !zero || document.body.dataset.s !== 'fly') return; const v = read(), r = wrap(v.r - zero.r) / (32 * D), p = wrap(v.p - zero.p) / (26 * D), c = x => Math.max(-1, Math.min(1, x)); cur.r += (c(r) - cur.r) * .45; cur.p += (c(p) - cur.p) * .45; horizon.style.transform = `translateY(${cur.p * 16}vh) rotate(${-cur.r * 30}deg)`; if (t - lastSend > 24 && pad) { lastSend = t; pad.tilt(cur.r, cur.p); } })(0);
window.__pad = { get v() { return cur; }, center };
