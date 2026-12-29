package com.aura.dream

import android.graphics.Bitmap
import android.graphics.BlurMaskFilter
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.GLUtils
import android.os.SystemClock
import android.text.StaticLayout
import android.util.Log
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.IdentityHashMap
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

/** One lyric line to draw as glass. Position is in px from the top left. */
class GlassLine(val layout: StaticLayout, val x: Float, val y: Float, val alpha: Float, val active: Float)

/** Everything the GL thread needs for a frame. Immutable, so it can cross threads. */
class GlassFrame(val lines: List<GlassLine>, val top: Float, val bottom: Float) {
    companion object { val EMPTY = GlassFrame(emptyList(), 0f, 0f) }
}

object GlassTexture {
    const val PAD_DP = 14

    /** Packs the letter shape and two softened copies into the red, green and blue channels. */
    fun make(layout: StaticLayout, dp: Float): Bitmap {
        val pad = (PAD_DP * dp).toInt()
        val b = Bitmap.createBitmap(layout.width + 2 * pad, layout.height + 2 * pad, Bitmap.Config.ARGB_8888)
        val c = Canvas(b)
        c.drawColor(Color.BLACK)
        c.translate(pad.toFloat(), pad.toFloat())
        val p = layout.paint
        p.xfermode = PorterDuffXfermode(PorterDuff.Mode.ADD)
        for ((color, blur) in listOf(Color.RED to 0f, Color.GREEN to 3.4f, Color.BLUE to 8f)) {
            p.color = color
            p.maskFilter = if (blur > 0) BlurMaskFilter(blur * dp, BlurMaskFilter.Blur.NORMAL) else null
            layout.draw(c)
        }
        return b
    }
}

/** Draws the gradient at half size, then the glass lyrics over it at full size. */
class GlassRenderer(
    private val gradientSrc: String,
    private val glassSrc: String,
    private val dp: Float,
    private val frame: () -> GlassFrame,
) : GLSurfaceView.Renderer {
    private val quad = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer()
        .apply { put(floatArrayOf(0f, 0f, 1f, 0f, 0f, 1f, 1f, 1f)); position(0) }
    private val began = SystemClock.uptimeMillis()
    private var gradient = 0
    private var copy = 0
    private var glass = 0
    private var target = 0
    private var bg = 0
    private var w = 1
    private var h = 1

    private class Tex(val id: Int, val w: Int, val h: Int)
    private val textures = IdentityHashMap<StaticLayout, Tex>()

    override fun onSurfaceCreated(g: GL10?, config: EGLConfig?) {
        textures.clear() // the old context took them with it
        bg = 0; target = 0
        gradient = program(gradientSrc)
        copy = program("precision mediump float;uniform sampler2D bg;varying vec2 uv;void main(){gl_FragColor=texture2D(bg,vec2(uv.x,1.-uv.y));}")
        glass = program(glassSrc)
        GLES20.glEnableVertexAttribArray(0)
        GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, quad)
        GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA)
    }

    override fun onSurfaceChanged(g: GL10?, width: Int, height: Int) {
        w = width; h = height
        if (bg != 0) GLES20.glDeleteTextures(1, intArrayOf(bg), 0)
        if (target != 0) GLES20.glDeleteFramebuffers(1, intArrayOf(target), 0)
        bg = texture()
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, halfW, halfH, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null)
        val ids = IntArray(1)
        GLES20.glGenFramebuffers(1, ids, 0)
        target = ids[0]
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, target)
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, bg, 0)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
    }

    private val halfW get() = (w / 2).coerceAtLeast(1)
    private val halfH get() = (h / 2).coerceAtLeast(1)

    override fun onDrawFrame(g: GL10?) {
        val t = (SystemClock.uptimeMillis() - began) / 1000f
        val f = frame()

        GLES20.glDisable(GLES20.GL_BLEND)
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, target)
        GLES20.glViewport(0, 0, halfW, halfH)
        GLES20.glUseProgram(gradient)
        set(gradient, "r", halfW.toFloat(), halfH.toFloat())
        set(gradient, "t", t)
        rect(gradient, 0f, 0f, 1f, 1f)

        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, 0)
        GLES20.glViewport(0, 0, w, h)
        GLES20.glUseProgram(copy)
        bind(copy, "bg", 1, bg)
        rect(copy, 0f, 0f, 1f, 1f)

        val used = f.lines.mapTo(HashSet()) { System.identityHashCode(it.layout) }
        textures.entries.removeAll { (layout, tex) ->
            (System.identityHashCode(layout) !in used).also { if (it) GLES20.glDeleteTextures(1, intArrayOf(tex.id), 0) }
        }
        if (f.lines.isEmpty()) return

        GLES20.glEnable(GLES20.GL_BLEND)
        GLES20.glUseProgram(glass)
        set(glass, "screen", w.toFloat(), h.toFloat())
        set(glass, "fade", f.top, f.bottom)
        set(glass, "dp", dp)
        set(glass, "t", t)
        for (l in f.lines) {
            val tex = textures.getOrPut(l.layout) { upload(l.layout) }
            bind(glass, "bg", 1, bg)
            bind(glass, "tex", 0, tex.id)
            set(glass, "px", dp / tex.w, dp / tex.h)
            set(glass, "alpha", l.alpha)
            set(glass, "active_", l.active)
            val pad = (GlassTexture.PAD_DP * dp).toInt()
            rect(glass, (l.x - pad) / w, (l.y - pad) / h, tex.w.toFloat() / w, tex.h.toFloat() / h)
        }
    }

    private fun upload(layout: StaticLayout): Tex {
        val b = GlassTexture.make(layout, dp)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        val id = texture()
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0)
        return Tex(id, b.width, b.height).also { b.recycle() }
    }

    private fun texture(): Int {
        val ids = IntArray(1)
        GLES20.glGenTextures(1, ids, 0)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, ids[0])
        for (p in intArrayOf(GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER))
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, p, GLES20.GL_LINEAR)
        for (p in intArrayOf(GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T))
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, p, GLES20.GL_CLAMP_TO_EDGE)
        return ids[0]
    }

    /** Draws a rectangle given in fractions of the screen, from the top left. */
    private fun rect(p: Int, x: Float, y: Float, rw: Float, rh: Float) {
        GLES20.glUniform4f(GLES20.glGetUniformLocation(p, "rect"), x, y, rw, rh)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    private fun set(p: Int, name: String, v: Float) = GLES20.glUniform1f(GLES20.glGetUniformLocation(p, name), v)
    private fun set(p: Int, name: String, a: Float, b: Float) = GLES20.glUniform2f(GLES20.glGetUniformLocation(p, name), a, b)

    private fun bind(p: Int, name: String, unit: Int, tex: Int) {
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + unit)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex)
        GLES20.glUniform1i(GLES20.glGetUniformLocation(p, name), unit)
    }

    private fun program(fragment: String): Int {
        val p = GLES20.glCreateProgram()
        for ((type, src) in listOf(GLES20.GL_VERTEX_SHADER to VERTEX, GLES20.GL_FRAGMENT_SHADER to fragment)) {
            val s = GLES20.glCreateShader(type)
            GLES20.glShaderSource(s, src)
            GLES20.glCompileShader(s)
            val ok = IntArray(1)
            GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0)
            if (ok[0] == 0) Log.e("Aura", "Shader: ${GLES20.glGetShaderInfoLog(s)}")
            GLES20.glAttachShader(p, s)
        }
        GLES20.glBindAttribLocation(p, 0, "a")
        GLES20.glLinkProgram(p)
        return p
    }

    companion object {
        const val VERTEX = "attribute vec2 a;uniform vec4 rect;varying vec2 uv;" +
            "void main(){uv=a;vec2 p=rect.xy+a*rect.zw;gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);}"
    }
}
