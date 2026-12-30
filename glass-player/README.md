# Glass Player

A personal Android player for Spotify Premium. Browsing and controls use the Spotify Web API; the Spotify app on the phone plays the sound.

- `app/src/main/assets/www` is the interface: `api.js` (login and requests), `app.js` (pages and player), `app.css` (base look).
- `MainActivity.kt` hosts it and handles the login callback, waking Spotify, and screen insets.
- `theme/` is the live look. The app downloads `theme.css` and `theme.json` from this public repository when it opens, so pushing a change there restyles it without a new APK. `theme.json` sets which home sections show and in what order (`artist`, `popular`, `recent`, `playlists`). The app keeps the last good theme if the files are missing or broken.
- Lyrics are not included: Spotify's developer policy does not allow them alongside its API.

Build: put `spotifyClientId=...` in `local.properties` (register `glassplayer://callback` as the redirect URI), then `./gradlew assembleRelease`.
Test: `node test/ui.test.js` (needs Playwright).
