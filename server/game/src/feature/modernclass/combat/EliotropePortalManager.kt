/*
Versión: 1.0.121-r143
Author: Demonis contributor
Script/File: EliotropePortalManager.java
Descripción: Relaciona el red oficio Eliotrope al lifecycle real de un combate y sécurise projection, traversée y limpieza.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.WeakHashMap
import client.teleport

class EliotropePortalManager private constructor() {

    private val states: MutableMap<Fight, FightState> = Collections.synchronizedMap(WeakHashMap())
    private val activeResolution = ThreadLocal<ResolutionContext>()

    // Upstream 1.8.102 (EliotropePortalManager.java:38).
    /** Consultation pure : ne crée ni ne nettoie le réseau pendant un survol. */
    fun hasPreviewContext(fight: Fight?): Boolean {
        synchronized(states) {
            val state = states[fight]
            // Native spell validation projects even without a portal and creates
            // an empty context. Its mere existence must not disable later hovers.
            return state != null && (state.network.snapshotAll().isNotEmpty() ||
                    state.portalBonusExpirations.isNotEmpty() || state.entraideUntilTurn.isNotEmpty() ||
                    state.neutralizedAtRound.isNotEmpty())
        }
    }

    fun canPlace(fight: Fight?, caster: Fighter?, cell: GameCase?): Boolean {
        if (fight == null || caster == null || caster.isDead() || cell == null || !cell.isWalkable(true)) return false
        if (cell.getFighters().isNotEmpty()) return false
        return state(fight, true)!!.network.findAt(cell.getId()) == null
    }

    fun place(fight: Fight?, caster: Fighter?, cell: GameCase?, stateId: Int): EliotropePortalNetwork.PlacementResult? {
        if (!canPlace(fight, caster, cell)) return null
        return placeInternal(fight, caster, cell, stateId)
    }

    fun placeUnder(fight: Fight?, caster: Fighter?, target: Fighter?, stateId: Int): EliotropePortalNetwork.PlacementResult? {
        if (fight == null || caster == null || target == null || target.getCell() == null) return null
        val cell = target.getCell()
        if (state(fight, true)!!.network.findAt(cell!!.getId()) != null) return null
        return placeInternal(fight, caster, cell, stateId)
    }

    fun hasPortal(fight: Fight?, cell: GameCase?): Boolean {
        val state = state(fight, false)
        return state != null && cell != null && state.network.findAt(cell.getId()) != null
    }

    fun activateUnder(fight: Fight?, caster: Fighter?, target: Fighter?, stateId: Int) {
        if (fight == null || caster == null || target == null || target.getCell() == null) return
        val state = state(fight, true)!!
        val portal = state.network.findAt(target.getCell()!!.getId())
        if (portal == null) {
            placeUnder(fight, caster, target, stateId)
            return
        }
        hidePortal(fight, portal)
        state.network.activate(portal.getCellId())
        state.neutralizedAtRound.remove(portal.getCellId())
        showPortal(fight, portal)
    }

    private fun placeInternal(fight: Fight?, caster: Fighter?, cell: GameCase?, stateId: Int): EliotropePortalNetwork.PlacementResult? {
        val state = state(fight, true)!!
        val result = state.network.place(caster!!.getId(), caster.getTeam(),
                cell!!.getId(), fight!!.getTurnTotal(), stateId)
        if (result != null && result.isPlaced()) {
            if (result.getReplaced() != null) hidePortal(fight, result.getReplaced())
            showPortal(fight, result.getEntity())
        }
        return result
    }

    fun canNeutralize(fight: Fight?, caster: Fighter?, cell: GameCase?): Boolean {
        if (fight == null || caster == null || cell == null) return false
        val portal = state(fight, true)!!.network.findOwnedAt(caster.getId(), cell.getId())
        return portal != null && portal.isActive()
    }

    fun neutralize(fight: Fight, caster: Fighter, cell: GameCase): Boolean {
        if (!canNeutralize(fight, caster, cell)) return false
        val network = state(fight, true)!!.network
        val portal = network.findOwnedAt(caster.getId(), cell.getId())
        hidePortal(fight, portal)
        if (!network.suspend(caster.getId(), cell.getId())) {
            showPortal(fight, portal)
            return false
        }
        state(fight, true)!!.neutralizedAtRound[cell.getId()] = fight.getTurnTotal()
        showPortal(fight, network.findOwnedAt(caster.getId(), cell.getId()))
        return true
    }

    fun project(fight: Fight?, caster: Fighter?, selected: GameCase?): Projection {
        if (fight == null || caster == null || selected == null) return Projection.none(selected)
        onTurnStart(fight)
        val entry = state(fight, true)!!.network.findAt(selected.getId())
        if (entry == null || !entry.isActive()) return Projection.none(selected)
        val route = state(fight, true)!!.network.resolve(entry.getOwnerId(),
                selected.getId(), fight.getTurnTotal(), fight.getMap())
        if (!route.isResolved()) return Projection.none(selected)
        val exitEntity = route.getExit()
        val exit = if (exitEntity == null) null else fight.getMap().getCase(exitEntity.getCellId())
        if (exit == null) return Projection.none(selected)
        val x = exit.getModernCoordX() + selected.getModernCoordX() - caster.getCell()!!.getModernCoordX()
        val y = exit.getModernCoordY() + selected.getModernCoordY() - caster.getCell()!!.getModernCoordY()
        var effective: GameCase? = null
        for (candidate in fight.getMap().getCases()) if (candidate.getModernCoordX() == x && candidate.getModernCoordY() == y) {
            effective = candidate
            break
        }
        var bonus = 0
        val path = route.getPath()
        for (i in 1 until path.size) {
            bonus += Math.max(0, PathFinding.getDistanceBetween(fight.getMap(),
                    path[i - 1].getCellId(), path[i].getCellId())) * 2
        }
        return Projection(selected, effective, route, bonus)
    }

    fun onProjectedCast(fight: Fight, caster: Fighter?, projection: Projection?) {
        if (projection == null || !projection.isProjected() || caster == null || caster.getPlayer() == null
                || !feature.dualclass.ClassOwnership.matches(caster, feature.modernclass.ModernClassRegistry.ELIOTROPE)) return
        addPortalBonus(state(fight, true)!!, caster, fight.getTurnTotal())
    }

    fun onFighterMoved(fight: Fight?, fighter: Fighter?): TraversalOutcome {
        if (fight == null || fighter == null || fighter.isDead() || fighter.getCell() == null
                || fighter.haveState(6) || fighter.haveState(7) || ModernMovementPolicy.immovable(fighter) || ForgelanceSpearManager.INSTANCE.isSpear(fighter) || SteamerTurretManager.INSTANCE.isTurret(fighter)) return TraversalOutcome.none()
        val state = state(fight, false)
        if (state == null) return TraversalOutcome.none()
        val entry = state.network.findAt(fighter.getCell()!!.getId())
        if (entry == null || !entry.isActive()) return TraversalOutcome.none()
        if (!canTraverse(entry, fighter.getTeam(), fight.getTurnTotal())) {
            return TraversalOutcome.blocked("ENEMY_FIRST_TURN")
        }

        var context = activeResolution.get()
        val root = context == null
        if (root) {
            context = ResolutionContext()
            activeResolution.set(context)
        }
        try {
            if (context!!.depth >= MAX_RESOLUTION_DEPTH || !context.visit(entry.getBusinessId())) {
                return TraversalOutcome.blocked("LOOP_GUARD")
            }
            context.depth++
            val route = state.network.resolve(entry.getOwnerId(),
                    entry.getCellId(), fight.getTurnTotal(), fight.getMap())
            if (!route.isResolved() || route.getExit() == null) return TraversalOutcome.none()
            val exitEntity = route.getExit()!!
            if (!context.visit(exitEntity.getBusinessId())) return TraversalOutcome.blocked("LOOP_GUARD")
            val exit = fight.getMap().getCase(exitEntity.getCellId())
            if (exit == null || !exit.isWalkable(true) || exit.getFighters().isNotEmpty()) {
                return TraversalOutcome.blocked("INVALID_EXIT")
            }
            val moved = ModernCombatMovement.teleport(fight, fighter, exit)
            return if (moved) TraversalOutcome.traversed(entry.getOwnerId(), route) else TraversalOutcome.blocked("TELEPORT_REJECTED")
        } finally {
            context!!.depth--
            if (root) activeResolution.remove()
        }
    }

    fun markEntraide(fight: Fight?, caster: Fighter?, turns: Int) {
        if (fight == null || caster == null) return
        state(fight, true)!!.entraideUntilTurn[caster.getId()] = fight.getTurnTotal() + Math.max(1, turns)
    }

    fun consumeEntraide(fight: Fight, ownerId: Int): Boolean {
        val state = state(fight, false) ?: return false
        val until = state.entraideUntilTurn[ownerId]
        if (until == null || fight.getTurnTotal() > until) {
            state.entraideUntilTurn.remove(ownerId)
            return false
        }
        return true
    }

    fun adjustFinalValue(fight: Fight?, caster: Fighter?, base: Int, projectionBonus: Int): Int {
        if (base <= 0 || fight == null || caster == null) return base
        val state = state(fight, false)
        var stacks = 0
        if (state != null) {
            val expirations = state.portalBonusExpirations[caster.getId()]
            if (expirations != null) {
                expirations.removeIf { value -> fight.getTurnTotal() > value.until
                        || !caster.getFightBuff().contains(value.damage) || !caster.getFightBuff().contains(value.heal)
                        || value.damage.duration == 0 || value.heal.duration == 0 }
                stacks = expirations.size
            }
        }
        val percent = Math.max(0, projectionBonus) + Math.min(10, stacks) * 2
        return Math.max(0, Math.round(base * (1.0 + percent / 100.0)).toInt())
    }

    fun onTurnStart(fight: Fight?) {
        val state = state(fight, false) ?: return
        for (portal in state.network.beginTurn(fight!!.getTurnTotal())) {
            hideInactivePortal(fight, portal)
            showPortal(fight, portal)
        }
    }

    fun onTurnStart(fight: Fight?, fighter: Fighter?) {
        onTurnStart(fight)
        val state = state(fight, false)
        if (state == null || fighter == null) return
        for (cell in ArrayList(state.neutralizedAtRound.keys)) {
            val portal = state.network.findAt(cell)
            if (portal == null) {
                state.neutralizedAtRound.remove(cell)
                continue
            }
            if (portal.getOwnerId() == fighter.getId() && fight!!.getTurnTotal() > state.neutralizedAtRound[cell]!!) {
                hidePortal(fight, portal)
                state.network.activate(cell)
                state.neutralizedAtRound.remove(cell)
                showPortal(fight, portal)
            }
        }
    }

    fun onFighterDeath(fight: Fight?, fighter: Fighter?) {
        val state = state(fight, false)
        if (state == null || fighter == null) return
        for (portal in state.network.snapshotOwned(fighter.getId())) {
            hidePortal(fight, portal)
        }
        state.network.removeOwner(fighter.getId())
        state.portalBonusExpirations.remove(fighter.getId())
        state.entraideUntilTurn.remove(fighter.getId())
    }

    fun cleanup(fight: Fight) {
        val state = states.remove(fight)
        if (state != null) {
            for (portal in state.network.snapshotAll()) hidePortal(fight, portal)
            state.network.clear()
        }
    }

    fun portalCount(fight: Fight?, owner: Fighter?): Int {
        val state = state(fight, false)
        return if (state == null || owner == null) 0 else state.network.snapshotOwned(owner.getId()).size
    }

    fun portals(fight: Fight?, owner: Fighter?): List<EliotropePortalNetwork.PortalEntity> {
        val state = state(fight, false)
        return if (state == null || owner == null) Collections.emptyList()
        else state.network.snapshotOwned(owner.getId())
    }

    private fun addPortalBonus(state: FightState, caster: Fighter, currentTurn: Int) {
        val casterId = caster.getId()
        var expirations = state.portalBonusExpirations[casterId]
        if (expirations == null) {
            expirations = ArrayList()
            state.portalBonusExpirations[casterId] = expirations
        }
        expirations.removeIf { value -> currentTurn > value.until || !caster.getFightBuff().contains(value.damage) }
        if (expirations.size >= 10) {
            val old = expirations.removeAt(0)
            caster.getFightBuff().remove(old.damage)
            caster.getFightBuff().remove(old.heal)
        }
        caster.addBuff(1171, 2, 3, 2, -1, -1, true, 24031, caster, true)
        val damage = caster.getFightBuff()[caster.getFightBuff().size - 1]
        caster.addBuff(2971, 2, 3, 2, -1, -1, true, 24031, caster, true)
        val heal = caster.getFightBuff()[caster.getFightBuff().size - 1]
        expirations.add(PortalBonus(currentTurn + 3, damage, heal))
    }

    private fun state(fight: Fight?, create: Boolean): FightState? {
        if (fight == null) return null
        var state = states[fight]
        if (state == null && create) {
            state = FightState()
            states[fight] = state
        }
        return state
    }

    private class FightState {
        val network = EliotropePortalNetwork()
        val portalBonusExpirations = HashMap<Int, MutableList<PortalBonus>>()
        val entraideUntilTurn = HashMap<Int, Int>()
        val neutralizedAtRound = HashMap<Int, Int>()
    }

    private class PortalBonus(val until: Int, val damage: fight.spells.Effect, val heal: fight.spells.Effect)

    private class ResolutionContext {
        val visited = ArrayList<Long>()
        var depth = 0

        fun visit(id: Long): Boolean {
            if (visited.contains(id)) return false
            visited.add(id)
            return true
        }
    }

    class Projection constructor(@JvmField val selected: GameCase?,
                                         @JvmField val effective: GameCase?,
                                         @JvmField val route: EliotropePortalNetwork.PortalRoute?,
                                         @JvmField val bonusPercent: Int) {

        fun isProjected(): Boolean {
            return route != null && route.isResolved() && effective != null && selected != null
        }

        fun origin(fight: Fight?, caster: Fighter?): GameCase {
            return if (isProjected()) fight!!.getMap().getCase(route!!.getExit()!!.getCellId())!! else caster!!.getCell()!!
        }

        companion object {
            @JvmStatic
            fun none(selected: GameCase?): Projection {
                return Projection(selected, selected, null, 0)
            }
        }
    }

    class TraversalOutcome private constructor(@JvmField val traversed: Boolean,
                                               @JvmField val reason: String,
                                               @JvmField val ownerId: Int,
                                               @JvmField val route: EliotropePortalNetwork.PortalRoute?) {

        companion object {
            fun none(): TraversalOutcome {
                return TraversalOutcome(false, "NO_PORTAL", 0, null)
            }

            fun blocked(reason: String): TraversalOutcome {
                return TraversalOutcome(false, reason, 0, null)
            }

            fun traversed(ownerId: Int, route: EliotropePortalNetwork.PortalRoute): TraversalOutcome {
                return TraversalOutcome(true, "TRAVERSED", ownerId, route)
            }
        }
    }

    companion object {
        @JvmField
        val INSTANCE = EliotropePortalManager()

        private const val MAX_RESOLUTION_DEPTH = 8
        private const val ACTIVE_PORTAL_COLOR = 11
        private const val INACTIVE_PORTAL_COLOR = 5
        private const val PORTAL_CELL_GFX = "Haaaaaaaaa3005;"

        @JvmStatic
        fun canTraverse(entry: EliotropePortalNetwork.PortalEntity?, fighterTeam: Int, currentTurn: Int): Boolean {
            return entry != null && entry.isActive()
                    && (fighterTeam == entry.getOwnerTeam() || currentTurn > 1)
        }

        @JvmStatic
        fun portalZonePacket(portal: EliotropePortalNetwork.PortalEntity?, visible: Boolean): String {
            return portalZonePacket(portal!!.getCellId(), portal.isActive(), visible)
        }

        @JvmStatic
        fun portalZonePacket(cellId: Int, active: Boolean, visible: Boolean): String {
            val color = if (active) ACTIVE_PORTAL_COLOR else INACTIVE_PORTAL_COLOR
            return "GDZ" + (if (visible) "+" else "-") + cellId + ";0;" + color
        }

        @JvmStatic
        fun portalCellPacket(portal: EliotropePortalNetwork.PortalEntity?, visible: Boolean): String {
            return "GDC" + portal!!.getCellId() + (if (visible) ";" + PORTAL_CELL_GFX else "")
        }

        private fun showPortal(fight: Fight?, portal: EliotropePortalNetwork.PortalEntity?) {
            if (fight == null || portal == null) return
            SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight, 7, portalZonePacket(portal, true))
            SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight, 7, portalCellPacket(portal, true))
            val visual = portal.getCellId().toString() + "," + ModernClassVisualRegistry.ELIOTROPE_PORTAL_PLACEHOLDER + ",11,-1,1"
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 228, portal.getOwnerId().toString(), visual)
        }

        private fun hidePortal(fight: Fight?, portal: EliotropePortalNetwork.PortalEntity?) {
            if (fight == null || portal == null) return
            SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight, 7, portalZonePacket(portal, false))
            SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight, 7, portalCellPacket(portal, false))
        }

        private fun hideInactivePortal(fight: Fight?, portal: EliotropePortalNetwork.PortalEntity?) {
            if (fight == null || portal == null) return
            SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight, 7,
                    portalZonePacket(portal.getCellId(), false, false))
            SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight, 7, portalCellPacket(portal, false))
        }
    }
}
