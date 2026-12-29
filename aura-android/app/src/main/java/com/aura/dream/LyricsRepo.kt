package com.aura.dream

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.util.concurrent.Executors
import kotlin.math.abs

/** Fetches synced lyrics from LRCLIB and keeps found ones on disk. */
class LyricsRepo(ctx: Context) {
    private val dir = File(ctx.cacheDir, "lyrics").apply { mkdirs() }
    private val pool = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    fun close() {
        main.removeCallbacksAndMessages(null)
        pool.shutdownNow()
    }

    fun load(track: Track, attempt: Int = 0, done: (List<LyricLine>) -> Unit) {
        if (pool.isShutdown) return
        pool.execute {
            try {
                val file = File(dir, key(track))
                val text = if (file.exists()) file.readText()
                    else fetch(track)?.also { file.writeText(it) }
                val lines = text?.let(Lrc::parse).orEmpty()
                main.post { done(lines) }
            } catch (e: IOException) {
                if (attempt < 3) main.postDelayed({ load(track, attempt + 1, done) }, 10_000)
            } catch (e: Exception) {
                main.post { done(emptyList()) }
            }
        }
    }

    private fun fetch(track: Track): String? {
        val url = "https://lrclib.net/api/search?track_name=${enc(cleanTitle(track.title))}" +
            "&artist_name=${enc(track.artist.substringBefore(","))}"
        val con = URL(url).openConnection() as HttpURLConnection
        con.connectTimeout = 10_000
        con.readTimeout = 15_000
        con.setRequestProperty("User-Agent", "AuraDream/1.0")
        try {
            if (con.responseCode != 200) throw IOException("HTTP ${con.responseCode}")
            return pick(con.inputStream.bufferedReader().readText(), track.durationMs)
        } finally {
            con.disconnect()
        }
    }

    private fun enc(s: String) = URLEncoder.encode(s.trim(), "UTF-8")

    private fun key(t: Track) = MessageDigest.getInstance("SHA-1")
        .digest("${t.artist}|${t.title}|${t.durationMs / 1000}".toByteArray())
        .joinToString("") { "%02x".format(it) }

    companion object {
        private val feat = Regex("""\s*[(\[](feat|ft|with)\b.*?[)\]]""", RegexOption.IGNORE_CASE)
        private val suffix = Regex("""\s+-\s+.*(remaster|version|edit|mono|stereo).*$""", RegexOption.IGNORE_CASE)

        fun cleanTitle(s: String) = s.replace(feat, "").replace(suffix, "")

        /** Best match is the synced result closest in length. Over 4s apart is a different cut, so it would drift. */
        fun pick(json: String, durationMs: Long): String? {
            val arr = JSONArray(json)
            return (0 until arr.length()).map { arr.getJSONObject(it) }
                .filter { !it.isNull("syncedLyrics") && it.optString("syncedLyrics").isNotBlank() }
                .map { it to abs(it.optDouble("duration", 0.0) * 1000 - durationMs) }
                .filter { durationMs <= 0 || it.second <= 4000 }
                .minByOrNull { it.second }?.first?.getString("syncedLyrics")
        }
    }
}
