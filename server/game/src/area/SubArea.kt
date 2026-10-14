package area

import area.map.GameMap
import game.world.World

import java.util.ArrayList

class SubArea(id: Int, area: Int) {

    val id: Int = id
    val area: Area? = World.world.getArea(area)
    var alignement: Int = 0
        private set
    var prismId: Int = 0
    var conquistable: Boolean = false
        private set
    val maps: ArrayList<GameMap> = ArrayList()

    companion object {
        @JvmField
        var bontarians: Int = 0

        @JvmField
        var brakmarians: Int = 0
    }

    fun setAlignement(alignement: Int) {
        if (this.alignement == 1 && alignement == -1)
            bontarians--
        else if (this.alignement == 2 && alignement == -1)
            brakmarians--
        else if (this.alignement == -1 && alignement == 1)
            bontarians++
        else if (this.alignement == -1 && alignement == 2)
            brakmarians++
        this.alignement = alignement
    }

    fun setConquistable(conquistable: Int) {
        this.conquistable = conquistable == 0
    }

    fun addMap(Map: GameMap) {
        this.maps.add(Map)
    }
}
