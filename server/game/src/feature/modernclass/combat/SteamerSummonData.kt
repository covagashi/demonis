package feature.modernclass.combat

import entity.monster.Monster
import fight.Fighter
import client.other.Stats
import client.getTotalStatsWithoutFightBuffs

/** Local 2.68 named-monstruo complement, not imported persistent modern monstruo Ids.
 * HP follows Giny SummonedMonster/FighterStats; equipment characteristics exclude fight buffs. */
object SteamerSummonData {
    @JvmStatic
    fun create(shell: Monster, owner: Fighter, business: String, rank: Int): Monster.MobGrade {
        if (rank < 1 || rank > 3) throw IllegalArgumentException("Unpublished summon rank " + rank)
        val baseHP: Int
        val lifePercent: Int
        val entries: Array<IntArray>
        if (business == "STEAMER_OFFENSIVE_COURANT" && rank == 1) {
            baseHP = 20; lifePercent = 32; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_OFFENSIVE_COURANT" && rank == 2) {
            baseHP = 35; lifePercent = 36; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_OFFENSIVE_COURANT" && rank == 3) {
            baseHP = 50; lifePercent = 40; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_DEFENSIVE" && rank == 1) {
            baseHP = 20; lifePercent = 32; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_DEFENSIVE" && rank == 2) {
            baseHP = 35; lifePercent = 36; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_DEFENSIVE" && rank == 3) {
            baseHP = 50; lifePercent = 40; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_TACTICAL" && rank == 1) {
            baseHP = 20; lifePercent = 32; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_TACTICAL" && rank == 2) {
            baseHP = 35; lifePercent = 36; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else if (business == "STEAMER_TACTICAL" && rank == 3) {
            baseHP = 50; lifePercent = 40; entries = arrayOf(intArrayOf(118, 0, 100), intArrayOf(126, 0, 100), intArrayOf(123, 0, 100), intArrayOf(119, 0, 100), intArrayOf(124, 0, 100), intArrayOf(210, 10, 0), intArrayOf(211, 10, 0), intArrayOf(212, 10, 0), intArrayOf(213, 10, 0), intArrayOf(214, 10, 0))
        } else throw IllegalArgumentException("Unmapped turret " + business + ":" + rank)
        val source: Stats = owner.getPlayer()!!.getTotalStatsWithoutFightBuffs()
        val life = (baseHP * (1 + owner.getLvl() / 100.0)).toInt() + (lifePercent / 100.0 * Math.max(0, owner.getDemonisBasePdvMax() - source.getEffect(125))).toInt()
        val grade = Monster.MobGrade(shell, rank, owner.getLvl(), 6, 0, "0;0;0;0;0;0;0", "0,0,0,0,0", "0;0;0;1", "", Math.max(1, life), 0, 0, 0)
        grade.stats.clear()
        grade.stats.put(111, 6)
        grade.stats.put(128, 0)
        for (e in entries) grade.stats.put(e[0], e[1] + (e[2] / 100.0 * source.getEffect(e[0])).toInt())
        grade.stats.put(112, source.getEffect(112)) // Retro has no per-element flat-daño characteristics.
        return grade
    }
}
