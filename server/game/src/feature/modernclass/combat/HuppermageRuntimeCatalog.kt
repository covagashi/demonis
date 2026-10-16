/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: HuppermageRuntimeCatalog.java
Descripción: Implémente los 22 hechizos Huppermage, sus estados élémentaires, combinaisons y runas de combate.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.dualclass.ClassOwnership
import area.map.GameCase
import common.PathFinding
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.EffectConstant

import java.util.ArrayList
import java.util.Collections
import client.teleport
import client.getTotalStats

object HuppermageRuntimeCatalog {
    private val FIRE = DofusDbFallbackCatalog.HUPPER_FIRE_STATE
    private val WATER = DofusDbFallbackCatalog.HUPPER_WATER_STATE
    private val EARTH = DofusDbFallbackCatalog.HUPPER_EARTH_STATE
    private val AIR = DofusDbFallbackCatalog.HUPPER_AIR_STATE
    private const val ELEMENTAL_SHIELD = 3645

    @JvmStatic
    fun isHuppermageAlias(spellId: Int): Boolean {
        return HuppermageRuntimeData.isAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isHuppermageAlias(spellId)
    }

    @JvmStatic
    fun supportedCount(): Int {
        return HuppermageRuntimeData.spellCount()
    }

    @JvmStatic
    fun guardedCount(): Int {
        return 0
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        return caster != null && caster.getFight() != null && caster.getPlayer() != null && cell != null
                && ClassOwnership.matches(caster, ModernClassRegistry.HUPPERMAGE) && isSupportedSpell(spellId)
    }

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        HuppermagePortalRuntime.apply(fight, caster!!, cell, spellId, grade, critical)
    }

    /** Historical implementation kept for procedencia only, no dispatch reaches it. */
    private fun applyLegacy(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = HuppermageRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || cell == null || data == null || caster.getPlayer() == null
                || !ClassOwnership.matches(caster, ModernClassRegistry.HUPPERMAGE)) return
        when (spellId) {
            25033 -> applyRunification(fight, caster, data)
            25013 -> applyDrain(fight, caster, cell.getFirstFighter(), cell, data, critical)
            25010 -> applyCycle(fight, caster, cell.getFirstFighter(), data)
            25042 -> applyTraversee(fight, caster, cell, data, critical)
            25007 -> applyContribution(fight, caster, cell.getFirstFighter(), data)
            25003 -> applyElementalShield(fight, caster, cell.getFirstFighter(), cell, data)
            25028 -> applyPolarity(fight, caster, cell.getFirstFighter(), cell, data)
            25038 -> applyRunicOverload(fight, caster, cell.getFirstFighter(), cell, data)
            25030 -> applyPropagation(fight, caster, cell.getFirstFighter(), cell, data)
            25037 -> applySupernova(fight, caster, cell.getFirstFighter(), cell, data, critical)
            else -> applyElementalSpell(fight, caster, cell, data, critical)
        }
    }

    private fun applyElementalSpell(fight: Fight, caster: Fighter, cell: GameCase,
                                    data: PortalRuntimeData.RankData, critical: Boolean) {
        val lines = data.effects(critical)
        val element = firstElementState(lines)
        val targets = elementalTargets(fight, caster, cell, data.alias)
        if (targets.isEmpty()) {
            for (line in lines) if (!isElementStateLine(line) && "Pose une rune" != line) {
                PortalModernRuntimeCatalog.applyLine(fight, caster, cell.getFirstFighter(), cell, data, line, critical, 0)
            }
        } else {
            for (target in targets) {
                for (line in lines) if (!isElementStateLine(line) && "Pose une rune" != line) {
                    PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, line, critical, 0)
                }
                applyElementState(fight, caster, target, data, element)
            }
        }
        if (element > 0) HuppermageRuneManager.INSTANCE.place(fight, caster, cell.getId(), element)
    }

    private fun elementalTargets(fight: Fight, caster: Fighter, cell: GameCase, alias: Int): List<Fighter> {
        val selected = cell.getFirstFighter()
        if (selected != null && !selected.isDead() && selected.getTeam() != caster.getTeam()) {
            return Collections.singletonList(selected)
        }
        if (alias == 25017 && selected === caster) {
            val enemies = ArrayList<Fighter>()
            for (fighter in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 2)) {
                if (fighter != null && !fighter.isDead() && fighter.getTeam() != caster.getTeam()) enemies.add(fighter)
            }
            return enemies
        }
        return Collections.emptyList()
    }

    private fun applyRunification(fight: Fight, caster: Fighter, data: PortalRuntimeData.RankData) {
        val value = if (data.grade == 1) 9 else if (data.grade == 2) 12 else 15
        val stat = if (data.grade == 1) 30 else if (data.grade == 2) 40 else 50
        val heal = if (data.grade == 1) 4 else if (data.grade == 2) 5 else 6
        for (rune in HuppermageRuneManager.INSTANCE.snapshot(fight, caster)) {
            val runeCell = fight.getMap().getCase(rune.cellId)
            val target = runeCell?.getFirstFighter()
            if (target == null || target.isDead() || target.getTeam() == caster.getTeam()) continue
            val element = elementName(rune.elementState)
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, runeCell, data, "$value vol $element", false, 0)
            PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data,
                    stat.toString() + " " + characteristicName(rune.elementState), false, 0)
            PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data,
                    "Soin : $heal% des PV max", false, 0)
            applyElementState(fight, caster, target, data, rune.elementState)
            HuppermageRuneManager.INSTANCE.consumeAt(fight, caster, rune.cellId)
        }
    }

    private fun applyDrain(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                           data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        val element = existingElementState(target)
        if (element == 0) return
        val steal = if (data.grade == 1) 60 else if (data.grade == 2) 120 else 200
        PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data,
                "Vole " + steal + " " + characteristicName(element), false, 0)
        val numeric = findElementLine(data.effects(critical), elementName(element))
        if (numeric != null) PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, numeric, critical, 0)
        clearElementState(target, element)
    }

    private fun applyCycle(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (!isEnemy(caster, target)) return
        val previous = existingElementState(target)
        if (previous == 0) return
        val next = if (previous == EARTH) WATER else if (previous == WATER) FIRE else if (previous == FIRE) AIR else EARTH
        clearAllElementStates(target)
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, next, 1)
        if (HuppermageRuneManager.INSTANCE.markCycleRefund(fight, caster, target)) {
            PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data, "Rembourse 1 PA", false, 0)
        }
    }

    private fun applyTraversee(fight: Fight, caster: Fighter, destination: GameCase,
                               data: PortalRuntimeData.RankData, critical: Boolean) {
        PortalModernRuntimeCatalog.teleport(fight, caster, destination)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, destination, 1)) {
            if (!isEnemy(caster, target)) continue
            val element = existingElementState(target)
            if (element == 0) continue
            val line = findElementLine(data.effects(critical), elementName(element))
            if (line != null) PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, line, critical, 0)
        }
    }

    private fun applyContribution(fight: Fight, caster: Fighter, selected: Fighter?, data: PortalRuntimeData.RankData) {
        val ally = if (selected != null && !selected.isDead() && selected.getTeam() == caster.getTeam()) selected else caster
        var earth = 0
        var fire = 0
        var water = 0
        var air = 0
        for (fighter in fight.getFighters(3)) {
            if (!isEnemy(caster, fighter)) continue
            val state = existingElementState(fighter)
            if (state == 0) continue
            if (state == EARTH) earth++ else if (state == FIRE) fire++ else if (state == WATER) water++ else if (state == AIR) air++
            clearElementState(fighter, state)
        }
        for (i in 0 until Math.min(2, earth)) PortalModernRuntimeCatalog.applyLine(fight, caster, ally, ally.getCell(), data, "1 PM", false, 0)
        for (i in 0 until Math.min(2, fire)) ally.addDemonisShieldLevelPercent(200, 1, caster, data.alias)
        for (i in 0 until Math.min(2, water)) PortalModernRuntimeCatalog.applyLine(fight, caster, ally, ally.getCell(), data, "150 Puissance", false, 0)
        for (i in 0 until Math.min(2, air)) PortalModernRuntimeCatalog.applyLine(fight, caster, ally, ally.getCell(), data, "1 PA", false, 0)
    }

    private fun applyElementalShield(fight: Fight, caster: Fighter, selected: Fighter?, cell: GameCase,
                                     data: PortalRuntimeData.RankData) {
        val ally = if (selected != null && !selected.isDead() && selected.getTeam() == caster.getTeam()) selected else caster
        val resistance = if (data.grade == 1) "20% Résistance" else "25% Résistance"
        PortalModernRuntimeCatalog.applyLine(fight, caster, ally, cell, data, resistance, false, 0)
        PortalModernRuntimeCatalog.applyState(fight, caster, ally, data.alias, ELEMENTAL_SHIELD, 1)
    }

    private fun applyPolarity(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                              data: PortalRuntimeData.RankData) {
        if (!isEnemy(caster, target)) return
        val state = existingElementState(target)
        if (state == 0) return
        val distance = if (data.grade == 1) 2 else 3
        if (state == EARTH) {
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, "Repousse de $distance case", false, 0)
        } else if (state == WATER) {
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, "Attire de $distance case", false, 0)
        } else if (state == FIRE) {
            PortalModernRuntimeCatalog.swapFighters(fight, caster, target)
        } else {
            val symmetric = symmetricCell(fight, caster.getCell(), target!!.getCell())
            if (symmetric != null) PortalModernRuntimeCatalog.teleport(fight, caster, symmetric)
        }
        clearElementState(target, state)
    }

    private fun applyRunicOverload(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                   data: PortalRuntimeData.RankData) {
        val runes = HuppermageRuneManager.INSTANCE.snapshot(fight, caster)
        val damage = if (data.grade == 1) 7 else 10
        val heal = if (data.grade == 1) 3 else 4
        for (rune in runes) {
            if (isEnemy(caster, target)) PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data,
                    damage.toString() + " dommages " + elementName(rune.elementState), false, 0)
            PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data,
                    "Soin : $heal% des PV max", false, 0)
        }
        HuppermageRuneManager.INSTANCE.consumeAll(fight, caster)
    }

    private fun applyPropagation(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                 data: PortalRuntimeData.RankData) {
        if (!isEnemy(caster, target)) return
        val state = existingElementState(target)
        if (state == 0) return
        val debuff: String
        if (state == EARTH) debuff = if (data.grade == 1) "-30 Résistance Poussée" else "-40 Résistance Poussée"
        else if (state == FIRE) debuff = if (data.grade == 1) "-10% Critique" else "-15% Critique"
        else if (state == WATER) debuff = if (data.grade == 1) "-10 Fuite" else "-20 Fuite"
        else debuff = if (data.grade == 1) "-10 Tacle" else "-20 Tacle"
        PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, debuff, false, 0)
        for (nearby in PortalModernRuntimeCatalog.fightersInRadius(fight, target!!.getCell(), 2)) {
            if (nearby === target || !isEnemy(caster, nearby)) continue
            applyElementState(fight, caster, nearby, data, state)
        }
    }

    private fun applySupernova(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               data: PortalRuntimeData.RankData, critical: Boolean) {
        if (isEnemy(caster, target)) {
            for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
                if (line.startsWith("Durée des effets") || line.contains("meilleur élément") || line.contains("pire élément")) {
                    PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, line, critical, 0)
                }
            }
            val element = bestElementState(caster)
            applyElementState(fight, caster, target, data, element)
            HuppermageRuneManager.INSTANCE.place(fight, caster, cell.getId(), element)
        }
    }

    private fun applyElementState(fight: Fight, caster: Fighter, target: Fighter?,
                                  data: PortalRuntimeData.RankData, newState: Int) {
        if (target == null || target.isDead() || !HuppermageRuneManager.isElementState(newState)) return
        val previous = existingElementState(target)
        if (previous > 0 && previous != newState) {
            resolveElementalCombination(fight, caster, target, data, previous, newState)
            return
        }
        clearAllElementStates(target)
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, newState, 1)
    }

    @JvmStatic
    fun resolveElementalCombination(oldState: Int, newState: Int): DofusDbFallbackCatalog.HupperCombination? {
        return DofusDbFallbackCatalog.hupperCombination(oldState, newState)
    }

    private fun resolveElementalCombination(fight: Fight, caster: Fighter, target: Fighter,
                                            data: PortalRuntimeData.RankData, oldState: Int, newState: Int) {
        val combo = resolveElementalCombination(oldState, newState) ?: return
        PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data, "50 Puissance", false, 0)
        when (combo.targetEffect) {
            DofusDbFallbackCatalog.HupperCombination.FLEE ->
                target.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, combo.targetValue, 1, caster, data.alias)
            DofusDbFallbackCatalog.HupperCombination.AP ->
                PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, "-2 PA", false, 0)
            DofusDbFallbackCatalog.HupperCombination.MP ->
                PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, "-3 PM", false, 0)
            DofusDbFallbackCatalog.HupperCombination.RANGE -> {
                PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, "-3 Portée", false, 0)
                PortalModernRuntimeCatalog.applyLine(fight, caster, caster, caster.getCell(), data, "3 Portée", false, 0)
            }
            DofusDbFallbackCatalog.HupperCombination.OUTGOING_FINAL ->
                PortalMechanicStateManager.INSTANCE.setOutgoingFinalPercent(fight, target, combo.targetValue, 1)
            DofusDbFallbackCatalog.HupperCombination.INCOMING_MULTIPLIER ->
                PortalMechanicStateManager.INSTANCE.setIncomingMultiplier(fight, target, combo.targetValue, 1)
            else -> {
            }
        }
        clearElementState(target, oldState)
        clearElementState(target, newState)
    }

    @JvmStatic
    fun onFighterDeath(fight: Fight?, fighter: Fighter?) {
        HuppermagePortalRuntime.onFighterDeath(fight!!, fighter!!)
        if (fight == null || fighter == null) return
        clearAllElementStates(fighter)
        HuppermageRuneManager.INSTANCE.cleanupOwner(fight, fighter)
    }

    @JvmStatic
    fun cleanupFight(fight: Fight?) {
        HuppermagePortalRuntime.cleanupFight(fight)
        if (fight == null) return
        for (fighter in fight.getFighters(3)) if (fighter != null) clearAllElementStates(fighter)
        HuppermageRuneManager.INSTANCE.cleanupFight(fight)
    }

    private fun firstElementState(lines: List<String>): Int {
        for (line in lines) {
            if ("État 290" == line) return FIRE
            if ("État 291" == line) return WATER
            if ("État 292" == line) return EARTH
            if ("État 293" == line) return AIR
        }
        return 0
    }

    private fun isElementStateLine(line: String): Boolean {
        return "État 290" == line || "État 291" == line || "État 292" == line || "État 293" == line
    }

    @JvmStatic
    fun existingElementState(fighter: Fighter?): Int {
        if (fighter == null) return 0
        for (state in intArrayOf(FIRE, WATER, EARTH, AIR)) if (fighter.haveState(state)) return state
        return 0
    }

    private fun clearAllElementStates(fighter: Fighter?) {
        for (state in intArrayOf(FIRE, WATER, EARTH, AIR)) clearElementState(fighter, state)
    }

    private fun clearElementState(fighter: Fighter?, state: Int) {
        if (fighter == null || !HuppermageRuneManager.isElementState(state) || !fighter.haveState(state)) return
        fighter.setState(state, 0)
        fighter.debuffState(state)
    }

    private fun findElementLine(lines: List<String>, element: String): String? {
        for (line in lines.map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.endsWith(" $element")) return line
        return null
    }

    private fun elementName(state: Int): String {
        if (state == FIRE) return "Feu"
        if (state == WATER) return "Eau"
        if (state == EARTH) return "Terre"
        return "Air"
    }

    private fun characteristicName(state: Int): String {
        if (state == FIRE) return "Intelligence"
        if (state == WATER) return "Chance"
        if (state == EARTH) return "Force"
        return "Agilité"
    }

    private fun bestElementState(caster: Fighter): Int {
        val stats = caster.getTotalStats()
        var state = EARTH
        var value = stats.getEffect(EffectConstant.STATS_ADD_FORC)
        var candidate = stats.getEffect(EffectConstant.STATS_ADD_CHAN)
        if (candidate > value) {
            value = candidate
            state = WATER
        }
        candidate = stats.getEffect(EffectConstant.STATS_ADD_INTE)
        if (candidate > value) {
            value = candidate
            state = FIRE
        }
        candidate = stats.getEffect(EffectConstant.STATS_ADD_AGIL)
        if (candidate > value) state = AIR
        return state
    }

    private fun isEnemy(caster: Fighter?, target: Fighter?): Boolean {
        return caster != null && target != null && !target.isDead() && target.getTeam() != caster.getTeam()
    }

    private fun symmetricCell(fight: Fight?, caster: GameCase?, pivot: GameCase?): GameCase? {
        if (fight == null || caster == null || pivot == null) return null
        val x = 2 * pivot.getModernCoordX() - caster.getModernCoordX()
        val y = 2 * pivot.getModernCoordY() - caster.getModernCoordY()
        for (candidate in fight.getMap().getCases()) {
            if (candidate != null && candidate.getModernCoordX() == x && candidate.getModernCoordY() == y
                    && candidate.isWalkable(true) && candidate.getFighters().isEmpty()) return candidate
        }
        return null
    }
}
