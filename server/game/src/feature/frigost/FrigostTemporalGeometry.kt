package feature.frigost

import area.map.GameCase
import area.map.GameMap

object FrigostTemporalGeometry {

    @JvmStatic
    fun rotateAround(map: GameMap?, pivotCellId: Int, targetCellId: Int, degrees: Int): Int {
        if (map == null || pivotCellId == targetCellId) {
            return targetCellId
        }
        val pivot = GameCase.getCaseCoordonnee(map, pivotCellId)
        val target = GameCase.getCaseCoordonnee(map, targetCellId)
        val dx = target.x - pivot.x
        val dy = target.y - pivot.y
        val nx: Int
        val ny: Int
        when (normalize(degrees)) {
            90 -> {
                nx = -dy
                ny = dx
            }
            180 -> {
                nx = -dx
                ny = -dy
            }
            270 -> {
                nx = dy
                ny = -dx
            }
            else -> return targetCellId
        }
        val resolved = toCellId(map, pivot.x + nx, pivot.y + ny)
        return if (resolved >= 0) resolved else -1
    }

    @JvmStatic
    fun toCellId(map: GameMap?, x: Int, y: Int): Int {
        if (map == null) {
            return -1
        }
        val id = x * map.getW().toInt() + (map.getW().toInt() - 1) * y
        return if (id >= 0 && map.getCase(id) != null) id else -1
    }

    private fun normalize(degrees: Int): Int {
        val normalized = degrees % 360
        return if (normalized < 0) normalized + 360 else normalized
    }
}
