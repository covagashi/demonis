package feature.archimonster

import area.map.GameMap
import entity.monster.Monster
import kernel.Constant
import java.util.*

object ArchimonsterMarkerManager {
    @JvmStatic
    fun containsArchimonster(group: Monster.MobGroup?): Boolean {
        if (group == null || group.getMobs() == null) return false
        for (grade in group.getMobs().values) {
            if (grade != null && grade.hasTemplate() && grade.template.getType() == Constant.MONSTRES_LES_ARCHIMONSTRES) {
                return true
            }
        }
        return false
    }

    @JvmStatic
    fun buildPacket(map: GameMap?): String {
        val ids = ArrayList<Int>()
        if (map != null && map.getMobGroups() != null) {
            for (group in map.getMobGroups().values) {
                if (containsArchimonster(group)) ids.add(group.getId())
            }
        }
        Collections.sort(ids)
        val packet = StringBuilder("YAM|")
        for (i in ids.indices) {
            if (i > 0) packet.append(',')
            packet.append(ids[i])
        }
        return packet.toString()
    }
}
