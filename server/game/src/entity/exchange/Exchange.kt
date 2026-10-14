package entity.exchange

import client.Player
import game.world.World

import java.util.ArrayList

abstract class Exchange(@JvmField val player1: Player, @JvmField val player2: Player) {

    @JvmField
    var kamas1: Long = 0
    @JvmField
    var kamas2: Long = 0
    @JvmField
    var items1: ArrayList<World.Couple<Long, Int>> = ArrayList()
    @JvmField
    var items2: ArrayList<World.Couple<Long, Int>> = ArrayList()
    @JvmField
    var ok1: Boolean = false
    @JvmField
    var ok2: Boolean = false

    companion object {
        @JvmStatic
        fun getCoupleInList(items: ArrayList<World.Couple<Long, Int>>, id: Long): World.Couple<Long, Int>? {
            for (couple in items)
                if (couple.first == id)
                    return couple
            return null
        }
    }

    abstract fun toogleOk(id: Int): Boolean

    abstract fun apply()

    abstract fun cancel()
}
