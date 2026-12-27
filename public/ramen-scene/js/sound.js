// Rain you can hear, synthesised: filtered noise for the downpour, short pings for drips.
export function makeSound() {
  let ctx, out, hiss, low, on = false, amount = 1, timer;
  const start = () => {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; for (let i = 0; i < 4000; i++) d[i] = d[i] * i / 4000 + d[len - 4000 + i] * (1 - i / 4000); }
    const layer = (type, f, q, g) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = buf; s.loop = true; s.loopEnd = 4 - 4000 / ctx.sampleRate; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = g; s.connect(b).connect(a).connect(out); s.start(); return a; };
    hiss = layer('bandpass', 5200, 0.35, 0.09); low = layer('lowpass', 420, 0.3, 0.32);
    const drip = () => { timer = setTimeout(drip, 60 + Math.random() * 340); if (!on || document.hidden) return; const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime, f = 900 + Math.random() * 1700; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.05); g.gain.setValueAtTime(0.02 + Math.random() * 0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); p.pan.value = Math.random() * 1.6 - 0.8; o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + 0.1); };
    drip();
  };
  const apply = () => { if (ctx) { const t = ctx.currentTime; out.gain.linearRampToValueAtTime(on ? 1 : 0, t + 0.4); hiss.gain.linearRampToValueAtTime(0.012 + amount * 0.1, t + 0.2); low.gain.linearRampToValueAtTime(0.05 + amount * 0.34, t + 0.2); } };
  return { level(v) { amount = v; apply(); }, async toggle() { if (!ctx) start(); await ctx.resume(); on = !on; apply(); return on; } };
}
