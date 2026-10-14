package `object`.entity

import game.world.World.Couple
import `object`.GameObject

import java.util.ArrayList

class Fragment(Guid: Long, runes: String) : GameObject(Guid) {

    private val runes: ArrayList<Couple<Int, Int>> = ArrayList()

    init {
        if (runes.isNotEmpty()) {
            for (rune in java.util.regex.Pattern.compile(";").split(runes)) {
                val split = java.util.regex.Pattern.compile(":").split(rune)
                this.runes.add(Couple(Integer.parseInt(split[0]), Integer.parseInt(split[1])))
            }
        }
    }

    fun getRunes(): ArrayList<Couple<Int, Int>> {
        return runes
    }

    fun addRune(id: Int) {
        val rune = this.search(id)

        if (rune == null)
            this.runes.add(Couple(id, 1))
        else
            rune.second = rune.second!! + 1
    }

    fun search(id: Int): Couple<Int, Int>? {
        for (couple in this.runes)
            if (couple.first == id)
                return couple
        return null
    }
}
