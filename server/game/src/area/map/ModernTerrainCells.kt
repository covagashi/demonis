package area.map

/** Closed release catalog. No effect on historical maps or other revisions.
 * Port de upstream 1.8.102 (area/map/ModernTerrainCells.java, sprint S07). */
object ModernTerrainCells {
    class Cell(@JvmField val floor: Int, @JvmField val roleplay: Boolean, @JvmField val fight: Boolean)

    @JvmStatic
    fun admits(map: GameMap?): Boolean =
        map != null && map.getW().toInt() == 15 && map.getH().toInt() == 21
            && ModernTerrainData.REVISION.getOrDefault(map.getId().toInt(), "") == map.getDate()
            && ModernTerrainData.DATA.containsKey(map.getId().toInt())

    @JvmStatic
    fun cell(map: GameMap?, id: Int): Cell? {
        if (map == null || !admits(map) || id < 0 || id >= 595) return null
        val encoded = ModernTerrainData.DATA[map.getId().toInt()] ?: return null
        val floor = encoded[id * 2].code - 2048
        val flags = encoded[id * 2 + 1].code - 256
        return Cell(floor, (flags and 1) != 0, (flags and 2) != 0)
    }
}
