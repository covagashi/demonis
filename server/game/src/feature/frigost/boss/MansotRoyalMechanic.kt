package feature.frigost.boss

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class MansotRoyalMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.MANSOT_ROYAL

    override fun onHealApplied(context: FrigostFightContext, target: Fighter?, caster: Fighter?, amount: Int) {
        val boss = context.getBoss()
        if (amount <= 0 || target == null || boss == null || context.isBoss(target)
            || target.getCell() == null || boss.getCell() == null) {
            return
        }
        val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
            target.getCell()!!.getId(), boss.getCell()!!.getId())
        if (distance == 1) {
            context.openForRounds(VULNERABILITY_ROUNDS)
        }
    }

    override fun onResurrectionResolved(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (context.isBoss(target)) {
            context.setBossInvulnerable(true)
        }
    }

    private companion object {
        const val VULNERABILITY_ROUNDS = 6
    }
}
