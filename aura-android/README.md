# Aura

Android screen saver that shows Spotify's current song with synced lyrics over a slow charcoal and cyan gradient.

- `AuraDream` is the screen saver, `PreviewActivity` shows the same view on demand, `SetupActivity` walks through permissions.
- `NowPlaying` follows Spotify's media session. Android only allows that with notification access, so `MediaAccess` is a listener that never looks at notifications.
- `LyricsRepo` searches lrclib.net by title and artist and caches results.
- Always mode: Android only runs screen savers while charging, so `MediaAccess` also opens `AlwaysActivity` when the screen goes off while Spotify plays. It needs "display over other apps", and skips pockets (proximity sensor) and low battery.
- `GlassRenderer` draws the lyrics as jelly glass. `GlassTexture` packs each line's shape and thickness into a texture and `res/raw/glass_frag.glsl` lights it.
- Colors live in `res/raw/aura_frag.glsl` (background), `glass_frag.glsl` (lyrics) and `OverlayView` (other text).

Build: `./gradlew assembleRelease`. Test: `./gradlew testReleaseUnitTest` (renders layouts to `app/build/shots`).
