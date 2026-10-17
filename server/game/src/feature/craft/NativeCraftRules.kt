// Port de upstream 1.8.102 (feature/craft/NativeCraftRules.java, sprint S07).
package feature.craft

import common.Formulas
import job.JobConstant

/** Regular native craft formulas; no inventory, World, SQL or XP mutation. */
object NativeCraftRules {
    @JvmStatic
    fun success(skill: Int, level: Int, cases: Int, roll: Int): Boolean {
        require(roll in 1..100) { "Craft roll" }
        return skill == 109 || JobConstant.getChanceByNbrCaseByLvl(level, cases) >= roll
    }

    @JvmStatic
    fun xp(level: Int, cases: Int, rate: Int, success: Boolean, maging: Boolean): Int {
        return if (success || !maging) Formulas.calculXpWinCraft(level, cases) * rate else 0
    }
}
