/*
Versión: 1.0.121-r141
Author: Demonis contributor
Script/File: ModernCombatMovement.java
Descripción: Centralise los déplacements modernos sûrs sin modificar el comportement de hechizos Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Effect

object ModernCombatMovement {
    @JvmStatic
    fun teleport(fight: Fight?, fighter: Fighter?, destination: GameCase?): Boolean {
        if (fight == null || fighter == null || fighter.isDead() || destination == null || !destination.isWalkable(true)) return false
        if (!canTeleportTo(destination.isWalkable(true), !destination.getFighters().isEmpty(),
                destination.getFirstFighter() === fighter)) return false
        val origin = fighter.getCell()
        if (origin == null || origin.getId() == destination.getId()) return false
        origin.removeFighter(fighter)
        fighter.setCell(destination)
        destination.addFighter(fighter)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, fighter.getId().toString(), fighter.getId().toString() + "," + destination.getId())
        return true
    }

    @JvmStatic
    fun canTeleportTo(walkable: Boolean, occupied: Boolean, occupiedByMover: Boolean): Boolean {
        return walkable && (!occupied || occupiedByMover)
    }

    @JvmStatic
    fun push(fight: Fight?, caster: Fighter?, target: Fighter?, origin: GameCase?, cells: Int) {
        if (fight == null || caster == null || target == null || origin == null || cells <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, origin, 0, 1, 5, cells, cells, -1, 0, false)
    }

    @JvmStatic
    fun pull(fight: Fight?, caster: Fighter?, target: Fighter?, origin: GameCase?, cells: Int) {
        if (fight == null || caster == null || target == null || origin == null || cells <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, origin, 0, 1, 6, cells, cells, -1, 0, false)
    }

    @JvmStatic
    fun moveToward(fight: Fight?, mover: Fighter?, destination: GameCase?, cells: Int): Boolean {
        if (fight == null || mover == null || mover.getCell() == null || destination == null || cells <= 0) return false
        val distance = PathFinding.getDistanceBetween(fight.getMap(), mover.getCell()!!.getId(), destination.getId())
        if (distance <= 1) return false
        val cellId = PathFinding.newCaseAfterPush(fight, mover.getCell()!!, destination,
                Math.max(0, Math.min(cells, distance - 1) - 1))
        val target = if (cellId > 0) fight.getMap().getCase(cellId) else null
        return target != null && teleport(fight, mover, target)
    }

    @JvmStatic
    fun moveAway(fight: Fight?, mover: Fighter?, origin: GameCase?, cells: Int) {
        if (fight == null || mover == null || origin == null || cells <= 0) return
        Effect.applyDemonisDirectEffect(fight, mover, mover, origin, 0, 1, 5, cells, cells, -1, 0, false)
    }
}
