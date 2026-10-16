package `object`

import client.other.Stats
import game.world.World

import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("ObjectSet")

class ObjectSet(id: Int, items: String, bonuses: String) {

    var id: Int = id
        private set
    private val effects: ArrayList<Stats> = ArrayList()
    private val itemTemplates: ArrayList<ObjectTemplate> = ArrayList()

    init {
        for (str in java.util.regex.Pattern.compile(",").split(items)) {
            try {
                val obj = World.world.getObjTemplate(Integer.parseInt(str.trim()))
                if (obj == null)
                    continue
                this.itemTemplates.add(obj)
            } catch (e: Exception) {
                log.error("Error", e)
            }
        }

        this.effects.add(Stats())

        for (str in java.util.regex.Pattern.compile(";").split(bonuses)) {
            val S = Stats()
            for (str2 in java.util.regex.Pattern.compile(",").split(str)) {
                if (!str2.equals("", ignoreCase = true)) {
                    try {
                        val infos = java.util.regex.Pattern.compile(":").split(str2)
                        val stat = Integer.parseInt(infos[0])
                        val value = Integer.parseInt(infos[1])
                        //se añade a la stat
                        if (value > 0) {
                            S.addOneStat(stat, value)
                        }
                    } catch (e: Exception) {
                        log.error("Error", e)
                    }
                }
            }
            this.effects.add(S)
        }
    }

    fun getBonusStatByItemNumb(numb: Int): Stats {
        if (numb > this.effects.size)
            return Stats()
        return effects[numb - 1]
    }

    fun getItemTemplates(): ArrayList<ObjectTemplate> {
        return this.itemTemplates
    }
}
