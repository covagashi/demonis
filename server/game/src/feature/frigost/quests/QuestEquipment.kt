package feature.frigost.quests

import client.Player
import fight.Fighter
import `object`.GameObject
import kernel.Constant
import client.getObjetByPos

/** Narrow equipment adaptation. Does not añade permanente títulos or alter other objetos. */
object QuestEquipment {
    private fun worn(player: Player?): GameObject? {
        if (player == null) return null
        val item = player.getObjetByPos(Constant.ITEM_POS_AMULETTE)
        return if (item != null && item.getQuantity() == 1 && QuestEquipmentTemplates.maximum(item.getTemplate().getId()) > 0) item else null
    }

    @JvmStatic
    fun damage(caster: Fighter?, element: Int, heal: Boolean): Int {
        if (caster == null || heal || element < 1 || element > 4) return 0
        val item = worn(caster.getPlayer()) ?: return 0
        val effect = if (element == 1) 422 else if (element == 2) 426 else if (element == 3) 424 else 428
        return Math.max(0, Math.min(QuestEquipmentTemplates.maximum(item.getTemplate().getId()), item.getStats().getEffect(effect)))
    }

    @JvmStatic
    fun displayedTitle(player: Player?): Int {
        if (player == null) return 0
        val selected = player.get_title()
        if (selected.toInt() != 0) return selected.toInt()
        val item = worn(player)
        return if (item == null) 0 else QuestEquipmentTemplates.title(item.getTemplate().getId(), player.getSexe() != 0)
    }
}
