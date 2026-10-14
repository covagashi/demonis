package entity

import area.Area
import area.SubArea
import client.Player
import client.other.Stats
import common.SocketManager
import fight.Fight
import fight.spells.EffectConstant
import game.world.World

import java.util.Comparator
import java.util.HashMap

class Prism(val id: Int, val alignement: Int, var level: Int, var map: Short, var cell: Int,
            honor: Int, area: Int) {

    private var dir: Int = 1
    private var name: Int = 0
    private var gfx: Int = 0
    var inFight: Int = -1
    var fightId: Int = -1
    val turnTime: Int = 45000
    var honor: Int = 0
        private set
    var conquestArea: Int = -1
    var fight: Fight? = null
    private val statsMap = HashMap<Int, Int>()

    init {
        if (alignement == 1) {
            this.name = 1111
            this.gfx = 8101
        } else {
            this.name = 1112
            this.gfx = 8100
        }
        this.honor = honor
        this.conquestArea = area
    }

    fun addHonor(i: Int) {
        this.honor += i
    }

    val grade: Int
        get() {
            var g = 1
            for (n in 1..10) {
                if (this.honor < World.world.getExpLevel(n)!!.pvp) {
                    g = n - 1
                    break
                }
            }
            return g
        }

    fun getStats(): Stats {
        return Stats(this.statsMap)
    }

    fun getX(): Int {
        val map = World.world.getMap(this.map)
        return map!!.x
    }

    fun getY(): Int {
        val map = World.world.getMap(this.map)
        return map!!.y
    }

    fun getSubArea(): SubArea? {
        val map = World.world.getMap(this.map)
        return map!!.subArea
    }

    fun getArea(): Area? {
        val map = World.world.getMap(this.map)
        return map!!.subArea!!.area
    }

    fun refreshStats() {
        val feu = 1000 + (500 * this.level)
        val intel = 1000 + (500 * this.level)
        val agi = 1000 + (500 * this.level)
        val sagesse = 1000 + (500 * this.level)
        val chance = 1000 + (500 * this.level)
        val resistance = 9 * this.level
        this.statsMap.clear()
        this.statsMap[EffectConstant.STATS_ADD_FORC] = feu
        this.statsMap[EffectConstant.STATS_ADD_INTE] = intel
        this.statsMap[EffectConstant.STATS_ADD_AGIL] = agi
        this.statsMap[EffectConstant.STATS_ADD_SAGE] = sagesse
        this.statsMap[EffectConstant.STATS_ADD_CHAN] = chance
        this.statsMap[EffectConstant.STATS_ADD_RP_NEU] = resistance
        this.statsMap[EffectConstant.STATS_ADD_RP_FEU] = resistance
        this.statsMap[EffectConstant.STATS_ADD_RP_EAU] = resistance
        this.statsMap[EffectConstant.STATS_ADD_RP_AIR] = resistance
        this.statsMap[EffectConstant.STATS_ADD_RP_TER] = resistance
        this.statsMap[EffectConstant.STATS_ADD_AFLEE] = resistance
        this.statsMap[EffectConstant.STATS_ADD_MFLEE] = resistance
        this.statsMap[EffectConstant.STATS_ADD_PA] = 6
        this.statsMap[EffectConstant.STATS_ADD_PM] = 0
    }

    fun getGMPrisme(): String {
        if (this.inFight != -1)
            return ""
        var str = "GM|+"
        str += this.cell.toString() + ";"
        str += this.dir.toString() + ";0;" + this.id + ";" + this.name + ";-10;" + this.gfx + "^100;" + this.level + ";" + this.grade + ";" + this.alignement
        return str
    }

    class PrimsXComparator : Comparator<Prism> {
        override fun compare(p1: Prism, p2: Prism): Int {
            return Integer.compare(p1.getX(), p2.getX())
        }
    }

    companion object {
        @JvmStatic
        fun parseAttack(perso: Player) {
            for (Prisme in World.world.AllPrisme() ?: emptyList())
                if ((Prisme.inFight == 0 || Prisme.inFight == -2) && perso._align.toInt() == Prisme.alignement)
                    SocketManager.SEND_Cp_INFO_ATTAQUANT_PRISME(perso, attackerOfPrisme(Prisme.id, Prisme.map, Prisme.fightId))
        }

        @JvmStatic
        fun parseDefense(perso: Player) {
            for (Prisme in World.world.AllPrisme() ?: emptyList())
                if ((Prisme.inFight == 0 || Prisme.inFight == -2) && perso._align.toInt() == Prisme.alignement)
                    SocketManager.SEND_CP_INFO_DEFENSEURS_PRISME(perso, defenderOfPrisme(Prisme.id, Prisme.map, Prisme.fightId))
        }

        @JvmStatic
        fun attackerOfPrisme(id: Int, MapId: Short, FightId: Int): String {
            var str = "+"
            str += Integer.toString(id, 36)
            val gameMap = World.world.getMap(MapId)
            if (gameMap != null) {
                for (fight in gameMap.fights) {
                    if (fight.getId() == FightId) {
                        for (fighter in fight.getFighters(1)) {
                            if (fighter.player == null)
                                continue
                            str += "|"
                            str += Integer.toString(fighter.player!!.id!!, 36) + ";"
                            str += fighter.player!!.name!! + ";"
                            str += fighter.player!!.level.toString()!! + ";"
                            str += "0;"
                        }
                    }
                }
            }
            return str
        }

        @JvmStatic
        fun defenderOfPrisme(id: Int, MapId: Short, FightId: Int): String {
            var str = "+"
            var stra: String
            str += Integer.toString(id, 36)
            val gameMap = World.world.getMap(MapId)
            if (gameMap != null) {
                for (fight in gameMap.fights) {
                    if (fight.getId() == FightId) {
                        for (fighter in fight.getFighters(2)) {
                            if (fighter.player == null)
                                continue
                            str += "|"
                            str += Integer.toString(fighter.player!!.id!!, 36) + ";"
                            str += fighter.player!!.name!! + ";"
                            str += fighter.player!!.gfxId.toString()!! + ";"
                            str += fighter.player!!.level.toString()!! + ";"
                            str += Integer.toString(fighter.player!!.color1!!, 36) + ";"
                            str += Integer.toString(fighter.player!!.color2!!, 36) + ";"
                            str += Integer.toString(fighter.player!!.color3!!, 36) + ";"
                            if (fight.getFighters(2).size > 7)
                                str += "1;"
                            else
                                str += "0;"
                        }
                        stra = str.substring(1)
                        stra = "-$stra"
                        fight.setDefenders(stra)
                    }
                }
            }
            return str
        }
    }
}
