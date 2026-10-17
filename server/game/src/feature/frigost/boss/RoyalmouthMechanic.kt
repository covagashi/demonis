package feature.frigost.boss

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.onFighterDie

class RoyalmouthMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.ROYALMOUTH

    override fun onPushResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                fromCellId: Int, toCellId: Int, collision: Boolean) {
        if (!context.isBoss(target)) {
            return
        }
        if (!collision && fromCellId != toCellId) {
            context.openUntilTurnStart(caster)
            return
        }
        if (collision) {
            killAlignedPlayers(context, caster)
        }
    }

    private fun killAlignedPlayers(context: FrigostFightContext, caster: Fighter?) {
        val boss = context.getBoss()
        if (boss == null || boss.getCell() == null) {
            return
        }
        for (fighter in context.getFight().getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.isInvocation() || fighter.getPlayer() == null
                || fighter.getCell() == null || context.isBoss(fighter)) {
                continue
            }
            if (PathFinding.casesAreInSameLine(context.getFight().getMap(),
                boss.getCell()!!.getId(), fighter.getCell()!!.getId(), 'z', 64)) {
                fighter.setPdv(0)
                context.getFight().onFighterDie(fighter, caster ?: boss)
            }
        }
    }
}
