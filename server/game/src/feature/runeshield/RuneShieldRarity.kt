// Port de upstream 1.8.102 (feature/runeshield/RuneShieldRarity.java, sprint S07).
package feature.runeshield

/** Independent tiers. Never stored in or read from ItemRarity. */
enum class RuneShieldRarity(@JvmField val key: String, @JvmField val label: String) {
    COMMON("common", "Commun"), RARE("rare", "Rare"), EPIC("epic", "Épique"), LEGENDARY("legendary", "Légendaire");

    companion object {
        @JvmStatic
        fun roll(slot: Int, chances: IntArray): RuneShieldRarity {
            require(slot >= 0 && slot < 10000 && chances.size == 4) { "Invalid rarity roll" }
            var sum = 0
            for (v in chances) {
                require(v >= 0) { "Negative probability" }
                sum += v
            }
            require(sum == 10000) { "Probabilities must total 100%" }
            var end = 0
            for (i in 0 until 4) {
                end += chances[i]
                if (slot < end) return entries[i]
            }
            error("Invalid distribution")
        }
    }
}
