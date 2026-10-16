/*
Versión: 1.0.121-r149
Author: Demonis contributor
Script/File: ForgelanceRuntimeCatalog.java
Descripción: Runtime oficio Forgelance con ramas armé/désarmé y relances strictement alignées sobria Portal.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import feature.dualclass.ClassOwnership
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.EffectConstant
import client.teleport

object ForgelanceRuntimeCatalog {
    private val RANGE = "(\\d+) à (\\d+).*".toPattern()
    private val SPEAR_CENTERED_WHEN_DISARMED = intArrayOf(27007, 27033, 27036, 27040, 27029)

    @JvmStatic
    fun hasAdjacentRecall(alias: Int): Boolean {
        for (id in intArrayOf(27041, 27007, 27011, 27043, 27010, 27023, 27024, 27033, 27021, 27017, 27001, 27039, 27036, 27040, 27029)) if (id == alias) return true
        return false
    }

    @JvmStatic
    fun isRemoteSpearCast(caster: Fighter?, alias: Int, cell: GameCase?): Boolean {
        if (caster == null || cell == null || caster.getFight() == null) return false
        val lance = ForgelanceSpearManager.INSTANCE.spear(caster.getFight()!!, caster)
        return lance != null && lance.getCell() === cell && !ForgelanceSpearManager.INSTANCE.isNear(caster, lance)
                && (isSpearCenteredWhenDisarmed(alias) || alias == 27010 || alias == 27028)
    }

    @JvmStatic
    fun isForgelanceAlias(spellId: Int): Boolean {
        return ForgelanceRuntimeData.isAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isForgelanceAlias(spellId)
    }

    @JvmStatic
    fun supportedCount(): Int {
        return ForgelanceRuntimeData.spellCount()
    }

    @JvmStatic
    fun guardedCount(): Int {
        return 0
    }

    @JvmStatic
    fun effectiveCooldown(spellId: Int, legacyCooldown: Int): Int {
        return legacyCooldown
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || caster.getPlayer() == null || caster.getCell() == null
                || cell == null || !ClassOwnership.matches(caster, ModernClassRegistry.FORGELANCE)
                || !isSupportedSpell(spellId)) return false
        val fight = caster.getFight()
        val spear = ForgelanceSpearManager.INSTANCE.spear(fight!!, caster)
        var disarmed = spear != null && !spear.isDead()
        if (disarmed && spellId != 27010 && hasAdjacentRecall(spellId) && ForgelanceSpearManager.INSTANCE.isNear(caster, spear)) disarmed = false
        if (spellId == 27010) return if (disarmed) cell.getId() == spear!!.getCell()!!.getId()
        else cell.isWalkable(true) && cell.getFighters().isEmpty()
        if (disarmed && isSpearCenteredWhenDisarmed(spellId)) return cell.getId() == spear!!.getCell()!!.getId()
        if (spellId == 27028) return cell.getId() == (if (disarmed) spear!!.getCell()!!.getId() else caster.getCell()!!.getId())
        if (spellId == 27035) return cell.getId() == caster.getCell()!!.getId()
                || (cell.isWalkable(true) && cell.getFighters().isEmpty())
        if (spellId == 27020) return cell.isWalkable(true) && cell.getFighters().isEmpty()
        return true
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, selected: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = ForgelanceRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || selected == null || data == null || caster.getPlayer() == null
                || !ClassOwnership.matches(caster, ModernClassRegistry.FORGELANCE)) return
        ForgelancePortalRuntime.apply(fight, caster, selected, data, critical)
    }

    private fun epilogue(fight: Fight, caster: Fighter, cell: GameCase) {
        if (!ForgelanceSpearManager.INSTANCE.recall(fight, caster)) ForgelanceSpearManager.INSTANCE.summon(fight, caster, cell)
    }

    private fun heroicCharge(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean) {
        val target = enemy(caster, cell.getFirstFighter()) ?: return
        val initial = distance(fight, caster.getCell(), target.getCell())
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
        applyContaining(fight, caster, target, cell, data, critical, "Avance")
        applyContaining(fight, caster, target, cell, data, critical, "meilleur élément")
        val push = if (distance(fight, caster.getCell(), target.getCell()) <= 1) Math.max(1, initial) else 1
        PortalModernRuntimeCatalog.directTimed(fight, caster, target, cell, data.alias, data.grade, 5, push, push, 0, false)
    }

    private fun summonAttack(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData,
                             critical: Boolean, damage: String, radius: Int, push: Int) {
        val targets = if (radius == 0) PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 0)
        else PortalModernRuntimeCatalog.fightersInRadius(fight, cell, radius)
        for (target in targets) {
            if (!isEnemy(caster, target)) continue
            applyContaining(fight, caster, target, cell, data, critical, damage)
            if (push > 0) PortalModernRuntimeCatalog.directTimed(fight, caster, target, cell, data.alias, data.grade, 5, push, push, 0, false)
        }
        if (!ForgelanceSpearManager.INSTANCE.isDisarmed(fight, caster) && cell.getFighters().isEmpty()) {
            ForgelanceSpearManager.INSTANCE.summon(fight, caster, cell)
        }
    }

    private fun phalanx(fight: Fight, caster: Fighter, center: GameCase, data: PortalRuntimeData.RankData) {
        val shield = if (data.grade == 1) 250 else if (data.grade == 2) 280 else 300
        val pushRes = if (data.grade == 1) 60 else if (data.grade == 2) 80 else 100
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (!isAlly(caster, target)) continue
            target.addDemonisShieldLevelPercent(shield, 2, caster, data.alias)
            PortalMechanicStateManager.INSTANCE.setPushResistance(fight, target, pushRes, 2)
        }
    }

    private fun incendiarySpear(fight: Fight, caster: Fighter, cell: GameCase,
                                data: PortalRuntimeData.RankData, critical: Boolean) {
        val bonus = PortalMechanicStateManager.INSTANCE.spellBaseDamageBonus(fight, caster, data.alias)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 1)) {
            if (isEnemy(caster, target)) applyDamageWithBonus(fight, caster, target, cell, data, critical, "dommages Feu", bonus, 99)
        }
        PortalMechanicStateManager.INSTANCE.incrementSpellBaseDamage(fight, caster, data.alias,
                DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade), 4, 3)
        if (!ForgelanceSpearManager.INSTANCE.isDisarmed(fight, caster) && cell.getFighters().isEmpty()) {
            ForgelanceSpearManager.INSTANCE.summon(fight, caster, cell)
        }
    }

    private fun balestra(fight: Fight, caster: Fighter, cell: GameCase,
                         data: PortalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        if (target != null && target !== caster) PortalModernRuntimeCatalog.moveToward(fight, caster, target.getCell(), 3)
        for (enemy in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 1)) {
            if (isEnemy(caster, enemy)) applyContaining(fight, caster, enemy, cell, data, critical, "dommages Eau")
        }
        if (target != null && target !== caster) applyContaining(fight, caster, target, cell, data, false, "Recule")
    }

    private fun recallCharge(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData,
                             critical: Boolean, damage: String) {
        val target = enemy(caster, cell.getFirstFighter())
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
        if (target == null) return
        applyContaining(fight, caster, target, cell, data, false, "Avance")
        applyContaining(fight, caster, target, cell, data, critical, damage)
    }

    private fun kyrja(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean) {
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
        PortalModernRuntimeCatalog.teleport(fight, caster, cell)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 1)) {
            if (!isEnemy(caster, target)) continue
            applyContaining(fight, caster, target, cell, data, critical, "vol du meilleur élément")
            applyContaining(fight, caster, target, cell, data, false, "Dommages finaux")
        }
    }

    private fun muspel(fight: Fight, caster: Fighter, center: GameCase, data: PortalRuntimeData.RankData, critical: Boolean) {
        val enemies = enemyCount(fight, caster, center, 3)
        val bonus = Math.min(4, enemies) * DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 3)) {
            if (isEnemy(caster, target)) applyDamageWithBonus(fight, caster, target, center, data, critical, "dommages Feu", bonus, 99)
        }
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
    }

    private fun prelude(fight: Fight, caster: Fighter, center: GameCase, data: PortalRuntimeData.RankData) {
        val power = if (data.grade == 1) 100 else if (data.grade == 2) 150 else 200
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (isAlly(caster, target)) PortalModernRuntimeCatalog.directTimed(fight, caster, target, center,
                    data.alias, data.grade, EffectConstant.STATS_ADD_PERDOM, power, power, 2, false)
            else if (isEnemy(caster, target)) target.reduceDispellableEffectDurations(1)
        }
    }

    private fun middleEarth(fight: Fight, caster: Fighter, center: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        val enemies = enemyCount(fight, caster, center, 2)
        val perEnemy = if (data.grade == 1) 30 else if (data.grade == 2) 40 else 50
        if (enemies > 0) PortalModernRuntimeCatalog.directTimed(fight, caster, caster, caster.getCell(), data.alias,
                data.grade, EffectConstant.STATS_ADD_PERDOM, perEnemy * enemies, perEnemy * enemies, 2, false)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (isEnemy(caster, target)) applyContaining(fight, caster, target, center, data, critical, "dommages Terre")
        }
    }

    private fun chivalry(fight: Fight, caster: Fighter, selected: GameCase, data: PortalRuntimeData.RankData) {
        val spear = ForgelanceSpearManager.INSTANCE.spear(fight, caster)
        val center = if (spear == null) selected else spear.getCell()
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (!isAlly(caster, target)) continue
            val percent = if (target === caster) (if (data.grade == 1) 10 else 14) else (if (data.grade == 1) 5 else 7)
            val heal = Math.max(1, Math.round(target.getPdvMax() * percent / 100.0).toInt())
            PortalModernRuntimeCatalog.directTimed(fight, caster, target, target.getCell(), data.alias, data.grade, 108, heal, heal, 0, false)
            PortalModernRuntimeCatalog.directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                    EffectConstant.STATS_ADD_PM, 2, 2, 1, false)
        }
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
    }

    private fun jormun(fight: Fight, caster: Fighter, selected: GameCase,
                       data: PortalRuntimeData.RankData, critical: Boolean) {
        val spear = ForgelanceSpearManager.INSTANCE.spear(fight, caster)
        val selfCast = selected.getId() == caster.getCell()!!.getId()
        val damage = if (selfCast) secondDamageLine(data, critical) else firstDamageLine(data, critical)
        val center = if (selfCast) caster.getCell() else selected
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, if (selfCast) 2 else 1)) {
            if (isEnemy(caster, target)) PortalModernRuntimeCatalog.applyLine(fight, caster, target, center, data, damage, critical, 0)
        }
        if (selfCast && spear != null) {
            for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, spear.getCell(), 2)) {
                if (isEnemy(caster, target) && distance(fight, caster.getCell(), target.getCell()) > 2) {
                    PortalModernRuntimeCatalog.applyLine(fight, caster, target, spear.getCell(), data, damage, critical, 0)
                }
            }
        }
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
    }

    private fun punch(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData) {
        if (cell.getId() == caster.getCell()!!.getId()) {
            for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 3)) {
                if (target !== caster) PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, 97, 1)
            }
            return
        }
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
        val spear = ForgelanceSpearManager.INSTANCE.summon(fight, caster, cell)
        if (spear == null) return
        PortalModernRuntimeCatalog.applyState(fight, caster, spear, data.alias, 6023, 1)
        spear.addZobalModifier(feature.modernclass.ModernClassEffectRegistry.ZOBAL_TACKLE, 100, 1, caster, data.alias)
        PortalModernRuntimeCatalog.directTimed(fight, caster, spear, cell, data.alias, data.grade,
                EffectConstant.STATS_ADD_VITA, 100, 100, 1, false)
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 1)) {
            if (target !== spear) PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, 97, 1)
        }
    }

    private fun noa(fight: Fight, caster: Fighter, center: GameCase,
                    data: PortalRuntimeData.RankData, critical: Boolean) {
        val state = if (data.grade == 1) 3929 else 6990
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (!isEnemy(caster, target)) continue
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, center, data, firstDamageLine(data, critical), critical, 0)
            PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, state, 2)
        }
    }

    private fun eclipse(fight: Fight, caster: Fighter, selected: GameCase, data: PortalRuntimeData.RankData) {
        ForgelanceSpearManager.INSTANCE.recall(fight, caster)
        PortalModernRuntimeCatalog.applyState(fight, caster, caster, data.alias, if (data.grade == 1) 6993 else 6994, 1)
        for (target in fight.getFighters(3)) {
            if (target == null || target.isDead()) continue
            PortalModernRuntimeCatalog.directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                    EffectConstant.STATS_REM_PO, 6, 6, 1, false)
            if (isAlly(caster, target) && distance(fight, caster.getCell(), target.getCell()) <= 2) {
                target.addDemonisShieldLevelPercent(200, 2, caster, data.alias)
            }
        }
        PortalMechanicStateManager.INSTANCE.scheduleEclipse(fight, caster, selected.getId(), data.grade)
    }

    private fun areaDamageAndMove(fight: Fight, caster: Fighter, center: GameCase,
                                  data: PortalRuntimeData.RankData, critical: Boolean, damage: String,
                                  movement: String, movementDistance: Int, radius: Int) {
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, radius)) {
            if (!isEnemy(caster, target)) continue
            applyContaining(fight, caster, target, center, data, critical, damage)
            PortalModernRuntimeCatalog.directTimed(fight, caster, target, center, data.alias, data.grade,
                    if ("Repousse" == movement) 5 else 6, movementDistance, movementDistance, 0, false)
        }
    }

    private fun center(fight: Fight, caster: Fighter, selected: GameCase, spellId: Int): GameCase {
        val spear = ForgelanceSpearManager.INSTANCE.spear(fight, caster)
        return if (spear != null && isSpearCenteredWhenDisarmed(spellId)) spear.getCell()!! else selected
    }

    @JvmStatic
    fun isSpearCenteredWhenDisarmed(spellId: Int): Boolean {
        for (value in SPEAR_CENTERED_WHEN_DISARMED) if (value == spellId) return true
        return false
    }

    @JvmStatic
    fun areaRadius(spellId: Int): Int {
        if (spellId == 27007) return 2
        if (spellId == 27028) return 3
        if (spellId == 27035) return 1
        if (spellId == 27033 || spellId == 27036 || spellId == 27040 || spellId == 27003 || spellId == 27029 || spellId == 27006) return 2
        return 1
    }

    private fun enemyCount(fight: Fight, caster: Fighter, center: GameCase, radius: Int): Int {
        var count = 0
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, radius)) if (isEnemy(caster, target)) count++
        return count
    }

    private fun applyContaining(fight: Fight, caster: Fighter, target: Fighter, cell: GameCase,
                                data: PortalRuntimeData.RankData, critical: Boolean, token: String) {
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (line.contains(token)) {
                PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, line, critical, 0)
                return
            }
        }
    }

    private fun applyDamageWithBonus(fight: Fight, caster: Fighter, target: Fighter, cell: GameCase,
                                     data: PortalRuntimeData.RankData, critical: Boolean, token: String,
                                     bonus: Int, effectId: Int) {
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (!line.contains(token)) continue
            val matcher = RANGE.matcher(line)
            if (!matcher.matches()) return
            val min = Integer.parseInt(matcher.group(1)) + bonus
            val max = Integer.parseInt(matcher.group(2)) + bonus
            PortalModernRuntimeCatalog.directTimed(fight, caster, target, cell, data.alias, data.grade, effectId, min, max, 0, critical)
            return
        }
    }

    private fun firstDamageLine(data: PortalRuntimeData.RankData, critical: Boolean): String {
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.contains("dommages")) return line
        return "0 dommages Terre"
    }

    private fun secondDamageLine(data: PortalRuntimeData.RankData, critical: Boolean): String {
        var first = true
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (!line.contains("dommages")) continue
            if (!first) return line
            first = false
        }
        return firstDamageLine(data, critical)
    }

    private fun pushDistance(data: PortalRuntimeData.RankData): Int {
        return if (data.grade == 3) 3 else 2
    }

    private fun enemy(caster: Fighter, target: Fighter?): Fighter? {
        return if (isEnemy(caster, target)) target else null
    }

    private fun isEnemy(caster: Fighter, target: Fighter?): Boolean {
        return target != null && !target.isDead() && target.getTeam() != caster.getTeam()
    }

    private fun isAlly(caster: Fighter, target: Fighter?): Boolean {
        return target != null && !target.isDead() && target.getTeam() == caster.getTeam()
    }

    private fun distance(fight: Fight?, first: GameCase?, second: GameCase?): Int {
        if (fight == null || first == null || second == null) return Int.MAX_VALUE
        return PathFinding.getDistanceBetween(fight.getMap(), first.getId(), second.getId())
    }
}
