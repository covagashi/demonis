package feature.frigost.quests

import java.util.*

/** Source2.68 companion progression, independent of the dueño's equipment.
 * Mirrors CompanionTab.getStatValue, including its single final floor. */
object QuestCompanionProfile {
    /** Pure catálogo DTO: validación tools must not depend se the live mundo. */
    class Definition : QuestCompanionSelection.Sign() {
        @JvmField var name: String? = null
        @JvmField var nativeAppearance = 891
        @JvmField var gfx = 1523
        @JvmField var characteristics: MutableMap<Int, Array<DoubleArray>> = LinkedHashMap()
        @JvmField var spells: MutableMap<Int, String> = LinkedHashMap()
        @JvmField var spellData: MutableList<Spell> = ArrayList()
    }

    class Spell {
        @JvmField var nativeId = 0
        @JvmField var sourceId = 0
        @JvmField var companion = 0
        @JvmField var name: String? = null
        @JvmField var description: String? = null
        @JvmField var ranks: MutableList<Rank> = ArrayList()
    }

    class Rank {
        @JvmField var grade = 0
        @JvmField var criticalPercent = 0
        @JvmField var maxStack = 0
        @JvmField var apCost = 0
        @JvmField var minRange = 0
        @JvmField var range = 0
        @JvmField var maxCastPerTurn = 0
        @JvmField var maxCastPerTarget = 0
        @JvmField var minCastInterval = 0
        @JvmField var globalCooldown = 0
        @JvmField var minPlayerLevel = 0
        @JvmField var castInLine = false
        @JvmField var castInDiagonal = false
        @JvmField var castTestLos = false
        @JvmField var needFreeCell = false
        @JvmField var needTakenCell = false
        @JvmField var rangeCanBeBoosted = false
        @JvmField var statesCriterion: String? = null
        @JvmField var normal: MutableList<Action> = ArrayList()
        @JvmField var critical: MutableList<Action> = ArrayList()
    }

    class Action {
        @JvmField var effect = 0
        @JvmField var min = 0
        @JvmField var max = 0
        @JvmField var value = 0
        @JvmField var duration = 0
        @JvmField var delay = 0
        @JvmField var clientOnly = false
        @JvmField var target: String? = null
        @JvmField var zone: String? = null
        @JvmField var trigger: String? = null
    }

    @JvmStatic
    fun stat(ranges: Array<DoubleArray>?, level: Int): Int {
        requireLevel(level)
        if (ranges == null || ranges.isEmpty()) throw IllegalArgumentException("Empty companion stat ranges")
        var previous = 0
        for (r in ranges) {
            if (r == null || r.size != 2 || !r[0].isFinite() || !r[1].isFinite() || r[0] != Math.rint(r[0]) || r[0] <= previous || r[0] > 200 || r[1] < 0) throw IllegalArgumentException("Invalid companion stat range")
            previous = r[0].toInt()
        }
        var total = 0.0; var done = if (ranges[0][0] == 1.0) 0 else 1
        // Repeated additions deliberately match the Flash reference rounding.
        for (r in ranges) { for (j in done until r[0].toInt()) if (j < level) total += r[1]; done = r[0].toInt() }
        if (!total.isFinite() || total > Integer.MAX_VALUE) throw IllegalArgumentException("Companion stat overflow")
        return Math.floor(total).toInt()
    }

    @JvmStatic
    fun grade(progression: String?, level: Int): Int {
        requireLevel(level)
        if (progression == null || progression.isEmpty()) throw IllegalArgumentException("Empty companion spell progression")
        var selected = 0; var previousGrade = 0; var previousLevel = 0
        for (pair in progression.javaSplit(";")) {
            val p = pair.javaSplit(","); if (p.size != 2) throw IllegalArgumentException("Invalid companion spell progression")
            val grade = Integer.parseInt(p[0]); val threshold = Integer.parseInt(p[1])
            if (grade != previousGrade + 1 || grade > 6 || threshold <= previousLevel || threshold > 200) throw IllegalArgumentException("Unordered companion spell progression")
            if (level >= threshold) selected = grade; previousGrade = grade; previousLevel = threshold
        }
        return selected
    }

    @JvmStatic
    fun stats(definitions: Map<Int, Array<DoubleArray>>?, level: Int): Map<Int, Int> {
        if (definitions == null || definitions.isEmpty()) throw IllegalArgumentException("Missing companion characteristics")
        val result = TreeMap<Int, Int>(); definitions.forEach { (id, ranges) -> if (id < 0) throw IllegalArgumentException("Invalid characteristic"); result.put(id, stat(ranges, level)) }
        return Collections.unmodifiableMap(result)
    }

    private fun requireLevel(level: Int) { if (level < 1 || level > 200) throw IllegalArgumentException("Companion level outside native range") }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

