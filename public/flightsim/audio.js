/* Every sound is synthesised: engine, wind, tyres, warnings and callouts. */
class Sound {
  constructor() { this.on = true; this.said = 0; }
  start() {
    if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), m = this.m = c.createGain(); m.gain.value = 0; const cp = c.createDynamicsCompressor(); m.connect(cp); cp.connect(c.destination);
    const nb = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(m); s.start(); return { f: fl.frequency, g: g.gain }; };
    const osc = (t, dest) => { const o = c.createOscillator(); o.type = t; const g = c.createGain(); g.gain.value = 0; o.connect(g); g.connect(dest); o.start(); return { f: o.frequency, g: g.gain }; };
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.lp.connect(m); this.e = [osc('sawtooth', this.lp), osc('square', this.lp), osc('triangle', this.lp)]; this.whine = osc('sine', m); this.w2 = osc('triangle', m);
    this.wind = noise('bandpass', 500, .5); this.jet = noise('lowpass', 300, .4); this.roll = noise('lowpass', 110, 1); this.rain = noise('highpass', 2600, .3); this.horn = osc('square', m); this.horn.f.value = 430;
  }
  set(p, v, t = .08) { p.setTargetAtTime(v, this.c.currentTime, t); }
  update(a, jet, inside, active, wx) {
    if (!this.c) return; const S = this.set.bind(this); S(this.m.gain, this.on && active ? .8 : 0, .15); const e = a.crashed ? 0 : a.eng, v = a.V || 0, k = inside ? .75 : 1;
    if (jet) { for (const o of this.e) S(o.g, 0); S(this.jet.f, 220 + e * 900 + (e > .93 ? 700 : 0)); S(this.jet.g, a.crashed ? 0 : (.10 + e * .5 + (e > .93 ? .3 : 0)) * k); S(this.whine.f, 1500 + e * 2700); S(this.whine.g, a.crashed ? 0 : .012 * (1 - e * .4)); S(this.w2.f, 740 + e * 1360); S(this.w2.g, a.crashed ? 0 : .012); }
    else { const f = (650 + e * 2050) / 60 * 2 * (1 + v * .0012); S(this.e[0].f, f, .05); S(this.e[1].f, f * .5, .05); S(this.e[2].f, f * 2.01, .05); const g = a.crashed ? 0 : (.10 + e * .17) * k; S(this.e[0].g, g); S(this.e[1].g, g * .55); S(this.e[2].g, g * .7); S(this.lp.frequency, (inside ? 260 : 420) + e * 700); S(this.whine.g, 0); S(this.w2.g, 0); S(this.jet.f, 300); S(this.jet.g, a.crashed ? 0 : e * .13); }
    S(this.wind.f, 260 + v * 5); S(this.wind.g, a.crashed ? 0 : Math.min(.5, (v / 170) ** 2 * .7 + .01 + a.flaps * .03 * Math.min(1, v / 40))); S(this.roll.g, a.wheels ? Math.min(.7, a.gs / 45) : 0, .03); S(this.rain.g, wx.rain ? .07 : 0); S(this.horn.g, a.stalled && !a.crashed && Math.sin(this.c.currentTime * 26) > -.4 ? .035 : 0, .01);
  }
  burst(type, f0, f1, dur, vol, q = .8) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(g); g.connect(this.m); s.start(); s.stop(t + dur); }
  tone(fs, dur = .16, vol = .12, type = 'triangle') { if (!this.c || !this.on) return; const c = this.c; fs.forEach((q, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * dur * .6; o.type = type; o.frequency.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + dur * 1.6); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + dur * 1.7); }); }
  ui() { this.tone([620], .05, .04); } ok() { this.tone([520, 780], .09, .07); } ring() { this.tone([660, 990, 1320], .13, .1); } win() { this.tone([523, 659, 784, 1047], .2, .12); }
  chirp() { this.burst('bandpass', 1900, 900, .22, .5, 3); } boom() { this.burst('lowpass', 900, 40, 1.8, 1.6); } splash() { this.burst('bandpass', 1200, 200, 1.4, 1.2); } thunder() { setTimeout(() => this.burst('lowpass', 260, 40, 3.2, 1.3), 500 + Math.random() * 1500); } motor() { this.burst('bandpass', 420, 520, .9, .22, 9); }
  say(s) { const t = performance.now(); if (!this.on || t - this.said < 700) return; this.said = t; try { const u = new SpeechSynthesisUtterance(s); u.rate = 1.15; u.pitch = .8; u.volume = .8; speechSynthesis.speak(u); } catch (e) {} }
}
