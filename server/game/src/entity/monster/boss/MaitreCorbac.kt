package entity.monster.boss

import area.map.GameMap
import common.Formulas
import game.world.World

import java.util.ArrayList

class MaitreCorbac {
    /*
     * Subarea : 211 Group : 289,120,200;825,90,98;823,90,98;824,80,88
     */
    private var oldMap: Short = 0
    private var map: Short = 0

    init {
        repop((-1).toShort())
    }

    fun repop(id: Short) {
        if (this.oldMap == id)
            return

        this.oldMap = id

        val maps = ArrayList<GameMap>()
        maps.addAll(World.world.getSubArea(211)!!.maps)
        maps.remove(World.world.getMap(9589.toShort()))
        maps.remove(World.world.getMap(9604.toShort()))

        var index = Formulas.random.nextInt(maps.size)
        var map = maps[index]

        while (map.id == id) {
            index = Formulas.random.nextInt(maps.size)
            map = maps[index]
        }

        this.map = map.id
        map.spawnGroupOnCommand(map.randomFreeCellId, "289,120,200;825,90,98;823,90,98;824,80,88", true)
    }

    fun check(): Int {
        when (this.map.toInt()) {
            9590, 9594, 9596, 9600 -> return 3188
            9592, 9597, 9593, 9598 -> return 3193
            9599, 9591, 9595, 9603 -> return 3191
            9601, 9723, 9602, 9724 -> return 3194
        }
        return -1
    }
}
