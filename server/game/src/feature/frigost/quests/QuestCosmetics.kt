package feature.frigost.quests

import java.util.*
import client.Player
import `object`.GameObject
import feature.frigost.quests.QuestTransactionStore.*
import client.getObjetByPos

/** Cosmetic drinks never rewrite the personaje's base appearance or reemplaza a curse. */
object QuestCosmetics {
    @JvmStatic
    fun use(p: Player, item: GameObject?, target: Player?, quantity: Int): Boolean {
        if (item == null || QuestCosmeticTemplates.curse(item.getTemplate().getId()) == 0) return false
        FrigostQuestRuntime.useCosmetic(p, item, target, quantity)
        return true
    }

    @JvmStatic
    fun plan(inventory: List<Item>, drinkId: Long, factory: QuestItemPlanner.Factory): List<ItemChange> {
        val drink = inventory.stream().filter { i -> i.id == drinkId }.findFirst().orElseThrow { IllegalArgumentException("Drink not owned") }
        val curse = QuestCosmeticTemplates.curse(drink.template)
        if (curse == 0 || drink.position != -1 || inventory.stream().anyMatch { i -> i.position == 22 || QuestCosmeticTemplates.gfx(i.template) > 0 })
            throw IllegalStateException("Una transformación o maldición ya está activa. Ningún objeto consumido.")
        val changes = QuestItemPlanner.plan(inventory, Collections.emptyMap(), Collections.singletonMap(drinkId, 1L), Collections.singletonMap(curse, 1L), factory)
        for (change in changes) if (change.before == null && change.after != null && change.after!!.template == curse) {
            if (change.after!!.quantity != 1 || change.after!!.stats != "32b#1#0#0#0d0+1") throw IllegalStateException("Invalid cosmetic curse effects")
            change.after!!.position = 22
        }
        return changes
    }

    @JvmStatic
    fun appearance(p: Player?): Int {
        if (p == null || p.getFight() != null) return 0
        val curse = p.getObjetByPos(22)
        return if (curse == null || curse.getStats().getEffect(811) != 1) 0 else QuestCosmeticTemplates.gfx(curse.getTemplate().getId())
    }

    @JvmStatic
    fun blocksMovement(p: Player?, packet: String?): Boolean {
        if (p == null || packet == null || !packet.startsWith("OM")) return false
        try {
            val item = p.getItems().get(java.lang.Long.parseLong(packet.substring(2).javaSplit("|")[0]))
            return item != null && QuestCosmeticTemplates.gfx(item.getTemplate().getId()) > 0
        } catch (malformed: NumberFormatException) {
            return false
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

