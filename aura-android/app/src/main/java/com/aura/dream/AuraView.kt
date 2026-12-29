package com.aura.dream

import android.content.Context
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.widget.FrameLayout
import java.nio.ByteBuffer
import java.nio.ByteOrder
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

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
        gl.setRenderer(Gradient(ctx.resources.openRawResource(R.raw.aura_frag).bufferedReader().use { it.readText() }))
        gl.renderMode = GLSurfaceView.RENDERMODE_WHEN_DIRTY
        addView(gl)
        addView(overlay)
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        // A blurry gradient looks the same at half size and runs much cooler.
        if (w > 0 && h > 0) gl.holder.setFixedSize(w / 2, h / 2)
    }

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

private class Gradient(private val fragment: String) : GLSurfaceView.Renderer {
    private val quad = ByteBuffer.allocateDirect(24).order(ByteOrder.nativeOrder()).asFloatBuffer()
        .apply { put(floatArrayOf(-1f, -1f, 3f, -1f, -1f, 3f)); position(0) }
    private val began = SystemClock.uptimeMillis()
    private var program = 0
    private var w = 1
    private var h = 1

    override fun onSurfaceCreated(g: GL10?, config: EGLConfig?) {
        program = GLES20.glCreateProgram()
        attach(GLES20.GL_VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}")
        attach(GLES20.GL_FRAGMENT_SHADER, fragment)
        GLES20.glBindAttribLocation(program, 0, "a")
        GLES20.glLinkProgram(program)
    }

    private fun attach(type: Int, src: String) {
        val s = GLES20.glCreateShader(type)
        GLES20.glShaderSource(s, src)
        GLES20.glCompileShader(s)
        val ok = IntArray(1)
        GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
        if (ok[0] == 0) Log.e("Aura", "Shader: ${GLES20.glGetShaderInfoLog(s)}")
        GLES20.glAttachShader(program, s)
    }

    override fun onSurfaceChanged(g: GL10?, width: Int, height: Int) {
        w = width; h = height
        GLES20.glViewport(0, 0, w, h)
    }

    override fun onDrawFrame(g: GL10?) {
        GLES20.glUseProgram(program)
        GLES20.glUniform2f(GLES20.glGetUniformLocation(program, "r"), w.toFloat(), h.toFloat())
        GLES20.glUniform1f(GLES20.glGetUniformLocation(program, "t"), (SystemClock.uptimeMillis() - began) / 1000f)
        GLES20.glEnableVertexAttribArray(0)
        GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, quad)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 3)
    }
}
