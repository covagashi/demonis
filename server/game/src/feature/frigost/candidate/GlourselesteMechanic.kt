package feature.frigost.candidate

import common.PathFinding
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostBossMechanic
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.onFighterDie

class GlourselesteMechanic : FrigostBossMechanic {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.GLOURSELESTE

    override fun adjustIncomingDamage(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (damage <= 0 || !context.isBoss(target)) {
            return damage
        }
        if (caster == null || caster.getCell() == null || target!!.getCell() == null) {
            return 0
        }
        val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
            caster.getCell()!!.getId(), target.getCell()!!.getId())
        return if (distance == 1) damage else 0
    }

    override fun adjustMpRemoval(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                 requested: Int, computedRemoval: Int, spellId: Int): Int {
        if (requested > 0 && context.isBoss(target)) {
            context.setFlag(RESUGLOURS)
        }
        return computedRemoval
    }

    override fun onForcedMoveResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                      fromCellId: Int, toCellId: Int, effectId: Int, spellId: Int) {
        if (context.isBoss(target) && fromCellId != toCellId) {
            context.setFlag(RESUGLOURS)
        }
    }

    override fun onPushCollision(context: FrigostFightContext, caster: Fighter?, pushed: Fighter?,
                                 wallTarget: Fighter?, collisionDamage: Int) {
        if (collisionDamage <= 0 || pushed == null || pushed.isDead()) {
            return
        }
        if (pushed.getPlayer() != null && !pushed.isInvocation()) {
            pushed.setPdv(0)
            context.getFight().onFighterDie(pushed, caster ?: context.getBoss()!!)
        }
    }

    private companion object {
        const val RESUGLOURS = "glourseleste.resuglours.active"
    }
}
