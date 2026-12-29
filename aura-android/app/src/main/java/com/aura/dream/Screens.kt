package com.aura.dream

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.service.dreams.DreamService
import android.view.View
import android.view.Window
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

@Suppress("DEPRECATION")
private fun Window.immersive() {
    if (Build.VERSION.SDK_INT >= 28) attributes = attributes.apply {
        layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
}

/** The screen saver itself. */
class AuraDream : DreamService() {
    private var view: AuraView? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = false // any touch wakes the phone
        isFullscreen = true
        isScreenBright = true
        view = AuraView(this).also { setContentView(it) }
        window?.immersive()
    }

    override fun onDreamingStarted() { super.onDreamingStarted(); view?.start() }
    override fun onDreamingStopped() { view?.stop(); super.onDreamingStopped() }
    override fun onDetachedFromWindow() { view?.stop(); view = null; super.onDetachedFromWindow() }
}

/** Same display, opened by hand. Tap to leave. */
class PreviewActivity : Activity() {
    private lateinit var view: AuraView

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        view = AuraView(this)
        view.setOnClickListener { finish() }
        setContentView(view)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.immersive()
    }

    override fun onStart() { super.onStart(); view.start() }
    override fun onStop() { view.stop(); super.onStop() }
}

class SetupActivity : Activity() {
    private lateinit var access: TextView
    private val dp get() = resources.displayMetrics.density

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val p = (28 * dp).toInt()
            setPadding(p, p * 2, p, p)
        }
        col.text("Aura", 44f, R.font.bricolage_bold)
        col.text("Synced lyrics for Spotify while your phone charges.", 17f, R.font.jakarta_medium, .7f)

        col.text("1. Let Aura see what's playing", 20f, R.font.jakarta_bold, top = 36)
        access = col.text("", 15f, R.font.jakarta_medium, .7f)
        col.button("Open notification access") { open(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) }
        if (Build.VERSION.SDK_INT >= 33) {
            col.text("Blocked as a restricted setting? Open app info, tap the three dots, choose Allow restricted settings, then try again.", 14f, R.font.jakarta_medium, .6f)
            col.button("Open app info", quiet = true) {
                open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
            }
        }

        col.text("2. Make it your screen saver", 20f, R.font.jakarta_bold, top = 36)
        col.text("Choose Aura, and set it to start while charging.", 15f, R.font.jakarta_medium, .7f)
        col.button("Open screen saver settings") { open(Intent(Settings.ACTION_DREAM_SETTINGS)) }

        col.text("3. Try it now", 20f, R.font.jakarta_bold, top = 36)
        col.text("Play a song in Spotify first. Tap the screen to leave.", 15f, R.font.jakarta_medium, .7f)
        col.button("Show Aura") { startActivity(Intent(this, PreviewActivity::class.java)) }

        col.text("Lyrics come from lrclib.net. Aura sends it only the song title and artist.", 13f, R.font.jakarta_medium, .55f, top = 36)
        setContentView(ScrollView(this).apply { fitsSystemWindows = true; addView(col) })
    }

    override fun onResume() {
        super.onResume()
        val on = Settings.Secure.getString(contentResolver, "enabled_notification_listeners").orEmpty()
            .split(":").any { it.startsWith("$packageName/") }
        access.text = if (on) "Done. Aura can follow Spotify."
            else "Turn on Aura in the list. Android puts this under notifications, but Aura never reads yours."
    }

    private fun open(i: Intent) = try { startActivity(i) }
        catch (e: ActivityNotFoundException) { startActivity(Intent(Settings.ACTION_SETTINGS)) }

    private fun LinearLayout.text(s: String, size: Float, font: Int, alpha: Float = 1f, top: Int = 8) =
        TextView(context).also {
            it.text = s; it.textSize = size; it.alpha = alpha
            it.typeface = resources.getFont(font)
            it.setTextColor(0xFFF1F5F7.toInt())
            it.setPadding(0, (top * dp).toInt(), 0, 0)
            addView(it)
        }

    private fun LinearLayout.button(s: String, quiet: Boolean = false, go: () -> Unit) {
        addView(Button(context).apply {
            text = s; isAllCaps = false; textSize = 16f
            typeface = resources.getFont(R.font.jakarta_bold)
            backgroundTintList = ColorStateList.valueOf(if (quiet) 0xFF2A3238.toInt() else getColor(R.color.cyan))
            setTextColor(if (quiet) 0xFFF1F5F7.toInt() else 0xFF0B1114.toInt())
            setOnClickListener { go() }
        }, LinearLayout.LayoutParams(-1, (56 * dp).toInt()).apply { topMargin = (12 * dp).toInt() })
    }
}
