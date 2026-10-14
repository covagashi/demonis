package feature.frigost.quests

/** Generated reviewed native cosmetic drinks. */
object QuestCosmeticTemplates {
    @JvmStatic
    fun curse(id: Int): Int = when (id) {
        172922 -> 172921
        else -> 0
    }

    @JvmStatic
    fun criterion(id: Int): String = when (id) {
        172922 -> "Qf=2014&PO!19960"
        else -> throw IllegalArgumentException("Unknown cosmetic drink")
    }

    @JvmStatic
    fun gfx(id: Int): Int = when (id) {
        172921 -> 1073
        else -> 0
    }
}
