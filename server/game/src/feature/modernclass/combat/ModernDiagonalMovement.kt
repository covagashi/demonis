package feature.modernclass.combat
import area.map.GameCase
import common.SocketManager
import feature.frigost.FrigostRuntime
import fight.Fight
import fight.Fighter
import fight.traps.Trap
import common.PathFinding
import client.getTotalStats
import fight.onFighterDie

/** Missing diagonal primitive; orthogonal and ordinary Retro movement stay native. */
object ModernDiagonalMovement {
    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, target: Fighter, origin: GameCase, distance: Int, push: Boolean, noDamage: Boolean, spell: Int): Boolean {
        var origin = origin
        if (origin === target.getCell()) origin = caster.getCell()!!
        var dx = target.getCell()!!.getModernCoordX() - origin.getModernCoordX()
        var dy = target.getCell()!!.getModernCoordY() - origin.getModernCoordY()
        if (dx == 0 || Math.abs(dx) != Math.abs(dy)) return false
        if (target.haveState(6) || target.haveState(157) || ModernMovementPolicy.immovable(target)) return true
        dx = Integer.signum(dx) * (if (push) 1 else -1)
        dy = Integer.signum(dy) * (if (push) 1 else -1)
        val steps = if (distance > 1) distance / 2 else distance
        val from = target.getCell()!!.getId()
        var collision = false
        var destination = target.getCell()
        for (n in 0 until steps) {
            val next = at(fight, destination!!.getModernCoordX() + dx, destination.getModernCoordY() + dy)
            val sideA = at(fight, destination.getModernCoordX() + dx, destination.getModernCoordY())
            val sideB = at(fight, destination.getModernCoordX(), destination.getModernCoordY() + dy)
            if (!free(next) || !free(sideA) || !free(sideB)) {
                collision = true
                if (push && !noDamage) {
                    val remaining = 2 * (steps - n)
                    collisionDamage(fight, caster, target, remaining, true)
                    val wall = next?.getFirstFighter()
                    if (wall != null) collisionDamage(fight, caster, wall, remaining, false)
                }
                break
            }
            destination = next!!
            var trap = false
            for (candidate in fight.getAllTraps()) if (PathFinding.getDistanceBetween(fight.getMap(), candidate.cell.getId(), destination.getId()) <= candidate.size.toInt()) trap = true
            if (trap) break
        }
        if (!target.isDead() && destination !== target.getCell()) {
            target.getCell()!!.removeFighter(target)
            target.setCell(destination)
            destination!!.addFighter(target)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 5, "" + caster.getId(), target.getId().toString() + "," + destination.getId())
            if (push) FrigostRuntime.INSTANCE.onPushResolved(fight, caster, target, from, destination.getId(), collision)
            else FrigostRuntime.INSTANCE.onForcedMoveResolved(fight, caster, target, from, destination.getId(), 6, spell)
            if (push) feature.gladiatrool.GladiaRoyalmouth.pushed(fight, caster, target, from, destination.getId(), collision)
            ForgelanceSpearManager.INSTANCE.refresh(fight)
            Trap.doTraps(fight, target)
        }
        return true
    }

    private fun free(cell: GameCase?): Boolean {
        return cell != null && cell.isWalkable(true) && cell.getFighters().isEmpty()
    }

    private fun at(fight: Fight, x: Int, y: Int): GameCase? {
        for (c in fight.getMap().getCases()) if (c.getModernCoordX() == x && c.getModernCoordY() == y) return c
        return null
    }

    private fun collisionDamage(fight: Fight, caster: Fighter, target: Fighter, remaining: Int, main: Boolean) {
        var value = ((caster.getLvl() / 2.0 + caster.getTotalStats().getEffect(414) - target.getTotalStats().getEffect(415) + feature.modernclass.combat.HuppermagePortalRuntime.pushResistancePenalty(target) + 32) * remaining / (if (main) 4.0 else 8.0)).toInt()
        value = PortalMechanicStateManager.INSTANCE.adjustPushDamage(target, caster, Math.max(0, value))
        if (value <= 0) return
        val before = target.getPdv()
        target.removePdv(caster, Math.min(before, value))
        PortalMechanicStateManager.INSTANCE.onPushDamage(target)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, "" + caster.getId(), target.getId().toString() + ",-" + (before - target.getPdv()))
        if (target.getPdv() <= 0) fight.onFighterDie(target, caster)
    }
}
