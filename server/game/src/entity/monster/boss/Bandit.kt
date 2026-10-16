package entity.monster.boss

import area.map.GameMap
import common.Formulas
import database.Database
import entity.monster.Monster
import game.world.World
import util.TimerWaiter

import java.util.ArrayList
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("entity.monster.boss.Bandit")

class Bandit(mobs: String, maps: String, time: Long) {

    private val monsters = ArrayList<Monster>()
    private val maps = ArrayList<GameMap>()
    var time: Long = 0
    private var isPop = false

    init {
        if (!mobs.equals("", ignoreCase = true)) {
            for (mob in mobs.javaSplit(",")) {
                var _mob: Int? = null
                try {
                    _mob = Integer.parseInt(mob)
                } catch (e: Exception) {
                    log.error("Error", e)
                }
                if (_mob == null)
                    continue

                val monstre = World.world.getMonstre(_mob) ?: continue
                this.monsters.add(monstre)
            }
        }

        if (!maps.equals("", ignoreCase = true)) {
            for (map in maps.javaSplit(",")) {
                var _map: Short? = null
                try {
                    _map = java.lang.Short.parseShort(map)
                } catch (e: Exception) {
                    log.error("Error", e)
                }
                if (_map == null)
                    continue

                val _Map = World.world.getMap(_map) ?: continue

                this.maps.add(_Map)
            }
        }

        this.time = time
        bandits = this

        run()
    }

    fun getMonsters(): ArrayList<Monster> {
        return this.monsters
    }

    fun getMaps(): ArrayList<GameMap> {
        return this.maps
    }

    fun setPop(isPop: Boolean) {
        this.isPop = isPop
    }

    companion object {
        private var bandits: Bandit? = null

        @JvmStatic
        fun getBandits(): Bandit? {
            return bandits
        }

        @JvmStatic
        fun run() {
            val bandit = getBandits() ?: return
            if (bandit.isPop) {
                TimerWaiter.addNext(Runnable { run() }, 1000L * 60 * 60, TimeUnit.MILLISECONDS)
            } else {
                val time = bandit.time
                val actuel = System.currentTimeMillis()
                if (time <= 0) {
                    pop(bandit, actuel)
                } else {
                    val random = Formulas.getRandomValue(6, 18)
                    val timeRandom = 1000L * 60 * 60 * random // Tiempo en MS de horas entra los repops de bandidos
                    if (time + timeRandom <= actuel) {
                        pop(bandit, actuel)
                    } else {
                        TimerWaiter.addNext(Runnable { run() }, 1000L * 60 * 60, TimeUnit.MILLISECONDS)
                    }
                }
            }
        }

        @JvmStatic
        fun pop(bandit: Bandit, actuel: Long) {
            try {
                bandit.time = actuel
                val nbMap = bandit.getMaps().size
                val random = Formulas.getRandomValue(0, nbMap - 1)
                val map = bandit.getMaps()[random]
                var groupData = ""
                for (monstre in bandit.getMonsters()) {
                    val id = monstre.id
                    var lvl = monstre.getRandomGrade()!!.level
                    while (lvl == null) {
                        lvl = monstre.getRandomGrade()!!.level
                    }
                    if (groupData.equals("", ignoreCase = true))
                        groupData = "$id,$lvl,$lvl"
                    else
                        groupData += ";$id,$lvl,$lvl"
                }
                map.nextObjectId++
                map.spawnNewGroup(false, map.getRandomFreeCellId(), groupData, "")
                Database.getDynamics().gangsterData.update(bandit)
            } catch (e: Exception) {
                log.error("Error en pop", e)
                TimerWaiter.addNext(Runnable { pop(bandit, actuel) }, 60000, TimeUnit.MILLISECONDS)
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

