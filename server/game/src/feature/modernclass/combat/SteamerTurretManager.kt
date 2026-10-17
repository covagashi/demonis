/*
Versión: 1.0.121-r150
Author: Demonis contributor
Script/File: SteamerTurretManager.kt
Descripción: Gestiona los tourelles Steamer, su évolution y sus activaciones según los mecánicas Dofus Portal adaptées al motor Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import client.other.Stats
import common.Formulas
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import game.world.World
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.HashSet
import java.util.WeakHashMap
import client.getTotalStats
import fight.resetRoublabotControl
import fight.onFighterDie
import fight.getGTL

class SteamerTurretManager private constructor() {
    companion object {
        @JvmField
        val INSTANCE = SteamerTurretManager()

        const val BUSINESS_DEFENSIVE = "STEAMER_DEFENSIVE"
        const val BUSINESS_OFFENSIVE_COURANT = "STEAMER_OFFENSIVE_COURANT"
        const val BUSINESS_OFFENSIVE_BRISE = "STEAMER_OFFENSIVE_BRISE"
        const val BUSINESS_TACTICAL = "STEAMER_TACTICAL"

        const val SHELL_TEMPLATE_ID = 440
        const val GFX_HARPONNEUSE = ModernClassVisualRegistry.STEAMER_HARPONNEUSE_PLACEHOLDER
        const val GFX_GARDIENNE = ModernClassVisualRegistry.STEAMER_GARDIENNE_PLACEHOLDER
        const val GFX_TACTIRELLE = ModernClassVisualRegistry.STEAMER_TACTIRELLE_PLACEHOLDER
        const val DEFENSIVE_SHIELD_MIN = 21
        const val DEFENSIVE_SHIELD_MAX = 40
        const val OFFENSIVE_DRAIN_MIN = 20
        const val OFFENSIVE_DRAIN_MAX = 23

        private val STATES = Collections.synchronizedMap(WeakHashMap<Fight, FightState>())
        private val REDIRECTING = ThreadLocal.withInitial { false }

        @JvmStatic
        fun clampEvolution(value: Int): Int {
            return Math.max(1, Math.min(3, value))
        }

        private fun releaseProxy(fight: Fight, turret: Fighter) {
            if (turret.getPlayer() == null) return
            val controller = ModernInvocationControl.controllerFor(fight, turret)
            if (controller != null && controller.getCurrentCompagnon() === turret) fight.resetRoublabotControl(turret)
            val owner = turret.getInvocator()
            if (owner != null && owner.getPlayer() != null) owner.getPlayer()!!.getAllCompagnons().remove(turret.getPlayer())
            turret.getPlayer()!!.setFight(null!!)
        }

        private fun nearestAlly(fight: Fight, owner: Fighter, turret: Fighter, maxDistance: Int): Fighter? {
            var best: Fighter? = null
            var bestDistance = Int.MAX_VALUE
            for (fighter in fight.getFighters(3)) {
                if (fighter == null || fighter.isDead() || fighter.getTeam() != owner.getTeam() || fighter.getCell() == null || fighter === turret) continue
                val distance = PathFinding.getDistanceBetween(fight.getMap(), turret.getCell()!!.getId(), fighter.getCell()!!.getId())
                if (distance <= maxDistance && distance < bestDistance) {
                    best = fighter
                    bestDistance = distance
                }
            }
            return best
        }

        private fun nearestEnemy(fight: Fight, owner: Fighter, turret: Fighter, maxDistance: Int): Fighter? {
            var best: Fighter? = null
            var bestDistance = Int.MAX_VALUE
            for (fighter in fight.getFighters(3)) {
                if (fighter == null || fighter.isDead() || fighter.getTeam() == owner.getTeam() || fighter.getCell() == null) continue
                val distance = PathFinding.getDistanceBetween(fight.getMap(), turret.getCell()!!.getId(), fighter.getCell()!!.getId())
                if (distance <= maxDistance && distance < bestDistance) {
                    best = fighter
                    bestDistance = distance
                }
            }
            return best
        }

        private fun bestElementEffect(caster: Fighter): Int {
            val stats = caster.getTotalStats()
            var best = stats.getEffect(EffectConstant.STATS_ADD_FORC)
            var effect = 97
            val chance = stats.getEffect(EffectConstant.STATS_ADD_CHAN)
            if (chance > best) {
                best = chance
                effect = 96
            }
            val intel = stats.getEffect(EffectConstant.STATS_ADD_INTE)
            if (intel > best) {
                best = intel
                effect = 99
            }
            val agi = stats.getEffect(EffectConstant.STATS_ADD_AGIL)
            if (agi > best) effect = 98
            return effect
        }

        private fun findFighter(fight: Fight?, id: Int): Fighter? {
            if (fight == null) return null
            for (fighter in fight.getFighters(3)) if (fighter != null && fighter.getId() == id) return fighter
            return null
        }

        private fun fightersInRadius(fight: Fight?, center: GameCase?, radius: Int): MutableList<Fighter> {
            val result = ArrayList<Fighter>()
            if (fight == null || center == null) return result
            for (fighter in fight.getFighters(3)) {
                if (fighter == null || fighter.isDead() || fighter.getCell() == null) continue
                if (PathFinding.getDistanceBetween(fight.getMap(), center.getId(), fighter.getCell()!!.getId()) <= radius) result.add(fighter)
            }
            return result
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

    // Upstream 1.8.102 (SteamerTurretManager.java:58).
    fun hasPreviewContext(fight: Fight?): Boolean = STATES.containsKey(fight)

    fun spawn(fight: Fight, owner: Fighter?, cell: GameCase, businessType: String?, name: String, gfxId: Int): Fighter? {
        if (owner == null) return null
        return spawn(fight, owner, cell, businessType, name, gfxId, resolvePortalGrade(
                if (BUSINESS_DEFENSIVE == businessType) 23022 else if (BUSINESS_TACTICAL == businessType) 23041 else 23025, owner.getLvl()))
    }

    fun spawn(fight: Fight?, owner: Fighter?, cell: GameCase?, businessType: String?, name: String, gfxId: Int, summonRank: Int): Fighter? {
        if (fight == null || owner == null || owner.getPlayer() == null || cell == null || !cell.getFighters().isEmpty()) return null
        val template = World.world.getMonstre(SHELL_TEMPLATE_ID)
            ?: throw IllegalStateException("Template de coque Steamer 440 absent.")
        val grade = SteamerSummonData.create(template, owner, businessType!!, summonRank)
        grade.setInFightID(fight.getNextLowerFighterGuid())
        grade.spells.clear()
        SteamerTurretSpellGrade.prepare(grade, businessType, summonRank)

        val turret = ModernInvocationControl.createSourceDefined(fight, owner, grade, name, gfxId, businessType)
        turret.setControllable(false)
        turret.setTeam(owner.getTeam())
        turret.setInvocator(owner)
        turret.setDemonisBusinessType(businessType)
        turret.setVisualGfxId(gfxId)
        turret.setCell(cell)
        cell.addFighter(turret)
        turret.fullPdv()
        fight.addFighterInTeam(turret, owner.getTeam())
        fight.getOrderPlaying().add(fight.getOrderPlaying().indexOf(owner) + 1, turret)
        owner.nbrInvoc++

        val state = state(fight, true)!!
        state.ownerByTurret[turret.getId()] = owner.getId()
        state.evolutionByTurret[turret.getId()] = 1
        state.rankByTurret[turret.getId()] = Math.max(1, Math.min(3, summonRank))
        state.businessByTurret[turret.getId()] = businessType

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, owner.getId().toString() + "", turret.getGmPacket('+', true).substring(3))
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, "" + owner.getId(), fight.getGTL())
        return turret
    }

    fun isTurret(fighter: Fighter?): Boolean {
        if (fighter == null) return false
        val type = fighter.getDemonisBusinessType()
        return type != null && type.startsWith("STEAMER_")
    }

    fun isOwnedTurret(owner: Fighter?, fighter: Fighter?): Boolean {
        return isTurret(fighter) && owner != null && fighter!!.getInvocator() != null && fighter.getInvocator()!!.getId() == owner.getId()
    }

    fun isOffensive(fighter: Fighter?): Boolean {
        val type = fighter?.getDemonisBusinessType()
        return BUSINESS_OFFENSIVE_COURANT == type || BUSINESS_OFFENSIVE_BRISE == type
    }

    fun isDefensive(fighter: Fighter?): Boolean {
        return fighter != null && BUSINESS_DEFENSIVE == fighter.getDemonisBusinessType()
    }

    fun isTactical(fighter: Fighter?): Boolean {
        return fighter != null && BUSINESS_TACTICAL == fighter.getDemonisBusinessType()
    }

    fun summonSpellId(turret: Fighter?): Int {
        if (turret == null) return -1
        val type = turret.getDemonisBusinessType()
        if (BUSINESS_DEFENSIVE == type) return SteamerRuntimeCatalog.GARDIENNE
        if (BUSINESS_OFFENSIVE_COURANT == type) return 23025 // Harponneuse, not the jugador's Corriente.
        if (BUSINESS_OFFENSIVE_BRISE == type) return SteamerRuntimeCatalog.BRISE_AME
        if (BUSINESS_TACTICAL == type) return 23041
        return -1
    }

    fun evolution(fight: Fight, turret: Fighter?): Int {
        val state = state(fight, false)
        if (state == null || turret == null) return 1
        val value = state.evolutionByTurret[turret.getId()]
        return if (value == null) 1 else clampEvolution(value)
    }

    /** Rango captured when summoned, independent of evolution and later dueño progression. */
    fun summonRank(fight: Fight, turret: Fighter): Int {
        val state = state(fight, false)
        val rank = state?.rankByTurret?.get(turret.getId())
        return rank ?: 1
    }

    fun evolve(fight: Fight, turret: Fighter, amount: Int): Int {
        if (!isTurret(turret)) return 0
        val state = state(fight, true)!!
        val next = clampEvolution(evolution(fight, turret) + Math.max(0, amount))
        state.evolutionByTurret[turret.getId()] = next
        turret.setControllable(next == 3 || state.compasControlled.contains(turret.getId()))
        return next
    }

    fun setMaxEvolution(fight: Fight, turret: Fighter): Int {
        if (!isTurret(turret)) return 0
        state(fight, true)!!.evolutionByTurret[turret.getId()] = 3
        turret.setControllable(true)
        return 3
    }

    fun downgrade(fight: Fight, turret: Fighter): Int {
        if (!isTurret(turret)) return 0
        val state = state(fight, true)!!
        val next = Math.max(1, evolution(fight, turret) - 1)
        state.evolutionByTurret[turret.getId()] = next
        turret.setControllable(next == 3 || state.compasControlled.contains(turret.getId()))
        return next
    }

    fun controlWithCompas(fight: Fight?, turret: Fighter) {
        if (!isTurret(turret) || fight == null) return
        val state = state(fight, true)!!
        state.compasControlled.add(turret.getId())
        state.automaticUntilTurn.remove(turret.getId())
        state.automaticProtectedAllies.remove(turret.getId())
        turret.setControllable(true)
    }

    fun heal(fight: Fight, caster: Fighter, target: Fighter?, spellId: Int, grade: Int, min: Int, max: Int) {
        if (target == null || target.isDead() || min <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), spellId, grade, 108, min, Math.max(min, max), -1, 0, false)
    }

    fun setAutomatic(fight: Fight, turret: Fighter, turns: Int) {
        if (!isTurret(turret) || turret.getInvocator() == null || turret.getCell() == null) return
        val state = state(fight, true)!!
        state.automaticUntilTurn[turret.getId()] = Math.max(1, turns)
        val protectedAllies = HashSet<Int>()
        val owner = turret.getInvocator()
        for (ally in fight.getFighters(3)) {
            if (ally == null || ally.isDead() || ally.getTeam() != owner!!.getTeam() || ally.getCell() == null || ally === turret) continue
            if (PathFinding.getDistanceBetween(fight.getMap(), turret.getCell()!!.getId(), ally.getCell()!!.getId()) <= 1) {
                protectedAllies.add(ally.getId())
            }
        }
        state.automaticProtectedAllies[turret.getId()] = protectedAllies
    }

    fun isAutomatic(fight: Fight, turret: Fighter?): Boolean {
        val state = state(fight, false)
        if (state == null || turret == null) return false
        val turns = state.automaticUntilTurn[turret.getId()]
        return turns != null && turns > 0
    }

    fun onOwnerTurnStart(fight: Fight, owner: Fighter) {
        // Kept as a compatibility entry point; only the turret's own turn acts.
        onTurnStart(fight, owner)
    }

    fun onTurnStart(fight: Fight?, turret: Fighter?) {
        if (fight == null || turret == null || turret.isDead() || !isTurret(turret) || turret.getInvocator() == null) return
        val state = state(fight, false) ?: return
        applyEvolutionOwnerBonus(fight, turret.getInvocator(), turret)
    }

    fun onTurnEnd(fight: Fight?, turret: Fighter?) {
        if (fight == null || turret == null || !isTurret(turret)) return
        val state = state(fight, false) ?: return
        val turns = state.automaticUntilTurn[turret.getId()]
        if (turns != null) {
            if (turns <= 1) {
                state.automaticUntilTurn.remove(turret.getId())
                state.automaticProtectedAllies.remove(turret.getId())
            } else {
                state.automaticUntilTurn[turret.getId()] = turns - 1
            }
        }
    }

    /**
     * Aplica al principio del turno de la tourelle el bonus de évolution II/III documenté por DofusDB,
     * uniquement si la tourelle es a siete casillas o menos y dispose de una línea de vista.
     */
    private fun applyEvolutionOwnerBonus(fight: Fight?, owner: Fighter?, turret: Fighter?) {
        if (fight == null || owner == null || turret == null || owner.getCell() == null || turret.getCell() == null) return
        val evolution = evolution(fight, turret)
        if (evolution < 2) return
        if (PathFinding.getDistanceBetween(fight.getMap(), owner.getCell()!!.getId(), turret.getCell()!!.getId()) > 7) return
        if (!PathFinding.checkLoSBetween2Cells(fight.getMap(), turret.getCell()!!.getId(), owner.getCell()!!.getId())) return

        val summonAlias: Int
        if (isDefensive(turret)) summonAlias = SteamerRuntimeCatalog.GARDIENNE
        else if (isTactical(turret)) summonAlias = SteamerRuntimeCatalog.TACTIRELLE
        else summonAlias = SteamerRuntimeCatalog.HARPONNEUSE
        val grade = summonRank(fight, turret)
        val primary = DofusDbFallbackCatalog.turretEvolutionPrimaryBonus(turret.getDemonisBusinessType(), grade, evolution)
        val secondary = DofusDbFallbackCatalog.turretEvolutionSecondaryBonus(turret.getDemonisBusinessType(), grade, evolution)

        // Refresca this turret's contribution before measuring máx HP. Otherwise
        // a repeated percent-vitalidad bonus compounds its own previous valor.
        owner.getFightBuff().removeIf { e -> e.getSpell() == summonAlias && e.caster === turret }

        if (isOffensive(turret)) {
            if (primary > 0) Effect.applyDemonisDirectEffect(fight, turret, owner, owner.getCell(), summonAlias, grade,
                    EffectConstant.STATS_ADD_DOMA, primary, primary, -1, 1, false)
            if (secondary > 0) Effect.applyDemonisDirectEffect(fight, turret, owner, owner.getCell(), summonAlias, grade,
                    EffectConstant.STATS_ADD_CC, secondary, secondary, -1, 1, false)
        } else if (isDefensive(turret)) {
            if (primary > 0) {
                val vitality = Math.max(1, Math.round(owner.getPdvMax() * (primary / 100.0)).toInt())
                Effect.applyDemonisDirectEffect(fight, turret, owner, owner.getCell(), summonAlias, grade,
                        EffectConstant.STATS_ADD_VITA, vitality, vitality, -1, 1, false)
            }
            if (secondary > 0) Effect.applyDemonisDirectEffect(fight, turret, owner, owner.getCell(), summonAlias, grade,
                    EffectConstant.STATS_ADD_PM, secondary, secondary, -1, 1, false)
        } else if (isTactical(turret)) {
            if (primary > 0) PortalMechanicStateManager.INSTANCE.setPushDamageBonus(fight, owner, primary, 1)
            if (secondary > 0) owner.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, secondary, 1, turret, summonAlias)
        }
    }

    private fun resolvePortalGrade(alias: Int, level: Int): Int {
        var selected = 1
        for (grade in 1..3) {
            val rank = PortalRuntimeData.rank(alias, grade)
            if (rank != null && rank.unlockLevel <= level) selected = grade
        }
        return selected
    }

    private fun runAutonomousAction(fight: Fight, owner: Fighter, turret: Fighter) {
        if (isDefensive(turret)) {
            val ally = nearestAlly(fight, owner, turret, 5)
            if (ally != null) {
                val points = Formulas.getRandomValue(DEFENSIVE_SHIELD_MIN, DEFENSIVE_SHIELD_MAX) + ((evolution(fight, turret) - 1) * 10)
                ally.addDemonisShieldFlat(points, 1, owner, SteamerRuntimeCatalog.GARDIENNE)
            }
            return
        }
        if (isOffensive(turret)) {
            val enemy = nearestEnemy(fight, owner, turret, 5) ?: return
            val bonus = (evolution(fight, turret) - 1) * 3
            val min = OFFENSIVE_DRAIN_MIN + bonus
            val max = OFFENSIVE_DRAIN_MAX + bonus
            val spellId = if (BUSINESS_OFFENSIVE_BRISE == turret.getDemonisBusinessType())
                SteamerRuntimeCatalog.BRISE_AME
            else
                SteamerRuntimeCatalog.COURANT
            val before = enemy.getPdv()
            Effect.applyDemonisDirectEffect(fight, owner, enemy, enemy.getCell(), spellId, 1,
                    bestElementEffect(owner), min, max, -1, 0, false)
            val dealt = Math.max(0, before - enemy.getPdv())
            if (dealt > 0) heal(fight, owner, turret, spellId, 1, Math.max(1, dealt / 2), Math.max(1, dealt / 2))
        }
    }

    fun triggerDefensive(fight: Fight, owner: Fighter, ally: Fighter?, spellId: Int, grade: Int, healMin: Int, healMax: Int) {
        if (ally == null || ally.isDead() || ally.getTeam() != owner.getTeam()) return
        for (turret in ownedTurrets(fight, owner)) {
            if (!isDefensive(turret)) continue
            val evo = evolution(fight, turret)
            ally.addDemonisShieldLevelPercent(80 + evo * 40, 1, owner, spellId)
            if (healMin > 0) heal(fight, owner, ally, spellId, grade, healMin, healMax)
        }
    }

    fun triggerOffensive(fight: Fight, owner: Fighter, target: Fighter?, spellId: Int, grade: Int, min: Int, max: Int, elementEffect: Int) {
        if (target == null || target.isDead() || target.getTeam() == owner.getTeam()) return
        for (turret in ownedTurrets(fight, owner)) {
            if (!isOffensive(turret)) continue
            val evo = evolution(fight, turret)
            val bonus = Math.max(0, evo - 1) * 2
            Effect.applyDemonisDirectEffect(fight, owner, target, target.getCell(), spellId, grade, elementEffect,
                    Math.max(1, min + bonus), Math.max(1, max + bonus), -1, 0, false)
        }
    }

    fun triggerTactical(fight: Fight, owner: Fighter, target: Fighter?, spellId: Int, grade: Int, pmLoss: Int) {
        if (target == null || target.isDead()) return
        for (turret in ownedTurrets(fight, owner)) {
            if (!isTactical(turret)) continue
            Effect.applyDemonisDirectEffect(fight, owner, target, target.getCell(), spellId, grade,
                    EffectConstant.STATS_REM_PM, Math.max(1, pmLoss), Math.max(1, pmLoss), -1, 1, false)
        }
    }

    fun markFoene(fight: Fight?, owner: Fighter?, target: Fighter?, airMin: Int, airMax: Int) {
        if (fight == null || owner == null || target == null) return
        val state = state(fight, true)!!
        state.foeneByTarget[target.getId()] = FoeneMark(owner.getId(), airMin, airMax)
    }

    fun triggerFoeneAfterPush(fight: Fight, target: Fighter?) {
        val state = state(fight, false)
        if (state == null || target == null) return
        val mark = state.foeneByTarget.remove(target.getId()) ?: return
        val owner = findFighter(fight, mark.ownerId)
        if (owner == null || owner.isDead()) return
        for (fighter in fightersInRadius(fight, target.getCell(), 1)) {
            if (fighter.getTeam() != owner.getTeam()) {
                Effect.applyDemonisDirectEffect(fight, owner, fighter, fighter.getCell(), SteamerRuntimeCatalog.FOENE, 1, 98,
                        Math.max(1, mark.airMin), Math.max(1, mark.airMax), -1, 0, false)
            }
        }
    }

    fun interceptIncomingDamage(target: Fighter?, attacker: Fighter?, incomingDamage: Int): Int {
        if (target == null || incomingDamage <= 0 || target.getFight() == null || REDIRECTING.get()) return incomingDamage
        val fight = target.getFight()
        for (turret in fight!!.getFighters(3)) {
            if (turret == null || turret.isDead() || !isAutomatic(fight, turret) || !isTurret(turret)) continue
            val owner = turret.getInvocator()
            if (owner == null || owner.getTeam() != target.getTeam() || turret.getCell() == null || target.getCell() == null) continue
            val state = state(fight, false)
            val protectedAllies = state?.automaticProtectedAllies?.get(turret.getId())
            if (protectedAllies == null || !protectedAllies.contains(target.getId())) continue

            val attackDistance = if (attacker == null || attacker.getCell() == null)
                Int.MAX_VALUE
            else
                PathFinding.getDistanceBetween(fight.getMap(), attacker.getCell()!!.getId(), target.getCell()!!.getId())
            if (attackDistance <= 1) {
                // Fuente effect765 redirects the complete already-computed golpe.
                REDIRECTING.set(true)
                try {
                    turret.removePdv(attacker, incomingDamage)
                } finally {
                    REDIRECTING.remove()
                }
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, "" + attacker!!.getId(), turret.getId().toString() + ",-" + incomingDamage)
                if (turret.getPdv() <= 0 && !turret.isDead()) fight.onFighterDie(turret, attacker)
                return 0
            }
        }
        return incomingDamage
    }

    /** Reactive cura/daño runs after the protected aliado has actually lost HP. */
    fun onDamageApplied(target: Fighter?, attacker: Fighter?, damage: Int) {
        if (target == null || attacker == null || damage <= 0 || target.getFight() == null || target.isDead()
                || REDIRECTING.get() || target.getCell() == null || attacker.getCell() == null) return
        val fight = target.getFight()
        if (PathFinding.getDistanceBetween(fight!!.getMap(), attacker.getCell()!!.getId(), target.getCell()!!.getId()) <= 1) return
        val state = state(fight, false) ?: return
        for (turret in ArrayList(fight.getFighters(3))) {
            val protectedAllies = state.automaticProtectedAllies[turret!!.getId()]
            if (!turret.isDead() && isAutomatic(fight, turret) && protectedAllies != null && protectedAllies.contains(target.getId()))
                triggerAutomaticRanged(fight, turret, turret.getInvocator(), target, attacker)
        }
    }

    private fun triggerAutomaticRanged(fight: Fight?, turret: Fighter?, owner: Fighter?, ally: Fighter?, attacker: Fighter) {
        if (fight == null || turret == null || owner == null || ally == null || turret.getCell() == null) return
        val turn = fight.getTurnTotal()
        val triggerKey = turret.getId().toString() + ":" + ally.getId()
        val state = state(fight, true)!!
        val previousTurn = state.automaticTriggerTurn[triggerKey]
        if (previousTurn != null && previousTurn == turn) return
        state.automaticTriggerTurn[triggerKey] = turn

        if (!SteamerTurretSpellGrade.reactToRangedDamage(fight, turret, ally, attacker)) state.automaticTriggerTurn.remove(triggerKey)
    }

    fun ownedTurrets(fight: Fight?, owner: Fighter?): MutableList<Fighter> {
        val result = ArrayList<Fighter>()
        if (fight == null || owner == null) return result
        for (fighter in fight.getFighters(3)) if (isOwnedTurret(owner, fighter) && !fighter.isDead()) result.add(fighter)
        return result
    }

    fun nearestOwnedTurret(fight: Fight, owner: Fighter, target: Fighter?, maxDistance: Int): Fighter? {
        var best: Fighter? = null
        var distance = Int.MAX_VALUE
        if (target == null || target.getCell() == null) return null
        for (turret in ownedTurrets(fight, owner)) {
            if (turret.getCell() == null) continue
            val current = PathFinding.getDistanceBetween(fight.getMap(), target.getCell()!!.getId(), turret.getCell()!!.getId())
            if (current <= maxDistance && current < distance) {
                distance = current
                best = turret
            }
        }
        return best
    }

    fun onFighterDeath(fight: Fight, target: Fighter?) {
        val state = state(fight, false)
        if (state == null || target == null) return
        if (isTurret(target) && state.ownerByTurret.containsKey(target.getId())) {
            val owner = target.getInvocator()
            if (owner != null && owner.nbrInvoc > 0) owner.nbrInvoc--
            releaseProxy(fight, target)
        }
        state.evolutionByTurret.remove(target.getId())
        state.rankByTurret.remove(target.getId())
        state.compasControlled.remove(target.getId())
        state.automaticUntilTurn.remove(target.getId())
        state.automaticProtectedAllies.remove(target.getId())
        state.automaticTriggerTurn.keys.removeIf { key -> key.startsWith(target.getId().toString() + ":") }
        state.ownerByTurret.remove(target.getId())
        state.businessByTurret.remove(target.getId())
        state.foeneByTarget.remove(target.getId())
    }

    fun cleanup(fight: Fight?) {
        if (fight != null) for (fighter in ArrayList(fight.getFighters(3)))
            if (isTurret(fighter)) releaseProxy(fight, fighter!!)
        STATES.remove(fight)
    }

    private class FightState {
        val compasControlled = HashSet<Int>()
        val ownerByTurret = HashMap<Int, Int>()
        val evolutionByTurret = HashMap<Int, Int>()
        val rankByTurret = HashMap<Int, Int>()
        val businessByTurret = HashMap<Int, String?>()
        val automaticUntilTurn = HashMap<Int, Int>()
        val automaticProtectedAllies = HashMap<Int, MutableSet<Int>>()
        val automaticTriggerTurn = HashMap<String, Int>()
        val foeneByTarget = HashMap<Int, FoeneMark>()
    }

    private class FoeneMark(val ownerId: Int, val airMin: Int, val airMax: Int)
}
