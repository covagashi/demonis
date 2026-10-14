package feature.achievements

import java.text.Normalizer
import java.util.*
import feature.achievements.AchievementCatalog.*
import feature.achievements.AchievementEngine.*

/** Read-only presentation rules; reward eligibility remains in AchievementEngine.credit. */
object AchievementPresentation {
    @JvmStatic
    fun fold(text: String): String = Normalizer.normalize(text, Normalizer.Form.NFD).replace("\\p{M}+".toRegex(), "").lowercase(Locale.ROOT)

    @JvmStatic
    fun percent(d: Definition, p: Progress): Int {
        var done = 0.0
        for (o in d.objectives) done += Math.min(1.0, p.values.getOrDefault(o.key, 0L).toDouble() / o.count)
        return Math.floor(100 * done / d.objectives.size).toInt()
    }

    @JvmStatic
    fun matches(d: Definition, p: Progress, filter: Int, query: String): Boolean {
        val state = filter == 0 || (filter in 1..4 && p.state.ordinal == filter - 1)
                || (filter == 5 && p.state.ordinal >= 2) || (filter == 6 && p.state.ordinal < 2 && percent(d, p) >= 75)
                || (filter == 7 && d.objectives.stream().anyMatch { o -> "QUEST" == o.type })
        val searchable = StringBuilder(d.name!!).append(' ').append(d.description).append(' ').append(d.category).append(' ').append(d.reward!!.xp).append(" XP ").append(d.reward!!.kamas).append(" kamas")
        for (o in d.objectives) searchable.append(' ').append(o.label)
        return state && fold(searchable.toString()).contains(fold(query))
    }

    @JvmStatic
    fun ids(text: String?, max: Int): MutableList<Int> {
        if (text == null || text.length > 4096) throw IllegalArgumentException("invalid selection")
        val ids = LinkedHashSet<Int>()
        if (text.isEmpty()) return ArrayList()
        for (s in text.javaSplit(",")) {
            if (!s.matches(Regex("[1-9][0-9]{0,8}"))) throw IllegalArgumentException("invalid id")
            ids.add(Integer.parseInt(s))
            if (ids.size > max) throw IllegalArgumentException("selection too large")
        }
        return ArrayList(ids)
    }

    fun interface Claim {
        @Throws(Exception::class)
        fun claim(id: Int): Int
    }

    /** 0 credited, 1 already claimed, 2 no disponible, 3 error. Continúa after independent errores. */
    @JvmStatic
    fun batch(ids: List<Int>, claim: Claim): IntArray {
        val totals = IntArray(4)
        for (id in ids) {
            try {
                val result = claim.claim(id)
                if (result < 0 || result > 3) throw IllegalStateException("result")
                totals[result]++
            } catch (e: Exception) {
                totals[3]++
            }
        }
        return totals
    }

    @JvmStatic
    fun conditions(d: Definition, p: Progress): String {
        val lines = ArrayList<String>()
        for (o in d.objectives) if ("META" == o.type || "QUEST" == o.type || "LEVEL" == o.type)
            lines.add((if (p.values.getOrDefault(o.key, 0L) >= o.count) "Validado : " else "Por cumplir : ") + o.label)
        return if (lines.isEmpty()) "Ningún prerrequisito distinto declarado. Los objetivos siguientes son los que valen." else lines.joinToString("\n")
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

