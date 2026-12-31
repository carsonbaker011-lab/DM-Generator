'use strict';
// Spotify login (PKCE, so no secret is involved) and Web API calls.

// Android web engines older than Chrome 86 do not have this.
if (!Element.prototype.replaceChildren) Element.prototype.replaceChildren = function (...nodes) { this.textContent = ''; this.append(...nodes); };

const REDIRECT = 'glassplayer://callback';
const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-recently-played user-top-read ' +
  'user-library-read user-library-modify user-follow-read user-follow-modify playlist-read-private playlist-read-collaborative ' +
  'playlist-modify-private playlist-modify-public';

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
  del(k) { localStorage.removeItem(k); },
};

class ApiError extends Error {
  constructor(status, message, reason) { super(message); this.status = status; this.reason = reason; }
}

const b64 = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));

const auth = {
  signedIn: () => !!store.get('tokens'),
  signOut() { store.del('tokens'); },

  async begin() {
    const verifier = random(64), state = random(16);
    store.set('pkce', { verifier, state });
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    Native.openUrl('https://accounts.spotify.com/authorize?' + new URLSearchParams({
      client_id: Native.clientId(), response_type: 'code', redirect_uri: REDIRECT, state, scope: SCOPES,
      code_challenge_method: 'S256', code_challenge: b64(new Uint8Array(hash)),
    }));
  },

  async finish(url) {
    const q = new URLSearchParams(url.split('?')[1] || ''), pkce = store.get('pkce');
    if (!pkce || q.get('state') !== pkce.state) return false; // not a login this app started
    store.del('pkce');
    if (!q.get('code')) throw new ApiError(0, q.get('error') === 'access_denied' ? 'Login was cancelled.' : 'Spotify could not log you in.');
    await this.token({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: REDIRECT, code_verifier: pkce.verifier });
    return true;
  },

  async token(fields) {
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST', body: new URLSearchParams({ ...fields, client_id: Native.clientId() }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (d.error === 'invalid_grant') this.signOut();
      throw new ApiError(r.status, d.error_description || 'Spotify login failed.', d.error);
    }
    const old = store.get('tokens') || {};
    store.set('tokens', { access: d.access_token, refresh: d.refresh_token || old.refresh, expires: Date.now() + (d.expires_in - 60) * 1000 });
  },

  async access(force) {
    const t = store.get('tokens');
    if (!t) throw new ApiError(401, 'Please log in.');
    if (!force && Date.now() < t.expires) return t.access;
    // One refresh at a time: Spotify replaces the refresh token, so a second would fail.
    this.busy = this.busy || this.token({ grant_type: 'refresh_token', refresh_token: t.refresh }).finally(() => { this.busy = null; });
    await this.busy;
    return store.get('tokens').access;
  },
};

let blockedUntil = 0;
async function api(method, path, query, body) {
  if (Date.now() < blockedUntil) throw new ApiError(429, 'Spotify asked the app to slow down. Try again soon.');
  const q = query ? '?' + new URLSearchParams(query) : '';
  for (let attempt = 0; ; attempt++) {
    const r = await fetch('https://api.spotify.com/v1' + path + q, {
      method, headers: { Authorization: 'Bearer ' + await auth.access(attempt > 0), ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    if (r.status === 401 && attempt === 0) continue;
    if (r.status === 429) blockedUntil = Date.now() + (+r.headers.get('Retry-After') || 10) * 1000;
    const text = await r.text();
    let d = null;
    try { d = text ? JSON.parse(text) : null; } catch (e) { /* some player calls answer with plain text */ }
    if (r.ok) return d;
    const e = (d && d.error) || {};
    throw new ApiError(r.status, e.message || 'Spotify returned an error (' + r.status + ').', e.reason);
  }
}

const cache = new Map();
/** GET that is remembered for a few minutes, to stay well inside Spotify's request limits. */
function read(path, query, minutes = 5) {
  const key = path + JSON.stringify(query || {}), hit = cache.get(key);
  if (hit && Date.now() < hit.until) return hit.value;
  const value = api('GET', path, query);
  cache.set(key, { value, until: Date.now() + minutes * 60000 });
  value.catch(() => cache.delete(key));
  return value;
}
