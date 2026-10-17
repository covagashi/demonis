package feature.frigost.candidate

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.onFighterDie

class NilezaMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.NILEZA

    override fun onPushCollision(context: FrigostFightContext, caster: Fighter?, pushed: Fighter?,
                                 wallTarget: Fighter?, collisionDamage: Int) {
        if (context.isBoss(pushed) && collisionDamage > 0) {
            context.openUntilTurnStart(caster)
        }
    }

    override fun onTurnEnd(context: FrigostFightContext, current: Fighter?) {
        if (current == null || current.isDead() || current.isInvocation() || current.getPlayer() == null
            || current.getCell() == null) {
            return
        }
        for (ally in context.getFight().getFighters(current.getTeam2())) {
            if (ally == null || ally.getId() == current.getId() || ally.isDead() || ally.isInvocation()
                || ally.getPlayer() == null || ally.getCell() == null) {
                continue
            }
            val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
                current.getCell()!!.getId(), ally.getCell()!!.getId())
            val closeAndAligned = distance < CLOSE_RANGE_LIMIT
                && PathFinding.casesAreInSameLine(context.getFight().getMap(),
                current.getCell()!!.getId(), ally.getCell()!!.getId(), 'z', 64)
            if (closeAndAligned || distance > LONG_RANGE_LIMIT) {
                ally.setPdv(0)
                context.getFight().onFighterDie(ally, context.getBoss()!!)
            }
        }
    }

    private companion object {
        const val CLOSE_RANGE_LIMIT = 3
        const val LONG_RANGE_LIMIT = 9
    }
}
