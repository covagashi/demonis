package `object`

import client.Player
import client.other.Stats
import game.world.World

/** One class-set bonus, irrespective of the clases of the equipped pieces.  */
object ClassSetBonus {

    @JvmStatic
    fun isClassSet(id: Int): Boolean {
        return id in 81..92
    }

    @JvmStatic
    fun bonusSet(first: Int, mixed: Boolean): Int {
        return if (mixed) 84 else first
    }

    @JvmStatic
    fun tier(count: Int): Int {
        return Math.min(5, Math.max(0, count))
    }

    @JvmStatic
    fun pieces(player: Player): List<GameObject> {
        val result = ArrayList<GameObject>()
        for (item in player.equippedObjects) {
            val pos = item.position
            if (pos >= 0 && !(pos in 35..48) && isClassSet(item.template.panoId)) result.add(item)
        }
        return result
    }

    @JvmStatic
    fun stats(pieces: List<GameObject>): Stats {
        if (pieces.isEmpty()) return Stats()
        val first = pieces[0].template.panoId
        val mixed = pieces.stream().anyMatch { p -> p.template.panoId != first }
        val set = World.world.getItemSet(bonusSet(first, mixed))
        return set?.getBonusStatByItemNumb(tier(pieces.size)) ?: Stats()
    }
}
