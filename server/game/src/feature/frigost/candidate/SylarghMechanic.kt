package feature.frigost.candidate

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class SylarghMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.SYLARGH

    override fun onResurrectionResolved(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (target != null && target.getMob() != null && !context.isBoss(target)) {
            context.setFlag(resurrectedKey(target))
        }
    }

    override fun onFighterDeath(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (target == null || !context.hasFlag(resurrectedKey(target))
            || target.getCell() == null || context.getBoss()!!.getCell() == null) {
            return
        }
        val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
            target.getCell()!!.getId(), context.getBoss()!!.getCell()!!.getId())
        if (distance >= 5 && distance <= 10) {
            context.openUntilTurnStart(caster)
        }
        context.clearFlag(resurrectedKey(target))
    }

    private fun resurrectedKey(fighter: Fighter): String = "sylargh.resurrected." + fighter.getId()
}
