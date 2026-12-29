package com.aura.dream

import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.service.notification.NotificationListenerService

/** Empty on purpose: having it enabled is what grants access to media sessions. */
class MediaAccess : NotificationListenerService()

data class Track(val title: String, val artist: String, val durationMs: Long)

/** Follows Spotify's media session. All calls and callbacks happen on the main thread. */
class NowPlaying(private val ctx: Context) {
    var track: Track? = null; private set
    var art: Bitmap? = null; private set
    var lyrics: List<LyricLine> = emptyList(); private set
    var playing = false; private set

    private val manager = ctx.getSystemService(MediaSessionManager::class.java)
    private val component = ComponentName(ctx, MediaAccess::class.java)
    private val main = Handler(Looper.getMainLooper())
    private var repo: LyricsRepo? = null
    private var controller: MediaController? = null
    private var state: PlaybackState? = null

    private val sessions = MediaSessionManager.OnActiveSessionsChangedListener { attach(it.orEmpty()) }
    private val callback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) = readMetadata(metadata)
        override fun onPlaybackStateChanged(s: PlaybackState?) = readState(s)
        override fun onSessionDestroyed() = attach(emptyList())
    }

    fun start() {
        if (repo != null) return
        repo = LyricsRepo(ctx)
        try {
            manager.addOnActiveSessionsChangedListener(sessions, component, main)
            attach(manager.getActiveSessions(component))
        } catch (e: SecurityException) {
            // Access not granted yet: the clock still shows.
        }
    }

    fun stop() {
        manager.removeOnActiveSessionsChangedListener(sessions)
        controller?.unregisterCallback(callback)
        controller = null
        repo?.close()
        repo = null
    }

    fun positionMs(): Long {
        val s = state ?: return 0
        val pos = if (!playing) s.position
            else s.position + ((SystemClock.elapsedRealtime() - s.lastPositionUpdateTime) * s.playbackSpeed).toLong()
        val max = track?.durationMs ?: 0
        return if (max > 0) pos.coerceIn(0, max) else pos.coerceAtLeast(0)
    }

    private fun attach(list: List<MediaController>) {
        val next = list.firstOrNull { it.packageName in SPOTIFY }
        if (next != null && next.sessionToken == controller?.sessionToken) return
        controller?.unregisterCallback(callback)
        controller = next
        next?.registerCallback(callback, main)
        readMetadata(next?.metadata)
        readState(next?.playbackState)
    }

    private fun readState(s: PlaybackState?) {
        state = s
        playing = s?.state == PlaybackState.STATE_PLAYING
    }

    private fun readMetadata(m: MediaMetadata?) {
        val title = m?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        val next = if (m == null || title.isBlank()) null else Track(
            title,
            m.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty(),
            m.getLong(MediaMetadata.METADATA_KEY_DURATION),
        )
        val newArt = m?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART) ?: m?.getBitmap(MediaMetadata.METADATA_KEY_ART)
        if (next != track) {
            track = next
            art = newArt
            lyrics = emptyList()
            if (next != null) repo?.load(next) { if (track == next) lyrics = it }
        } else if (newArt != null) art = newArt // artwork often arrives a moment later
    }

    private companion object {
        val SPOTIFY = setOf("com.spotify.music", "com.spotify.lite")
    }
}
