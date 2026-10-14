package feature.frigost.candidate

import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class KlimeMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.KLIME

    override fun onPushCollision(context: FrigostFightContext, caster: Fighter?, pushed: Fighter?,
                                 wallTarget: Fighter?, collisionDamage: Int) {
        if (context.isBoss(wallTarget) && pushed != null && !context.isBoss(pushed)) {
            context.openForRounds(VULNERABILITY_ROUNDS)
        }
    }

    private companion object {
        const val VULNERABILITY_ROUNDS = 1
    }
}
