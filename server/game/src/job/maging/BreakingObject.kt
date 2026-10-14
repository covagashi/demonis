package job.maging

import game.world.World.Couple

import java.util.ArrayList

class BreakingObject {

    val objects: ArrayList<Couple<Long, Int>> = ArrayList()
    var count: Int = 0
    var isStop: Boolean = false

    @Synchronized
    fun addObject(id: Long, quantity: Int): Int {
        val couple = this.search(id)

        if (couple == null) {
            this.objects.add(Couple(id, quantity))
            return quantity
        } else {
            couple.second = couple.second!! + quantity
            return couple.second!!
        }
    }

    @Synchronized
    fun removeObject(id: Long, quantity: Int): Int {
        val couple = this.search(id)

        if (couple != null) {
            if (quantity > couple.second!!) {
                this.objects.remove(couple)
                return quantity
            } else {
                couple.second = couple.second!! - quantity
                if (couple.second!! <= 0) {
                    this.objects.remove(couple)
                    return 0
                }
                return couple.second!!
            }
        }
        return 0
    }

    fun search(id: Long): Couple<Long, Int>? {
        for (couple in this.objects)
            if (couple.first == id)
                return couple
        return null
    }

}
