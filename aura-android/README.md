# Aura

Android screen saver that shows Spotify's current song with synced lyrics over a slow charcoal and cyan gradient.

- `AuraDream` is the screen saver, `PreviewActivity` shows the same view on demand, `SetupActivity` walks through permissions.
- `NowPlaying` follows Spotify's media session. Android only allows that with notification access, so `MediaAccess` is an empty listener.
- `LyricsRepo` searches lrclib.net by title and artist and caches results.
- Colors live in `res/raw/aura_frag.glsl` (background) and `OverlayView` (text).

Build: `./gradlew assembleRelease`. Test: `./gradlew testReleaseUnitTest` (renders layouts to `app/build/shots`).
