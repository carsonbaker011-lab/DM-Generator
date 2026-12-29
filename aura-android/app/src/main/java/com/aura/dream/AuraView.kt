package com.aura.dream

import android.content.Context
import android.opengl.GLSurfaceView
import android.os.Handler
import android.os.Looper
import android.widget.FrameLayout

/** The full display: animated gradient underneath, song and lyrics on top. */
class AuraView(ctx: Context) : FrameLayout(ctx) {
    private val now = NowPlaying(ctx)
    private val gl = GLSurfaceView(ctx)
    private val overlay = OverlayView(ctx) { Scene(now.track, now.art, now.lyrics, now.positionMs()) }
    private val handler = Handler(Looper.getMainLooper())
    private var running = false

    private val tick = object : Runnable {
        override fun run() {
            gl.requestRender()
            overlay.invalidate()
            handler.postDelayed(this, FRAME_MS)
        }
    }

    init {
        setBackgroundColor(ctx.getColor(R.color.charcoal))
        gl.setEGLContextClientVersion(2)
        gl.setRenderer(GlassRenderer(raw(R.raw.aura_frag), raw(R.raw.glass_frag), resources.displayMetrics.density) { overlay.glass })
        gl.renderMode = GLSurfaceView.RENDERMODE_WHEN_DIRTY
        addView(gl)
        addView(overlay)
    }

    private fun raw(id: Int) = resources.openRawResource(id).bufferedReader().use { it.readText() }

    val playing get() = now.playing

    fun start() {
        if (running) return
        running = true
        now.start()
        gl.onResume()
        handler.post(tick)
    }

    fun stop() {
        if (!running) return
        running = false
        handler.removeCallbacks(tick)
        gl.onPause()
        now.stop()
    }

    private companion object { const val FRAME_MS = 33L }
}
