package area

import area.map.GameMap

import java.util.ArrayList

class Area(val id: Int, val superArea: Int) {

    private var alignement: Int = 0
    var prismId: Int = 0
    private val subAreas = ArrayList<SubArea>()
    @JvmField
    var canbeCapturable: Boolean = false
    private val AreaCapturable = ArrayList<Int>()

    init {
        AreaCapturable.add(20)
        AreaCapturable.add(21)
        AreaCapturable.add(22)
        AreaCapturable.add(23)
        AreaCapturable.add(13)
        AreaCapturable.add(14)
        AreaCapturable.add(47)
        if (AreaCapturable.contains(this.id)) {
            canbeCapturable = true
        }
    }

    fun getAlignement(): Int {
        return alignement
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

    fun addSubArea(subArea: SubArea) {
        this.subAreas.add(subArea)
    }

    fun getSubAreas(): ArrayList<SubArea> {
        return subAreas
    }


    fun getMaps(): ArrayList<GameMap> {
        val maps = ArrayList<GameMap>()
        for (subArea in this.subAreas)
            maps.addAll(subArea.maps)
        return maps
    }

    companion object {
        @JvmField
        var bontarians: Int = 0
        @JvmField
        var brakmarians: Int = 0
    }
}
