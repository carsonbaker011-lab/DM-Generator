// Tiny relay: passes messages between one monitor and its phone in the same room. Nothing is stored.
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
const rooms = globalThis.__rooms ||= new Map();
export function attach(server, filter = () => true) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
  server.on('upgrade', (req, sock, head) => { if (filter(req)) wss.handleUpgrade(req, sock, head, ws => join(ws, req)); });
}
function join(ws, req) {
  const q = new URL(req.url, 'http://x').searchParams, id = (q.get('room') || '').toUpperCase(), role = q.get('role') === 'host' ? 'host' : 'pad';
  if (!/^[A-Z2-9]{5}$/.test(id)) return ws.close(1008, 'bad room');
  let r = rooms.get(id); if (!r) { if (rooms.size > 500) return ws.close(1013); rooms.set(id, r = { host: new Set(), pad: new Set() }); }
  if (r[role].size >= 4) return ws.close(1013); r[role].add(ws); let n = 0; const iv = setInterval(() => n = 0, 1000);
  ws.on('message', d => { if (++n > 90) return; const s = d.toString(); for (const o of r[role === 'host' ? 'pad' : 'host']) if (o.readyState === 1) o.send(s); });
  const end = () => { clearInterval(iv); r[role].delete(ws); if (!r.host.size && !r.pad.size && rooms.get(id) === r) rooms.delete(id); }; ws.on('close', end); ws.on('error', end);
}
const server = createServer((_, res) => { res.statusCode = 426; res.end('WebSocket only'); }); attach(server);
export default server;
