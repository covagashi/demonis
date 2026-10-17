package feature.frigost.candidate

import feature.frigost.FrigostBossMechanic
import feature.frigost.FrigostFightContext
import feature.frigost.FrigostVisualField
import fight.Fighter
import fight.onFighterDie

class KorriandreMechanic : FrigostBossMechanic {

    override fun getBossTemplateId(): Int = feature.frigost.FrigostBossCatalog.KORRIANDRE

    override fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
        if (!isPlayer(current) || current!!.getCell() == null) {
            return
        }
        val cellId = current.getCell()!!.getId()
        if (context.containsCell(ALL_GLYPHS, cellId)) {
            kill(context, current)
            return
        }
        context.addCell(ALL_GLYPHS, cellId)
        context.addCell(ownerKey(current), cellId)
        FrigostVisualField.showCell(context.getFight(), current, cellId)
    }

    override fun onTurnEnd(context: FrigostFightContext, current: Fighter?) {
        if (!isPlayer(current) || current!!.isDead() || current.getCell() == null) {
            return
        }
        if (context.containsCell(ALL_GLYPHS, current.getCell()!!.getId())) {
            kill(context, current)
        }
    }

    override fun onFighterDeath(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
        if (!isPlayer(target)) {
            return
        }
        val owned = context.getCellsSnapshot(ownerKey(target!!))
        for (cellId in owned) {
            context.removeCell(ALL_GLYPHS, cellId)
            FrigostVisualField.hideCell(context.getFight(), cellId)
        }
        context.clearCells(ownerKey(target))
    }

    private fun isPlayer(fighter: Fighter?): Boolean = fighter != null && !fighter.isInvocation() && fighter.getPlayer() != null

    private fun ownerKey(fighter: Fighter): String = "korriandre.glyphs.owner." + fighter.getId()

    private fun kill(context: FrigostFightContext, fighter: Fighter) {
        fighter.setPdv(0)
        context.getFight().onFighterDie(fighter, context.getBoss()!!)
    }

    private companion object {
        const val ALL_GLYPHS = "korriandre.glyphs.all"
    }
}
