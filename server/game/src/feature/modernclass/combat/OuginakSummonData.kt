package feature.modernclass.combat

import entity.monster.Monster
import fight.Fighter

/** Local named monster5865 complement; only runtime shell440 is used in Retro. No owner-stat inheritance in source. */
object OuginakSummonData {
    @JvmStatic
    fun create(shell: Monster, owner: Fighter, rank: Int): Monster.MobGrade {
        val hp: Int
        val pa: Int
        val pm: Int
        val stats: Array<IntArray>
        when (rank) {
            1 -> {
                hp = 100; pa = 6; pm = 3
                stats = arrayOf(intArrayOf(118, 70), intArrayOf(126, 0), intArrayOf(123, 0), intArrayOf(119, 50), intArrayOf(124, 100), intArrayOf(210, 20), intArrayOf(211, -5), intArrayOf(212, 5), intArrayOf(213, 30), intArrayOf(214, 10))
            }
            2 -> {
                hp = 200; pa = 6; pm = 3
                stats = arrayOf(intArrayOf(118, 160), intArrayOf(126, 0), intArrayOf(123, 0), intArrayOf(119, 100), intArrayOf(124, 175), intArrayOf(210, 20), intArrayOf(211, -5), intArrayOf(212, 5), intArrayOf(213, 30), intArrayOf(214, 10))
            }
            3 -> {
                hp = 300; pa = 6; pm = 4
                stats = arrayOf(intArrayOf(118, 250), intArrayOf(126, 0), intArrayOf(123, 0), intArrayOf(119, 150), intArrayOf(124, 250), intArrayOf(210, 20), intArrayOf(211, -5), intArrayOf(212, 5), intArrayOf(213, 30), intArrayOf(214, 10))
            }
            else -> throw IllegalArgumentException("Unpublished Roquet rank " + rank)
        }
        val grade = Monster.MobGrade(shell, rank, owner.getLvl(), pa, pm, "0;0;0;0;0;0;0", "0,0,0,0,0", "0;0;0;1", "", (hp * (1 + owner.getLvl() / 100.0)).toInt(), 0, 0, 0)
        grade.stats.clear()
        grade.stats.put(111, pa)
        grade.stats.put(128, pm)
        for (e in stats) grade.stats.put(e[0], e[1])
        return grade
    }
}
