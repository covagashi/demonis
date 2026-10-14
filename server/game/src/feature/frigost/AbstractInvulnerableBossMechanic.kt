package feature.frigost

import fight.Fighter

abstract class AbstractInvulnerableBossMechanic : FrigostBossMechanic {

    override fun onFightStart(context: FrigostFightContext) {
        context.setBossInvulnerable(true)
    }

    override fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
        context.evaluateRelock(current)
    }

    override fun adjustIncomingDamage(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (damage <= 0 || !context.isBoss(target)) {
            return damage
        }
        return if (context.isBossInvulnerable()) 0 else damage
    }
}
