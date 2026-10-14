package feature.frigost.quests

/** Generated from reviewed Ementaire fuente valores, no production escribe. */
object QuestEquipmentTemplates {
    @JvmStatic
    fun maximum(template: Int): Int = when (template) {
        172837 -> 3
        172838 -> 5
        else -> 0
    }

    @JvmStatic
    fun title(template: Int, female: Boolean): Int = when (template) {
        172837 -> if (female) 71 else 70
        172838 -> if (female) 73 else 72
        else -> 0
    }
}
