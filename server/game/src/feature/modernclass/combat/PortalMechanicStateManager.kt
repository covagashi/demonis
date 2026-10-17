/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: PortalMechanicStateManager.java
Descripción: Conserva y limpia los estados técnicas transitoires de mecánicas modernos Portal.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.LaunchedSpell

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.LinkedHashMap
import java.util.WeakHashMap

class PortalMechanicStateManager private constructor() {

    // Upstream 1.8.102 (PortalMechanicStateManager.java:33).
    /** Read-only conservative admission for hover; never cleanup/create state. */
    fun hasPreviewContext(fight: Fight?): Boolean {
        val s = state(fight, false) ?: return false
        val f = fight ?: return false
        // Allocated or expired arithmetic state is not a future trigger.
        for (v in s.healOnDamage.values) if (valid(v, f)) return true
        for (v in s.preyHeal.values) if (valid(v, f)) return true
        return s.aboiementOwnerByTarget.isNotEmpty() || s.pelageOwnerByTarget.isNotEmpty() ||
                s.portalsByOwner.isNotEmpty() || s.runesByOwner.isNotEmpty() || s.eclipseByOwner.isNotEmpty()
    }

    fun setOutgoingFinalPercent(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.outgoingFinal[fighter.getId()] = timed(percent, fight, turns)
    }

    fun setFinalHealPercent(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.finalHeal[fighter.getId()] = timed(percent, fight, turns)
    }

    fun adjustHealing(caster: Fighter?, amount: Int): Int {
        if (caster == null || caster.getFight() == null || amount <= 0) return amount
        val fight = caster.getFight()
        val state = state(fight, false) ?: return amount
        cleanup(fight!!, state)
        val value = state.finalHeal[caster.getId()]
        if (!valid(value, fight)) return amount
        return Math.max(0, Math.round(amount * Math.max(0.0, 1.0 + value!!.value / 100.0)).toInt())
    }

    fun setIncomingMultiplier(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.incomingMultiplier[fighter.getId()] = timed(percent, fight, turns)
    }

    fun setMeleeDamagePercent(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.meleeDamage[fighter.getId()] = timed(percent, fight, turns)
    }

    fun clearMeleeDamagePercent(fight: Fight?, fighter: Fighter?) {
        val state = state(fight, false)
        if (state != null && fighter != null) state.meleeDamage.remove(fighter.getId())
    }

    fun setMeleeResistancePercent(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.meleeResistance[fighter.getId()] = timed(percent, fight, turns)
    }

    fun setHealOnDamagePercent(fight: Fight?, fighter: Fighter?, percent: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.healOnDamage[fighter.getId()] = timed(percent, fight, turns)
    }

    /**
     * Asocia una Proie a su Ouginak. La duración es indéfinie conformément a el efecto DofusDB 950 / estado 516.
     */
    fun setPrey(fight: Fight?, owner: Fighter?, target: Fighter?, percent: Int) {
        if (fight == null || owner == null || target == null) return
        val state = state(fight, true)!!
        // Proie child 23979/2 clears every enemigo E516 before applying the new mark.
        // Thus the allied Ouginaks share one prey; the opposite team's mark survives.
        for (previous in fight.getFighters(3)) {
            if (previous !== target && previous.getTeam() != owner.getTeam() && previous.haveState(516)) {
                previous.debuff(26037)
                ModernStateProtocol.remove(fight, owner, previous, 26037, 516)
                state.preyHeal.remove(previous.getId())
                val previousOwner = state.preyOwnerByTarget.remove(previous.getId())
                if (previousOwner != null) state.preyTargetByOwner.remove(previousOwner)
            }
        }
        val previousTarget = state.preyTargetByOwner.put(owner.getId(), target.getId())
        if (previousTarget != null && previousTarget != target.getId()) {
            val previous = findFighter(fight, previousTarget)
            if (previous != null) {
                previous.debuff(26037)
                ModernStateProtocol.remove(fight, owner, previous, 26037, DofusDbFallbackCatalog.OUGINAK_PREY_STATE)
            }
            state.preyHeal.remove(previousTarget)
            state.preyOwnerByTarget.remove(previousTarget)
        }
        state.preyOwnerByTarget[target.getId()] = owner.getId()
        // One dueño per target: a new cast takes over the same permanente mark.
        state.preyTargetByOwner.entries.removeIf { e -> e.key != owner.getId() && e.value == target.getId() }
        state.preyHeal[target.getId()] = timed(percent, fight, -1)
    }

    fun setPreyHealPercent(fight: Fight?, target: Fighter?, percent: Int, turns: Int) {
        if (fight == null || target == null) return
        state(fight, true)!!.preyHeal[target.getId()] = timed(percent, fight, turns)
    }

    fun isPrey(fight: Fight?, target: Fighter?): Boolean {
        if (fight == null || target == null) return false
        val state = state(fight, false)
        return state != null && !target.isDead() && target.haveState(516)
                && state.preyOwnerByTarget.containsKey(target.getId())
                && target.getFightBuff().stream().anyMatch { e -> e.getSpell() == 26037 && e.effectID == 950 && e.fixvalue == 516 && e.duration != 0 }
    }

    fun preyOf(fight: Fight?, owner: Fighter?): Fighter? {
        if (fight == null || owner == null) return null
        val state = state(fight, false) ?: return null
        val targetId = state.preyTargetByOwner[owner.getId()]
        val target = if (targetId == null) null else findFighter(fight, targetId)
        return if (isPrey(fight, target)) target else null
    }

    /**
     * Aplica una resistencia de poussée temporal específico al runtime Portal.
     * Una valor négative aumenta los daños de collision al lugar de los convertir en resistencia élémentaire.
     */
    fun setPushResistance(fight: Fight?, fighter: Fighter?, value: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.pushResistance[fighter.getId()] = timed(value, fight, turns)
    }

    fun setPushDamageBonus(fight: Fight?, fighter: Fighter?, value: Int, turns: Int) {
        if (fight == null || fighter == null) return
        state(fight, true)!!.pushDamageBonus[fighter.getId()] = timed(value, fight, turns)
    }

    fun adjustPushDamage(target: Fighter?, damage: Int): Int {
        return adjustPushDamage(target, null, damage)
    }

    fun adjustPushDamage(target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (target == null || target.getFight() == null || damage <= 0) return damage
        val fight = target.getFight()
        val state = state(fight, false) ?: return damage
        cleanup(fight!!, state)
        val resistance = value(state.pushResistance[target.getId()], fight)
        val bonus = if (caster == null) 0 else value(state.pushDamageBonus[caster.getId()], fight)
        return Math.max(0, damage + bonus - resistance)
    }

    // Upstream 1.8.102 (PortalMechanicStateManager.java:174).
    fun adjustIncomingDamage(target: Fighter?, caster: Fighter?, damage: Int): Int {
        return incomingDamage(target, caster, damage, true)
    }

    // Upstream 1.8.102 (PortalMechanicStateManager.java:178).
    /** Same arithmetic as HP removal, without pruning live combat state. */
    fun previewIncomingDamage(target: Fighter?, caster: Fighter?, damage: Int): Int {
        return incomingDamage(target, caster, damage, false)
    }

    // Upstream 1.8.102 (PortalMechanicStateManager.java:183).
    private fun incomingDamage(target: Fighter?, caster: Fighter?, damage: Int, commit: Boolean): Int {
        var result2 = damage
        if (result2 <= 0 || target == null || target.getFight() == null) return result2
        result2 = OuginakPortalRuntime.liveFinal(target, caster, result2)
        result2 = ForgelancePortalRuntime.outgoing(caster, ForgelanceSpearManager.INSTANCE.reduceIncoming(target, result2))
        val fight = target.getFight() ?: return result2
        val state = state(fight, false) ?: return result2
        // Upstream 1.8.102 (PortalMechanicStateManager.java:190).
        if (commit) cleanup(fight, state)
        var result = result2.toDouble()
        if (caster != null) {
            val finalDamage = state.outgoingFinal[caster.getId()]
            if (valid(finalDamage, fight)) result *= Math.max(0.0, 1.0 + finalDamage!!.value / 100.0)
            if (isMelee(fight, caster, target)) {
                val melee = state.meleeDamage[caster.getId()]
                if (valid(melee, fight)) result *= Math.max(0.0, 1.0 + melee!!.value / 100.0)
            }
        }
        val incoming = state.incomingMultiplier[target.getId()]
        if (valid(incoming, fight)) result *= Math.max(0.0, incoming!!.value / 100.0)
        if (caster != null && isMelee(fight, caster, target)) {
            val resist = state.meleeResistance[target.getId()]
            if (valid(resist, fight)) result *= Math.max(0.0, 1.0 - resist!!.value / 100.0)
        }
        val rage = rage(fight, target)
        for (i in 0 until rage) result *= 0.90
        return Math.max(0, Math.round(result).toInt())
    }

    fun onDamageApplied(target: Fighter?, attacker: Fighter?, appliedDamage: Int) {
        if (target == null || attacker == null || appliedDamage <= 0 || target.getFight() == null) return
        val fight = target.getFight()
        val state = state(fight, false) ?: return
        cleanup(fight!!, state)

        val percent = value(state.healOnDamage[attacker.getId()], fight)
        val prey = if (isPrey(fight, target)) value(state.preyHeal[target.getId()], fight) else 0
        val totalPercent = Math.max(0, percent) + Math.max(0, prey)
        if (totalPercent > 0 && !attacker.isDead()) {
            var heal = Math.max(1, Math.round(appliedDamage * (totalPercent / 100.0)).toInt())
            heal = adjustHealing(attacker, heal)
            EliotropePortalEffects.rawHeal(fight, attacker, attacker, 26037, heal)
        }

        val aboiementOwner = state.aboiementOwnerByTarget[target.getId()]
        if (aboiementOwner != null && target.haveState(4145) && hasLiveMarker(target, 26002, 4145)
                && isMelee(fight, attacker, target)) {
            val owner = findFighter(fight, aboiementOwner)
            OuginakPortalRuntime.removeTemporaryEffects(fight, target, 26002)
            ModernStateProtocol.remove(fight, owner, target, 26002, 157)
            ModernStateProtocol.remove(fight, owner, target, 26002, DofusDbFallbackCatalog.OUGINAK_ABOIEMENT_STATE)
            state.aboiementOwnerByTarget.remove(target.getId())
            if (owner != null && !owner.isDead()) OuginakRuntimeCatalog.addRage(fight, owner, 1)
        }
    }

    /**
     * Dispara la condición DofusDB de Pelage Protecteur uniquement cuando un daño de poussée a réellement sido sufrido.
     */
    fun onPushDamage(target: Fighter?) {
        ForgelancePortalRuntime.onPush(target)
        if (target == null || target.getFight() == null) return
        val fight = target.getFight()
        val state = state(fight, false) ?: return
        val ownerId = state.pelageOwnerByTarget.remove(target.getId())
        if (ownerId == null || !target.haveState(4144) || !hasLiveMarker(target, 26034, 4144)) return
        val owner = findFighter(fight, ownerId)
        target.removeOneDemonisShieldBySpell(26034)
        ModernStateProtocol.remove(fight!!, owner, target, 26034, DofusDbFallbackCatalog.OUGINAK_PELAGE_STATE)
        if (owner != null && !owner.isDead()) OuginakRuntimeCatalog.addRage(fight, owner, 1)
    }

    fun markPelage(fight: Fight?, owner: Fighter?, target: Fighter?) {
        if (fight == null || owner == null || target == null) return
        state(fight, true)!!.pelageOwnerByTarget[target.getId()] = owner.getId()
    }

    fun markAboiement(fight: Fight?, owner: Fighter?, target: Fighter?) {
        if (fight == null || owner == null || target == null) return
        state(fight, true)!!.aboiementOwnerByTarget[target.getId()] = owner.getId()
    }

    fun addRage(fight: Fight?, fighter: Fighter?, delta: Int): Int {
        if (fight == null || fighter == null) return 0
        val state = state(fight, true)!!
        val current = state.rage[fighter.getId()]
        val next = Math.max(0, Math.min(3, (current ?: 0) + delta))
        state.rage[fighter.getId()] = next
        return next
    }

    fun clearRage(fight: Fight?, fighter: Fighter?) {
        val state = state(fight, false)
        if (state != null && fighter != null) state.rage[fighter.getId()] = 0
    }

    fun rage(fight: Fight?, fighter: Fighter?): Int {
        val state = state(fight, false)
        if (state == null || fighter == null) return 0
        val value = state.rage[fighter.getId()]
        return value ?: 0
    }

    fun spellBaseDamageBonus(fight: Fight?, caster: Fighter?, alias: Int): Int {
        if (fight == null || caster == null) return 0
        val state = state(fight, false) ?: return 0
        cleanup(fight, state)
        val stack = state.baseDamageStacks[stackKey(caster.getId(), alias)]
        return if (stack == null || !stack.valid(fight)) 0 else stack.stacks * stack.valuePerStack
    }

    fun incrementSpellBaseDamage(fight: Fight?, caster: Fighter?, alias: Int, valuePerStack: Int, maxStacks: Int, turns: Int) {
        if (fight == null || caster == null || valuePerStack <= 0) return
        val state = state(fight, true)!!
        val key = stackKey(caster.getId(), alias)
        val previous = state.baseDamageStacks[key]
        val stacks = if (previous != null && previous.valid(fight)) previous.stacks else 0
        state.baseDamageStacks[key] = TimedStack(Math.min(Math.max(1, maxStacks), stacks + 1), valuePerStack,
                fight.getTurnTotal() + Math.max(1, turns))
    }

    fun toggleSteamerTide(fight: Fight?, caster: Fighter): Boolean {
        val state = state(fight, true)
        val high = state!!.steamerHighTide[caster.getId()]
        val next = high == null || !high
        state.steamerHighTide[caster.getId()] = next
        return next
    }

    fun isSteamerHighTide(fight: Fight?, caster: Fighter?): Boolean {
        val state = state(fight, false)
        if (state == null || caster == null) return false
        val value = state.steamerHighTide[caster.getId()]
        return value != null && value
    }

    /**
     * Conserva el orden de coloca a fin de proveer un routage déterministe cuando un red comporta más de dos portails.
     */
    fun registerPortal(fight: Fight?, caster: Fighter?, cellId: Int) {
        if (fight == null || caster == null) return
        val state = state(fight, true)!!
        var portals = state.portalsByOwner[caster.getId()]
        if (portals == null) {
            portals = LinkedHashMap()
            state.portalsByOwner[caster.getId()] = portals
        }
        portals.remove(cellId)
        portals[cellId] = fight.getTurnTotal()
    }

    fun portals(fight: Fight?, caster: Fighter?): Map<Int, Int> {
        val state = state(fight, false)
        if (state == null || caster == null) return Collections.emptyMap()
        val portals = state.portalsByOwner[caster.getId()] ?: return Collections.emptyMap()
        return Collections.unmodifiableMap(LinkedHashMap(portals))
    }

    fun isPortalCell(fight: Fight?, caster: Fighter?, cellId: Int): Boolean {
        val state = state(fight, false)
        if (state == null || caster == null) return false
        val portals = state.portalsByOwner[caster.getId()]
        return portals != null && portals.containsKey(cellId)
    }

    fun portalExitCell(fight: Fight?, caster: Fighter?, entryCellId: Int): Int {
        val state = state(fight, false)
        if (state == null || caster == null) return -1
        val portals = state.portalsByOwner[caster.getId()]
        if (portals == null || portals.size < 2 || !portals.containsKey(entryCellId)) return -1
        val ordered = ArrayList(portals.keys)
        val index = ordered.indexOf(entryCellId)
        return ordered[(index + 1) % ordered.size]
    }

    fun setPortalCastBonus(fight: Fight?, caster: Fighter?, turns: Int) {
        if (fight == null || caster == null) return
        state(fight, true)!!.portalCastBonus[caster.getId()] = timed(1, fight, turns)
    }

    fun portalCastBonus(fight: Fight?, caster: Fighter?): Int {
        val state = state(fight, false)
        return if (state == null || caster == null) 0 else value(state.portalCastBonus[caster.getId()], fight!!)
    }

    fun setErranceRangeBonus(fight: Fight?, caster: Fighter?, value: Int, turns: Int) {
        if (fight == null || caster == null) return
        state(fight, true)!!.erranceRangeBonus[caster.getId()] = timed(value, fight, turns)
    }

    fun erranceRangeBonus(fight: Fight, caster: Fighter?): Int {
        val state = state(fight, false)
        return if (state == null || caster == null) 0 else value(state.erranceRangeBonus[caster.getId()], fight)
    }

    fun registerRune(fight: Fight?, caster: Fighter, cellId: Int, elementState: Int) {
        val state = state(fight, true)
        var runes = state!!.runesByOwner[caster.getId()]
        if (runes == null) {
            runes = HashMap()
            state.runesByOwner[caster.getId()] = runes
        }
        runes[cellId] = elementState
    }

    fun runes(fight: Fight?, caster: Fighter?): Map<Int, Int> {
        val state = state(fight, false)
        if (state == null || caster == null) return Collections.emptyMap()
        val runes = state.runesByOwner[caster.getId()] ?: return Collections.emptyMap()
        return Collections.unmodifiableMap(HashMap(runes))
    }

    fun clearRunes(fight: Fight?, caster: Fighter?) {
        val state = state(fight, false)
        if (state != null && caster != null) state.runesByOwner.remove(caster.getId())
    }

    fun scheduleEclipse(fight: Fight?, caster: Fighter?, cellId: Int, grade: Int) {
        if (fight == null || caster == null) return
        state(fight, true)!!.eclipseByOwner[caster.getId()] = PendingEclipse(cellId, grade, fight.getTurnTotal() + 1)
    }

    fun consumeDueEclipse(fight: Fight, caster: Fighter?): PendingEclipse? {
        val state = state(fight, false)
        if (state == null || caster == null) return null
        val pending = state.eclipseByOwner[caster.getId()]
        if (pending == null || fight.getTurnTotal() < pending.dueTurn) return null
        state.eclipseByOwner.remove(caster.getId())
        return pending
    }

    fun onFighterDeath(fight: Fight?, target: Fighter?) {
        if (fight == null || target == null) return
        OuginakPortalRuntime.onDeath(fight, target)
        val state = state(fight, false) ?: return
        val ownerId = state.preyOwnerByTarget.remove(target.getId())
        state.preyHeal.remove(target.getId())
        if (ownerId != null) {
            state.preyTargetByOwner.remove(ownerId)
            val owner = findFighter(fight, ownerId)
            if (owner != null && !owner.isDead()) LaunchedSpell.forceCooldown(owner, 26037, 0)
        }
        state.pelageOwnerByTarget.remove(target.getId())
        state.aboiementOwnerByTarget.remove(target.getId())
        val ownedPrey = state.preyTargetByOwner.remove(target.getId())
        if (ownedPrey != null) {
            val prey = findFighter(fight, ownedPrey)
            if (prey != null) {
                prey.debuff(26037)
                ModernStateProtocol.remove(fight, target, prey, 26037, 516)
            }
            state.preyOwnerByTarget.remove(ownedPrey)
            state.preyHeal.remove(ownedPrey)
        }
        state.rage.remove(target.getId())
    }

    /** Quita immédiatement todos los estados técnicas attachés a un combate terminado. */
    fun cleanupFight(fight: Fight?) {
        if (fight != null) for (target in fight.getFighters(3)) OuginakPortalRuntime.onDeath(fight, target)
        if (fight != null) STATES.remove(fight)
    }

    class PendingEclipse constructor(@JvmField val cellId: Int, @JvmField val grade: Int, @JvmField val dueTurn: Int)

    private class TimedValue constructor(val value: Int, val expiresAtTurn: Int)

    private class TimedStack constructor(val stacks: Int, val valuePerStack: Int, val expiresAtTurn: Int) {
        fun valid(fight: Fight?): Boolean {
            return fight != null && fight.getTurnTotal() <= expiresAtTurn
        }
    }

    private class FightState {
        val outgoingFinal = HashMap<Int, TimedValue>()
        val finalHeal = HashMap<Int, TimedValue>()
        val incomingMultiplier = HashMap<Int, TimedValue>()
        val meleeDamage = HashMap<Int, TimedValue>()
        val meleeResistance = HashMap<Int, TimedValue>()
        val healOnDamage = HashMap<Int, TimedValue>()
        val preyHeal = HashMap<Int, TimedValue>()
        val pushResistance = HashMap<Int, TimedValue>()
        val pushDamageBonus = HashMap<Int, TimedValue>()
        val portalCastBonus = HashMap<Int, TimedValue>()
        val erranceRangeBonus = HashMap<Int, TimedValue>()
        val preyOwnerByTarget = HashMap<Int, Int>()
        val preyTargetByOwner = HashMap<Int, Int>()
        val rage = HashMap<Int, Int>()
        val pelageOwnerByTarget = HashMap<Int, Int>()
        val aboiementOwnerByTarget = HashMap<Int, Int>()
        val baseDamageStacks = HashMap<Long, TimedStack>()
        val steamerHighTide = HashMap<Int, Boolean>()
        val portalsByOwner = HashMap<Int, LinkedHashMap<Int, Int>>()
        val runesByOwner = HashMap<Int, MutableMap<Int, Int>>()
        val eclipseByOwner = HashMap<Int, PendingEclipse>()
    }

    companion object {
        @JvmField
        val INSTANCE = PortalMechanicStateManager()

        private val STATES = Collections.synchronizedMap(WeakHashMap<Fight, FightState>())

        private fun hasLiveMarker(t: Fighter, alias: Int, key: Int): Boolean {
            for (e in t.getFightBuff()) if (e.getSpell() == alias && e.effectID == 3793 && e.args3 == key && e.duration != 0) return true
            return false
        }

        private fun timed(value: Int, fight: Fight?, turns: Int): TimedValue {
            val expires = if (fight == null || turns < 0) Int.MAX_VALUE else fight.getTurnTotal() + Math.max(1, turns)
            return TimedValue(value, expires)
        }

        private fun isMelee(fight: Fight?, a: Fighter?, b: Fighter?): Boolean {
            return fight != null && a != null && b != null && a.getCell() != null && b.getCell() != null
                    && PathFinding.getDistanceBetween(fight.getMap(), a.getCell()!!.getId(), b.getCell()!!.getId()) <= 1
        }

        private fun findFighter(fight: Fight?, id: Int): Fighter? {
            if (fight == null) return null
            for (fighter in fight.getFighters(3)) {
                if (fighter != null && fighter.getId() == id) return fighter
            }
            return null
        }

        private fun stackKey(fighterId: Int, alias: Int): Long {
            return (fighterId.toLong() shl 32) xor (alias.toLong() and 0xffffffffL)
        }

        private fun valid(value: TimedValue?, fight: Fight): Boolean {
            return value != null && (value.expiresAtTurn == Int.MAX_VALUE || fight.getTurnTotal() <= value.expiresAtTurn)
        }

        private fun value(value: TimedValue?, fight: Fight): Int {
            return if (valid(value, fight)) value!!.value else 0
        }

        private fun cleanup(fight: Fight, state: FightState) {
            cleanupMap(fight, state.outgoingFinal)
            cleanupMap(fight, state.finalHeal)
            cleanupMap(fight, state.incomingMultiplier)
            cleanupMap(fight, state.meleeDamage)
            cleanupMap(fight, state.meleeResistance)
            cleanupMap(fight, state.healOnDamage)
            cleanupMap(fight, state.preyHeal)
            cleanupMap(fight, state.pushResistance)
            cleanupMap(fight, state.pushDamageBonus)
            cleanupMap(fight, state.portalCastBonus)
            cleanupMap(fight, state.erranceRangeBonus)
            state.baseDamageStacks.entries.removeIf { entry -> !entry.value.valid(fight) }
        }

        private fun cleanupMap(fight: Fight, values: MutableMap<Int, TimedValue>) {
            values.entries.removeIf { entry -> !valid(entry.value, fight) }
        }

        private fun state(fight: Fight?, create: Boolean): FightState? {
            if (fight == null) return null
            var state = STATES[fight]
            if (state == null && create) {
                state = FightState()
                STATES[fight] = state
            }
            return state
        }
    }
}
