package com.aura.dream

data class LyricLine(val ms: Long, val text: String)

/** Parser for the LRC synced-lyrics format. */
object Lrc {
    private val stamp = Regex("""\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?]""")
    private val offsetTag = Regex("""\[offset:\s*([+-]?\d+)\s*]""", RegexOption.IGNORE_CASE)
    private val wordTag = Regex("""<\d+:\d+(?:[.:]\d+)?>""")

    fun parse(src: String): List<LyricLine> {
        val offset = offsetTag.find(src)?.groupValues?.get(1)?.toLongOrNull() ?: 0L
        val out = ArrayList<LyricLine>()
        for (raw in src.lineSequence()) {
            val stamps = stamp.findAll(raw).toList()
            if (stamps.isEmpty()) continue
            val text = raw.substring(stamps.last().range.last + 1).replace(wordTag, "").trim()
            for (s in stamps) {
                val (m, sec, frac) = s.destructured
                val ms = m.toLong() * 60_000 + sec.toLong() * 1000 + frac.padEnd(3, '0').toLong()
                out += LyricLine((ms - offset).coerceAtLeast(0), text)
            }
        }
        return out.sortedBy { it.ms }
    }

    /** Index of the line being sung at [ms], or -1 before the first one. */
    fun indexAt(lines: List<LyricLine>, ms: Long): Int {
        var lo = 0
        var hi = lines.size
        while (lo < hi) {
            val mid = (lo + hi) ushr 1
            if (lines[mid].ms <= ms) lo = mid + 1 else hi = mid
        }
        return lo - 1
    }
}
