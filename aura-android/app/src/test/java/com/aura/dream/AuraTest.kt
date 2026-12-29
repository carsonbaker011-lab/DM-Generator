package com.aura.dream

import android.graphics.*
import android.media.MediaMetadata
import android.media.session.*
import android.os.SystemClock
import android.view.View
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.*
import org.robolectric.annotation.*
import org.robolectric.Shadows.shadowOf
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w412dp-h915dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AuraTest {
    private val app get() = RuntimeEnvironment.getApplication()

    @Test fun parsesLrc() {
        val l = Lrc.parse("[ar:X]\n[00:10.50]<00:10.50>One\n[00:05.2][01:00]Two\n[00:20.123]\njunk")
        assertEquals(listOf(5200L, 10500L, 20123L, 60000L), l.map { it.ms })
        assertEquals(listOf("Two", "One", "", "Two"), l.map { it.text })
        assertEquals(-1, Lrc.indexAt(l, 100)); assertEquals(1, Lrc.indexAt(l, 10500)); assertEquals(3, Lrc.indexAt(l, 99999))
    }

    @Test fun picksClosestSyncedMatch() {
        val j = """[{"duration":200,"syncedLyrics":null},{"duration":230,"syncedLyrics":"[00:01.00]far"},{"duration":201,"syncedLyrics":"[00:01.00]near"}]"""
        assertEquals("[00:01.00]near", LyricsRepo.pick(j, 200_000)); assertNull(LyricsRepo.pick(j, 100_000))
        assertEquals("Song", LyricsRepo.cleanTitle("Song (feat. Someone) - 2011 Remaster"))
    }

    @Test fun followsSpotifyOnly() {
        val mgr = app.getSystemService(MediaSessionManager::class.java)
        fun ctl(pkg: String, title: String) = MediaController(app, MediaSession(app, pkg).sessionToken).also {
            shadowOf(it).setPackageName(pkg)
            shadowOf(it).setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, "A").putLong(MediaMetadata.METADATA_KEY_DURATION, 200_000).build())
            shadowOf(it).setPlaybackState(PlaybackState.Builder().setState(PlaybackState.STATE_PLAYING, 30_000, 1f, SystemClock.elapsedRealtime()).build())
        }
        shadowOf(mgr).addController(ctl("com.other", "No"))
        shadowOf(mgr).addController(ctl("com.spotify.music", "Yes"))
        val n = NowPlaying(app); n.start()
        assertEquals("Yes", n.track?.title); assertTrue(n.playing)
        SystemClock.setCurrentTimeMillis(SystemClock.uptimeMillis() + 5000)
        assertTrue("pos ${n.positionMs()}", n.positionMs() in 34_900..36_000)
        n.stop()
    }

    @Test fun screensOpen() {
        val a = Robolectric.buildActivity(SetupActivity::class.java).setup().get()
        shot(a.window.decorView, "setup", 412, 1080)
        Robolectric.buildActivity(PreviewActivity::class.java).setup().stop().destroy()
        Robolectric.buildService(AuraDream::class.java).create()
    }

    @Test fun renders() {
        val lines = Lrc.parse("[00:01]Windows down on the coast road\n[00:05]Radio low, nobody home\n[00:09]We let the summer drive us slow\n[00:13]Salt in the air and your hand in mine\n[00:17]\n[00:21]Every mile a little more gold\n[00:25]Nothing left to leave behind")
        val art = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888).also {
            Canvas(it).drawPaint(Paint().apply { shader = LinearGradient(0f, 0f, 300f, 300f, 0xFFFFB36B.toInt(), 0xFF7A35D6.toInt(), Shader.TileMode.CLAMP) }) }
        val t = Track("Coast Road", "Violet Hours", 24_000)
        for ((name, s) in mapOf(
            "lyrics" to Scene(t, art, lines, 10_000),
            "nolyrics" to Scene(t.copy(title = "A Much Longer Song Title For Wrapping"), art, emptyList(), 10_000),
            "idle" to Scene(null, null, emptyList(), 0))) {
            for ((o, w, h) in listOf(Triple("p", 412, 915), Triple("l", 915, 412))) {
                val v = OverlayView(app) { s }
                shot(v, "$name-$o", w, h)
                val dp = app.resources.displayMetrics.density
                assertEquals(name == "lyrics", v.glass.lines.isNotEmpty())
                File("build/shots/$name-$o.json").writeText("""{"dp":$dp,"top":${v.glass.top},"bottom":${v.glass.bottom},"lines":[""" +
                    v.glass.lines.mapIndexed { i, l ->
                        File("build/shots/$name-$o-$i.png").outputStream().use { GlassTexture.make(l.layout, dp).compress(Bitmap.CompressFormat.PNG, 100, it) }
                        """{"x":${l.x},"y":${l.y},"alpha":${l.alpha},"active":${l.active}}"""
                    }.joinToString(",") + "]}")
            }
        }
    }

    private fun shot(v: View, name: String, w: Int, h: Int) {
        val d = app.resources.displayMetrics.density
        val pw = (w * d).toInt(); val ph = (h * d).toInt()
        v.measure(View.MeasureSpec.makeMeasureSpec(pw, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(ph, View.MeasureSpec.EXACTLY))
        v.layout(0, 0, pw, ph)
        val b = Bitmap.createBitmap(pw, ph, Bitmap.Config.ARGB_8888)
        v.draw(Canvas(b))
        File("build/shots").mkdirs()
        File("build/shots/$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
}
