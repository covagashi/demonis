package `object`

import client.Player
import common.SocketManager
import game.world.World
import java.util.WeakHashMap
import client.getNumbEquipedItemOfPanoplie

/** Lee-only, authenticated objeto-set inspection. No equipment or persistence writes.  */
object ItemSetPreview {
    private val READS = WeakHashMap<Player, Long>()

    @JvmStatic
    fun receive(player: Player?, packet: String) {
        if (player == null || packet.length > 80) return
        val args = java.util.regex.Pattern.compile("\\|").split(packet, -1)
        if (args.size != 3 || !args[1].matches("[0-9]{1,12}".toRegex()) || !args[2].matches("[0-9]{1,9}".toRegex())) return
        val prefix = "YIS|" + args[1] + "|" + player.id + "|" + args[2] + "|"
        val now = System.nanoTime()
        synchronized(READS) {
            val last = READS[player]
            if (last != null && now - last < 200_000_000L) {
                SocketManager.send(player, prefix + "busy")
                return
            }
            READS[player] = now
        }
        SocketManager.send(player, prefix + describe(player, Integer.parseInt(args[2])))
    }

    @JvmStatic
    fun describe(player: Player, templateId: Int): String {
        val item = World.world.getObjTemplate(templateId)
        if (item == null || item.panoId <= 0) return "none"
        val requested = item.panoId
        var effective = requested
        var active = player.getNumbEquipedItemOfPanoplie(requested)
        var mixed = false
        if (ClassSetBonus.isClassSet(requested)) {
            val pieces = ClassSetBonus.pieces(player)
            val first = if (pieces.isEmpty()) requested else pieces[0].template.panoId
            mixed = pieces.stream().anyMatch { p -> p.template.panoId != first }
            effective = ClassSetBonus.bonusSet(requested, mixed)
            active = if (mixed || first == requested) ClassSetBonus.tier(pieces.size) else 0
        }
        val set = World.world.getItemSet(effective) ?: return "missing"
        var max = set.getItemTemplates().size
        if (ClassSetBonus.isClassSet(requested)) max = ClassSetBonus.tier(max)
        val out = StringBuilder("ok|").append(requested).append('|').append(effective)
            .append('|').append(active).append('|').append(if (mixed) 1 else 0).append('|')
        for (count in 2..max) {
            if (count > 2) out.append('!')
            out.append(count).append('~').append(set.getBonusStatByItemNumb(count).parseToItemSetStats())
        }
        // This set has separate rarity bonuses in Player.getTotalStats, not in itemsets.
        // Expose the existing conditional rules separately, never como unconditional set tercio.
        out.append('|')
        if (effective == 166) out.append("3~").append(Integer.toHexString(fight.spells.EffectConstant.STATS_ADD_PM))
            .append("#1#0#0!6~").append(Integer.toHexString(fight.spells.EffectConstant.STATS_ADD_PA)).append("#1#0#0")
        return out.toString()
    }
}
