/*
Versión: 1.0.127-r101
Author: Demonis contributor
Script/File: RoublardRuntimeCatalog.java
Descripción: Adapte los 22 hechizos Roublard al motor Retro y refresca immédiatement los muros después cada déplacement direct resuelto por el runtime.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import area.map.GameMap
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant

import java.util.ArrayList
import java.util.Arrays
import java.util.HashSet

object RoublardRuntimeCatalog {
    const val MARKER = "DEMONIS_R94_ROUBLARD_CONTROL_TARGET_FINAL"

    private const val EXPLOBOMBE = 13444
    private const val TORNABOMBE = 13435
    private const val BOMBE_EAU = 13436
    private const val SISMOBOMBE = 13491
    private const val DETONATEUR = 13432
    private const val PULSAR = 13442
    private const val ESPINGOLE = 13440
    private const val BOTTE = 13434
    private const val RECEL = 13477
    private const val BOMBARDE = 14415
    private const val AIMANTATION = 13437
    private const val ENTOURLOUPE = 13439
    private const val ROUBL4BOT = 13429
    private const val DAGUES_BOOMERANG = 13438
    private const val ROUBLARDISE = 13431
    private const val EXTRACTION = 13433
    private const val REMISSION = 13445
    private const val MOUSQUET = 13473
    private const val POUDRE = 13441
    private const val RESQUILLE = 13443
    private const val DERNIER_SOUFFLE = 13446
    private const val KABOOM = 13450

    private const val AREA_PULSAR = "Xb"
    private const val AREA_BOMBARDE = "Tc"
    private const val DOFUS_HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"

    private val SUPPORTED_SOURCES = HashSet(Arrays.asList(
            EXPLOBOMBE, TORNABOMBE, BOMBE_EAU, SISMOBOMBE, DETONATEUR, PULSAR, ESPINGOLE, BOTTE, RECEL,
            BOMBARDE, AIMANTATION, ENTOURLOUPE, ROUBL4BOT, DAGUES_BOOMERANG, ROUBLARDISE, EXTRACTION,
            REMISSION, MOUSQUET, POUDRE, RESQUILLE, DERNIER_SOUFFLE, KABOOM))

    @JvmStatic
    fun bombDamageEffectIdForSource(source: Int): Int {
        return when (source) {
            EXPLOBOMBE -> 99
            TORNABOMBE -> 98
            BOMBE_EAU -> 96
            SISMOBOMBE -> 97
            else -> 0
        }
    }

    @JvmStatic
    fun botteBombPushDistance(distance: Int): Int {
        val normalized = Math.max(1, distance)
        return Math.max(1, 4 - Math.min(3, normalized))
    }

    @JvmStatic
    fun fixedPushDistanceForSource(source: Int): Int {
        return if (source == PULSAR || source == ESPINGOLE) 2 else 0
    }

    @JvmStatic
    fun requiresImmediateWallRefreshAfterMovement(source: Int): Boolean {
        return source == BOTTE || source == AIMANTATION || source == RECEL || source == BOMBARDE
    }

    @JvmStatic
    fun isRoublardAlias(spellId: Int): Boolean {
        return spellId in 21001..21044
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return SUPPORTED_SOURCES.contains(RoublardRuntimeData.sourceSpellId(spellId))
    }

    @JvmStatic
    fun additionalBombApCost(caster: Fighter?, spellId: Int): Int {
        if (caster == null || caster.getFight() == null) return 0
        val source = RoublardRuntimeData.sourceSpellId(spellId)
        val existing = RoublardBombManager.INSTANCE.countBombsBySource(caster.getFight(), caster, source)
        return progressiveBombApCost(source, existing)
    }

    @JvmStatic
    fun isRoublardiseOccupancyAllowed(casterId: Int, targetId: Int?): Boolean {
        // La présence de un combatiente sobria la celda pointée ya no bloquea el cast.
        // RoublardBombManager resuelve luego una celda libre adyacente si es necesario.
        return true
    }

    @JvmStatic
    fun effectivePaidApCost(spellId: Int, validatedCost: Int): Int {
        val cost = Math.max(0, validatedCost)
        return if (RoublardRuntimeData.sourceSpellId(spellId) == DETONATEUR) Math.max(0, cost - 1) else cost
    }

    @JvmStatic
    fun progressiveBombApCost(sourceSpellId: Int, existingSameBombCount: Int): Int {
        if (existingSameBombCount <= 0) return 0
        return when (sourceSpellId) {
            EXPLOBOMBE, TORNABOMBE, BOMBE_EAU, SISMOBOMBE -> existingSameBombCount
            else -> 0
        }
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || cell == null) return false
        val source = RoublardRuntimeData.sourceSpellId(spellId)
        if (!SUPPORTED_SOURCES.contains(source)) return false
        val target = cell.getFirstFighter()
        return when (source) {
            EXPLOBOMBE, TORNABOMBE, BOMBE_EAU, SISMOBOMBE ->
                if (target == null) RoublardBombManager.INSTANCE.canSpawn(caster, cell)
                else !target.isDead() && target !== caster
            DETONATEUR, POUDRE ->
                RoublardBombManager.INSTANCE.isOwnedBombAt(caster, cell)
            ENTOURLOUPE ->
                RoublardBombManager.INSTANCE.isOwnedBombAt(caster, cell)
                        || (target != null && !target.isDead() && target.getTeam() == caster.getTeam()
                        && target.getId() != caster.getId())
            ROUBL4BOT ->
                target == null && cell.isWalkable(false, true, -1)
            ROUBLARDISE ->
                // Le pointage d'une cellule occupée est accepté ; la destination finale libre
                // es resuelta al moment de el application de la mécanique.
                cell.isWalkable(false)
                        && isRoublardiseOccupancyAllowed(caster.getId(), target?.getId())
            REMISSION, RECEL ->
                target != null && !target.isDead() && target !== caster
            DERNIER_SOUFFLE ->
                // Último Aliento es un auto-ciblage : toda otro celda es rechazada.
                target != null && target.getId() == caster.getId()
            PULSAR, BOMBARDE, DAGUES_BOOMERANG, KABOOM, RESQUILLE ->
                true
            EXTRACTION ->
                target != null && !target.isDead() && target.getId() != caster.getId()
            BOTTE, AIMANTATION, ESPINGOLE, MOUSQUET ->
                true
            else ->
                target != null && !target.isDead() && target.getTeam() != caster.getTeam()
        }
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, selectedCell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        if (fight == null || caster == null || selectedCell == null) return
        val source = RoublardRuntimeData.sourceSpellId(spellId)
        if (!SUPPORTED_SOURCES.contains(source)) return
        if (RoublardPortalRuntime.handles(spellId)) {
            RoublardPortalRuntime.apply(fight, caster, selectedCell, spellId, grade, critical)
            return
        }
        val target = selectedCell.getFirstFighter()
        when (source) {
            EXPLOBOMBE, TORNABOMBE, BOMBE_EAU, SISMOBOMBE ->
                applyBombSpell(fight, caster, target, selectedCell, source, grade)
            DETONATEUR ->
                // Le remboursement de 1 PA est appliqué au débit net dans Fight.tryCastSpell.
                // Ningún paquete de bonus PA ni GTM no es enviado aquí a fin de no e réinitialiser visuellement los PA como máximo.
                RoublardBombManager.INSTANCE.detonate(fight, caster, selectedCell)
            POUDRE ->
                RoublardBombManager.INSTANCE.addPowder(fight, caster, selectedCell)
            ENTOURLOUPE ->
                applyEntourloupe(fight, caster, target, selectedCell, spellId, grade, critical)
            PULSAR ->
                applyDamageAndPushInArea(fight, caster, selectedCell, spellId, grade, critical, AREA_PULSAR, 2)
            ESPINGOLE -> {
                // Espingole queda voluntariamente monoobjetivo en el contrato Demonis retenido por la recette usuario.
                applyDamage(fight, caster, target, selectedCell, spellId, grade, critical)
                applyFixedPush(fight, caster, target, selectedCell, spellId, grade, critical, 2)
            }
            BOTTE ->
                applyBotte(fight, caster, target, selectedCell, spellId, grade, critical)
            AIMANTATION ->
                applyMovement(fight, caster, target, selectedCell, spellId, grade, critical, 6)
            RECEL -> {
                applyDamage(fight, caster, target, selectedCell, spellId, grade, critical)
                applyMovement(fight, caster, target, selectedCell, spellId, grade, critical, 6)
            }
            BOMBARDE -> {
                applyDamageInArea(fight, caster, selectedCell, spellId, grade, critical, AREA_BOMBARDE)
                applyMovement(fight, caster, target, selectedCell, spellId, grade, critical, 5)
            }
            ROUBL4BOT ->
                RoublardBombManager.INSTANCE.summonRoublabot(fight, caster, selectedCell, Math.max(1, Math.min(3, grade)))
            DAGUES_BOOMERANG ->
                applyDaguesBoomerang(fight, caster, selectedCell, spellId, grade, critical)
            ROUBLARDISE ->
                RoublardBombManager.INSTANCE.applyRoublardise(fight, caster, selectedCell, spellId)
            EXTRACTION ->
                applyExtraction(fight, caster, target, selectedCell, spellId, grade, critical)
            REMISSION ->
                applyRemission(fight, caster, target, selectedCell, spellId, grade, critical)
            MOUSQUET -> {
                applyDamage(fight, caster, target, selectedCell, spellId, grade, critical)
                RoublardBombManager.INSTANCE.addComboAroundOncePerTurn(fight, caster, selectedCell, 1, "mousquet")
            }
            RESQUILLE ->
                applyResquille(fight, caster, selectedCell, spellId, grade, critical)
            DERNIER_SOUFFLE ->
                RoublardBombManager.INSTANCE.applyLastBreath(fight, caster, 3, 2)
            KABOOM ->
                RoublardBombManager.INSTANCE.applyKaboom(fight, caster, selectedCell, spellId, grade)
            else -> {
            }
        }
    }

    private fun applyBombSpell(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, source: Int, rank: Int) {
        if (target == null) {
            RoublardBombManager.INSTANCE.spawn(fight, caster, cell, bombDamageEffectIdForSource(source), source, rank)
            return
        }
        if (RoublardBombManager.INSTANCE.isOwnedBomb(caster, target)) {
            RoublardBombManager.INSTANCE.detonate(fight, caster, cell)
            return
        }
        RoublardBombManager.INSTANCE.applyBombEffectAt(fight, caster, cell, bombDamageEffectIdForSource(source), source, 1, rank)
    }

    private fun applyEntourloupe(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        if (!RoublardBombManager.canSwap(caster, target)) return
        if (RoublardBombManager.INSTANCE.isOwnedBombAt(caster, cell)) {
            RoublardBombManager.INSTANCE.addComboAt(fight, caster, cell, 1)
            RoublardBombManager.INSTANCE.swapWithBomb(fight, caster, cell)
            if (target != null && RoublardBombManager.INSTANCE.isOwnedBomb(caster, target)) {
                Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), spellId, grade, 950, 0, 0, 7, 1, critical)
            }
            return
        }
        if (target != null && target.getTeam() == caster.getTeam()) {
            RoublardBombManager.INSTANCE.swapFighters(fight, caster, target)
        }
    }

    private fun applyBotte(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        if (target == null) return
        if (RoublardBombManager.INSTANCE.isOwnedBomb(caster, target)) {
            val shield = first(spellId, grade, critical, 1020)
            if (shield != null) {
                val percent = positiveValue(shield, 0)
                val duration = Math.max(1, shield.duration)
                if (percent > 0) target.addDemonisShieldLevelPercent(percent, duration, caster, spellId)
            }
        }
        val distance = Math.max(1, PathFinding.getDistanceBetween(fight.getMap(), caster.getCell()!!.getId(), target.getCell()!!.getId()))
        val amount = if (RoublardBombManager.INSTANCE.isOwnedBomb(caster, target)) botteBombPushDistance(distance) else 1
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, 5, amount, amount, -1, 0, critical)
        // Le déplacement direct ne traverse pas Fight.startAction et doit donc notifier explícitamente
        // el gestor Roublard una vez la nueva celda réellement aplicada.
        RoublardBombManager.INSTANCE.onFighterMoved(fight, target)
    }

    private fun applyDaguesBoomerang(fight: Fight, caster: Fighter, center: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        val erosion = first(spellId, grade, critical, 776)
        for (target in enemyFightersOnCells(fight, caster, resolveHalfCircleCellIds(fight.getMap(), caster.getCell()!!.getId(), center.getId(), 2))) {
            if (erosion != null) {
                Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), spellId, grade, 776,
                        Math.max(0, erosion.a), Math.max(0, erosion.a), erosion.c, Math.max(1, erosion.duration), critical)
            }
            applyDamage(fight, caster, target, target.getCell()!!, spellId, grade, critical)
        }
    }

    private fun applyExtraction(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        if (target == null) return
        val rows = RoublardRuntimeData.effects(spellId, grade, critical)
        var selected: RoublardRuntimeData.EffectRow? = null
        var ordinal = 0
        for (row in rows) {
            if (row.actionId != 94) continue
            ordinal++
            if (target.getTeam() != caster.getTeam() && ordinal == 1) {
                selected = row
                break
            }
            if (target.getTeam() == caster.getTeam() && ordinal == 2) {
                selected = row
                break
            }
        }
        if (selected == null) selected = first(spellId, grade, critical, 94)
        applyRow(fight, caster, target, cell, spellId, grade, critical, selected)
    }

    private fun applyRemission(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        if (target == null) return
        // El estado Unity 3795 no existe en el cliente Retro y produisait « undefined ».
        // La mécanique es conservée lado servidor y un buff lisible es enviado al cliente.
        RoublardBombManager.INSTANCE.registerRemission(fight, caster, target, 4, 0,
                if (RoublardBombManager.INSTANCE.isOwnedBomb(caster, target)) 3 else 1, spellId)
    }

    private fun applyResquille(fight: Fight, caster: Fighter, center: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        for (target in enemyFightersOnCells(fight, caster, resolveRingCellIds(fight.getMap(), center.getId(), 2))) {
            applyDamage(fight, caster, target, target.getCell()!!, spellId, grade, critical)
            Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), spellId, grade, 101, 2, 2, -1, 0, critical)
        }
        RoublardBombManager.INSTANCE.teleportOwnedBombsSymmetric(fight, caster, center, 2)
    }

    @JvmStatic
    fun resolveAreaCellIds(map: GameMap?, casterCellId: Int, centerCellId: Int, area: String?): MutableSet<Int> {
        val result = HashSet<Int>()
        if (map == null || map.getCase(centerCellId) == null || map.getCase(casterCellId) == null || area == null) return result
        for (cell in PathFinding.getCellListFromAreaString(map, centerCellId, casterCellId, area)) {
            if (cell != null) result.add(cell.getId())
        }
        return result
    }

    @JvmStatic
    fun resolveRingCellIds(map: GameMap?, centerCellId: Int, radius: Int): Set<Int> {
        val result = HashSet<Int>()
        if (map == null || map.getCase(centerCellId) == null || radius <= 0) return result
        val area = "C" + encodeZoneSize(radius)
        for (cell in PathFinding.getCellListFromAreaString(map, centerCellId, centerCellId, area)) {
            if (cell != null && PathFinding.getDistanceBetween(map, centerCellId, cell.getId()) == radius) result.add(cell.getId())
        }
        return result
    }

    @JvmStatic
    fun resolveHalfCircleCellIds(map: GameMap?, casterCellId: Int, centerCellId: Int, radius: Int): Set<Int> {
        val result = HashSet<Int>()
        if (map == null || map.getCase(centerCellId) == null || map.getCase(casterCellId) == null || radius < 0) return result
        result.add(centerCellId)
        if (radius == 0) return result
        val direction = PathFinding.getDirBetweenTwoCase(casterCellId, centerCellId, map, true)
        if (direction.toInt() == 0) return result
        val first = wrapDirection((direction + 3).toChar())
        val second = wrapDirection((direction - 3).toChar())
        var firstCell = centerCellId
        var secondCell = centerCellId
        for (step in 0 until radius) {
            firstCell = PathFinding.GetCaseIDFromDirrection(firstCell, first, map, false)
            secondCell = PathFinding.GetCaseIDFromDirrection(secondCell, second, map, false)
            if (firstCell > 0 && map.getCase(firstCell) != null) result.add(firstCell)
            if (secondCell > 0 && map.getCase(secondCell) != null) result.add(secondCell)
        }
        return result
    }

    private fun wrapDirection(direction: Char): Char {
        var d = direction
        while (d < 'a') d = (d + 8)
        while (d > 'h') d = (d - 8)
        return d
    }

    private fun enemyFightersInArea(fight: Fight?, caster: Fighter?, center: GameCase?, area: String): ArrayList<Fighter> {
        if (fight == null || caster == null || center == null || caster.getCell() == null) return ArrayList()
        return enemyFightersOnCells(fight, caster, resolveAreaCellIds(fight.getMap(), caster.getCell()!!.getId(), center.getId(), area))
    }

    private fun enemyFightersOnCells(fight: Fight?, caster: Fighter?, cellIds: Set<Int>?): ArrayList<Fighter> {
        val result = ArrayList<Fighter>()
        if (fight == null || caster == null || cellIds == null) return result
        val seen = HashSet<Int>()
        for (cellId in cellIds) {
            val cell = fight.getMap().getCase(cellId)
            if (cell == null) continue
            for (fighter in cell.getFighters()) {
                if (fighter != null && !fighter.isDead() && fighter.getTeam() != caster.getTeam() && seen.add(fighter.getId())) result.add(fighter)
            }
        }
        return result
    }

    private fun applyDamageInArea(fight: Fight, caster: Fighter, center: GameCase, spellId: Int, grade: Int, critical: Boolean, area: String) {
        for (target in enemyFightersInArea(fight, caster, center, area)) {
            applyDamage(fight, caster, target, target.getCell()!!, spellId, grade, critical)
        }
    }

    private fun applyDamageAndPushInArea(fight: Fight, caster: Fighter, center: GameCase, spellId: Int, grade: Int, critical: Boolean, area: String, push: Int) {
        for (target in enemyFightersInArea(fight, caster, center, area)) {
            applyDamage(fight, caster, target, target.getCell()!!, spellId, grade, critical)
            applyFixedPush(fight, caster, target, target.getCell()!!, spellId, grade, critical, push)
        }
    }

    private fun encodeZoneSize(value: Int): Char {
        if (value < 0 || value >= DOFUS_HASH.length) throw IllegalArgumentException("Rayon de zone hors alphabet Dofus : $value")
        return DOFUS_HASH[value]
    }

    private fun applyDamage(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean) {
        if (target == null) return
        applyRow(fight, caster, target, cell, spellId, grade, critical, firstDamage(spellId, grade, critical))
    }

    private fun applyRow(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean, row: RoublardRuntimeData.EffectRow?) {
        if (target == null || row == null) return
        val effectId = elementDamageId(row.actionId)
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, effectId,
                Math.max(0, row.a), Math.max(Math.max(0, row.a), row.b), row.c, row.duration, critical)
    }

    private fun applyFixedPush(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean, amount: Int) {
        if (target == null || amount <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, 5, amount, amount, -1, 0, critical)
    }

    private fun applyMovement(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int, critical: Boolean, retroEffect: Int) {
        if (target == null) return
        val row = first(spellId, grade, critical, retroEffect, if (retroEffect == 5) 1021 else 1022) ?: return
        val amount = positiveValue(row, 0)
        if (amount <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, retroEffect, amount, amount, -1, 0, critical)
        // Los primitives Retro 5/6 modifican directement la celda de la objetivo sin pasar por el
        // camino de déplacement estándar del combate. El muro debe así que ser recalculé immédiatement.
        RoublardBombManager.INSTANCE.onFighterMoved(fight, target)
    }

    private fun firstDamage(spellId: Int, grade: Int, critical: Boolean): RoublardRuntimeData.EffectRow? {
        val rows = RoublardRuntimeData.effects(spellId, grade, critical)
        for (row in rows) {
            if (row.actionId in 91..100 || row.actionId in 1012..1016) return row
        }
        return null
    }

    private fun first(spellId: Int, grade: Int, critical: Boolean, vararg actionIds: Int): RoublardRuntimeData.EffectRow? {
        val rows = RoublardRuntimeData.effects(spellId, grade, critical)
        for (row in rows) {
            for (actionId in actionIds) if (row.actionId == actionId) return row
        }
        return null
    }

    private fun positiveValue(row: RoublardRuntimeData.EffectRow, fallback: Int): Int {
        val value = Math.max(row.a, Math.max(row.b, row.c))
        return if (value > 0) value else fallback
    }

    private fun elementDamageId(actionId: Int): Int {
        return when (actionId) {
            1013 -> 98
            1014 -> 96
            1015 -> 99
            1016 -> 97
            1012 -> 100
            else -> actionId
        }
    }
}
