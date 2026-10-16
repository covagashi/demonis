package `object`.entity

import common.Formulas
import game.world.World
import game.world.World.Couple
import kernel.Constant
import `object`.GameObject
import org.apache.commons.lang3.ArrayUtils

import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory
import client.getGrade

private val log = LoggerFactory.getLogger("SoulStone")

class SoulStone : GameObject {

    private var monsters: ArrayList<Couple<Int, Int>>? = null
    private var mobString: String? = null

    /** Detached reconstruction after a verified transaction; no constructor SQL. */
    constructor(id: Long, quantity: Int, template: Int, pos: Int, stats: String, puit: Int, rarity: Int, mimibiote: Int) :
            super(id, template, quantity, pos, client.other.Stats(), ArrayList(), HashMap(), HashMap(), puit, rarity, mimibiote) {
        feature.frigost.quests.QuestSouls.contents(stats)
        for (row in stats.javaSplit(",")) {
            val fields = row.javaSplit("#")
            val monster = World.world.getMonstre(Integer.parseInt(fields[3], 16))
            if (monster == null || monster.getGrade(Integer.parseInt(fields[1])) == null) throw IllegalStateException("Captured native grade absent")
        }
        this.monsters = ArrayList()
        super.parseStringToStats(stats, false)
        this.parseStringToStats(stats)
        this.mobString = stats
    }

    constructor(id: Long, quantity: Int, template: Int, pos: Int, strStats: String?) :
            super(id, template, quantity, pos, strStats ?: "", 0, 0, -1) {
        this.monsters = ArrayList()
        // DEMONIS_EMPTY_SOULSTONE_GUARD_1539
        // Une pierre legacy peut exister avec une chaine de monstres vide ; ce cas represente simplement une pierre sans contenu exploitable.
        if (strStats == null || strStats.trim().isEmpty()) {
            this.mobString = ""
            return
        }
        this.parseStringToStats(strStats)
        if (strStats.contains("|")) {
            // TODO : a eliminar a terme, permite justo de gestionado los transitions de piedra de ame actual hacia el nuevo sistema
            val split = strStats.javaSplit("|")
            var stats = ""
            for (s in split) {
                try {
                    val monstre = Integer.parseInt(s.javaSplit(",")[0])
                    val grade = 5
                    stats += "274#" + grade + "#0#" + Integer.toHexString(monstre) + ","

                } catch (e: Exception) {
                    log.error("Error", e)
                }
            }
            stats = Formulas.removeLastChar(stats)!!
            this.setModification()
            this.mobString = stats
        } else if (!strStats.contains("#")) {
            var stats = ""

            try {
                val monstre = Integer.parseInt(strStats.javaSplit(",")[0])
                val grade = 5
                stats += "274#" + grade + "#0#" + Integer.toHexString(monstre)

            } catch (e: Exception) {
                log.error("Error", e)
            }

            this.setModification()
            this.mobString = stats

        } else {
            this.mobString = strStats
        }
    }

    fun parseStringToStats(m: String) {
        if (!m.equals("", ignoreCase = true)) {
            if (this.monsters == null)
                this.monsters = ArrayList()

            // TODO : a eliminar a terme, permite justo de gestionado los transitions de piedra de ame actual hacia el nuevo sistema
            if (m.contains("|")) {
                val split = m.javaSplit("|")
                for (s in split) {
                    try {
                        val monstre = Integer.parseInt(s.javaSplit(",")[0])
                        val level = Integer.parseInt(s.javaSplit(",")[1])
                        val couple = Couple(monstre, level)
                        this.monsters!!.add(couple)
                    } catch (e: Exception) {
                        log.error("Error en parseStringToStats", e)
                    }
                }
            } else if (!m.contains("#")) {
                try {
                    val monstre = Integer.parseInt(m.javaSplit(",")[0])
                    val level = Integer.parseInt(m.javaSplit(",")[1])
                    val couple = Couple(monstre, level)
                    this.monsters!!.add(couple)
                } catch (e: Exception) {
                    log.error("Error en parseStringToStats", e)
                }
            }
            // Nouveau systeme plus proche du fonctionnement offi  - Integer.toHexString(coupl.first) passe decimal en Hexa / Integer.parseInt(stats[0], 16); passe hexa en decimal
            else {
                val split = m.javaSplit(",")
                for (s in split) {
                    val StatsInvok = Integer.parseInt(s.javaSplit("#")[0], 16)
                    try {
                        if (StatsInvok == 621 || StatsInvok == 623 || StatsInvok == 628) {
                            val monstre = Integer.parseInt(s.javaSplit("#")[3], 16)
                            val level = World.world.getMonstre(monstre)!!.getGrade(Integer.parseInt(s.javaSplit("#")[1]))!!.level
                            val couple = Couple(monstre, level)
                            this.monsters!!.add(couple)
                        } else {
                            //System.out.println("Extraño, no es una stat de piedra de alma habitual, se ignora");
                        }
                    } catch (e: Exception) {
                        log.error("Error en parseStringToStats", e)
                    }
                }

            }

        }
    }

    override fun parseStatsString(): String {
        /*StringBuilder stats = new StringBuilder();
        boolean isFirst = true;
        for (Couple<Integer, Integer> coupl : this.monsters) {
            if (!isFirst)
                stats.append(",");
            try {
                stats.append("26f#0#0#").append(Integer.toHexString(coupl.first));
            } catch (Exception e) {
                e.printStackTrace();
                continue;
            }
            isFirst = false;
        }*/
        return mobString!!
    }

    fun parseGroupData(): String {
        val toReturn = StringBuilder()
        var isFirst = true
        for (curMob in this.monsters!!) {
            if (!isFirst)
                toReturn.append(";")
            toReturn.append(curMob.first).append(",").append(curMob.second).append(",").append(curMob.second)
            isFirst = false
        }
        return toReturn.toString()
    }

    override fun parseToSave(): String? {
        /*StringBuilder toReturn = new StringBuilder();
        boolean isFirst = true;
        for (Couple<Integer, Integer> curMob : this.monsters) {
            if (!isFirst)
                toReturn.append("|");
            toReturn.append(curMob.first).append(",").append(curMob.second);
            isFirst = false;
        }*/
        return mobString
    }

    companion object {
        @JvmStatic
        fun isInArenaMap(id: Int): Boolean {
            return ArrayUtils.contains(Constant.ARENA_MAPID, id)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

