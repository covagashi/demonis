package feature.frigost.boss

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class GrolloumMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.GROLLOUM

    override fun onResurrectionResolved(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (target != null && target.getMob() != null && !context.isBoss(target)) {
            context.setFlag(RESURRECTED_PREFIX + target.getId())
        }
    }

    override fun onFighterDeath(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (target == null || !context.hasFlag(RESURRECTED_PREFIX + target.getId())
            || target.getCell() == null || context.getBoss()!!.getCell() == null) {
            return
        }
        val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
            target.getCell()!!.getId(), context.getBoss()!!.getCell()!!.getId())
        if (distance == 1) {
            context.openUntilTurnStart(caster)
        }
        context.clearFlag(RESURRECTED_PREFIX + target.getId())
    }

    override fun adjustMpRemoval(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                 requested: Int, computedRemoval: Int, spellId: Int): Int {
        if (requested > 0 && context.isBoss(target)) {
            context.setBossInvulnerable(true)
            return 0
        }
        return computedRemoval
    }

    private companion object {
        const val RESURRECTED_PREFIX = "grolloum.resurrected."
    }
}
