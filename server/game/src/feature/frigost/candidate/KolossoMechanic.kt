package feature.frigost.candidate

import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter

class KolossoMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.KOLOSSO

    override fun adjustIncomingDamage(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (damage <= 0 || !context.isBoss(target)) {
            return damage
        }
        if (caster != null && caster.isInvocation()) {
            context.openUntilTurnStart(caster)
            return damage
        }
        return super.adjustIncomingDamage(context, target, caster, damage)
    }
}
