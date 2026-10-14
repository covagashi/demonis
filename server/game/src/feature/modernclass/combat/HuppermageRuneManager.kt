/*
Versión: 1.0.121-r144
Author: Demonis contributor
Script/File: HuppermageRuneManager.java
Descripción: Gestiona las runas Huppermage como entités de combate possédées y visibles, sin criatura ni mutation cliente.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import common.SocketManager
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter

import java.util.ArrayList
import java.util.Collections
import java.util.LinkedHashMap
import java.util.WeakHashMap

class HuppermageRuneManager private constructor() {
    fun place(fight: Fight?, owner: Fighter?, cellId: Int, elementState: Int): RuneEntity? {
        if (fight == null || owner == null || !isElementState(elementState)) return null
        val state = state(fight, true)!!
        var replaced: RuneEntity? = null
        for (owned in state.runesByOwner.values) {
            val previous = owned.remove(cellId)
            if (previous != null) {
                replaced = previous
                hide(fight, previous)
            }
        }
        var owned = state.runesByOwner[owner.getId()]
        if (owned == null) {
            owned = LinkedHashMap()
            state.runesByOwner[owner.getId()] = owned
        }
        val rune = RuneEntity(owner.getId(), cellId, elementState, fight.getTurnTotal(), true)
        owned[cellId] = rune
        state.lastElementByOwner[owner.getId()] = elementState
        show(fight, rune)
        return replaced
    }

    fun runeAt(fight: Fight?, owner: Fighter?, cellId: Int): RuneEntity? {
        val state = state(fight, false)
        if (state == null || owner == null) return null
        val owned = state.runesByOwner[owner.getId()]
        return owned?.get(cellId)
    }

    fun snapshot(fight: Fight?, owner: Fighter?): List<RuneEntity> {
        val state = state(fight, false)
        if (state == null || owner == null) return Collections.emptyList()
        val owned = state.runesByOwner[owner.getId()]
        return if (owned == null) Collections.emptyList() else ArrayList(owned.values)
    }

    fun consumeAt(fight: Fight?, owner: Fighter?, cellId: Int): RuneEntity? {
        val state = state(fight, false)
        if (state == null || owner == null) return null
        val owned = state.runesByOwner[owner.getId()]
        val rune = owned?.remove(cellId)
        if (rune != null) hide(fight, rune)
        if (owned != null && owned.isEmpty()) state.runesByOwner.remove(owner.getId())
        return rune
    }

    fun consumeAll(fight: Fight?, owner: Fighter?): List<RuneEntity> {
        val runes = snapshot(fight, owner)
        for (rune in runes) consumeAt(fight, owner, rune.cellId)
        return runes
    }

    fun cleanupOwner(fight: Fight?, owner: Fighter?) {
        consumeAll(fight, owner)
        val state = state(fight, false)
        if (state != null && owner != null) {
            state.lastElementByOwner.remove(owner.getId())
            state.lastOwnerTurn.remove(owner.getId())
        }
    }

    fun lastElement(fight: Fight?, owner: Fighter?): Int {
        val s = state(fight, false)
        return if (s == null || owner == null) 0 else s.lastElementByOwner.getOrDefault(owner.getId(), 0)
    }

    /** Runa duration is decremented se its dueño's turno, never another luchador's turno. */
    fun onTurnStart(fight: Fight?, owner: Fighter?) {
        if (fight == null || owner == null) return
        val s = state(fight, false) ?: return
        if (s.lastOwnerTurn.getOrDefault(owner.getId(), Int.MIN_VALUE) == fight.getTurnTotal()) return
        s.lastOwnerTurn[owner.getId()] = fight.getTurnTotal()
        for (rune in snapshot(fight, owner)) if (rune.placedTurn < fight.getTurnTotal() && --rune.remainingTurns <= 0) consumeAt(fight, owner, rune.cellId)
    }

    fun cleanupFight(fight: Fight?) {
        val state = state(fight, false) ?: return
        for (owned in state.runesByOwner.values) {
            for (rune in owned.values) hide(fight, rune)
        }
        STATES.remove(fight)
    }

    fun markCycleRefund(fight: Fight?, caster: Fighter?, target: Fighter?): Boolean {
        if (fight == null || caster == null || target == null) return false
        val state = state(fight, true)!!
        if (state.cycleRefundTurn != fight.getTurnTotal()) {
            state.cycleRefundTurn = fight.getTurnTotal()
            state.cycleRefundKeys.clear()
        }
        val key = (caster.getId().toLong() shl 32) xor (target.getId().toLong() and 0xffffffffL)
        return state.cycleRefundKeys.put(key, true) == null
    }

    class RuneEntity(@JvmField val ownerId: Int, @JvmField val cellId: Int, @JvmField val elementState: Int,
                     @JvmField val placedTurn: Int, @JvmField val active: Boolean) {
        @JvmField
        var remainingTurns = 2
    }

    companion object {
        @JvmField
        val INSTANCE = HuppermageRuneManager()

        @JvmStatic
        fun isElementState(state: Int): Boolean {
            return state in 290..293
        }

        @JvmStatic
        fun colorForState(state: Int): Int {
            return when (state) {
                290 -> 2
                291 -> 3
                292 -> 1
                293 -> 4
                else -> 5
            }
        }

        @JvmStatic
        fun zonePacket(rune: RuneEntity, visible: Boolean): String {
            return "GDZ" + (if (visible) "+" else "-") + rune.cellId + ";0;" + colorForState(rune.elementState)
        }

        @JvmStatic
        fun visualForState(state: Int): Int {
            return when (state) {
                290 -> ModernClassVisualRegistry.HUPPERMAGE_RUNE_FIRE
                291 -> ModernClassVisualRegistry.HUPPERMAGE_RUNE_WATER
                292 -> ModernClassVisualRegistry.HUPPERMAGE_RUNE_EARTH
                293 -> ModernClassVisualRegistry.HUPPERMAGE_RUNE_AIR
                else -> ModernClassVisualRegistry.HUPPERMAGE_RUNE_FIRE
            }
        }
    }
}

private class HuppermageFightState {
    val runesByOwner = LinkedHashMap<Int, LinkedHashMap<Int, HuppermageRuneManager.RuneEntity>>()
    val cycleRefundKeys = LinkedHashMap<Long, Boolean>()
    val lastElementByOwner = LinkedHashMap<Int, Int>()
    val lastOwnerTurn = LinkedHashMap<Int, Int>()
    var cycleRefundTurn = Int.MIN_VALUE
}

private val STATES: MutableMap<Fight?, HuppermageFightState> = Collections.synchronizedMap(WeakHashMap())

private fun show(fight: Fight?, rune: HuppermageRuneManager.RuneEntity) {
    SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight!!, 7, HuppermageRuneManager.zonePacket(rune, true))
    val visual = rune.cellId.toString() + "," + HuppermageRuneManager.visualForState(rune.elementState) + ",11,-1,1"
    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 228, rune.ownerId.toString(), visual)
}

private fun hide(fight: Fight?, rune: HuppermageRuneManager.RuneEntity) {
    SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight!!, 7, HuppermageRuneManager.zonePacket(rune, false))
}

private fun state(fight: Fight?, create: Boolean): HuppermageFightState? {
    if (fight == null) return null
    var state = STATES[fight]
    if (state == null && create) {
        state = HuppermageFightState()
        STATES[fight] = state
    }
    return state
}
