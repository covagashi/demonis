/*
Versión: 1.0.127-r100-bomb-walls-v1
Author: Demonis contributor
Script/File: RoublardBombManager.kt
Descripción: Gestiona las bombas y el Roublabot con sus GFX Dofus 2.68 reconstruits, los muros visuales y los estados temporaires.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat
import fight.spells.EffectConstant

import area.map.GameCase
import area.map.GameMap
import client.Player
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassVisualRegistry
import feature.modernclass.ModernSpellRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.SpellGrade
import fight.traps.Trap
import game.world.World
import kernel.Constant
import java.util.ArrayList
import java.util.HashMap
import java.util.HashSet
import java.util.WeakHashMap
import client.setControlledInvocationAppearance
import client.getTotalStats
import client.getTotalStatsWithoutFightBuffs
import fight.endTurn
import fight.removeRoublabotAfterTurn
import fight.resetRoublabotControl
import fight.onFighterDie
import fight.getGTL

class RoublardBombManager private constructor() {
    companion object {
        @JvmField
        val INSTANCE = RoublardBombManager()

        private const val BOMB_MONSTER_TEMPLATE_FALLBACK = 282
        private const val MAX_BOMBS_PER_OWNER = 3
        private const val MAX_COMBO = 15
        private const val MAX_WALL_DISTANCE = 6
        private const val EXPLOSION_EFFECT_FIRE = 99
        private const val EXPLOSION_AREA = "Cb"
        private const val ROUBLARD_DETONATEUR_ALIAS = 21009
        private const val ROUBLARD_BOTTE_ALIAS = 21015
        private const val ROUBLARD_AIMANTATION_ALIAS = 21021
        private const val ROUBLARD_REMISSION_ALIAS = 21033
        private const val ROUBLARD_REMISSION_DISPLAY_EFFECT = 32317
        private const val ROUBLARD_KABOOM_ALIAS = 21043
        private const val ROUBLARD_DERNIER_SOUFFLE_ALIAS = 21041
        private const val ROUBLARD_LAST_BREATH_DISPLAY_EFFECT = 32321
        private const val ROUBLARDISE_SHIELD_PERCENT = 150
        private const val ROUBL4BOT_VISUAL_FALLBACK = 282

        @JvmStatic
        fun canSwap(a: Fighter?, b: Fighter?): Boolean = a != null && b != null && !a.haveState(6) && !b.haveState(6) && !a.haveState(7) && !b.haveState(7) && !ModernMovementPolicy.immovable(a) && !ModernMovementPolicy.immovable(b)

        @JvmStatic
        fun remissionDisplayEffectId(): Int {
            return ROUBLARD_REMISSION_DISPLAY_EFFECT
        }

        @JvmStatic
        fun resolveRadiusCellIds(map: GameMap?, centerCellId: Int, area: String?): MutableSet<Int> {
            val cells = HashSet<Int>()
            if (map == null || map.getCase(centerCellId) == null || area == null) return cells
            for (impacted in PathFinding.getCellListFromAreaString(map, centerCellId, centerCellId, area)) {
                if (impacted != null) cells.add(impacted.getId())
            }
            return cells
        }

        @JvmStatic
        fun buildWallZonePacket(cellIds: Set<Int>?, visible: Boolean): String {
            if (cellIds == null || cellIds.isEmpty()) {
                return ""
            }
            val ordered = ArrayList(cellIds)
            ordered.sort()
            val packet = StringBuilder("GDZ")
            for (index in ordered.indices) {
                if (index > 0) packet.append('|')
                packet.append(if (visible) '+' else '-').append(ordered[index]).append(";0;")
                        .append(ModernClassVisualRegistry.ROUBLARD_WALL_COLOR)
            }
            return packet.toString()
        }

        @JvmStatic
        fun buildWallCellPacket(cellIds: Set<Int>?, visible: Boolean): String {
            if (cellIds == null || cellIds.isEmpty()) {
                return ""
            }
            val ordered = ArrayList(cellIds)
            ordered.sort()
            val packet = StringBuilder("GDC")
            for (index in ordered.indices) {
                if (index > 0) packet.append('|')
                packet.append(ordered[index])
                if (visible) packet.append(';').append(ModernClassVisualRegistry.ROUBLARD_WALL_CELL_SKIN)
            }
            return packet.toString()
        }

        @JvmStatic
        fun resolveBombExplosionCellIds(map: GameMap?, centerCellId: Int): MutableSet<Int> {
            val cells = HashSet<Int>()
            if (map == null || map.getCase(centerCellId) == null) {
                return cells
            }
            // La tamaño de zona Dofus es encodée con el alphabet HASH : "b" représente un radio de 1 casilla.
            for (impacted in PathFinding.getCellListFromAreaString(
                    map, centerCellId, centerCellId, EXPLOSION_AREA)) {
                if (impacted != null) {
                    cells.add(impacted.getId())
                }
            }
            return cells
        }

        @JvmStatic
        fun resolveWallCellIds(map: GameMap?, firstBombCellId: Int, secondBombCellId: Int): MutableSet<Int> {
            val cells = HashSet<Int>()
            if (map == null || map.getCase(firstBombCellId) == null || map.getCase(secondBombCellId) == null) {
                return cells
            }
            val distance = PathFinding.getDistanceBetween(map, firstBombCellId, secondBombCellId)
            if (distance < 2 || distance > MAX_WALL_DISTANCE
                    || !PathFinding.casesAreInSameLine(map, firstBombCellId, secondBombCellId, 'z', 70)) {
                return cells
            }
            val direction = PathFinding.getDirBetweenTwoCase(firstBombCellId, secondBombCellId, map, true)
            if (direction.code == 0) {
                return cells
            }
            var current = firstBombCellId
            for (step in 0 until distance) {
                val next = PathFinding.GetCaseIDFromDirrection(current, direction, map, true)
                if (map.getCase(next) == null || PathFinding.getDistanceBetween(map, current, next) != 1) return HashSet()
                current = next
                if (current == secondBombCellId) return cells
                cells.add(current)
            }
            // Never return a truncated or wrapped segmento that does not reach its second endpoint.
            return HashSet()
        }

        private fun live(target: Fighter?, marker: Effect?): Boolean = target != null && marker != null && marker.duration != 0 && target.getFightBuff().contains(marker)

        private fun lastBuff(target: Fighter, spell: Int, id: Int): Effect? {
            var result: Effect? = null
            for (e in target.getFightBuff()) if (e.getSpell() == spell && e.effectID == id) result = e
            return result
        }

        private fun restoreBreath(owner: Fighter, data: LastBreathData) {
            owner.setPdvMax(owner.getDemonisBasePdvMax() + data.maxReduction)
            owner.setPdv(Math.min(owner.getPdvMax(), owner.getPdv() + data.hpLoss) - owner.getBuffValue(125))
            owner.removeModernBuff(data.marker)
        }

        private fun bombName(source: Int): String = when (source) {
            13435 -> "Tornabombe"
            13436 -> "Bombe à Eau"
            13491 -> "Sismobombe"
            else -> "Explobombe"
        }

        private fun kaboomImmune(owner: Fighter?, target: Fighter, source: Int, exploding: Boolean): Boolean {
            if (owner == null || target.getTeam() != owner.getTeam() || !target.haveState(92)) return false
            if (exploding) {
                val id = if (source == 13435) 128 else if (source == 13436) 111 else if (source == 13491) 2812 else 117
                val step = if (id == 2812) 7 else if (id == 117) 3 else 1
                var previous = 0
                for (e in target.getFightBuff()) if (e.getSpell() == 21043 && e.effectID == id && e.caster === owner) previous = Math.max(previous, e.fixvalue)
                val next = Math.min(3 * step, previous + step)
                RoublardPortalRuntime.marker(target, owner, 21043, id, next, 3, true)
                if (target.canPlay() && (id == 111 || id == 128)) {
                    if (id == 111) target.setCurPa(target.getFight(), next - previous) else target.setCurPm(target.getFight(), next - previous)
                }
            }
            return true
        }

        @JvmStatic
        fun adjustSpellDamage(caster: Fighter?, weapon: Boolean, value: Double): Double {
            if (caster == null || weapon) return value
            var percent = 0
            for (e in caster.getFightBuff()) if (e.getSpell() == 21043 && e.effectID == 2812 && e.duration != 0) percent += e.fixvalue
            return value * (100 + percent) / 100.0
        }
    }

    private val statesByFight = WeakHashMap<Fight, BombFightState>()

    // Upstream 1.8.102 (RoublardBombManager.java:63).
    /** Consultation pure, sans création de bombes ni expiration de leurs états. */
    @Synchronized
    fun hasPreviewContext(fight: Fight?): Boolean {
        return statesByFight.containsKey(fight)
    }

    @Synchronized
    fun canSpawn(caster: Fighter?, cell: GameCase?): Boolean {
        return (caster != null
                && caster.getFight() != null
                && cell != null
                && cell.getFighters().isEmpty()
                && cell.isWalkable(false, true, -1)
                && countBombs(caster.getFight()!!, caster.getId()) < MAX_BOMBS_PER_OWNER)
    }

    @Synchronized
    fun isOwnedBombAt(caster: Fighter?, cell: GameCase?): Boolean {
        val data = getOwnedBombData(if (caster == null) null else caster.getFight(), caster, cell)
        return data != null
    }

    @Synchronized
    fun spawn(fight: Fight, caster: Fighter, cell: GameCase) {
        spawn(fight, caster, cell, EXPLOSION_EFFECT_FIRE, ModernSpellRegistry.ROUBLARD_EXPLOBOMBE)
    }

    @Synchronized
    fun spawn(fight: Fight, caster: Fighter, cell: GameCase, damageEffectId: Int, sourceSpellId: Int) {
        spawn(fight, caster, cell, damageEffectId, sourceSpellId, 1)
    }

    @Synchronized
    fun spawn(fight: Fight?, caster: Fighter, cell: GameCase, damageEffectId: Int, sourceSpellId: Int, rank: Int) {
        if (fight == null || !canSpawn(caster, cell)) {
            return
        }

        val visualTemplate = World.world.getMonstre(440)
        if (visualTemplate == null) {
            notifyCaster(caster, "El modelo técnico de repliegue de la bomba no está disponible.")
            return
        }
        val spec = RoublardBombData.rank(sourceSpellId, rank)
        val baseHP = Math.max(0, caster.getDemonisBasePdvMax() - caster.getPlayer()!!.getTotalStatsWithoutFightBuffs().getEffect(125))
        val bombHp = Math.max(1, (spec[0] * (1 + caster.getLvl() / 100.0)).toInt() + (baseHP * spec[1] / 100.0).toInt())
        val grade = Monster.MobGrade(visualTemplate, 1, caster.getLvl(), 0, 0, "0;0;0;0;0;0;0", "0,0,0,0,0", "0;0;0;1", "", bombHp, 0, 0, 0)
        grade.stats.clear()
        grade.stats[111] = 0
        grade.stats[128] = 0
        for (id in intArrayOf(118, 126, 123, 119, 124, 112)) grade.stats[id] = caster.getTotalStats().getEffect(id)
        for (i in 0..4) grade.stats[intArrayOf(210, 211, 212, 213, 214)[i]] = spec[i + 2]
        grade.setInFightID(fight.getNextLowerFighterGuid())
        val proxy = Player.createSourceDefinedInvocation(fight.getSigIDFighter(), grade, caster)
        proxy.setControlledInvocationAppearance(bombName(sourceSpellId), bombVisualForSpell(sourceSpellId))
        proxy.setFight(fight)
        val bomb = Fighter(fight, proxy)
        bomb.setDemonisBusinessType("roublard-bomb")
        bomb.setControllable(false)
        bomb.setVisualGfxId(bombVisualForSpell(sourceSpellId))
        bomb.setTeam(caster.getTeam())
        bomb.setInvocator(caster)
        bomb.setPdvMax(bombHp)
        bomb.setPdv(bombHp)
        bomb.setCell(cell)
        cell.addFighter(bomb)
        fight.addFighterInTeam(bomb, caster.getTeam())

        val state = getState(fight, true)!!
        val data = BombData(bomb.getId(), caster.getId(), fight.getTurnTotal(), damageEffectId, sourceSpellId)
        data.rank = rank
        state.bombs[bomb.getId()] = data
        PortalModernRuntimeCatalog.applyState(fight, caster, bomb, bombAliasForSource(sourceSpellId), 95, -1)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181,
                caster.getId().toString() + "", bomb.getGmPacket('+', true).substring(3) + ";DM1857=PASSIVE_BOMB")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999,
                caster.getId().toString() + "", fight.getGTL())
        refreshBombComboDisplay(fight, state, data)
        refreshWallVisuals(fight, state)
    }

    @Synchronized
    fun addPowder(fight: Fight, caster: Fighter, cell: GameCase) {
        val data = getOwnedBombData(fight, caster, cell) ?: return
        val state = getState(fight, false)!!
        for (previous in state.bombs.values) if (previous.ownerId == data.ownerId && previous !== data && powderActive(fight, previous)) {
            previous.combo = Math.min(MAX_COMBO, previous.combo + 2)
            stripPowder(fight, previous)
            refreshBombComboDisplay(fight, state, previous)
        }
        stripPowder(fight, data)
        val bomb = findFighterById(fight, data.fighterId)
        data.powder = RoublardPortalRuntime.marker(bomb!!, caster, 21037, 950, 97, 2 + (if (caster.canPlay()) 1 else 0), false)
        bomb.setState(97, 2, caster.getId())
        ModernStateProtocol.send(fight, caster, bomb, 21037, 97, true)
    }

    @Synchronized
    fun detonate(fight: Fight, caster: Fighter, cell: GameCase) {
        val data = getOwnedBombData(fight, caster, cell) ?: return
        data.combo = Math.min(MAX_COMBO, data.combo + 1)
        stripPowder(fight, data)
        val owner = resolveLogicalOwner(fight, caster)
        val source = owner ?: caster
        val state = getState(fight, false)!!
        // Freeze the connected wall BEFORE the first bomb is removed by the muerte hooks.
        val chain = collectLinkedBombIds(fight, state, data)
        applyExplodingWallHits(fight, source, resolveExplodingWallHits(fight, state, chain))
        explodeChain(fight, source, state, chain)
    }

    @Synchronized
    fun swapWithBomb(fight: Fight?, caster: Fighter?, cell: GameCase) {
        val data = getOwnedBombData(fight, caster, cell)
        if (fight == null || caster == null || data == null) {
            return
        }
        val bomb = findFighterById(fight, data.fighterId)
        if (bomb == null || bomb.isDead() || !canSwap(caster, bomb)) {
            return
        }

        val casterCell = caster.getCell()
        val bombCell = bomb.getCell()
        if (casterCell == null || bombCell == null) {
            return
        }

        casterCell.getFighters().remove(caster)
        bombCell.getFighters().remove(bomb)
        caster.setCell(bombCell)
        bomb.setCell(casterCell)
        caster.getCell()!!.addFighter(caster)
        bomb.getCell()!!.addFighter(bomb)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4,
                caster.getId().toString() + "", bomb.getId().toString() + "," + casterCell.getId())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4,
                caster.getId().toString() + "", caster.getId().toString() + "," + bombCell.getId())
        refreshWallVisuals(fight, getState(fight, false))
    }

    @Synchronized
    fun onTurnStart(fight: Fight?, fighter: Fighter?) {
        if (fight == null || fighter == null || fighter.isDead()) {
            return
        }
        val state = getState(fight, false) ?: return

        updateTurnTriggerState(fight, state)
        expireTemporaryStates(fight, state)
        for (data in state.bombs.values) {
            if (data.ownerId == fighter.getId() && data.bornTurn < fight.getTurnTotal()
                    && state.comboTriggers.add("natural:" + data.fighterId)) {
                data.combo = Math.min(MAX_COMBO, data.combo + 1)
                refreshBombComboDisplay(fight, state, data)
            }
        }
        triggerWallIfNeeded(fight, fighter, "start")
    }

    @Synchronized
    fun onTurnEnd(fight: Fight, fighter: Fighter?) {
        val state = getState(fight, false)
        if (state == null || fighter == null) return
        updateTurnTriggerState(fight, state)
        for (data in ArrayList(state.bombs.values)) if (data.ownerId == fighter.getId()
                && state.comboTriggers.add("buff-tick:" + data.fighterId)) {
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb != null && !bomb.isDead()) bomb.refreshEndTurnBuff()
            refreshBombComboDisplay(fight, state, data)
        }
    }

    @Synchronized
    fun onTurnFinalized(fight: Fight?, fighter: Fighter?) {
        if (fight == null || fighter == null || fighter.isDead()) return
        val state = getState(fight, false)
        if (state != null) expireTemporaryStates(fight, state)
        if (state == null || !state.robots.containsKey(fighter.getId())) return

        val owner = fighter.getInvocator()
        releaseRoublabotControl(fight, state, fighter)
        fight.removeRoublabotAfterTurn(fighter, owner ?: fighter)
        refreshWallVisuals(fight, state)
    }

    @Synchronized
    fun onFighterMoved(fight: Fight, fighter: Fighter) {
        refreshWallVisuals(fight, getState(fight, false))
        triggerWallIfNeeded(fight, fighter, "move")
    }

    @Synchronized
    fun onFighterDeath(fight: Fight?, target: Fighter?, killer: Fighter?) {
        if (fight == null || target == null) {
            return
        }
        val state = getState(fight, false) ?: return
        if (state.robots.containsKey(target.getId())) {
            releaseRoublabotControl(fight, state, target)
        }
        val illusionOwner = state.illusionOwnerById.remove(target.getId())
        if (illusionOwner != null) {
            val ids = state.illusionsByOwner[illusionOwner]
            if (ids != null) ids.remove(target.getId())
        }
        if (state.illusionsByOwner.containsKey(target.getId())) removeIllusions(fight, target.getId(), target)
        state.remissions.remove(target.getId())

        val data = state.bombs[target.getId()] ?: return
        var powderChain = HashSet<Int>()
        val powdered = powderActive(fight, data)
        if (powdered && fight.getState() < Constant.FIGHT_STATE_FINISHED) {
            data.combo = Math.min(MAX_COMBO, data.combo + 2)
            powderChain = collectLinkedBombIds(fight, state, data) as HashSet<Int>
            val owner = findFighterById(fight, data.ownerId)
            if (owner != null && !owner.isDead()) {
                applyExplodingWallHits(fight, owner, resolveExplodingWallHits(fight, state, powderChain))
                explodeChain(fight, owner, state, powderChain)
            }
        }
        state.bombs.remove(target.getId())
        refreshWallVisuals(fight, state)

        // Bomb slots are independent of ordinary summon slots; their proxy is not a controlled summon.
    }

    @Synchronized
    fun cleanup(fight: Fight?) {
        if (fight == null) {
            return
        }
        val state = getState(fight, false) ?: return
        clearWallVisuals(fight, state)
        statesByFight.remove(fight)
        // El limpieza logique no altère nbrInvoc : Pelea gestiona el ciclo de vida natif de invocaciones.
        for (entry in state.lastBreaths.entries) {
            val owner = findFighterById(fight, entry.key)
            if (owner != null && !owner.isDead()) restoreBreath(owner, entry.value)
        }
        state.bombs.clear()
        state.wallTriggers.clear()
        state.comboTriggers.clear()
        state.robots.clear()
        state.remissions.clear()
        state.lastBreaths.clear()
        state.illusionsByOwner.clear()
        state.illusionOwnerById.clear()
    }

    @Synchronized
    fun countBombs(fight: Fight, ownerId: Int): Int {
        val state = getState(fight, false) ?: return 0
        var count = 0
        for (data in state.bombs.values) {
            if (data.ownerId == ownerId) {
                count++
            }
        }
        return count
    }

    @Synchronized
    fun countBombsBySource(fight: Fight?, caster: Fighter?, sourceSpellId: Int): Int {
        if (fight == null || caster == null) {
            return 0
        }
        val state = getState(fight, false) ?: return 0
        val ownerId = resolveLogicalOwnerId(fight, caster)
        var count = 0
        for (data in state.bombs.values) {
            if (data.ownerId == ownerId && data.sourceSpellId == sourceSpellId) {
                count++
            }
        }
        return count
    }

    @Synchronized
    fun isOwnedBomb(caster: Fighter?, target: Fighter?): Boolean {
        if (caster == null || target == null || caster.getFight() == null) {
            return false
        }
        val state = getState(caster.getFight(), false) ?: return false
        val data = state.bombs[target.getId()]
        return data != null && data.ownerId == resolveLogicalOwnerId(caster.getFight(), caster)
    }

    @Synchronized
    fun addComboAround(fight: Fight?, caster: Fighter?, center: GameCase?, amount: Int) {
        if (fight == null || caster == null || center == null || amount <= 0) {
            return
        }
        val state = getState(fight, false) ?: return
        for (data in state.bombs.values) {
            if (data.ownerId != resolveLogicalOwnerId(fight, caster)) {
                continue
            }
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb == null || bomb.isDead() || bomb.getCell() == null) {
                continue
            }
            val distance = PathFinding.getDistanceBetween(fight.getMap(), center.getId(), bomb.getCell()!!.getId())
            if (distance <= 1) {
                data.combo = Math.min(MAX_COMBO, data.combo + amount)
                refreshBombComboDisplay(fight, state, data)
            }
        }
    }

    @Synchronized
    fun addComboAt(fight: Fight, caster: Fighter, cell: GameCase, amount: Int) {
        if (amount <= 0) return
        val data = getOwnedBombData(fight, caster, cell)
        if (data != null) {
            data.combo = Math.min(MAX_COMBO, data.combo + amount)
            refreshBombComboDisplay(fight, getState(fight, false), data)
        }
    }

    @Synchronized
    fun addComboAroundOncePerTurn(fight: Fight?, caster: Fighter?, center: GameCase?, amount: Int, sourceKey: String) {
        if (fight == null || caster == null || center == null || amount <= 0) return
        val state = getState(fight, false) ?: return
        updateTurnTriggerState(fight, state)
        val ownerId = resolveLogicalOwnerId(fight, caster)
        for (data in state.bombs.values) {
            if (data.ownerId != ownerId) continue
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb == null || bomb.isDead() || bomb.getCell() == null) continue
            if (PathFinding.getDistanceBetween(fight.getMap(), center.getId(), bomb.getCell()!!.getId()) > 1) continue
            val key = sourceKey + ":" + data.fighterId
            if (state.comboTriggers.add(key)) {
                data.combo = Math.min(MAX_COMBO, data.combo + amount)
                refreshBombComboDisplay(fight, state, data)
            }
        }
    }

    @Synchronized
    fun applyBombEffectAt(fight: Fight, caster: Fighter, center: GameCase,
                          damageEffectId: Int, sourceSpellId: Int, combo: Int) {
        applyBombEffectAt(fight, caster, center, damageEffectId, sourceSpellId, combo, 1)
    }

    @Synchronized
    fun applyBombEffectAt(fight: Fight, caster: Fighter, center: GameCase, damageEffectId: Int, sourceSpellId: Int, combo: Int, rank: Int) {
        val owner = resolveLogicalOwner(fight, caster)
        explodeArea(fight, owner ?: caster, center, Math.max(1, combo), damageEffectId, sourceSpellId, rank, true)
    }

    @Synchronized
    fun addComboAtOncePerTurn(fight: Fight, caster: Fighter, cell: GameCase, amount: Int, sourceKey: String) {
        val data = getOwnedBombData(fight, caster, cell) ?: return
        val state = getState(fight, false)!!
        updateTurnTriggerState(fight, state)
        if (state.comboTriggers.add(sourceKey + ":" + data.fighterId)) addComboAt(fight, caster, cell, amount)
    }

    @Synchronized
    fun addComboToBombOncePerTurn(fight: Fight?, caster: Fighter?, bomb: Fighter?, amount: Int, sourceKey: String) {
        if (fight == null || caster == null || bomb == null || amount <= 0) return
        val state = getState(fight, false) ?: return
        val data = state.bombs[bomb.getId()]
        if (data == null || data.ownerId != resolveLogicalOwnerId(fight, caster) || bomb.isDead()) return
        updateTurnTriggerState(fight, state)
        if (state.comboTriggers.add(sourceKey + ":" + data.fighterId)) {
            data.combo = Math.min(MAX_COMBO, data.combo + amount)
            refreshBombComboDisplay(fight, state, data)
        }
    }

    @Synchronized
    fun swapFighters(fight: Fight?, first: Fighter?, second: Fighter?) {
        if (fight == null || first == null || second == null || first.isDead() || second.isDead()) return
        val firstCell = first.getCell()
        val secondCell = second.getCell()
        if (firstCell == null || secondCell == null || !canSwap(first, second)) return
        firstCell.getFighters().remove(first)
        secondCell.getFighters().remove(second)
        first.setCell(secondCell)
        second.setCell(firstCell)
        first.getCell()!!.addFighter(first)
        second.getCell()!!.addFighter(second)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, first.getId().toString() + "", second.getId().toString() + "," + firstCell.getId())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, first.getId().toString() + "", first.getId().toString() + "," + secondCell.getId())
        refreshWallVisuals(fight, getState(fight, false))
    }

    @Synchronized
    fun summonRoublabot(fight: Fight?, caster: Fighter?, cell: GameCase?, gradeLevel: Int) {
        if (fight == null || caster == null || caster.getPlayer() == null || cell == null
                || !cell.getFighters().isEmpty() || !cell.isWalkable(false, true, -1)) return
        val template = World.world.getMonstre(440)
        if (template == null) {
            notifyCaster(caster, "El modelo visual de repliegue del Roublabot no está disponible.")
            return
        }
        val baseHP = Math.max(0, caster.getDemonisBasePdvMax() - caster.getPlayer()!!.getTotalStatsWithoutFightBuffs().getEffect(125))
        val hp = Math.max(1, (15 * (1 + caster.getLvl() / 100.0)).toInt() + baseHP / 2)
        val mobGrade = Monster.MobGrade(template, 1, caster.getLvl(), 4, 3 + 2 * gradeLevel, "0;0;0;0;0;0;0", "0,0,0,0,0", "0;0;0;1", "", hp, 0, 0, 0)
        mobGrade.stats.clear()
        mobGrade.stats[111] = 4
        mobGrade.stats[128] = 3 + 2 * gradeLevel
        for (id in intArrayOf(210, 211, 212, 213, 214)) mobGrade.stats[id] = 10
        mobGrade.setInFightID(fight.getNextLowerFighterGuid())
        mobGrade.spells.clear()
        RoublabotSpellGrade.prepare(mobGrade, gradeLevel)

        val robot = ModernInvocationControl.createSourceDefined(fight, caster, mobGrade, "Roublabot",
                ModernClassVisualRegistry.ROUBLARD_ROUBL4BOT, ModernInvocationControl.ROUBLABOT)
        // Dofus 2.68 Monsters.d2o, monster 3120, ranks 1/2/3: 4 AP, 5/7/9 MP.
        // The visual fallback Árbol has 0/0 and must not supply the robot's acción presupuesto.
        robot.getPlayer()!!.getStats().getEffects()[EffectConstant.STATS_ADD_PA] = 4
        robot.getPlayer()!!.getStats().getEffects()[EffectConstant.STATS_ADD_PM] = 3 + 2 * Math.max(1, Math.min(3, gradeLevel))
        val state = getState(fight, true)!!
        robot.setCell(cell)
        cell.addFighter(robot)
        robot.fullPdv()
        fight.getOrderPlaying().add(fight.getOrderPlaying().indexOf(caster) + 1, robot)
        fight.addFighterInTeam(robot, caster.getTeam())
        caster.nbrInvoc++
        state.robots[robot.getId()] = caster.getId()
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, caster.getId().toString() + "", robot.getGmPacket('+', true).substring(3))
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.getId().toString() + "", fight.getGTL())
    }

    @Synchronized
    fun applyRoublardise(fight: Fight?, caster: Fighter?, requestedDestination: GameCase?, spellId: Int) {
        if (fight == null || caster == null || caster.getPlayer() == null || requestedDestination == null
                || !requestedDestination.isWalkable(false)) return

        val destination = resolveRoublardiseDestination(fight, caster, requestedDestination)
        if (destination == null) {
            notifyCaster(caster, "Roublardise : ninguna celda libre disponible alrededor del objetivo.")
            return
        }

        val state = getState(fight, true)!!
        removeIllusions(fight, caster.getId(), caster)
        shieldOwnedBombs(fight, caster, ROUBLARDISE_SHIELD_PERCENT, 1, spellId)

        val oldCell = caster.getCell()
        val selfCast = oldCell != null && oldCell.getId() == destination.getId()
        if (!selfCast) {
            oldCell!!.getFighters().remove(caster)
            caster.setCell(destination)
            destination.addFighter(caster)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, caster.getId().toString() + "",
                    caster.getId().toString() + "," + destination.getId())
        }

        val cloneCells = ArrayList<GameCase>()
        if (!selfCast && oldCell != null && oldCell.getFighters().isEmpty()) cloneCells.add(oldCell)
        for (direction in charArrayOf('b', 'd', 'f', 'h')) {
            if (cloneCells.size >= 3) break
            val id = PathFinding.GetCaseIDFromDirrection(destination.getId(), direction, fight.getMap(), true)
            val candidate = if (id <= 0) null else fight.getMap().getCase(id)
            if (candidate != null && candidate.getFighters().isEmpty() && candidate.isWalkable(false, true, -1)) {
                cloneCells.add(candidate)
            }
        }
        for (cloneCell in cloneCells) createRoublardiseIllusion(fight, caster, cloneCell, state)
        fight.endTurn(false, caster)
    }

    private fun resolveRoublardiseDestination(fight: Fight?, caster: Fighter?, requested: GameCase?): GameCase? {
        if (fight == null || caster == null || requested == null) return null
        val occupant = requested.getFirstFighter()
        if ((occupant == null || occupant.getId() == caster.getId()) && requested.isWalkable(false, true, -1)) {
            return requested
        }

        // El orden b/d/f/h es fijo a fin que dos lancements idénticos produisent siempre
        // la mismo destino cuando la celda pointée es ocupada.
        for (direction in charArrayOf('b', 'd', 'f', 'h')) {
            val id = PathFinding.GetCaseIDFromDirrection(requested.getId(), direction, fight.getMap(), true)
            val candidate = if (id <= 0) null else fight.getMap().getCase(id)
            if (candidate != null && candidate.getFighters().isEmpty() && candidate.isWalkable(false, true, -1)) {
                return candidate
            }
        }
        return null
    }

    @Synchronized
    fun registerRemission(fight: Fight?, caster: Fighter?, target: Fighter?,
                          pushDistance: Int, rangedReduction: Int, durationRounds: Int, spellId: Int) {
        if (fight == null || caster == null || target == null) return
        val state = getState(fight, true)!!
        val duration = Math.max(1, durationRounds)
        // Store the actual live buff: ronda counters do not model target-turno expiration/debuff.
        removeDisplayBuff(target, ROUBLARD_REMISSION_DISPLAY_EFFECT)
        target.addBuff(ROUBLARD_REMISSION_DISPLAY_EFFECT, 1, duration + (if (isOwnedBomb(caster, target) && caster.canPlay()) 1 else 0), pushDistance,
                rangedReduction, -1, true, spellId, caster, true)
        state.remissions[target.getId()] = RemissionData(caster.getId(), pushDistance, rangedReduction, lastBuff(target, spellId, ROUBLARD_REMISSION_DISPLAY_EFFECT))
    }

    @Synchronized
    fun applyLastBreath(fight: Fight?, caster: Fighter?, comboBonus: Int, durationRounds: Int) {
        if (fight == null || caster == null || comboBonus <= 0) return
        val state = getState(fight, true)!!
        val previous = state.lastBreaths.remove(caster.getId())
        if (previous != null) restoreBreath(caster, previous)
        val originalBase = caster.getDemonisBasePdvMax()
        val reduction = Math.max(1, caster.getPdvMax() / 2)
        val loss = Math.max(0, caster.getPdv() / 2)
        caster.setPdvMax(Math.max(1, originalBase - reduction))
        caster.setPdv(Math.max(1, caster.getPdv() - loss - caster.getBuffValue(125)))

        removeDisplayBuff(caster, ROUBLARD_LAST_BREATH_DISPLAY_EFFECT)
        caster.addBuff(ROUBLARD_LAST_BREATH_DISPLAY_EFFECT, comboBonus,
                Math.max(1, durationRounds), 50, comboBonus, -1, false,
                ROUBLARD_DERNIER_SOUFFLE_ALIAS, caster, true)
        state.lastBreaths[caster.getId()] = LastBreathData(reduction, loss, lastBuff(caster, ROUBLARD_DERNIER_SOUFFLE_ALIAS, ROUBLARD_LAST_BREATH_DISPLAY_EFFECT))
        for (data in state.bombs.values) if (data.ownerId == caster.getId()) {
            val bomb = findFighterById(fight, data.fighterId)
            data.breath = RoublardPortalRuntime.marker(bomb!!, caster, 21041, 1027, comboBonus, durationRounds + (if (caster.canPlay()) 1 else 0), false)
        }
        refreshOwnerBombComboDisplays(fight, state, caster.getId())
    }

    @Synchronized
    fun applyKaboom(fight: Fight?, caster: Fighter?, center: GameCase?, spellId: Int, grade: Int) {
        if (fight == null || caster == null || center == null || caster.getCell() == null) return
        val cells = RoublardRuntimeCatalog.resolveAreaCellIds(fight.getMap(), caster.getCell()!!.getId(), center.getId(), "Xc")
        cells.removeIf { id -> !ModernZones.contains(caster.getCell()!!, center, fight.getMap().getCase(id)!!, 'X', 2, 0, false) }
        for (target in getFightersOnCells(fight, cells)) {
            if (target == null || target.isDead()) continue
            if (isOwnedBomb(caster, target)) {
                val state = getState(fight, false)
                val data = state?.bombs?.get(target.getId())
                if (data != null) {
                    data.combo = Math.min(MAX_COMBO, data.combo + 1)
                    refreshBombComboDisplay(fight, state, data)
                }
            } else if (target.getTeam() == caster.getTeam()) {
                Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), spellId, grade,
                        950, 0, 0, 92, 2, false)
            }
        }
    }

    @Synchronized
    fun teleportOwnedBombsSymmetric(fight: Fight?, caster: Fighter?, center: GameCase?, radius: Int) {
        if (fight == null || caster == null || center == null || radius <= 0) return
        val state = getState(fight, false) ?: return
        val ownerId = resolveLogicalOwnerId(fight, caster)
        val snapshot = ArrayList(state.bombs.values)
        for (data in snapshot) {
            if (data.ownerId != ownerId) continue
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb == null || bomb.isDead() || bomb.getCell() == null) continue
            if (ModernZones.distance(center, bomb.getCell()!!) != radius || ModernMovementPolicy.immovable(bomb)) continue
            val destination = ModernZones.at(fight, 2 * center.getModernCoordX() - bomb.getCell()!!.getModernCoordX(), 2 * center.getModernCoordY() - bomb.getCell()!!.getModernCoordY())
            if (destination == null || !destination.getFighters().isEmpty() || !destination.isWalkable(false, true, -1)) continue
            val old = bomb.getCell()
            old!!.getFighters().remove(bomb)
            bomb.setCell(destination)
            destination.addFighter(bomb)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, caster.getId().toString() + "", bomb.getId().toString() + "," + destination.getId())
            Trap.doTraps(fight, bomb)
        }
        refreshWallVisuals(fight, state)
    }

    @Synchronized
    fun adjustIncomingDamage(target: Fighter?, attacker: Fighter?, incomingDamage: Int): Int {
        if (target == null || incomingDamage <= 0 || target.getFight() == null) return incomingDamage
        val state = getState(target.getFight(), false) ?: return incomingDamage
        val remission = state.remissions[target.getId()]
        if (remission == null || !live(target, remission.marker)) return incomingDamage
        val bomb = state.bombs[target.getId()]
        if (bomb == null || attacker == null || attacker.getCell() == null || target.getCell() == null) return incomingDamage
        val distance = PathFinding.getDistanceBetween(target.getFight()!!.getMap(), attacker.getCell()!!.getId(), target.getCell()!!.getId())
        return if (distance > 1) Math.max(0, incomingDamage - remission.rangedReduction) else incomingDamage
    }

    @Synchronized
    fun onFighterDamaged(target: Fighter?, attacker: Fighter?, appliedDamage: Int) {
        if (target == null || appliedDamage <= 0 || target.getFight() == null) return
        val fight = target.getFight()
        val state = getState(fight, false) ?: return

        val illusionOwner = state.illusionOwnerById[target.getId()]
        if (illusionOwner != null) {
            val owner = findFighterById(fight, illusionOwner)
            removeIllusions(fight, illusionOwner, owner ?: attacker)
        } else if (state.illusionsByOwner.containsKey(target.getId())) {
            removeIllusions(fight, target.getId(), target)
        }

        val remission = state.remissions[target.getId()]
        if (remission == null || !live(target, remission.marker) || isBomb(fight!!, target.getId()) || attacker == null
                || attacker.isDead() || attacker.getCell() == null || target.getCell() == null) return
        val distance = PathFinding.getDistanceBetween(fight.getMap(), attacker.getCell()!!.getId(), target.getCell()!!.getId())
        if (distance <= 1 && attacker.getId() != target.getId()) {
            Effect.applyDemonisDirectEffect(fight, target, attacker, attacker.getCell(), ROUBLARD_REMISSION_ALIAS, 1,
                    5, remission.pushDistance, remission.pushDistance, -1, 0, false)
        }
    }

    @Synchronized
    fun syncWallVisualsToPlayer(fight: Fight?, player: Player?) {
        if (fight == null || player == null) {
            return
        }
        val state = getState(fight, false) ?: return
        refreshWallVisuals(fight, state)
        sendWallCellsToPlayer(player, state.visibleWallCells, true)
    }

    private fun refreshWallVisuals(fight: Fight?, state: BombFightState?) {
        if (fight == null || state == null) {
            return
        }
        val active = resolveActiveWallCellIds(fight, state)
        val added = HashSet(active)
        added.removeAll(state.visibleWallCells)
        val removed = HashSet(state.visibleWallCells)
        removed.removeAll(active)

        sendWallCellsToFight(fight, removed, false)
        sendWallCellsToFight(fight, added, true)
        state.visibleWallCells.clear()
        state.visibleWallCells.addAll(active)
    }

    private fun clearWallVisuals(fight: Fight?, state: BombFightState?) {
        if (fight == null || state == null || state.visibleWallCells.isEmpty()) {
            return
        }
        sendWallCellsToFight(fight, HashSet(state.visibleWallCells), false)
        state.visibleWallCells.clear()
    }

    private fun resolveActiveWallCellIds(fight: Fight?, state: BombFightState?): MutableSet<Int> {
        val cells = HashSet<Int>()
        if (fight == null || state == null || state.bombs.size < 2) {
            return cells
        }
        val bombs = ArrayList(state.bombs.values)
        for (i in bombs.indices) {
            for (j in i + 1 until bombs.size) {
                val firstData = bombs[i]
                val secondData = bombs[j]
                if (firstData.ownerId != secondData.ownerId || firstData.damageEffectId != secondData.damageEffectId) {
                    continue
                }
                val first = findFighterById(fight, firstData.fighterId)
                val second = findFighterById(fight, secondData.fighterId)
                if (!formsWall(fight, first, second)) {
                    continue
                }
                cells.addAll(getWallCells(fight, first, second))
            }
        }
        return cells
    }

    private fun sendWallCellsToFight(fight: Fight?, cellIds: Set<Int>?, visible: Boolean) {
        if (fight == null || cellIds == null || cellIds.isEmpty()) {
            return
        }
        val zonePacket = buildWallZonePacket(cellIds, visible)
        val cellPacket = buildWallCellPacket(cellIds, visible)
        SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT_DONE(fight, 7, zonePacket)
        SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT_DONE(fight, 7, cellPacket)
    }

    private fun sendWallCellsToPlayer(player: Player?, cellIds: Set<Int>?, visible: Boolean) {
        if (player == null || cellIds == null || cellIds.isEmpty()) {
            return
        }
        SocketManager.send(player, buildWallZonePacket(cellIds, visible))
        SocketManager.send(player, buildWallCellPacket(cellIds, visible))
    }

    private fun triggerWallIfNeeded(fight: Fight?, fighter: Fighter?, trigger: String) {
        if (fight == null || fighter == null || fighter.getCell() == null || fighter.isDead()) {
            return
        }
        val state = getState(fight, false)
        if (state == null || state.bombs.size < 2) {
            return
        }
        updateTurnTriggerState(fight, state)
        val key = fighter.getId().toString() + ":" + trigger
        if (!state.wallTriggers.add(key)) {
            return
        }

        val wallHit = findStrongestWallAt(fight, fighter.getCell()!!.getId())
        if (wallHit == null) {
            state.wallTriggers.remove(key)
            return
        }
        val owner = findFighterById(fight, wallHit.ownerId)
        if (owner == null || owner.isDead()) {
            return
        }

        applyWallHit(fight, owner, fighter, wallHit, trigger)
    }

    private fun applyWallHit(fight: Fight, owner: Fighter, fighter: Fighter, wallHit: WallHit, trigger: String) {
        if (kaboomImmune(owner, fighter, wallHit.sourceSpellId, "explode" == trigger)) return
        val spec = RoublardBombData.rank(wallHit.sourceSpellId, wallHit.rank)
        var index = if ("explode" == trigger) 11 else 9
        if (fighter.getTeam() == owner.getTeam()) index += 4
        val source = wallHit.bomb ?: owner
        val alias = bombAliasForSource(wallHit.sourceSpellId)
        ModernAreaDamage.percent(source, fighter, alias, 100 + wallHit.comboSum).use {
            Effect.applyDemonisDirectElementalDamage(fight, source, fighter, alias, wallHit.damageEffectId, spec[index], spec[index + 1])
        }
        applyBombSecondary(fight, owner, fighter, wallHit.sourceSpellId, wallHit.comboSum, true, trigger)
    }

    private fun findStrongestWallAt(fight: Fight, cellId: Int): WallHit? {
        val state = getState(fight, false) ?: return null
        val bombs = ArrayList(state.bombs.values)
        var best: WallHit? = null
        for (i in bombs.indices) {
            for (j in i + 1 until bombs.size) {
                val a = bombs[i]
                val b = bombs[j]
                if (a.ownerId != b.ownerId || a.damageEffectId != b.damageEffectId) {
                    continue
                }
                val fighterA = findFighterById(fight, a.fighterId)
                val fighterB = findFighterById(fight, b.fighterId)
                if (!formsWall(fight, fighterA, fighterB)) {
                    continue
                }
                val wallCells = getWallCells(fight, fighterA, fighterB)
                if (!wallCells.contains(cellId)) {
                    continue
                }
                val comboSum = RoublardBombData.comboPercent(effectiveCombo(fight, state, a)) + RoublardBombData.comboPercent(effectiveCombo(fight, state, b))
                if (best == null || comboSum > best.comboSum) {
                    best = WallHit(a.ownerId, comboSum, a.damageEffectId, a.sourceSpellId, a.rank, fighterA)
                }
            }
        }
        return best
    }

    private fun linkedBombs(fight: Fight, state: BombFightState?, data: BombData): MutableList<BombData> {
        val linked = ArrayList<BombData>()
        val bomb = findFighterById(fight, data.fighterId)
        if (state == null || bomb == null || bomb.getCell() == null) return linked
        for (candidate in state.bombs.values) {
            if (candidate.fighterId == data.fighterId || candidate.ownerId != data.ownerId
                    || candidate.damageEffectId != data.damageEffectId) continue
            val other = findFighterById(fight, candidate.fighterId)
            if (other == null || (other.isDead() && !powderActive(fight, candidate)) || other.getCell() == null) continue
            if (formsWall(fight, bomb, other)
                    || PathFinding.getDistanceBetween(fight.getMap(), bomb.getCell()!!.getId(), other.getCell()!!.getId()) <= 1) {
                linked.add(candidate)
            }
        }
        linked.sortWith { a, b -> a.fighterId.compareTo(b.fighterId) }
        return linked
    }

    private fun collectLinkedBombIds(fight: Fight, state: BombFightState, first: BombData): MutableSet<Int> {
        val ids = HashSet<Int>()
        val pending = ArrayList<BombData>()
        pending.add(first)
        var i = 0
        while (i < pending.size) {
            val data = pending[i]
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb == null || (bomb.isDead() && data !== first) || bomb.getCell() == null || !ids.add(data.fighterId)) {
                i++
                continue
            }
            pending.addAll(linkedBombs(fight, state, data))
            i++
        }
        return ids
    }

    private fun resolveExplodingWallHits(fight: Fight, state: BombFightState?, exploding: Set<Int>): MutableMap<Int, WallHit> {
        val hits = HashMap<Int, WallHit>()
        if (state == null || exploding.isEmpty()) return hits
        val bombs = ArrayList(state.bombs.values)
        bombs.sortWith { a, b -> a.fighterId.compareTo(b.fighterId) }
        for (i in bombs.indices) {
            val a = bombs[i]
            val first = findFighterById(fight, a.fighterId)
            // Pelea marks a powdered bomb muerto before invoking this gestor's muerte hook.
            if (first == null || (first.isDead() && !exploding.contains(a.fighterId))) continue
            for (j in i + 1 until bombs.size) {
                val b = bombs[j]
                if (a.ownerId != b.ownerId || a.damageEffectId != b.damageEffectId
                        || (!exploding.contains(a.fighterId) && !exploding.contains(b.fighterId))) continue
                val second = findFighterById(fight, b.fighterId)
                if (second == null || (second.isDead() && !exploding.contains(b.fighterId))) continue
                val combo = RoublardBombData.comboPercent(effectiveCombo(fight, state, a)) + RoublardBombData.comboPercent(effectiveCombo(fight, state, b))
                for (cell in getWallCells(fight, first, second)) {
                    val previous = hits[cell]
                    // Overlapping segments are ONE wall golpe, using the existing strongest-wall rule.
                    if (previous == null || combo > previous.comboSum) {
                        hits[cell] = WallHit(a.ownerId, combo, a.damageEffectId, a.sourceSpellId, a.rank, first)
                    }
                }
            }
        }
        return hits
    }

    private fun applyExplodingWallHits(fight: Fight, caster: Fighter?, hits: MutableMap<Int, WallHit>) {
        if (caster == null || caster.isDead()) return
        for (target in getFightersOnCells(fight, hits.keys)) {
            if (target.isDead() || target.getCell() == null
                    || isBomb(fight, target.getId())) continue
            val hit = hits[target.getCell()!!.getId()]
            if (hit != null) applyWallHit(fight, caster, target, hit, "explode")
        }
    }

    private fun explodeChain(fight: Fight, owner: Fighter, state: BombFightState, ids: Set<Int>) {
        val snapshot = ArrayList<BombData>()
        val bonuses = HashMap<Int, Int>()
        val combos = HashMap<Int, Int>()
        for (id in ids) {
            val data = state.bombs[id] ?: continue
            snapshot.add(data)
            val combo = effectiveCombo(fight, state, data)
            var percent = RoublardBombData.comboPercent(combo)
            for (other in linkedBombs(fight, state, data)) percent += RoublardBombData.comboPercent(effectiveCombo(fight, state, other))
            combos[id] = combo
            bonuses[id] = percent
        }
        snapshot.sortWith { a, b -> b.fighterId.compareTo(a.fighterId) }
        for (data in snapshot) {
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb == null || bomb.getCell() == null) continue
            stripPowder(fight, data)
            explodeAreaPercent(fight, bomb, bomb.getCell(), combos[data.fighterId]!!, bonuses[data.fighterId]!!, data.damageEffectId, data.sourceSpellId, data.rank, false)
            state.bombs.remove(data.fighterId)
            refreshWallVisuals(fight, state)
            if (!bomb.isDead()) {
                bomb.setPdv(0)
                fight.onFighterDie(bomb, owner)
            }
        }
    }

    private fun explodeArea(fight: Fight, caster: Fighter, center: GameCase, combo: Int, damageEffectId: Int, sourceSpellId: Int, rank: Int, instant: Boolean) {
        explodeAreaPercent(fight, caster, center, combo, RoublardBombData.comboPercent(combo), damageEffectId, sourceSpellId, rank, instant)
    }

    private fun explodeAreaPercent(fight: Fight?, caster: Fighter?, center: GameCase?, combo: Int, comboPercent: Int, damageEffectId: Int, sourceSpellId: Int, rank: Int, instant: Boolean) {
        if (fight == null || center == null || caster == null) {
            return
        }
        val spec = RoublardBombData.rank(sourceSpellId, rank)
        val alias = bombAliasForSource(sourceSpellId)
        val owner = if (caster.isInvocation()) caster.getInvocator() else caster
        val affectedCells = resolveBombExplosionCellIds(fight.getMap(), center.getId())
        for (target in getFightersOnCells(fight, affectedCells)) {
            if (target == null || target.isDead() || (instant && target === caster) || (!instant && target.getCell() === center)
                    || isOwnedBomb(owner, target) || kaboomImmune(owner, target, sourceSpellId, true)) {
                continue
            }
            val percent = (100 + comboPercent) * (100 - Math.min(4, ModernZones.distance(center, target.getCell()!!)) * 10) / 100
            ModernAreaDamage.percent(caster, target, alias, percent).use {
                Effect.applyDemonisDirectElementalDamage(fight, caster, target, alias, damageEffectId, spec[7], spec[8])
            }
            applyBombSecondary(fight, caster, target, sourceSpellId, combo, false, "explode")
        }
    }

    private fun applyBombSecondary(fight: Fight?, caster: Fighter?, target: Fighter?, sourceSpellId: Int,
                                   combo: Int, wall: Boolean, trigger: String) {
        if (fight == null || caster == null || target == null) return
        if (sourceSpellId == 13435) {
            val pm = if (wall) 2 else if (combo >= 10) 3 else if (combo >= 5) 2 else 1
            RoublardPortalRuntime.marker(target, caster, bombAliasForSource(sourceSpellId), 127, pm, 1, false)
            if (target.canPlay()) target.setCurPm(fight, -pm)
        } else if (sourceSpellId == 13436) {
            val pa = if (wall) (if ("explode" == trigger) 0 else 2) else if (combo >= 10) 2 else if (combo >= 5) 1 else 0
            if (pa > 0) {
                RoublardPortalRuntime.marker(target, caster, bombAliasForSource(sourceSpellId), 101, pa, 1, false)
                if (target.canPlay()) target.setCurPa(fight, -pa)
            }
        }
    }

    private fun effectiveCombo(fight: Fight?, state: BombFightState?, data: BombData?): Int {
        val combo = data?.combo ?: 1
        if (fight == null || state == null || data == null) return combo
        val bomb = findFighterById(fight, data.fighterId)
        var adjusted = combo
        if (live(bomb, data.breath)) adjusted = combo + data.breath!!.fixvalue
        return Math.min(MAX_COMBO, adjusted)
    }

    private fun expireTemporaryStates(fight: Fight?, state: BombFightState?) {
        if (fight == null || state == null) return
        val expiredBreaths = ArrayList<Int>()
        for (entry in state.lastBreaths.entries) {
            val owner = findFighterById(fight, entry.key)
            if (!live(owner, entry.value.marker)) {
                if (owner != null && !owner.isDead()) {
                    restoreBreath(owner, entry.value)
                    removeDisplayBuff(owner, ROUBLARD_LAST_BREATH_DISPLAY_EFFECT)
                }
                expiredBreaths.add(entry.key)
            }
        }
        for (id in expiredBreaths) {
            state.lastBreaths.remove(id)
            refreshOwnerBombComboDisplays(fight, state, id)
        }
        val expiredRemissions = ArrayList<Int>()
        for (entry in state.remissions.entries) {
            if (!live(findFighterById(fight, entry.key), entry.value.marker)) expiredRemissions.add(entry.key)
        }
        for (id in expiredRemissions) state.remissions.remove(id)
    }

    private fun refreshBombComboDisplay(fight: Fight?, state: BombFightState?, data: BombData?) {
        if (fight == null || state == null || data == null) return
        val bomb = findFighterById(fight, data.fighterId)
        if (bomb == null || bomb.isDead()) return
        val combo = effectiveCombo(fight, state, data)
        val spellAlias = bombAliasForSource(data.sourceSpellId)
        var display: Effect? = null
        for (buff in bomb.getFightBuff()) {
            if (buff.effectID == ModernClassEffectRegistry.ROUBLARD_BOMB_COMBO_DISPLAY
                    && buff.getSpell() == spellAlias) {
                display = buff
                break
            }
        }
        val owner = findFighterById(fight, data.ownerId)
        val displayCaster = owner ?: bomb
        if (display == null) {
            // Fighter.addBuff ignore volontairement les invocations statiques. Les bombes en font partie :
            // el efecto purement informatif Combo es así que añadido explícitamente a su lista de buffs.
            bomb.getFightBuff().add(Effect(ModernClassEffectRegistry.ROUBLARD_BOMB_COMBO_DISPLAY, combo, -1,
                    combo, -1, -1, displayCaster, spellAlias, true))
        } else {
            display.fixvalue = combo
        }
        // El GIE es enviado en los dos caso a fin que el récapitulatif de buffs del cliente reçoive la valor inicial y cada posta a día.
        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(fight, 7,
                ModernClassEffectRegistry.ROUBLARD_BOMB_COMBO_DISPLAY, bomb.getId(), combo.toString(),
                "", "", "", -1, spellAlias, data.ownerId)
    }

    private fun refreshOwnerBombComboDisplays(fight: Fight?, state: BombFightState?, ownerId: Int) {
        if (fight == null || state == null) return
        for (data in state.bombs.values) {
            if (data.ownerId == ownerId) refreshBombComboDisplay(fight, state, data)
        }
    }

    private fun bombAliasForSource(sourceSpellId: Int): Int {
        return when (sourceSpellId) {
            13444 -> 21001
            13435 -> 21003
            13436 -> 21005
            13491 -> 21007
            else -> 21001
        }
    }

    private fun bombVisualForSpell(sourceSpellId: Int): Int {
        return when (sourceSpellId) {
            13435 -> ModernClassVisualRegistry.ROUBLARD_BOMB_AIR
            13436 -> ModernClassVisualRegistry.ROUBLARD_BOMB_WATER
            13491 -> ModernClassVisualRegistry.ROUBLARD_BOMB_EARTH
            13444 -> ModernClassVisualRegistry.ROUBLARD_BOMB_FIRE
            else -> ModernClassVisualRegistry.ROUBLARD_BOMB_FIRE
        }
    }

    private fun removeDisplayBuff(fighter: Fighter?, effectId: Int) {
        if (fighter == null) return
        fighter.getFightBuff().removeIf { buff -> buff.effectID == effectId }
    }

    private fun releaseRoublabotControl(fight: Fight?, state: BombFightState?, robot: Fighter) {
        if (fight == null || state == null) return
        val ownerId = state.robots.remove(robot.getId()) ?: return
        fight.resetRoublabotControl(robot)
    }

    private fun resolveLogicalOwnerId(fight: Fight?, actor: Fighter?): Int {
        if (actor == null) return 0
        val state = getState(fight, false)
        val ownerId = state?.robots?.get(actor.getId())
        return ownerId ?: actor.getId()
    }

    private fun resolveLogicalOwner(fight: Fight?, actor: Fighter): Fighter? {
        val ownerId = resolveLogicalOwnerId(fight, actor)
        val owner = findFighterById(fight, ownerId)
        return owner ?: actor
    }

    private fun addRobotSpell(grade: Monster.MobGrade?, spellId: Int, requestedGrade: Int) {
        val spell = World.world.getSort(spellId)
        if (grade == null || spell == null) return
        var stats = spell.getStatsByLevel(Math.max(1, Math.min(3, requestedGrade)))
        if (stats == null) stats = spell.getStatsByLevel(1)
        if (stats != null) (grade.spells as MutableMap<Int, SpellGrade>)[spellId] = stats
    }

    private fun shieldOwnedBombs(fight: Fight, caster: Fighter, percent: Int, duration: Int, spellId: Int) {
        val state = getState(fight, false) ?: return
        val ownerId = resolveLogicalOwnerId(fight, caster)
        for (data in state.bombs.values) {
            if (data.ownerId != ownerId) continue
            val bomb = findFighterById(fight, data.fighterId)
            if (bomb != null && !bomb.isDead()) bomb.addDemonisShieldLevelPercent(percent, duration + (if (caster.canPlay()) 1 else 0), caster, spellId)
        }
    }

    private fun createRoublardiseIllusion(fight: Fight?, caster: Fighter?, cell: GameCase?, state: BombFightState) {
        if (fight == null || caster == null || caster.getPlayer() == null || cell == null || !cell.getFighters().isEmpty()) return
        val id = fight.getNextLowerFighterGuid()
        val clone = Player.ClonePerso(caster.getPlayer()!!, -id - 10000,
                caster.getPlayer()!!.getMaxPdv() - ((caster.getLvl() - 1) * 5 + 50))
        clone.setFight(fight)
        val illusion = Fighter(fight, clone)
        illusion.fullPdv()
        illusion.setTeam(caster.getTeam())
        illusion.setInvocator(caster)
        illusion.setCell(cell)
        cell.addFighter(illusion)
        fight.addFighterInTeam(illusion, caster.getTeam())
        state.illusionsByOwner.getOrPut(caster.getId()) { HashSet() }.add(illusion.getId())
        state.illusionOwnerById[illusion.getId()] = caster.getId()
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 180, caster.getId().toString() + "", illusion.getGmPacket('+', true).substring(3))
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.getId().toString() + "", fight.getGTL())
    }

    private fun removeIllusions(fight: Fight?, ownerId: Int, killer: Fighter?) {
        val state = getState(fight, false)
        if (state == null || !state.removingIllusionOwners.add(ownerId)) return
        try {
            val ids = state.illusionsByOwner.remove(ownerId) ?: return
            for (id in HashSet(ids)) {
                state.illusionOwnerById.remove(id)
                val illusion = findFighterById(fight, id)
                if (illusion != null && !illusion.isDead()) {
                    illusion.setPdv(0)
                    fight!!.onFighterDie(illusion, killer ?: illusion)
                }
            }
        } finally {
            state.removingIllusionOwners.remove(ownerId)
        }
    }

    private fun getFightersOnCells(fight: Fight?, cellIds: Set<Int>?): MutableList<Fighter> {
        val fighters = ArrayList<Fighter>()
        if (fight == null || cellIds == null || cellIds.isEmpty()) {
            return fighters
        }
        val seen = HashSet<Int>()
        for (cellId in cellIds) {
            val cell = fight.getMap().getCase(cellId) ?: continue
            for (fighter in cell.getFighters()) {
                if (fighter != null && seen.add(fighter.getId())) {
                    fighters.add(fighter)
                }
            }
        }
        return fighters
    }

    private fun formsWall(fight: Fight?, a: Fighter?, b: Fighter?): Boolean {
        if (fight == null || a == null || b == null || a.getCell() == null || b.getCell() == null) {
            return false
        }
        return !getWallCells(fight, a, b).isEmpty()
    }

    private fun getWallCells(fight: Fight?, a: Fighter?, b: Fighter?): MutableSet<Int> {
        if (a != null && a.haveState(8) || b != null && b.haveState(8)) return HashSet()
        if (fight == null || a == null || b == null || a.getCell() == null || b.getCell() == null) {
            return HashSet()
        }
        return resolveWallCellIds(fight.getMap(), a.getCell()!!.getId(), b.getCell()!!.getId())
    }

    private fun getOwnedBombData(fight: Fight?, caster: Fighter?, cell: GameCase?): BombData? {
        if (fight == null || caster == null || cell == null) {
            return null
        }
        val target = cell.getFirstFighter() ?: return null
        val state = getState(fight, false) ?: return null
        val data = state.bombs[target.getId()]
        return if (data != null && data.ownerId == resolveLogicalOwnerId(fight, caster)) data else null
    }

    private fun isBomb(fight: Fight, fighterId: Int): Boolean {
        val state = getState(fight, false)
        return state != null && state.bombs.containsKey(fighterId)
    }

    private fun findFighterById(fight: Fight?, fighterId: Int): Fighter? {
        if (fight == null) {
            return null
        }
        for (fighter in fight.getFighters(3)) {
            if (fighter != null && fighter.getId() == fighterId) {
                return fighter
            }
        }
        return null
    }

    private fun updateTurnTriggerState(fight: Fight, state: BombFightState) {
        if (state.turnNumber != fight.getTurnTotal()) {
            state.turnNumber = fight.getTurnTotal()
            state.wallTriggers.clear()
            state.comboTriggers.clear()
        }
    }

    private fun getState(fight: Fight?, create: Boolean): BombFightState? {
        if (fight == null) {
            return null
        }
        var state = statesByFight[fight]
        if (state == null && create) {
            state = BombFightState()
            statesByFight[fight] = state
        }
        return state
    }

    private fun notifyCaster(caster: Fighter?, message: String) {
        if (caster != null && caster.getPlayer() != null) {
            caster.getPlayer()!!.sendMessage("<b>Roublard :</b> " + message)
        }
    }

    private fun powderActive(fight: Fight, data: BombData): Boolean = live(findFighterById(fight, data.fighterId), data.powder)

    private fun stripPowder(fight: Fight, data: BombData) {
        val bomb = findFighterById(fight, data.fighterId)
        if (bomb != null && data.powder != null) bomb.removeModernBuff(data.powder)
        data.powder = null
    }

    private class BombFightState {
        val bombs = HashMap<Int, BombData>()
        val wallTriggers = HashSet<String>()
        val visibleWallCells = HashSet<Int>()
        val comboTriggers = HashSet<String>()
        val robots = HashMap<Int, Int>()
        val remissions = HashMap<Int, RemissionData>()
        val lastBreaths = HashMap<Int, LastBreathData>()
        val illusionsByOwner = HashMap<Int, MutableSet<Int>>()
        val illusionOwnerById = HashMap<Int, Int>()
        val removingIllusionOwners = HashSet<Int>()
        var turnNumber = -1
    }

    private class BombData(val fighterId: Int, val ownerId: Int, val bornTurn: Int,
                           val damageEffectId: Int, val sourceSpellId: Int) {
        var combo = 1
        var rank = 1
        var powder: Effect? = null
        var breath: Effect? = null
    }

    private class RemissionData(val casterId: Int, val pushDistance: Int, val rangedReduction: Int, val marker: Effect?)

    private class LastBreathData(val maxReduction: Int, val hpLoss: Int, val marker: Effect?)

    private class WallHit(val ownerId: Int, val comboSum: Int, val damageEffectId: Int,
                          val sourceSpellId: Int, val rank: Int, val bomb: Fighter?)
}
