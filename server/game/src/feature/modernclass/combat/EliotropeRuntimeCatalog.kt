/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: EliotropeRuntimeCatalog.java
Descripción: Ejecuta los 22 mecánicas Eliotrope y neutralise la relanza Retro héritée de Portail.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.dualclass.ClassOwnership
import area.map.GameCase
import common.SocketManager
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant

import java.util.regex.Pattern
import client.teleport

object EliotropeRuntimeCatalog {
    private const val STATE_TRANSCENDANCE = 96
    private const val STATE_RESONANCE = 6251
    private const val STATE_ENTRAIDE = 6252
    private val RANGE = Pattern.compile("^(\\d+) à (\\d+) (dommages|vol|soins) (Terre|Eau|Feu|Air)$")
    private val MAX_HP = Pattern.compile("^Soin : (\\d+)% des PV max$")
    private val DAMAGE_HEAL = Pattern.compile("^Soin : (\\d+)% des dommages occasionnés$")

    @JvmStatic
    fun isEliotropeAlias(alias: Int): Boolean {
        return EliotropeRuntimeData.isAlias(alias)
    }

    @JvmStatic
    fun isSupportedSpell(alias: Int): Boolean {
        return isEliotropeAlias(alias)
    }

    @JvmStatic
    fun supportedCount(): Int {
        return EliotropeRuntimeData.spellCount()
    }

    @JvmStatic
    fun guardedCount(): Int {
        return 0
    }

    @JvmStatic
    fun canCast(caster: Fighter?, alias: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || caster.getPlayer() == null || cell == null) return false
        if (!ClassOwnership.matches(caster, ModernClassRegistry.ELIOTROPE) || !isEliotropeAlias(alias)) return false
        if (alias == 24031) {
            return EliotropePortalManager.INSTANCE.canPlace(caster.getFight(), caster, cell)
        }
        if (alias == 24038) return !caster.haveState(6) && !caster.haveState(7) && cell.isWalkable(true) && cell.getFighters().isEmpty()
        if (alias == 24035) return cell.getFirstFighter() != null && !cell.getFirstFighter()!!.isDead()
        if (alias == 24024) {
            return EliotropePortalManager.INSTANCE.canNeutralize(caster.getFight(), caster, cell)
        }
        return true
    }

    @JvmStatic
    fun additionalCasts(caster: Fighter?, alias: Int): Int {
        if (caster == null || caster.getFight() == null || alias != 24031) return 0
        return PortalMechanicStateManager.INSTANCE.portalCastBonus(caster.getFight(), caster)
    }

    /**
     * Reemplaza uniquement la relanza héritée del support Retro de Portail.
     * La dada fuente certificada impose dos lancers por turno y ningún intervalo de relanza.
     */
    @JvmStatic
    fun effectiveCooldown(alias: Int, legacyCooldown: Int): Int {
        return if (alias == 24031) 0 else Math.max(0, legacyCooldown)
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, selected: GameCase?, alias: Int, grade: Int, critical: Boolean) {
        val rank = EliotropeRuntimeData.rank(alias, grade)
        if (fight == null || caster == null || selected == null || rank == null || !isEliotropeAlias(alias)) return
        if (caster.getPlayer() != null && !ClassOwnership.matches(caster, ModernClassRegistry.ELIOTROPE)) return

        if (alias == 24031) {
            castPortal(fight, caster, selected, 0)
            return
        }
        if (alias == 24024) {
            castNeutral(fight, caster, selected, rank)
            return
        }
        val projection = EliotropeSpellProjection.resolve(fight, caster, selected, alias, grade, false)
        val effective = projection.effective ?: return
        val target = effective.getFirstFighter()
        EliotropePortalManager.INSTANCE.onProjectedCast(fight, caster, projection)
        if (alias == 24038) {
            castSillage(fight, caster, effective)
            return
        }
        if (alias == 24035) {
            castResonance(fight, caster, effective)
            return
        }
        if (EliotropePortalEffects.apply(fight, caster, effective, rank, critical, projection)) return

        when (alias) {
            24002 -> damageThenPush(fight, caster, target, effective, rank, critical, "Air", 2, projection)
            24004 -> {
                ModernCombatMovement.moveToward(fight, caster, if (target == null) effective else target.getCell(), 2)
                elemental(fight, caster, enemy(caster, target), effective, rank, critical, "dommages", "Eau", projection)
            }
            24011 -> {
                elemental(fight, caster, enemy(caster, target), effective, rank, critical, "dommages", "Terre", projection)
                if (enemy(caster, target) != null) ModernCombatMovement.pull(fight, caster, target, caster.getCell(), 1)
            }
            24033 -> elemental(fight, caster, targetForHealOrDamage(caster, target), effective, rank, critical,
                    if (ally(caster, target) != null) "soins" else "dommages", "Feu", projection)
            24029 -> castPersiflage(fight, caster, target, effective, rank, critical, projection)
            24009 -> healPercentMax(fight, caster, allyOrSelf(caster, target), rank, critical, projection)
            24028 -> {
                elemental(fight, caster, enemy(caster, target), effective, rank, critical, "dommages", "Feu", projection)
                stat(fight, caster, caster, effective, rank, EffectConstant.STATS_ADD_PO, 1, 1)
            }
            24025 -> castOdyssee(fight, caster, target, effective)
            24021 -> {
                ModernCombatMovement.moveAway(fight, caster, if (target == null) effective else target.getCell(), 2)
                elemental(fight, caster, enemy(caster, target), effective, rank, critical, "dommages", "Eau", projection)
            }
            24006 -> castCabale(fight, caster, target, effective, rank)
            24005 -> damageThenPush(fight, caster, target, effective, rank, critical, "Air", 2, projection)
            24041 -> castTherapie(fight, caster, target, effective, rank, critical, projection)
            24014 -> castDistribution(fight, caster, target, rank)
            24001 -> castAffliction(fight, caster, target, effective, rank, critical, projection)
            24042 -> castTranscendance(fight, caster)
            24032 -> {
                elemental(fight, caster, enemy(caster, target), effective, rank, critical, "dommages", "Air", projection)
                stat(fight, caster, enemy(caster, target), effective, rank, EffectConstant.STATS_REM_PM, 3, 1)
            }
            24019 -> castExtinction(fight, caster, target, effective, rank, critical, projection)
            24015 -> castEntraide(fight, caster, rank)
            else -> throw IllegalStateException("Alias Eliotrope non routé : $alias.")
        }
    }

    @JvmStatic
    fun onFighterMoved(fight: Fight?, fighter: Fighter?) {
        val outcome = EliotropePortalManager.INSTANCE.onFighterMoved(fight, fighter)
        if (!outcome.traversed) return
        val f = fight ?: return
        // CPT is attached to the lanzador, not restricted to traversing their own network.
        for (owner in f.getFighters(3)) if (!owner.isDead() && owner.haveState(STATE_ENTRAIDE)
                && EliotropePortalManager.INSTANCE.consumeEntraide(f, owner.getId())) entraideBenefit(f, owner, true)
    }

    @JvmStatic
    fun onTurnStart(fight: Fight?, fighter: Fighter?) {
        EliotropePortalManager.INSTANCE.onTurnStart(fight, fighter)
        if (fight != null && fighter != null) EliotropePortalEffects.onTurn(fight, fighter, true)
    }

    @JvmStatic
    fun onTurnEnd(fight: Fight?, fighter: Fighter?) {
        if (fight != null && fighter != null) EliotropePortalEffects.onTurn(fight, fighter, false)
    }

    @JvmStatic
    fun onDamageApplied(target: Fighter?, attacker: Fighter?, damage: Int) {
        if (target == null || damage <= 0 || target.getFight() == null) return
        val fight = target.getFight()
        EliotropePortalEffects.onDamage(target, attacker, damage)
        if (!target.haveState(STATE_RESONANCE)) return
        for (buff in java.util.ArrayList(target.getFightBuff())) if (buff.effectID == 950 && buff.fixvalue == STATE_RESONANCE) {
            val owner = buff.caster
            target.getFightBuff().remove(buff)
            target.setState(STATE_RESONANCE, 0)
            ModernStateProtocol.send(fight!!, owner, target, 24035, STATE_RESONANCE, false)
            if (owner != null && !owner.isDead()) EliotropePortalManager.INSTANCE.activateUnder(fight, owner, target, STATE_RESONANCE)
            break
        }
    }

    @JvmStatic
    fun onFighterDeath(fight: Fight?, fighter: Fighter?) {
        EliotropePortalManager.INSTANCE.onFighterDeath(fight, fighter)
    }

    @JvmStatic
    fun cleanupFight(fight: Fight?) {
        if (fight != null) {
            EliotropePortalEffects.cleanup(fight)
            EliotropePortalManager.INSTANCE.cleanup(fight)
        }
    }

    private fun castPortal(fight: Fight, caster: Fighter, cell: GameCase, stateId: Int) {
        val result = EliotropePortalManager.INSTANCE.place(fight, caster, cell, stateId)
        if (result == null || !result.isPlaced()) throw IllegalStateException("Pose de portail refusée après validation.")
    }

    private fun castNeutral(fight: Fight, caster: Fighter, cell: GameCase, rank: PortalRuntimeData.RankData) {
        if (!EliotropePortalManager.INSTANCE.neutralize(fight, caster, cell)) return
        stat(fight, caster, caster, caster.getCell(), rank, temporaryApEffectId(), 1, 0)
    }

    private fun castSillage(fight: Fight, caster: Fighter, cell: GameCase) {
        if (!canCast(caster, 24038, cell)) return
        if (!EliotropePortalManager.INSTANCE.hasPortal(fight, caster.getCell())) EliotropePortalManager.INSTANCE.placeUnder(fight, caster, caster, 0)
        ModernCombatMovement.teleport(fight, caster, cell)
    }

    private fun castResonance(fight: Fight, caster: Fighter, cell: GameCase) {
        val target = cell.getFirstFighter()
        if (target == null || target.isDead()) return
        target.getFightBuff().removeIf { e -> e.getSpell() == 24035 && e.caster === caster }
        applyState(fight, caster, target, 24035, STATE_RESONANCE, 1)
    }

    private fun castPersiflage(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               rank: PortalRuntimeData.RankData, critical: Boolean,
                               projection: EliotropePortalManager.Projection) {
        val victim = enemy(caster, target) ?: return
        stat(fight, caster, victim, cell, rank, EffectConstant.STATS_REM_PO, 3, 1)
        stat(fight, caster, caster, caster.getCell(), rank, EffectConstant.STATS_ADD_PO, 3, 1)
        elemental(fight, caster, victim, cell, rank, critical, "dommages", "Terre", projection)
    }

    private fun castOdyssee(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase) {
        val anchor = if (target == null) cell else target.getCell()
        ModernCombatMovement.moveAway(fight, caster, anchor, 1)
        if (target != null && target !== caster) {
            ModernCombatMovement.pull(fight, caster, target, caster.getCell(), 1)
            ModernCombatMovement.push(fight, caster, target, caster.getCell(), 1)
        }
        ModernCombatMovement.moveToward(fight, caster, anchor, 1)
    }

    private fun castCabale(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                           rank: PortalRuntimeData.RankData) {
        val recipient = allyOrSelf(caster, target)
        val other = recipient !== caster
        val powers = intsContaining(rank.normalEffects, "Puissance")
        val moves = intsContaining(rank.normalEffects, "PM")
        val power = selectPair(powers, other)
        val pm = selectPair(moves, other)
        stat(fight, caster, recipient, cell, rank, EffectConstant.STATS_ADD_PERDOM, power, 1)
        stat(fight, caster, recipient, cell, rank, EffectConstant.STATS_ADD_PM, pm, 1)
    }

    private fun castTherapie(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                             rank: PortalRuntimeData.RankData, critical: Boolean,
                             projection: EliotropePortalManager.Projection) {
        val friendly = ally(caster, target)
        if (friendly != null) {
            elemental(fight, caster, friendly, cell, rank, critical, "soins", "Terre", projection)
        } else {
            elemental(fight, caster, enemy(caster, target), cell, rank, critical, "vol", "Terre", projection)
        }
        if (target != null && target !== caster) ModernCombatMovement.pull(fight, caster, target, caster.getCell(), 2)
    }

    private fun castDistribution(fight: Fight, caster: Fighter, target: Fighter?, rank: PortalRuntimeData.RankData) {
        val percent = percent(rank.normalEffects, DAMAGE_HEAL)
        PortalMechanicStateManager.INSTANCE.setHealOnDamagePercent(fight, allyOrSelf(caster, target), percent, 1)
    }

    private fun castAffliction(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               rank: PortalRuntimeData.RankData, critical: Boolean,
                               projection: EliotropePortalManager.Projection) {
        val victim = enemy(caster, target)
        if (victim != null) {
            elemental(fight, caster, victim, cell, rank, critical, "vol", "Eau", projection)
            elemental(fight, caster, victim, cell, rank, critical, "dommages", "Eau", projection)
        } else {
            elemental(fight, caster, allyOrSelf(caster, target), cell, rank, critical, "soins", "Eau", projection)
        }
    }

    private fun castTranscendance(fight: Fight, caster: Fighter) {
        applyState(fight, caster, caster, 24042, STATE_TRANSCENDANCE, 1)
        PortalMechanicStateManager.INSTANCE.setPortalCastBonus(fight, caster, 1)
        PortalMechanicStateManager.INSTANCE.setErranceRangeBonus(fight, caster, 2, 1)
    }

    private fun castExtinction(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               rank: PortalRuntimeData.RankData, critical: Boolean,
                               projection: EliotropePortalManager.Projection) {
        val victim = enemy(caster, target)
        elemental(fight, caster, victim, cell, rank, critical, "dommages", "Feu", projection)
        if (projection.isProjected()) elemental(fight, caster, victim, cell, rank, critical, "dommages", "Feu", projection)
    }

    private fun castEntraide(fight: Fight, caster: Fighter, rank: PortalRuntimeData.RankData) {
        applyState(fight, caster, caster, 24015, STATE_ENTRAIDE, 2)
        entraideBenefit(fight, caster, false)
        EliotropePortalManager.INSTANCE.markEntraide(fight, caster, 2)
    }

    private fun entraideBenefit(fight: Fight, caster: Fighter, triggered: Boolean) {
        // The secondary child has maxStack=2; the initial parent bonus is separate.
        val count = caster.getFightBuff().stream().filter { b -> b.getSpell() == 24015 && b.effectID == 111 && b.args3 == 1 && b.duration != 0 }.count()
        if (!triggered || count < 2) Effect.applyDemonisDirectEffect(fight, caster, caster, caster.getCell(), 24015, 1, 111, 1, 1, if (triggered) 1 else 0, 1, false)
        for (ally in EliotropePortalEffects.zone(fight, caster.getCell()!!, caster.getCell()!!, 'C', 2, 0)) if (ally.getTeam() == caster.getTeam())
            EliotropePortalEffects.rawHeal(fight, caster, ally, 24015, ally.getPdvMax() * 3 / 100)
    }

    private fun damageThenPush(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               rank: PortalRuntimeData.RankData, critical: Boolean, element: String, cells: Int,
                               projection: EliotropePortalManager.Projection) {
        val victim = enemy(caster, target)
        elemental(fight, caster, victim, cell, rank, critical, "dommages", element, projection)
        if (victim != null) ModernCombatMovement.push(fight, caster, victim, caster.getCell(), cells)
    }

    private fun elemental(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                          rank: PortalRuntimeData.RankData, critical: Boolean, kind: String, element: String,
                          projection: EliotropePortalManager.Projection?) {
        if (target == null) return
        var values = elementalValues(rank.effects(critical), kind, element)
        if (values == null && critical) values = elementalValues(rank.normalEffects, kind, element)
        if (values == null) return
        var effectId = elementalEffect(element, "vol" == kind)
        if ("soins" == kind) effectId = 108
        direct(fight, caster, target, cell, rank, effectId, values[0], values[1], critical,
                projection?.bonusPercent ?: 0)
    }

    private fun healPercentMax(fight: Fight, caster: Fighter, target: Fighter?, rank: PortalRuntimeData.RankData,
                               critical: Boolean, projection: EliotropePortalManager.Projection?) {
        if (target == null) return
        var percent = percent(rank.effects(critical), MAX_HP)
        if (percent <= 0 && critical) percent = percent(rank.normalEffects, MAX_HP)
        val amount = Math.max(1, Math.round(target.getPdvMax() * (percent / 100.0)).toInt())
        direct(fight, caster, target, target.getCell(), rank, 108, amount, amount, critical,
                projection?.bonusPercent ?: 0)
    }

    private fun stat(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                     rank: PortalRuntimeData.RankData?, effectId: Int, amount: Int, duration: Int) {
        if (target == null || amount <= 0 || rank == null) return
        Effect.applyDemonisDirectEffect(fight, caster, target, cell ?: target.getCell(),
                rank.alias, rank.grade, effectId, amount, amount, -1, duration, false)
    }

    @JvmStatic
    fun temporaryApEffectId(): Int {
        // 111 es la primitiva ciblée Retro. el efecto 120 es reservado a la rama sin objetivo.
        return EffectConstant.STATS_ADD_PA
    }

    private fun direct(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?,
                       rank: PortalRuntimeData.RankData?, effectId: Int, min: Int, max: Int,
                       critical: Boolean, projectionBonus: Int) {
        if (target == null || target.isDead() || rank == null) return
        val adjustedMin = EliotropePortalManager.INSTANCE.adjustFinalValue(fight, caster, Math.max(0, min), projectionBonus)
        val adjustedMax = EliotropePortalManager.INSTANCE.adjustFinalValue(fight, caster, Math.max(min, max), projectionBonus)
        Effect.applyDemonisDirectEffect(fight, caster, target, cell ?: target.getCell(),
                rank.alias, rank.grade, effectId, adjustedMin, adjustedMax, -1,
                Effect.demonisModernRuntimeDuration(effectId, 1), critical)
    }

    private fun applyState(fight: Fight, caster: Fighter, target: Fighter?, alias: Int, state: Int, turns: Int) {
        if (target == null) return
        target.setState(state, turns, caster.getId())
        target.addBuff(950, state, turns, state, -1, -1, false, alias, caster, true)
        ModernStateProtocol.send(fight, caster, target, alias, state, true)
    }

    private fun enemy(caster: Fighter, target: Fighter?): Fighter? {
        return if (target != null && !target.isDead() && target.getTeam() != caster.getTeam()) target else null
    }

    private fun ally(caster: Fighter, target: Fighter?): Fighter? {
        return if (target != null && !target.isDead() && target.getTeam() == caster.getTeam()) target else null
    }

    private fun allyOrSelf(caster: Fighter, target: Fighter?): Fighter {
        val ally = ally(caster, target)
        return ally ?: caster
    }

    private fun targetForHealOrDamage(caster: Fighter, target: Fighter?): Fighter? {
        return if (ally(caster, target) != null) target else enemy(caster, target)
    }

    private fun elementalEffect(element: String, steal: Boolean): Int {
        if ("Terre" == element) return if (steal) 92 else 97
        if ("Eau" == element) return if (steal) 91 else 96
        if ("Feu" == element) return if (steal) 94 else 99
        if ("Air" == element) return if (steal) 93 else 98
        return 97
    }

    private fun elementalValues(effects: List<String>, kind: String, element: String): IntArray? {
        for (line in effects.map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            val matcher = RANGE.matcher(line)
            if (matcher.matches() && kind == matcher.group(3) && element == matcher.group(4)) {
                return intArrayOf(Integer.parseInt(matcher.group(1)), Integer.parseInt(matcher.group(2)))
            }
        }
        return null
    }

    private fun percent(effects: List<String>, pattern: Pattern): Int {
        for (line in effects.map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            val matcher = pattern.matcher(line)
            if (matcher.matches()) return Integer.parseInt(matcher.group(1))
        }
        return 0
    }

    private fun intsContaining(effects: List<String>, token: String): IntArray {
        val values = IntArray(2)
        var index = 0
        for (line in effects.map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (!line.endsWith(token) || index >= values.size) continue
            val number = line.substring(0, line.length - token.length).trim()
            try {
                values[index++] = Integer.parseInt(number)
            } catch (ignored: NumberFormatException) {
            }
        }
        return values
    }

    private fun selectPair(values: IntArray?, second: Boolean): Int {
        if (values == null || values.isEmpty()) return 0
        return if (second && values.size > 1 && values[1] > 0) values[1] else values[0]
    }
}
