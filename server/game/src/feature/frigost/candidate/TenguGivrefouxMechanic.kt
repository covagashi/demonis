package feature.frigost.candidate

import area.map.GameCase
import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.onFighterDie

class TenguGivrefouxMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.TENGU_GIVREFOUX

    override fun onWeaponHitResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                     targetCellId: Int) {
        if (!isMonster(target, FrigostBossCatalog.YOMI_GIVREFOUX)
            || target!!.getCell() == null || context.getBoss()!!.getCell() == null) {
            return
        }
        if (!PathFinding.casesAreInSameLine(context.getFight().getMap(),
            target.getCell()!!.getId(), context.getBoss()!!.getCell()!!.getId(), 'z', 70)) {
            return
        }
        val round = context.getFight().getTurnTotal()
        context.setCounter(YOMI_ROUND, round)
        evaluateDoubleTrigger(context, round)
    }

    override fun onForcedMoveResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                      fromCellId: Int, toCellId: Int, effectId: Int, spellId: Int) {
        if (!isMonster(target, FrigostBossCatalog.YOKAI_GIVREFOUX)
            || context.getBoss()!!.getCell() == null) {
            return
        }
        if (!isDiagonal(context, toCellId, context.getBoss()!!.getCell()!!.getId())) {
            return
        }
        val round = context.getFight().getTurnTotal()
        context.setCounter(YOKAI_ROUND, round)
        evaluateDoubleTrigger(context, round)
    }

    override fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
        super.onTurnStart(context, current)
        if (!context.isBoss(current)) {
            return
        }
        val round = context.getFight().getTurnTotal()
        if (context.hasFlag(PENDING_UNLOCK)) {
            context.clearFlag(PENDING_UNLOCK)
            context.openForRounds(VULNERABILITY_ROUNDS)
        } else if (context.getCounter(YOMI_ROUND) == round
            && context.getCounter(YOKAI_ROUND) != round) {
            sanctionIncompleteYomiCycle(context)
        }
        context.setCounter(YOMI_ROUND, -1)
        context.setCounter(YOKAI_ROUND, -1)
    }

    private fun sanctionIncompleteYomiCycle(context: FrigostFightContext) {
        var killed = 0
        for (fighter in context.getFight().getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.isInvocation() || fighter.getPlayer() == null) {
                continue
            }
            fighter.setPdv(0)
            context.getFight().onFighterDie(fighter, context.getBoss()!!)
            if (++killed == 2) {
                break
            }
        }
    }

    private fun evaluateDoubleTrigger(context: FrigostFightContext, round: Int) {
        if (context.getCounter(YOMI_ROUND) == round && context.getCounter(YOKAI_ROUND) == round) {
            context.setFlag(PENDING_UNLOCK)
        }
    }

    private fun isDiagonal(context: FrigostFightContext, firstCellId: Int, secondCellId: Int): Boolean {
        val first = context.getFight().getMap().getCase(firstCellId)
        val second = context.getFight().getMap().getCase(secondCellId)
        if (first == null || second == null) {
            return false
        }
        val firstCoord = GameCase.getCaseCoordonnee(context.getFight().getMap(), firstCellId)
        val secondCoord = GameCase.getCaseCoordonnee(context.getFight().getMap(), secondCellId)
        return Math.abs(firstCoord.x - secondCoord.x) == 1
            && Math.abs(firstCoord.y - secondCoord.y) == 1
    }

    private fun isMonster(fighter: Fighter?, templateId: Int): Boolean {
        val mob = fighter?.getMob()
        return mob != null && mob.hasTemplate() && mob.template.getId() == templateId
    }

    private companion object {
        const val YOMI_ROUND = "tengu.yomi.round"
        const val YOKAI_ROUND = "tengu.yokai.round"
        const val PENDING_UNLOCK = "tengu.unlock.pending"
        const val VULNERABILITY_ROUNDS = 4
    }
}
