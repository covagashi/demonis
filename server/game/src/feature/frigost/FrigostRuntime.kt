/*
Versión: 1.4.0
Author: Demonis contributor
Script/File: FrigostRuntime.kt
Descripción: Ruta los eventos del motor hacia los mecánicas de boss y el registre genérico de hechizos disparados Frigost.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.frigost

import fight.Fight
import fight.Fighter

import java.util.Collections
import java.util.WeakHashMap

class FrigostRuntime private constructor() {

    private val contexts: MutableMap<Fight, FrigostFightContext> =
            Collections.synchronizedMap(WeakHashMap())

    // Upstream 1.8.102 (FrigostRuntime.java:28).
    fun hasPreviewContext(fight: Fight?): Boolean = contexts.containsKey(fight)

    fun onFightStart(fight: Fight?) {
        if (fight == null) {
            return
        }
        val context = createContext(fight) ?: return
        contexts.put(fight, context)
        context.getMechanic().onFightStart(context)
    }

    fun onTurnStart(fight: Fight, current: Fighter) {
        FrigostTriggeredSpellRuntime.onTurnStart(fight, current)
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onTurnStart(context, current)
        }
    }

    fun onTurnEnd(fight: Fight, current: Fighter) {
        FrigostTriggeredSpellRuntime.onTurnEnd(fight, current)
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onTurnEnd(context, current)
        }
    }

    fun adjustIncomingDamage(target: Fighter?, caster: Fighter?, damage: Int): Int {
        if (target == null || target.fight == null || damage <= 0) {
            return damage
        }
        val context = contexts.get(target.fight) ?: return damage
        return context.getMechanic().adjustIncomingDamage(context, target, caster, damage)
    }

    fun onDamageApplied(target: Fighter?, caster: Fighter?, damage: Int) {
        if (target == null || target.fight == null || damage <= 0) {
            return
        }
        val context = contexts.get(target.fight)
        if (context != null) {
            context.getMechanic().onDamageApplied(context, target, caster, damage)
        }
    }

    fun onHealApplied(target: Fighter?, caster: Fighter?, amount: Int) {
        if (target == null || target.fight == null || amount <= 0) {
            return
        }
        val context = contexts.get(target.fight)
        if (context != null) {
            context.getMechanic().onHealApplied(context, target, caster, amount)
        }
    }

    fun onMoveResolved(fight: Fight, fighter: Fighter, fromCellId: Int, toCellId: Int) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onMoveResolved(context, fighter, fromCellId, toCellId)
        }
    }

    fun onPushResolved(fight: Fight, caster: Fighter, target: Fighter,
                       fromCellId: Int, toCellId: Int, collision: Boolean) {
        feature.frigost.quests.QuestCombats.forcedMove(fight, target, fromCellId, toCellId)

        FrigostTriggeredSpellRuntime.onPushed(fight, caster, target)
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onPushResolved(context, caster, target, fromCellId, toCellId, collision)
        }

    }

    fun onPushCollision(fight: Fight, caster: Fighter, pushed: Fighter,
                        wallTarget: Fighter, collisionDamage: Int) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onPushCollision(context, caster, pushed, wallTarget, collisionDamage)
        }
    }

    fun adjustMpRemoval(fight: Fight, caster: Fighter, target: Fighter,
                        requested: Int, computedRemoval: Int, spellId: Int): Int {
        feature.frigost.quests.QuestCombats.mpAttempt(fight, target, requested)

        val context = contexts.get(fight) ?: return computedRemoval
        return Math.max(0, context.getMechanic().adjustMpRemoval(
                context, caster, target, requested, computedRemoval, spellId))

    }

    fun onSummonCreated(fight: Fight, summon: Fighter, summoner: Fighter) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onSummonCreated(context, summon, summoner)
        }
    }

    fun onForcedMoveResolved(fight: Fight, caster: Fighter, target: Fighter,
                             fromCellId: Int, toCellId: Int, effectId: Int, spellId: Int) {
        feature.frigost.quests.QuestCombats.forcedMove(fight, target, fromCellId, toCellId)

        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onForcedMoveResolved(
                    context, caster, target, fromCellId, toCellId, effectId, spellId)
        }

    }

    fun onGlyphCreated(fight: Fight, caster: Fighter, centerCellId: Int, spellId: Int, size: Int) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onGlyphCreated(context, caster, centerCellId, spellId, size)
        }
    }

    fun onGlyphRemoved(fight: Fight, caster: Fighter, centerCellId: Int, spellId: Int, size: Int) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onGlyphRemoved(context, caster, centerCellId, spellId, size)
        }
    }

    fun onWeaponHitResolved(fight: Fight, caster: Fighter, target: Fighter, targetCellId: Int) {
        FrigostTriggeredSpellRuntime.onWeaponHit(fight, caster, target)
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onWeaponHitResolved(context, caster, target, targetCellId)
        }
    }

    fun onResurrectionResolved(fight: Fight, target: Fighter, caster: Fighter) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onResurrectionResolved(context, target, caster)
        }
    }

    fun onFighterDeath(fight: Fight, target: Fighter, caster: Fighter) {
        FrigostTriggeredSpellRuntime.onDeath(fight, target, caster)
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onFighterDeath(context, target, caster)
        }
    }


    fun onSpellHitResolved(fight: Fight, caster: Fighter, target: Fighter?) {
        FrigostTriggeredSpellRuntime.onSpellHit(fight, caster, target)
    }

    fun onApRemoved(fight: Fight, caster: Fighter, target: Fighter, removed: Int) {
        FrigostTriggeredSpellRuntime.onApRemoved(fight, caster, target, removed)
    }

    fun onMpRemoved(fight: Fight, caster: Fighter, target: Fighter, removed: Int) {
        FrigostTriggeredSpellRuntime.onMpRemoved(fight, caster, target, removed)
    }

    fun onDamageEffectResolved(fight: Fight?, caster: Fighter?, target: Fighter?, damage: Int) {
        if (fight == null || caster == null || target == null || damage <= 0
                || caster.cell == null || target.cell == null) {
            return
        }
        val distance = common.PathFinding.getDistanceBetween(
                fight.getMap(), caster.cell!!.id, target.cell!!.id)
        FrigostTriggeredSpellRuntime.onDamage(fight, caster, target, damage, distance <= 1)
    }


    fun resolveSpellTargetCell(fight: Fight, caster: Fighter, requestedCellId: Int, spellId: Int): Int {
        val context = contexts.get(fight) ?: return requestedCellId
        return context.getMechanic().resolveSpellTargetCell(context, caster, requestedCellId, spellId)
    }

    fun onInvalidMoveResolution(fight: Fight, fighter: Fighter, requestedCellId: Int, resolvedCellId: Int) {
        val context = contexts.get(fight)
        if (context != null) {
            context.getMechanic().onInvalidMoveResolution(context, fighter, requestedCellId, resolvedCellId)
        }
    }

    fun cleanup(fight: Fight?) {
        if (fight != null) {
            contexts.remove(fight)
            FrigostTriggeredSpellRuntime.cleanup(fight)
        }
    }

    private fun createContext(fight: Fight): FrigostFightContext? {
        for (fighter in fight.getFighters(3)) {
            if (fighter == null || fighter.mob == null || !fighter.mob!!.hasTemplate()) {
                continue
            }
            val templateId = fighter.mob!!.template.getId()
            val mechanic = FrigostMechanicRegistry.get(templateId)
            if (mechanic != null) {
                return FrigostFightContext(fight, fighter, mechanic)
            }
        }
        return null
    }

    companion object {
        @JvmField
        val INSTANCE = FrigostRuntime()
    }
}
