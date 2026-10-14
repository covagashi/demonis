package feature.prestige

import com.fasterxml.jackson.databind.ObjectMapper
import java.nio.file.Path
import java.math.BigInteger
import java.util.*

/** Pure, server-owned progression; native XP is a high-water ledger, not a client input. */
class PrestigePolicy(@JvmField val config: Config) {

    init {
        config.validate()
    }

    companion object {
        const val NATIVE_CAP = 200
        const val LEVEL_200_XP = 7407232000L
        const val REFERENCE_XP = 3703616000L // production experiencia[200] minus experiencia[199]

        @JvmStatic
        @Throws(Exception::class)
        fun load(path: Path): PrestigePolicy = PrestigePolicy(ObjectMapper().readValue(path.toFile(), Config::class.java))
    }

    class Tier {
        @JvmField var rank = 0
        @JvmField var multiplierQuarters = 0
        @JvmField var vitality = 0
        @JvmField var attributes = 0
        @JvmField var damage = 0
        @JvmField var percentDamage = 0
        @JvmField var resistancePercent = 0
        @JvmField var range = 0
        @JvmField var cosmeticKey: String = "" // futura association with un existing cosmetic system only

        fun required(reference: Long): Long = BigInteger.valueOf(reference).multiply(BigInteger.valueOf(multiplierQuarters.toLong())).divide(BigInteger.valueOf(4)).longValueExact()

        fun wire(): String = vitality.toString() + "," + attributes + "," + damage + "," + percentDamage + "," + resistancePercent + "," + range
    }

    class Config {
        @JvmField var schema = 0
        @JvmField var maximum = 0
        @JvmField var enabled = false
        @JvmField var nativeCapXp = 0L
        @JvmField var referenceXp = 0L
        @JvmField var tiers: MutableList<Tier> = ArrayList()

        fun validate() {
            if (schema != 1 || maximum < 1 || maximum > 100 || maximum != tiers.size || nativeCapXp != LEVEL_200_XP || referenceXp != REFERENCE_XP) throw IllegalArgumentException("Prestige configuration/provenance mismatch")
            var previous = 0L
            var total = 0L
            for (i in tiers.indices) {
                val t = tiers[i]; val required = t.required(referenceXp)
                if (t.rank != i + 1 || t.multiplierQuarters <= 0 || required < previous || t.vitality < 0 || t.attributes < 0 || t.damage < 0 || t.percentDamage < 0 || t.resistancePercent < 0 || t.resistancePercent > 50 || t.range < 0 || t.cosmeticKey == null) throw IllegalArgumentException("Invalid Prestige tier")
                previous = required; total = Math.addExact(total, required)
            }
            if (Math.addExact(nativeCapXp, total) > 9007199254740991L) throw IllegalArgumentException("Prestige XP exceeds transport precision")
        }
    }

    class Progress(@JvmField val rank: Int, @JvmField val xp: Long, @JvmField val accountedXp: Long) {
        init {
            if (rank < 0 || xp < 0 || accountedXp < 0) throw IllegalArgumentException("Invalid persisted Prestige")
        }
    }

    fun bonus(level: Int, rank: Int): Tier = if (config.enabled && level == NATIVE_CAP && rank > 0 && rank <= config.maximum) config.tiers[rank - 1] else Tier()

    fun required(rank: Int): Long = if (rank >= config.maximum) 0 else config.tiers[rank].required(config.referenceXp)

    fun advance(before: Progress, level: Int, nativeXp: Long): Progress {
        if (before.rank > config.maximum || (before.xp > 0 && before.rank == config.maximum) || (before.rank < config.maximum && before.xp >= required(before.rank))) throw IllegalArgumentException("Prestige state/configuration conflict; no silent reset")
        val accounted = Math.max(before.accountedXp, config.nativeCapXp)
        val high = Math.max(accounted, nativeXp)
        if (!config.enabled || level != NATIVE_CAP || before.rank == config.maximum) return Progress(before.rank, before.xp, high)
        val gain = Math.max(0, nativeXp - accounted)
        var pool = Math.addExact(before.xp, gain)
        var rank = before.rank
        while (rank < config.maximum && pool >= required(rank)) {
            pool -= required(rank); rank++
        }
        return Progress(rank, if (rank == config.maximum) 0 else pool, high)
    }
}
