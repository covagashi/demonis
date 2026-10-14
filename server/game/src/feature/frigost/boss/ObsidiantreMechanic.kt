package feature.frigost.boss

import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class ObsidiantreMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.OBSIDIANTRE

    override fun onPushCollision(context: FrigostFightContext, caster: Fighter?, pushed: Fighter?,
                                 wallTarget: Fighter?, collisionDamage: Int) {
        if (context.isBoss(wallTarget) && pushed != null && !context.isBoss(pushed)) {
            context.openForRounds(VULNERABILITY_ROUNDS)
        }
    }

    private companion object {
        const val VULNERABILITY_ROUNDS = 3
    }
}
