# Lilt

(The folder, package name and login callback keep the working name "glass player", so updates install over older copies.)

A personal Android player for Spotify Premium. Browsing and controls use the Spotify Web API; the Spotify app on the phone plays the sound.

- `app/src/main/assets/www` is the interface, plain JS and CSS with no build step:
  - `api.js` login and requests, `icons.js` icon shapes, `core.js` building blocks, theme and page switching, `boot.js` start-up
  - `home.js` + `home.css` home and artist pages, song rows, cards
  - `browse.js` + `browse.css` login, search, library, song lists, new playlist
  - `player.js` + `player.css` mini player, now playing, queue, devices, menus
  - `base.css` colors, font and sizes (1rem is 10 points of a 393-point-wide phone), `wide.css` sideways and tablet layout
- `MainActivity.kt` hosts it and handles the login callback, waking Spotify, and screen insets.
- `theme/` is the live look. The app downloads `theme.css` and `theme.json` from this public repository when it opens, so pushing a change there restyles it without a new APK. An empty `theme.css` keeps the built-in look. `theme.json` sets which home sections show and in what order (`artist`, `popular`, `recent`, `playlists`). The app keeps the last good theme if the files are missing or broken.
- Lyrics are not included: Spotify's developer policy does not allow them alongside its API.

Build: put `spotifyClientId=...` in `local.properties` (register `glassplayer://callback` as the redirect URI), then `./gradlew assembleRelease`.
Test: `node test/ui.test.js` (needs Playwright). Picture of one screen: `node test/shot.js out.png home` (add `915 412` for sideways).

`glow.js` lights the background from the current song's cover (WebGL, one picture per song, kept for the last five). Without a readable cover the normal background stays. `"glow": "off"` in `theme/theme.json` turns it off for installed copies.
