// Phone <-> monitor link. Two routes run at once: a direct WebRTC channel (lowest delay) and a WebSocket relay (always works).
import { Peer } from 'peerjs';
const PFX = 'skyglide-v1-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
const wsURL = (code, role) => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws?room=${code}&role=${role}`;
class Relay { // reconnecting websocket
  constructor(code, role, on) { this.u = wsURL(code, role); this.on = on; this.d = 700; this.want = true; this.open(); }
  open() { if (!this.want || this.ws) return; let w; try { w = new WebSocket(this.u); } catch { return; } this.ws = w; w.onopen = () => { this.d = 700; this.on('open'); }; w.onmessage = e => { try { this.on('msg', JSON.parse(e.data)); } catch { } }; w.onclose = () => { if (this.ws === w) this.ws = null; this.on('close'); if (this.want) { clearTimeout(this.tm); this.tm = setTimeout(() => this.open(), this.d); this.d = Math.min(this.d * 1.7, 12000); } }; w.onerror = () => { }; }
  send(m) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  pause() { this.want = false; clearTimeout(this.tm); if (this.ws) { const w = this.ws; this.ws = null; w.close(); } }
  resume() { if (!this.want) { this.want = true; this.d = 700; this.open(); } }
}
export class Host {
  constructor(code, cb) {
    this.code = code; this.cb = cb; this.last = -1e9; this.seq = -1; this.sid = null; this.conn = null; this.ok = false;
    this.relay = new Relay(code, 'host', (k, m) => { if (k === 'msg') this.recv(m, 'ws'); });
    this.peerUp(); this.iv = setInterval(() => { const live = performance.now() - this.last < 2500; if (live !== this.ok) { this.ok = live; cb.link(live); if (!live) this.relay.resume(); } if (this.direct && performance.now() - this.lastP2P > 2000) { this.direct = false; this.relay.resume(); } this.send({ t: 'hb' }); }, 700);
  }
  peerUp() { try { const p = this.peer = new Peer(PFX + this.code, { debug: 0 }); p.on('connection', c => { this.conn = c; c.on('data', m => this.recv(m, 'p2p')); c.on('close', () => { if (this.conn === c) { this.conn = null; this.direct = false; this.relay.resume(); } }); }); p.on('disconnected', () => setTimeout(() => { if (!p.destroyed) p.reconnect(); }, 2000)); p.on('error', () => { }); } catch { } }
  recv(m, via) { if (!m || typeof m !== 'object') return; const now = performance.now(); if (via === 'p2p') { this.lastP2P = now; if (!this.direct) { this.direct = true; setTimeout(() => this.direct && this.relay.pause(), 1500); } } this.last = now; if (!this.ok) { this.ok = true; this.cb.link(true); this.send({ t: 'hb' }); }
    if (m.t === 'c') { if (m.id !== this.sid) { this.sid = m.id; this.seq = -1; } if (m.n <= this.seq) return; this.seq = m.n; if (Number.isFinite(m.r) && Number.isFinite(m.p)) this.cb.tilt(m.r, m.p); } }
  send(m) { if (this.conn && this.conn.open) { try { this.conn.send(m); } catch { } } if (!this.direct) this.relay.send(m); }
}
export class Pad {
  constructor(code, cb) { this.code = code; this.cb = cb; this.id = Math.random().toString(36).slice(2, 9); this.n = 0; this.heard = -1e9; this.ok = false; this.relay = new Relay(code, 'pad', (k, m) => { if (k === 'msg') this.recv(m); }); this.dial(); setInterval(() => { const live = performance.now() - this.heard < 3000; if (live !== this.ok) { this.ok = live; cb.link(live); } if (this.direct && performance.now() - this.heardP > 2500) { this.direct = false; this.relay.resume(); } if (!this.conn || !this.conn.open) { if (performance.now() - (this.dialed || 0) > 6000) this.dial(); } }, 600); }
  dial() { this.dialed = performance.now(); try { if (!this.peer || this.peer.destroyed) { this.peer = new Peer({ debug: 0 }); this.peer.on('error', () => { }); this.peer.on('disconnected', () => setTimeout(() => !this.peer.destroyed && this.peer.reconnect(), 1500)); this.peer.on('open', () => this.dial2()); } else if (this.peer.open) this.dial2(); } catch { } }
  dial2() { if (this.conn) try { this.conn.close(); } catch { } const c = this.conn = this.peer.connect(PFX + this.code, { reliable: false, serialization: 'json' }); c.on('data', m => { this.heardP = performance.now(); if (!this.direct) { this.direct = true; setTimeout(() => this.direct && this.relay.pause(), 1500); } this.recv(m); }); c.on('close', () => { this.direct = false; this.relay.resume(); }); c.on('error', () => { }); }
  recv(m) { this.heard = performance.now(); if (!this.ok) { this.ok = true; this.cb.link(true); } if (m && m.t !== 'hb') this.cb.msg(m); }
  tilt(r, p) { const m = { t: 'c', id: this.id, n: ++this.n, r: +r.toFixed(3), p: +p.toFixed(3) }; if (this.conn && this.conn.open) { try { this.conn.send(m); } catch { } } if (!this.direct && this.n % 2 === 0) this.relay.send(m); }
}
