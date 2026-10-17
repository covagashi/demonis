package feature.frigost.boss

import common.PathFinding
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import fight.Fighter
import fight.spells.Effect
import fight.onFighterDie

class BenLeRipateMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.BEN_LE_RIPATE

    override fun onSummonCreated(context: FrigostFightContext, summon: Fighter?, summoner: Fighter?) {
        if (isTemplate(summon, FrigostBossCatalog.HAMRACK)) {
            checkNormalTrigger(context, summon)
        }
    }

    override fun adjustMpRemoval(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                                 requested: Int, computedRemoval: Int, spellId: Int): Int {
        if (!isTemplate(target, FrigostBossCatalog.HAMRACK) || requested <= 0) {
            return computedRemoval
        }
        // La intento de retirada es anulada y convertie en bonus de 3 PM para el próximo ciclo del Hamrack.
        Effect.applyDemonisDirectEffect(context.getFight(),
            caster ?: context.getBoss(), target, target!!.getCell(),
            spellId, 1, 128, HAMRACK_MP_BONUS, HAMRACK_MP_BONUS, -1, 1, false)
        return 0
    }

    override fun onMoveResolved(context: FrigostFightContext, fighter: Fighter?, fromCellId: Int, toCellId: Int) {
        if (isTemplate(fighter, FrigostBossCatalog.HAMRACK) && fromCellId != toCellId) {
            checkNormalTrigger(context, fighter)
        }
    }

    override fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
        super.onTurnStart(context, current)
        if (!isTemplate(current, FrigostBossCatalog.HAMRACK)) {
            return
        }
        val triggerKey = triggerKey(current)
        if (context.hasFlag(triggerKey)) {
            return
        }
        val turn = context.incrementCounter(turnKey(current))
        if (turn >= HAMRACK_EXPIRATION_TURN) {
            expireHamrack(context, current)
        }
    }

    private fun checkNormalTrigger(context: FrigostFightContext, hamrack: Fighter?) {
        val boss = context.getBoss()
        if (hamrack == null || boss == null || hamrack.getCell() == null || boss.getCell() == null
            || context.hasFlag(triggerKey(hamrack))) {
            return
        }
        val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
            hamrack.getCell()!!.getId(), boss.getCell()!!.getId())
        if (distance == 1) {
            context.setFlag(triggerKey(hamrack))
            context.openForRounds(VULNERABILITY_ROUNDS)
        }
    }

    private fun expireHamrack(context: FrigostFightContext, hamrack: Fighter?) {
        if (hamrack == null || hamrack.isDead() || hamrack.getCell() == null) {
            return
        }
        for (fighter in context.getFight().getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.isInvocation() || fighter.getPlayer() == null
                || fighter.getCell() == null) {
                continue
            }
            val distance = PathFinding.getDistanceBetween(context.getFight().getMap(),
                hamrack.getCell()!!.getId(), fighter.getCell()!!.getId())
            if (distance == 1) {
                fighter.setPdv(0)
                context.getFight().onFighterDie(fighter, hamrack)
            }
        }
        hamrack.setPdv(0)
        context.getFight().onFighterDie(hamrack, hamrack)
    }

    private fun isTemplate(fighter: Fighter?, templateId: Int): Boolean {
        val mob = fighter?.getMob()
        return mob != null && mob.hasTemplate() && mob.template.getId() == templateId
    }

    private fun turnKey(hamrack: Fighter?): String = "ben.hamrack.turn." + hamrack!!.getId()

    private fun triggerKey(hamrack: Fighter?): String = "ben.hamrack.triggered." + hamrack!!.getId()

    private companion object {
        const val VULNERABILITY_ROUNDS = 5
        const val HAMRACK_EXPIRATION_TURN = 4
        const val HAMRACK_MP_BONUS = 3
    }
}
