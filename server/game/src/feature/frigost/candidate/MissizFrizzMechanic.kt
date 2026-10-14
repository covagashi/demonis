package feature.frigost.candidate

import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.spells.Effect

class MissizFrizzMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.MISSIZ_FRIZZ

    override fun adjustMpRemoval(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                 requested: Int, computedRemoval: Int, spellId: Int): Int {
        if (requested <= 0 || target == null || target.getMob() == null || !isCrystallizationRound(context)) {
            return computedRemoval
        }
        Effect.applyDemonisDirectEffect(context.getFight(),
            caster ?: context.getBoss(), target, target.getCell(),
            spellId, 1, 128, MP_BONUS, MP_BONUS, -1, 1, false)
        return 0
    }

    override fun onForcedMoveResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                      fromCellId: Int, toCellId: Int, effectId: Int, spellId: Int) {
        // El cliente Retro no sabe matérialiser todas los congères 2.x. El déplacement
        // effectif del boss constitue así que el signal de compatibilité Antigel, sin inventar
        // un estado o un hechizo disparado no certificado.
        if (context.isBoss(target) && fromCellId != toCellId) {
            context.openUntilTurnStart(caster)
        }
    }

    private fun isCrystallizationRound(context: FrigostFightContext): Boolean {
        val round = context.getFight().getTurnTotal()
        return round >= 2 && ((round - 2) % 3) == 0
    }

    private companion object {
        const val MP_BONUS = 3
    }
}
