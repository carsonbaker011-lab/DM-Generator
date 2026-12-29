package com.aura.dream

import android.content.Context
import android.graphics.*
import android.os.SystemClock
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.text.format.DateFormat
import android.view.View
import java.util.Date
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.min

/** What the overlay needs to draw a frame. */
class Scene(
    val track: Track?,
    val art: Bitmap?,
    val lyrics: List<LyricLine>,
    val positionMs: Long,
)

/** Clock, song details and scrolling lyrics, drawn over the gradient. */
class OverlayView(ctx: Context, private val scene: () -> Scene) : View(ctx) {
    private val dp = resources.displayMetrics.density
    private val big = ctx.resources.getFont(R.font.bricolage_bold)
    private val bold = ctx.resources.getFont(R.font.jakarta_bold)
    private val medium = ctx.resources.getFont(R.font.jakarta_medium)
    private val text = TextPaint(Paint.ANTI_ALIAS_FLAG)
    private val lyric = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { typeface = big; letterSpacing = -.02f }
    private val shape = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val blurs = arrayOf(null, BlurMaskFilter(1.1f * dp, BlurMaskFilter.Blur.NORMAL), BlurMaskFilter(2.6f * dp, BlurMaskFilter.Blur.NORMAL))

    private var laidOut: List<LyricLine>? = null
    private var laidWidth = 0
    private var layouts: List<StaticLayout> = emptyList()
    private var tops = FloatArray(0)
    private var cursor = 0f // eased index of the current line
    private var lastFrame = 0L

    override fun onDraw(c: Canvas) {
        val s = scene()
        val now = SystemClock.uptimeMillis()
        val dt = if (lastFrame == 0L) 10f else (now - lastFrame) / 1000f
        lastFrame = now

        // Nudge everything a little each minute so nothing burns into an OLED panel.
        val minute = (System.currentTimeMillis() / 60_000).toInt()
        c.translate(((minute * 7) % 9 - 4) * dp, ((minute * 5) % 9 - 4) * dp)

        val land = width > height
        val track = s.track
        when {
            track == null -> idle(c)
            land -> landscape(c, s, track, dt)
            else -> portrait(c, s, track, dt)
        }
    }

    private fun portrait(c: Canvas, s: Scene, t: Track, dt: Float) {
        val m = 32 * dp
        val w = width - 2 * m
        val bottom = height - 48 * dp
        clock(c, m, 66 * dp, Paint.Align.LEFT)
        if (s.lyrics.isNotEmpty()) {
            progress(c, s, t, m, bottom, w)
            cover(c, s.art, m, bottom - 78 * dp, 58 * dp, 12 * dp)
            line(c, t.title, bold, 17f, WHITE, m + 74 * dp, bottom - 54 * dp, w - 74 * dp)
            line(c, t.artist, medium, 15f, SOFT, m + 74 * dp, bottom - 32 * dp, w - 74 * dp)
            lyrics(c, s, RectF(m, 96 * dp, width - 22 * dp, bottom - 100 * dp), 38f, .40f, dt)
        } else {
            val size = min(w, height * .42f)
            val top = height * .19f
            cover(c, s.art, m, top, size, 20 * dp)
            title(c, t, m, top + size + 36 * dp, w)
            progress(c, s, t, m, bottom, w)
        }
    }

    private fun landscape(c: Canvas, s: Scene, t: Track, dt: Float) {
        val m = 60 * dp
        val size = min(height * .56f, width * .27f)
        val top = (height - size - 74 * dp) / 2
        val x = m + size + 48 * dp
        cover(c, s.art, m, top, size, 16 * dp)
        progress(c, s, t, m, top + size + 74 * dp, size)
        clock(c, width - 40 * dp, 48 * dp, Paint.Align.RIGHT)
        if (s.lyrics.isNotEmpty()) {
            line(c, t.title, bold, 17f, WHITE, m, top + size + 30 * dp, size)
            line(c, t.artist, medium, 15f, SOFT, m, top + size + 52 * dp, size)
            lyrics(c, s, RectF(x, 62 * dp, width - 44 * dp, height - 14 * dp), 36f, .33f, dt)
        } else title(c, t, x, height * .33f, width - x - 48 * dp)
    }

    private fun idle(c: Canvas) {
        val now = Date()
        val size = min(width * .30f, height * .40f)
        paint(big, size / dp, WHITE, Paint.Align.CENTER)
        c.drawText(time(now), width / 2f, height / 2f + size * .2f, text)
        paint(medium, 18f, SOFT, Paint.Align.CENTER)
        val pattern = DateFormat.getBestDateTimePattern(resources.configuration.locales[0], "EEEEMMMMd")
        c.drawText(DateFormat.format(pattern, now).toString(), width / 2f, height / 2f + size * .2f + 40 * dp, text)
    }

    private fun lyrics(c: Canvas, s: Scene, box: RectF, sizeDp: Float, anchor: Float, dt: Float) {
        if (laidOut !== s.lyrics || laidWidth != box.width().toInt()) layoutLyrics(s.lyrics, box.width().toInt(), sizeDp)
        val target = Lrc.indexAt(s.lyrics, s.positionMs + 200).toFloat()
        // Jump on seeks, glide otherwise.
        cursor = if (abs(target - cursor) > 4) target else cursor + (target - cursor) * (1 - exp(-dt * 6f))
        val i = cursor.coerceIn(0f, layouts.size - 1f)
        val lo = i.toInt()
        val hi = min(lo + 1, layouts.size - 1)
        val scroll = tops[lo] + (tops[hi] - tops[lo]) * (i - lo)
        val origin = box.top + box.height() * anchor - scroll

        c.save()
        c.clipRect(0f, box.top, width.toFloat(), box.bottom)
        for (k in layouts.indices) {
            val y = origin + tops[k]
            val h = layouts[k].height
            if (y + h < box.top || y > box.bottom) continue
            val d = abs(k - cursor)
            val active = (1 - d).coerceIn(0f, 1f)
            val edge = min((y + h - box.top) / (70 * dp), (box.bottom - y) / (70 * dp)).coerceIn(0f, 1f)
            val alpha = (if (d < 1) .5f + .5f * active else (.5f - (d - 1) * .16f).coerceAtLeast(.16f)) * edge
            lyric.color = mix(WHITE, CYAN, active)
            lyric.alpha = (alpha * 255).toInt()
            lyric.maskFilter = blurs[if (d < .6f) 0 else if (d < 1.6f) 1 else 2]
            c.save()
            c.translate(box.left, y)
            layouts[k].draw(c)
            c.restore()
        }
        c.restore()
    }

    private fun layoutLyrics(lines: List<LyricLine>, w: Int, sizeDp: Float) {
        lyric.textSize = sizeDp * dp
        layouts = lines.map {
            val str = it.text.ifEmpty { "• • •" }
            StaticLayout.Builder.obtain(str, 0, str.length, lyric, w)
                .setLineSpacing(0f, .98f).setIncludePad(false)
                .setBreakStrategy(Layout.BREAK_STRATEGY_BALANCED).build()
        }
        tops = FloatArray(lines.size)
        var y = 0f
        layouts.forEachIndexed { i, l -> tops[i] = y; y += l.height + 24 * dp }
        if (laidOut !== lines) cursor = -100f
        laidOut = lines
        laidWidth = w
    }

    private fun title(c: Canvas, t: Track, x: Float, y: Float, w: Float) {
        paint(big, 40f, WHITE)
        val l = StaticLayout.Builder.obtain(t.title, 0, t.title.length, text, w.toInt())
            .setIncludePad(false).setMaxLines(3).setEllipsize(TextUtils.TruncateAt.END).build()
        c.save(); c.translate(x, y); l.draw(c); c.restore()
        line(c, t.artist, medium, 20f, CYAN, x, y + l.height + 32 * dp, w)
    }

    private fun clock(c: Canvas, x: Float, y: Float, align: Paint.Align) {
        paint(bold, 17f, WHITE, align)
        c.drawText(time(Date()), x, y, text)
    }

    private fun time(d: Date) =
        DateFormat.format(if (DateFormat.is24HourFormat(context)) "HH:mm" else "h:mm", d).toString()

    private fun progress(c: Canvas, s: Scene, t: Track, x: Float, y: Float, w: Float) {
        if (t.durationMs <= 0) return
        val r = 2 * dp
        shape.color = 0x38FFFFFF
        c.drawRoundRect(x, y - r, x + w, y + r, r, r, shape)
        shape.color = CYAN
        c.drawRoundRect(x, y - r, x + (w * s.positionMs / t.durationMs).coerceAtLeast(2 * r), y + r, r, r, shape)
    }

    private var artShader: BitmapShader? = null
    private var artFor: Bitmap? = null

    private fun cover(c: Canvas, bmp: Bitmap?, x: Float, y: Float, size: Float, radius: Float) {
        if (bmp !== artFor) {
            artFor = bmp
            artShader = bmp?.let { BitmapShader(it, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP) }
        }
        shape.color = 0xFF2A3238.toInt()
        if (bmp != null) {
            val k = size / min(bmp.width, bmp.height)
            artShader?.setLocalMatrix(Matrix().apply {
                setScale(k, k)
                postTranslate(x + (size - bmp.width * k) / 2, y + (size - bmp.height * k) / 2)
            })
            shape.shader = artShader
        }
        c.drawRoundRect(x, y, x + size, y + size, radius, radius, shape)
        shape.shader = null
    }

    private fun line(c: Canvas, str: String, f: Typeface, size: Float, color: Int, x: Float, y: Float, w: Float) {
        paint(f, size, color)
        c.drawText(TextUtils.ellipsize(str, text, w, TextUtils.TruncateAt.END).toString(), x, y, text)
    }

    private fun paint(f: Typeface, size: Float, color: Int, align: Paint.Align = Paint.Align.LEFT) {
        text.typeface = f; text.textSize = size * dp; text.color = color; text.textAlign = align
    }

    private fun mix(a: Int, b: Int, k: Float): Int {
        fun ch(s: Int) = ((a shr s and 255) + ((b shr s and 255) - (a shr s and 255)) * k).toInt()
        return Color.rgb(ch(16), ch(8), ch(0))
    }

    private companion object {
        val WHITE = 0xFFF1F5F7.toInt()
        val SOFT = 0xFFB4C0C7.toInt()
        val CYAN = 0xFF5CE6FF.toInt()
    }
}
