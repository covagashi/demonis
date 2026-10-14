package feature.frigost.candidate

import area.map.GameCase
import common.SocketManager
import feature.frigost.AbstractInvulnerableBossMechanic
import feature.frigost.FrigostBossCatalog
import feature.frigost.FrigostFightContext
import feature.frigost.FrigostTemporalGeometry
import fight.Fighter
import java.util.concurrent.ThreadLocalRandom

class ComteHarebourgMechanic : AbstractInvulnerableBossMechanic() {

    override fun getBossTemplateId(): Int = FrigostBossCatalog.COMTE_HAREBOURG

    override fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
        super.onTurnStart(context, current)
        if (current == null || current.isInvocation() || current.getPlayer() == null) {
            return
        }
        val rotations = intArrayOf(90, 180, 270)
        context.setCounter(rotationKey(current), rotations[ThreadLocalRandom.current().nextInt(rotations.size)])
    }

    override fun resolveSpellTargetCell(context: FrigostFightContext, caster: Fighter?,
                                        requestedCellId: Int, spellId: Int): Int {
        if (caster == null || caster.getCell() == null || caster.isInvocation() || caster.getPlayer() == null
            || requestedCellId == caster.getCell()!!.getId()) {
            return requestedCellId
        }
        val rotation = context.getCounter(rotationKey(caster))
        if (rotation == 0) {
            return requestedCellId
        }
        return FrigostTemporalGeometry.rotateAround(context.getFight().getMap(),
            caster.getCell()!!.getId(), requestedCellId, rotation)
    }

    override fun adjustIncomingDamage(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (damage <= 0 || !context.isBoss(target) || caster == null
            || caster.getCell() == null || target!!.getCell() == null) {
            return damage
        }
        val round = Math.max(1, context.getFight().getTurnTotal())
        if ((round and 1) == 1) {
            val destinationId = FrigostTemporalGeometry.rotateAround(context.getFight().getMap(),
                target!!.getCell()!!.getId(), caster.getCell()!!.getId(), 180)
            moveIfFree(context, caster, destinationId)
            return 0
        }

        val bossDestinationId = FrigostTemporalGeometry.rotateAround(context.getFight().getMap(),
            caster.getCell()!!.getId(), target!!.getCell()!!.getId(), 180)
        val destination = context.getFight().getMap().getCase(bossDestinationId)
        if (destination != null && destination.getFirstFighter() != null
            && destination.getFirstFighter()!!.getPlayer() != null
            && !destination.getFirstFighter()!!.isInvocation()) {
            context.openUntilTurnStart(caster)
            return damage
        }
        return 0
    }

    private fun moveIfFree(context: FrigostFightContext, fighter: Fighter, destinationId: Int) {
        val destination = context.getFight().getMap().getCase(destinationId)
        if (destination == null || !destination.isWalkable(true)
            || !destination.getFighters().isEmpty() || fighter.getCell() == null) {
            return
        }
        fighter.getCell()!!.removeFighter(fighter)
        fighter.setCell(destination)
        destination.addFighter(fighter)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(context.getFight(), 7, 4,
            context.getBoss()!!.getId().toString(), fighter.getId().toString() + "," + destinationId)
    }

    private fun rotationKey(fighter: Fighter): String = "comte.rotation." + fighter.getId()
}
