package feature.frigost.quests

/** Generated native food identities, not modern Ids. */
object QuestFoodTemplates {
    @JvmStatic
    fun healing(id: Int): Boolean = actions(id).isNotEmpty()

    @JvmStatic
    fun actions(id: Int): String = when (id) {
        172699 -> "110"
        172716 -> "110"
        172741 -> "110"
        172742 -> "110,139"
        172752 -> "110"
        172753 -> "110"
        172754 -> "110"
        172755 -> "110"
        172756 -> "110"
        172757 -> "139"
        172758 -> "110"
        172759 -> "139"
        172918 -> "110"
        172919 -> "110"
        else -> ""
    }
}
