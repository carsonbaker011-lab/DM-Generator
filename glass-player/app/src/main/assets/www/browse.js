'use strict';
// Login, search, library, song lists and making a playlist.

const LOOK_FOR = [['track', 'Songs'], ['artist', 'Artists'], ['album', 'Albums'], ['playlist', 'Playlists']];
let last = { q: '', kind: 'track' };

/** Searches are kept on this phone only, newest first. */
const searches = {
  all: () => store.get('searches') || [],
  add(q) { if (q) store.set('searches', [q, ...this.all().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 6)); },
  remove(q) { store.set('searches', this.all().filter(x => x !== q)); },
};

/** One line of a list: picture, name, a dimmer second column, chevron. */
const lineItem = (pic, name, sub, click) => el('button.item', { onclick: click }, pic, el('b', null, name), el('span', null, sub), icon('chevron-right'));
const lineTable = rows => el('.table', null, rows);
const listItem = p => lineItem(art(p.images, 30), p.name, total(p) == null ? 'Playlist' : count(total(p), 'song'), () => go('playlist', p));

Object.assign(PAGES, {
  async login() {
    store.del('searches'); // the next person to log in should not see them
    return [el('.login', null, el('span.logo', null, icon('logo')), el('h1', null, 'Glass'), el('p', null, 'Your Spotify music, in glass.'),
      el('button.solid', { onclick: () => auth.begin().catch(fail) }, 'Log in with Spotify'),
      el('small', null, 'Needs Spotify Premium. Glass is not made by Spotify.'))];
  },

  async search() {
    const out = el('.results');
    let kind = last.kind, timer, n = 0;
    const start = async id => {
      const before = searches.all();
      const recent = before.length ? section('Recent searches', lineTable(before.map(q => el('.item', null,
        el('button.again', { onclick: () => { input.value = q; run(); } }, icon('search'), el('b', null, q)),
        button('Remove ' + q, 'x', () => { searches.remove(q); run(); }, 'drop'))))) : [];
      out.replaceChildren(...recent);
      const d = await read('/me/playlists', { limit: 50 }).catch(() => null), p = d ? d.items.filter(Boolean).slice(0, 6) : [];
      if (id !== n) return;
      if (p.length) out.append(...section('Your playlists', lineTable(p.map(listItem))));
      else if (!before.length) out.append(el('p.hint', null, 'Find songs, artists, albums and playlists.'));
    };
    const run = async () => {
      const q = input.value.trim(), id = ++n;
      clearTimeout(timer);
      last = { q, kind };
      clear.hidden = !input.value;
      if (!q) return start(id);
      try {
        const d = (await read('/search', { q, type: kind, limit: 10 }))[kind + 's'].items.filter(Boolean);
        if (id !== n) return;
        out.replaceChildren(!d.length ? el('p.hint', null, 'Nothing found for "' + q + '".') : kind === 'track' ? songs(d) : lineTable(d.map(x =>
          kind === 'artist' ? lineItem(art(x.images, 30, '.circle'), x.name, 'Artist', () => go('artist', x))
            : kind === 'album' ? lineItem(art(x.images, 30), x.name, names(x), () => go('album', x)) : listItem(x))));
        markLiked();
      } catch (e) { if (id === n) fail(e); }
    };
    const input = el('input', { type: 'search', placeholder: 'Songs, artists, albums', value: last.q, 'aria-label': 'Search',
      oninput: () => { clear.hidden = !input.value; clearTimeout(timer); timer = setTimeout(run, 400); },
      onkeydown: e => { if (e.key === 'Enter') { searches.add(input.value.trim()); run(); input.blur(); } } });
    const clear = button('Clear', 'x', () => { input.value = ''; run(); input.focus(); }, 'clear');
    const chips = el('.chips', null, LOOK_FOR.map(([k, label]) => el('button' + (k === kind ? '.on' : ''), { 'aria-pressed': k === kind, onclick: e => {
      kind = k; chips.querySelectorAll('button').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); run(); } }, label)));
    // Using a result is what makes a search worth remembering, not every pause while typing.
    out.addEventListener('click', () => { if (last.q && last.q === input.value.trim()) searches.add(last.q); }, true);
    run();
    return [el('label.field', null, icon('search'), input, clear), chips, out];
  },

  async library() {
    const [p, a, s] = await Promise.all([read('/me/playlists', { limit: 50 }), read('/me/following', { type: 'artist', limit: 50 }).catch(() => null),
      read('/me/tracks', { limit: 50, offset: 0 }).catch(() => null)]);
    const artists = a ? a.artists.items.filter(Boolean) : [];
    return [...section('Your library', lineTable([lineItem(el('span.art.mine', null, icon('heart', true)), 'Liked songs', s ? count(s.total, 'song') : '', () => go('liked')), ...p.items.filter(Boolean).map(listItem)])),
      ...(artists.length ? section('Artists you follow', el('.faces', null, artists.map(x => el('button.face', { onclick: () => go('artist', x) }, art(x.images, 60, '.circle'), el('span', null, x.name))))) : [])];
  },

  liked: () => paged({ name: 'Liked songs', label: 'Your library' }, null, o => read('/me/tracks', { limit: 50, offset: o }), i => i.track),
  playlist: p => paged({ name: p.name, images: p.images, total: total(p), label: p.owner && p.owner.display_name ? 'Playlist by ' + p.owner.display_name : 'Playlist' },
    p.uri, o => read('/playlists/' + p.id + '/items', { limit: 100, offset: o }), i => i.item || i.track),
  album: a => paged({ name: a.name, images: a.images, label: names(a) || 'Album', total: a.total_tracks, year: (a.release_date || '').slice(0, 4) },
    a.uri, o => read('/albums/' + a.id + '/tracks', { limit: 50, offset: o }), t => ({ ...t, album: a })),

  async create() {
    const error = el('p.error', { role: 'alert' });
    const input = el('input', { type: 'text', maxLength: 100, placeholder: 'Playlist name', 'aria-label': 'Playlist name', autocomplete: 'off',
      oninput: () => { error.textContent = ''; } });
    const send = el('button.solid', { type: 'submit' }, 'Create');
    const submit = async e => {
      e.preventDefault();
      const name = input.value.trim();
      if (send.disabled) return;
      if (!name) { error.textContent = 'Give your playlist a name first.'; input.focus(); return; }
      send.disabled = true; send.textContent = 'Creating'; error.textContent = '';
      try {
        const made = await api('POST', '/me/playlists', null, { name, public: false });
        [...cache.keys()].filter(k => k.startsWith('/me/playlists')).forEach(k => cache.delete(k));
        if (!form.isConnected) return toast(name + ' was created.');
        stack.pop(); // so that back does not return to the empty form
        go('playlist', made);
      } catch (x) {
        // A login from before this page existed does not include the permission.
        if (x.status === 403) error.textContent = 'Spotify did not allow this. Log out and in again, then try once more.';
        else if (x instanceof ApiError && auth.signedIn()) error.textContent = x.message;
        else fail(x);
      }
      send.disabled = false; send.textContent = 'Create';
    };
    const form = el('form.make', { onsubmit: submit }, el('label.field', null, input), error, send,
      el('p.note', null, 'It stays off your public profile. Add songs to it in the Spotify app.'));
    return section('Create a playlist', form);
  },
});

/** The card at the top of a song list. Without a picture (liked songs) it shows a heart. */
function lead(info, line, request) {
  return el('.lead', null,
    info.images && info.images.length ? art(info.images, 205, '.cover') : el('span.cover.none', null, icon(info.images ? 'disc-3' : 'heart', !info.images)),
    el('.about', null, el('small', null, info.label), el('h2' + (info.name.length > 16 ? '.long' : ''), null, info.name), line && el('span.line', null, line),
      request && el('.lead-btns', null, button('Play', 'play', () => play(request()), 'play', true), el('button.pill', { onclick: () => shufflePlay(request()) }, 'Shuffle'))));
}

async function paged(info, context, load, unwrap) {
  const facts = n => [n != null && count(n, 'song'), info.year].filter(Boolean).join(', ');
  let first;
  try { first = await load(0); } catch (e) {
    if (!context || (e.status !== 403 && e.status !== 404)) throw e;
    // Spotify hides the songs of some playlists from outside apps, but they still play.
    return [lead(info, facts(info.total), () => ({ context_uri: context })), el('p.hint', null, 'Spotify does not show this list to other apps, but you can still play it.')];
  }
  const all = first.items.map(unwrap).filter(Boolean), box = el('.songs', null, songs(all, context));
  const request = () => context ? { context_uri: context } : { uris: all.slice(0, 100).map(t => t.uri) };
  const top = lead(info, facts(first.total), all.length ? request : null);
  let offset = first.items.length;
  const more = el('button.more-songs', { onclick: async () => {
    more.disabled = true;
    try {
      const d = await load(offset);
      offset += d.items.length;
      all.push(...d.items.map(unwrap).filter(Boolean));
      box.replaceChildren(songs(all, context));
      markLiked();
      if (!d.next) more.remove();
    } catch (e) { fail(e); }
    more.disabled = false;
  } }, 'Show more');
  return [top, all.length ? box : el('p.hint', null, 'No songs here yet.'), first.next && more];
}
