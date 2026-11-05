// Port de upstream 1.8.102 (feature/runeshield/RuneShieldState.java, sprint S07).
package feature.runeshield

import java.util.Collections
import java.util.TreeMap
import java.util.regex.Pattern

/** Versioned dedicated DB column. Immutable snapshots make planning non-mutating. */
class RuneShieldState(rarity: RuneShieldRarity?, usedUnits: Long, progress: Map<Int, Long>, skin: Int) {
    @JvmField val rarity: RuneShieldRarity
    @JvmField val usedUnits: Long

    /** Zero is the original leaf shield; RS1 remains byte-compatible until a choice. */
    @JvmField val skin: Int

    @JvmField val progress: Map<Int, Long>

    constructor(rarity: RuneShieldRarity?, usedUnits: Long, progress: Map<Int, Long>) : this(rarity, usedUnits, progress, 0)

    init {
        require(rarity != null && usedUnits >= 0 && skin >= 0 && skin < 150) { "Invalid Rune Shield state" }
        val copy = TreeMap<Int, Long>()
        for ((key, value) in progress) {
            require(supported(key) && value >= 0) { "Invalid progress" }
            if (value > 0) copy[key] = value
        }
        this.rarity = rarity
        this.usedUnits = usedUnits
        this.progress = Collections.unmodifiableMap(copy)
        this.skin = skin
    }

    fun encode(): String {
        val s = StringBuilder(if (skin == 0) "RS1|" else "RS2|").append(rarity.ordinal).append('|').append(usedUnits).append('|')
        for ((key, value) in progress) {
            if (s[s.length - 1] != '|') s.append(',')
            s.append(key).append(':').append(value)
        }
        if (skin != 0) s.append('|').append(skin)
        return s.toString()
    }

    /** Resultado inmutable de [plan]. */
    class Plan(
        ok: Boolean,
        @JvmField val reason: String,
        @JvmField val state: RuneShieldState?,
        stats: Map<Int, Int>?,
        @JvmField val gain: Int,
        @JvmField val consumedQuantity: Int,
    ) {
        // En Java el constructor es privado; en Kotlin la clase externa no vería
        // un constructor privado de la anidada, así que queda público.
        @JvmField val accepted: Boolean = ok
        @JvmField val stats: Map<Int, Int> = if (stats == null) Collections.emptyMap() else Collections.unmodifiableMap(stats)

        companion object {
            @JvmStatic
            fun reject(reason: String): Plan = Plan(false, reason, null, null, 0, 0)
        }
    }

    companion object {
        // Pattern.split reproduce String.split de Java (Kotlin no descarta los vacíos finales).
        private val BAR: Pattern = Pattern.compile("\\|")
        private val COMMA: Pattern = Pattern.compile(",")
        private val COLON: Pattern = Pattern.compile(":")

        private fun supported(s: Int): Boolean {
            for (n in RuneShieldConfig.STATS) if (n == s) return true
            return false
        }

        @JvmStatic
        fun blank(rarity: RuneShieldRarity?): RuneShieldState = RuneShieldState(rarity, 0, Collections.emptyMap())

        @JvmStatic
        fun decode(raw: String): RuneShieldState {
            val s = BAR.split(raw, -1)
            require((s.size == 4 && s[0] == "RS1") || (s.size == 5 && s[0] == "RS2")) { "Unknown Rune Shield state version" }
            val tier = s[1].toInt()
            require(tier in 0..3) { "Unknown Rune Shield tier" }
            val p: MutableMap<Int, Long> = TreeMap()
            if (s[3].isNotEmpty()) {
                for (r in COMMA.split(s[3])) {
                    val f = COLON.split(r, -1)
                    require(f.size == 2 && p.put(f[0].toInt(), f[1].toLong()) == null) { "Invalid Rune Shield progress" }
                }
            }
            return RuneShieldState(RuneShieldRarity.entries[tier], s[2].toLong(), p, if (s.size == 5) s[4].toInt() else 0)
        }

        /**
         * Whole-point rune feeding. The quantity selected in the exchange is a
         * maximum, NOT an obligation to consume the entire stack. A transaction
         * consumes only as many WHOLE runes as are needed for the last complete
         * characteristic point that fits both stat cap and shield capacity.
         *
         * Old RS1 pending credits are honored once when finishing the next
         * integer point, then retired. No new invisible fractional state is
         * created. This does not round the visible stat or the used capacity.
         */
        @JvmStatic
        fun plan(
            c: RuneShieldConfig, before: RuneShieldState?,
            stats: Map<Int, Int>?, stat: Int, bonus: Int, quantity: Int,
        ): Plan {
            if (before == null || stats == null || !c.enabled)
                return Plan.reject("Sistema desactivado o estado del escudo no válido.")
            if (!c.caps.containsKey(stat) || bonus <= 0 || quantity <= 0 || quantity > 100000)
                return Plan.reject("Runa o cantidad no admitida.")
            val max = c.capacityUnits[before.rarity.ordinal].toLong()
            if (before.usedUnits > max) return Plan.reject("Capacidad reducida por configuración: se conserva el progreso y se suspende la alimentación.")
            val weight = c.weightUnits.getValue(stat).toLong()
            val current = stats.getOrDefault(stat, 0).toLong()
            val cap = c.caps.getValue(stat)[before.rarity.ordinal].toLong()
            val required = c.cost.getValue(stat).toLong()
            val oldCredit = before.progress.getOrDefault(stat, 0L)
            if (weight <= 0 || required <= 0 || oldCredit < 0 || oldCredit >= required)
                return Plan.reject("Ancienne progression runique invalide.")
            val allowedByCapacity = (max - before.usedUnits) / weight
            val allowedByStat = cap - current
            if (current < 0 || allowedByStat <= 0 || allowedByCapacity <= 0)
                return Plan.reject("Tope de característica o capacidad insuficiente.")
            val runePower: Long = if (RuneShieldConfig.special(stat)) 1 else bonus.toLong()
            val available = Math.addExact(oldCredit, Math.multiplyExact(quantity.toLong(), runePower))
            val gain = Math.min(available / required, Math.min(allowedByStat, allowedByCapacity))
            if (gain <= 0)
                return Plan.reject("Nada que mejorar: selecciona runas suficientes para un punto entero.")
            // The old credit is used when present. ceil() picks the minimum
            // whole-rune count that reaches the last approved full point.
            val creditsNeeded = Math.max(0, Math.subtractExact(Math.multiplyExact(gain, required), oldCredit))
            val consumed = Math.max(1, (creditsNeeded + runePower - 1) / runePower)
            if (consumed > quantity)
                return Plan.reject("Cantidad de runas insuficiente.")
            val used = Math.addExact(before.usedUnits, Math.multiplyExact(gain, weight))
            if (used > max || current + gain > cap)
                return Plan.reject("Capacidad insuficiente: no se ha consumido ninguna runa.")
            val pending: MutableMap<Int, Long> = TreeMap(before.progress)
            pending.remove(stat)
            val next: MutableMap<Int, Int> = TreeMap(stats)
            next[stat] = Math.toIntExact(current + gain)
            return Plan(
                true, "", RuneShieldState(before.rarity, used, pending, before.skin),
                next, Math.toIntExact(gain), Math.toIntExact(consumed),
            )
        }

        /**
         * Max WHOLE runes to commit, not merely the accepted selection size.
         * Shares the exact planning result with the atomic feed transaction.
         */
        @JvmStatic
        fun maximumAcceptedQuantity(
            cfg: RuneShieldConfig, before: RuneShieldState?,
            stats: Map<Int, Int>?, stat: Int, bonus: Int,
            requested: Int,
        ): Int {
            val p = plan(cfg, before, stats, stat, bonus, requested)
            return if (p.accepted) p.consumedQuantity else 0
        }
    }
}
