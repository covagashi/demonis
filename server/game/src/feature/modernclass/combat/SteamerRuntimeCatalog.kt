/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: SteamerRuntimeCatalog.java
Descripción: Ejecuta los 22 hechizos Steamer reconstruits según los mecánicas Dofus Portal y su adaptation Demonis Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.dualclass.ClassOwnership
import area.map.GameCase
import common.PathFinding
import common.SocketManager
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell

import java.util.ArrayList
import client.getTotalStats

object SteamerRuntimeCatalog {
    const val LONGUE_VUE = 23026
    const val AMARRAGE = 23002
    const val TORPILLE = 23042
    const val SABOTAGE = 23033
    const val HARPONNEUSE = 23025
    const val EVOLUTION = 23018
    const val GARDIENNE = 23022
    const val ASPIRATION = 23004
    const val MAREE = 23027
    const val TURBINE = 23043
    const val TACTIRELLE = 23041
    const val SCAPHANDRE = 23035
    const val FOENE = 23020
    const val RESSAC = 23032
    const val SONAR = 23037
    const val COURANT = 23014
    const val SECOURISME = 23036
    const val ANCRAGE = 23003
    const val PLONGEE = 23030
    const val COMPAS = 23012
    const val ASSISTANCE = 23005
    const val BRISE_AME = 23009

    @JvmStatic
    fun isSteamerAlias(spellId: Int): Boolean {
        return SteamerRuntimeData.isSteamerAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isSteamerAlias(spellId)
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || caster.getPlayer() == null || cell == null) return false
        if (!ClassOwnership.matches(caster, ModernClassRegistry.STEAMER)) return false
        val target = cell.getFirstFighter()
        when (spellId) {
            GARDIENNE, COURANT, BRISE_AME ->
                return cell.getFighters().isEmpty() && cell.isWalkable(true)
            LONGUE_VUE, HARPONNEUSE, EVOLUTION, SCAPHANDRE ->
                return cell.isWalkable(true)
            SABOTAGE, TACTIRELLE, COMPAS ->
                return target != null && !target.isDead() && target.getTeam() == caster.getTeam()
            TURBINE, SECOURISME ->
                return SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)
            TORPILLE ->
                return target != null && !target.isDead() && SteamerTurretManager.INSTANCE.nearestOwnedTurret(caster.getFight()!!, caster, target, 5) != null
            SONAR ->
                return target != null && !target.isDead()
            else ->
                return target != null && !target.isDead()
        }
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = SteamerRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || cell == null || data == null) return
        val target = cell.getFirstFighter()
        when (spellId) {
            LONGUE_VUE -> applyLongueVue(fight, caster, cell, data, critical)
            AMARRAGE -> applyAmarrage(fight, caster, target, cell, data, critical)
            TORPILLE -> applyTorpille(fight, caster, target, data)
            SABOTAGE -> applySabotage(fight, caster, target, data, critical)
            HARPONNEUSE -> applyHarponneuse(fight, caster, cell, data, critical)
            EVOLUTION -> applyEvolution(fight, caster, cell, data, critical)
            GARDIENNE -> SteamerTurretManager.INSTANCE.spawn(fight, caster, cell, SteamerTurretManager.BUSINESS_DEFENSIVE, "Gardienne", SteamerTurretManager.GFX_GARDIENNE)
            ASPIRATION -> applyAspiration(fight, caster, target, data, critical)
            MAREE -> applyMaree(fight, caster, target, data, critical)
            TURBINE -> applyTurbine(fight, caster, target, data)
            TACTIRELLE -> applyTactirelle(fight, caster, target, data)
            SCAPHANDRE -> applyScaphandre(fight, caster, cell, data, critical)
            FOENE -> applyFoene(fight, caster, target, data, critical)
            RESSAC -> applyRessac(fight, caster, target, data, critical)
            SONAR -> applySonar(fight, caster, target, data)
            COURANT -> SteamerTurretManager.INSTANCE.spawn(fight, caster, cell, SteamerTurretManager.BUSINESS_OFFENSIVE_COURANT, "Courant", SteamerTurretManager.GFX_HARPONNEUSE)
            SECOURISME -> applySecourisme(fight, caster, target, data, critical)
            ANCRAGE -> applyAncrage(fight, caster, target, data, critical)
            PLONGEE -> applyPlongee(fight, caster, target, data, critical)
            COMPAS -> applyCompas(fight, caster, target, data)
            ASSISTANCE -> applyAssistance(fight, caster, target, data, critical)
            BRISE_AME -> SteamerTurretManager.INSTANCE.spawn(fight, caster, cell, SteamerTurretManager.BUSINESS_OFFENSIVE_BRISE, "Brise l'Âme", SteamerTurretManager.GFX_HARPONNEUSE)
            else -> {
            }
        }
    }

    private fun applyLongueVue(fight: Fight, caster: Fighter, center: GameCase, data: SteamerRuntimeData.RankData, critical: Boolean) {
        val damage = data.firstEffect(97, critical)
        for (fighter in fightersInRadius(fight, center, 1)) {
            if (isEnemy(caster, fighter)) direct(fight, caster, fighter, center, LONGUE_VUE, data.grade, damage, 97, critical)
            if (fighter !== caster && fighter.getCell() != null) pullToward(fight, caster, fighter, center, value(data, 6, critical, 2), LONGUE_VUE, data.grade)
        }
        val turret = center.getFirstFighter()
        if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret)) {
            for (fighter in fightersInRadius(fight, center, 2)) {
                if (fighter !== turret && fighter.getCell() != null) symmetricTeleport(fight, fighter, center)
            }
        }
    }

    private fun applyAmarrage(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        direct(fight, caster, target, cell, AMARRAGE, data.grade, data.firstEffect(98, critical), 98, critical)
        val debuff = data.firstEffect(417, critical)
        if (debuff != null) target.addBuff(417, -Math.max(1, debuff.min()), Math.max(1, debuff.duration), debuff.min(), -1, -1, true, AMARRAGE, caster, true)
    }

    private fun applyTorpille(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData) {
        if (target == null) return
        val turret = SteamerTurretManager.INSTANCE.nearestOwnedTurret(fight, caster, target, 5) ?: return
        val attraction = value(data, 6, false, 4)
        pullToward(fight, caster, target, turret.getCell(), attraction, TORPILLE, data.grade)
        if (target.getCell() != null && PathFinding.getDistanceBetween(fight.getMap(), target.getCell()!!.getId(), turret.getCell()!!.getId()) == 1) {
            symmetricTeleport(fight, target, turret.getCell())
            // La mécanique Portal réapplique el hechizo después de la symétrie. El second pasaje conserva
            // el attraction hacia la mismo Tourelle sin crear de téléportation suplementario.
            pullToward(fight, caster, target, turret.getCell(), attraction, TORPILLE, data.grade)
        }
    }

    private fun applySabotage(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null || target.getTeam() != caster.getTeam()) return
        val heal = data.firstEffect(3002, critical)
        if (heal != null) SteamerTurretManager.INSTANCE.heal(fight, caster, target, SABOTAGE, data.grade, heal.min(), heal.max())
        SteamerTurretManager.INSTANCE.triggerDefensive(fight, caster, target, SABOTAGE, data.grade, 0, 0)
    }

    private fun applyHarponneuse(fight: Fight, caster: Fighter, center: GameCase, data: SteamerRuntimeData.RankData, critical: Boolean) {
        for (target in fightersInRadius(fight, center, 1)) {
            if (isEnemy(caster, target)) direct(fight, caster, target, center, HARPONNEUSE, data.grade, data.firstEffect(98, critical), 98, critical)
            if (target !== caster) pushFrom(fight, caster, target, center, value(data, 5, critical, 2), HARPONNEUSE, data.grade)
        }
    }

    private fun applyEvolution(fight: Fight, caster: Fighter, center: GameCase, data: SteamerRuntimeData.RankData, critical: Boolean) {
        for (target in fightersInRadius(fight, center, 2)) {
            if (isEnemy(caster, target)) direct(fight, caster, target, center, EVOLUTION, data.grade, data.firstEffect(99, critical), 99, critical)
            if (target !== caster) pushFrom(fight, caster, target, center, value(data, 5, critical, 2), EVOLUTION, data.grade)
            if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) SteamerTurretManager.INSTANCE.evolve(fight, target, 1)
        }
    }

    private fun applyAspiration(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        val damage = data.firstEffect(99, critical)
        val critLoss = data.firstEffect(171, critical)
        if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) {
            val radius = SteamerTurretManager.INSTANCE.evolution(fight, target)
            for (fighter in fightersInRadius(fight, target.getCell(), radius)) {
                if (isEnemy(caster, fighter)) {
                    direct(fight, caster, fighter, target.getCell(), ASPIRATION, data.grade, damage, 99, critical)
                    if (critLoss != null) direct(fight, caster, fighter, target.getCell(), ASPIRATION, data.grade, critLoss, 171, critical)
                }
            }
            val evolution = SteamerTurretManager.INSTANCE.evolution(fight, target)
            if (evolution > 1) {
                SteamerTurretManager.INSTANCE.downgrade(fight, target)
                val summonSpellId = SteamerTurretManager.INSTANCE.summonSpellId(target)
                if (summonSpellId > 0) {
                    LaunchedSpell.reduceCooldown(caster, summonSpellId, 1, 0)
                }
            }
        } else if (isEnemy(caster, target)) {
            direct(fight, caster, target, target.getCell(), ASPIRATION, data.grade, damage, 99, critical)
            if (critLoss != null) direct(fight, caster, target, target.getCell(), ASPIRATION, data.grade, critLoss, 171, critical)
        }
    }

    private fun applyMaree(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        val turret = SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)
        if (!turret && isEnemy(caster, target)) direct(fight, caster, target, target.getCell(), MAREE, data.grade, data.firstEffect(97, critical), 97, critical)
        pushFrom(fight, caster, target, caster.getCell(), value(data, 5, critical, 2), MAREE, data.grade)
        if (turret) refundAp(fight, caster, MAREE, 2)
    }

    private fun applyTurbine(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData) {
        if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) return
        SteamerTurretManager.INSTANCE.setAutomatic(fight, target!!, 2)
        val heal = Math.max(1, target.getPdvMax() * 25 / 100)
        SteamerTurretManager.INSTANCE.heal(fight, caster, target, TURBINE, data.grade, heal, heal)
    }

    private fun applyTactirelle(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData) {
        if (target == null || target.getTeam() != caster.getTeam()) return
        val max = value(data, 4, false, data.maxRange)
        teleportTowardCaster(fight, caster, target, max)
        if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) {
            val heal = Math.max(1, target.getPdvMax() * 25 / 100)
            SteamerTurretManager.INSTANCE.heal(fight, caster, target, TACTIRELLE, data.grade, heal, heal)
        }
    }

    private fun applyScaphandre(fight: Fight, caster: Fighter, center: GameCase, data: SteamerRuntimeData.RankData, critical: Boolean) {
        var turret = false
        for (target in fightersInRadius(fight, center, 1)) {
            if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) turret = true
            if (isEnemy(caster, target)) {
                direct(fight, caster, target, center, SCAPHANDRE, data.grade, data.firstEffect(97, critical), 97, critical)
                val pm = data.firstEffect(1080, critical)
                if (pm != null) Effect.applyDemonisDirectEffect(fight, caster, target, center, SCAPHANDRE, data.grade, EffectConstant.STATS_REM_PM, pm.min(), pm.max(), -1, 1, critical)
            }
        }
        if (turret) refundAp(fight, caster, SCAPHANDRE, 1)
    }

    private fun applyFoene(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        val air = data.effectsById(98, critical)
        if (air.isEmpty()) return
        direct(fight, caster, target, target!!.getCell(), FOENE, data.grade, air[0], 98, critical)
        val splash = if (air.size > 1) air[1] else air[0]
        SteamerTurretManager.INSTANCE.markFoene(fight, caster, target, splash.min(), splash.max())
    }

    private fun applyRessac(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        val origin = target.getCell()
        pushFrom(fight, caster, target, caster.getCell(), value(data, 5, critical, 2), RESSAC, data.grade)
        if (isEnemy(caster, target)) direct(fight, caster, target, target.getCell(), RESSAC, data.grade, data.firstEffect(98, critical), 98, critical)
        SteamerTurretManager.INSTANCE.triggerFoeneAfterPush(fight, target)
        for (fighter in fightersInRadius(fight, origin, 1)) {
            if (fighter !== target && fighter !== caster && isEnemy(caster, fighter)) {
                direct(fight, caster, fighter, fighter.getCell(), RESSAC, data.grade, data.firstEffect(98, critical), 98, critical)
                pushFrom(fight, caster, fighter, origin, 1, RESSAC, data.grade)
                SteamerTurretManager.INSTANCE.triggerFoeneAfterPush(fight, fighter)
            }
        }
    }

    private fun applySonar(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData) {
        if (target == null) return
        if (isEnemy(caster, target)) Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), SONAR, data.grade, EffectConstant.STATS_REM_PM, 3, 3, -1, 1, false)
        SteamerTurretManager.INSTANCE.triggerTactical(fight, caster, target, SONAR, data.grade, 3)
    }

    private fun applySecourisme(fight: Fight, caster: Fighter, turret: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (!SteamerTurretManager.INSTANCE.isOwnedTurret(caster, turret)) return
        for (target in fightersInRadius(fight, turret!!.getCell(), 3)) if (isEnemy(caster, target)) direct(fight, caster, target, turret.getCell(), SECOURISME, data.grade, data.firstEffect(99, critical), 99, critical)
        SteamerTurretManager.INSTANCE.evolve(fight, turret, 1)
        Effect.applyDemonisDirectEffect(fight, caster, turret, turret.getCell(), SECOURISME, data.grade, EffectConstant.STATS_ADD_CC, 100, 100, -1, 1, false)
    }

    private fun applyAncrage(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        if (isEnemy(caster, target)) direct(fight, caster, target, target.getCell(), ANCRAGE, data.grade, data.firstEffect(97, critical), 97, critical)
        pullToward(fight, caster, target, caster.getCell(), value(data, 6, critical, 2), ANCRAGE, data.grade)
        if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) refundAp(fight, caster, ANCRAGE, 1)
    }

    private fun applyPlongee(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        for (effectId in intArrayOf(96, 97, 99, 98)) {
            val effect = data.firstEffect(effectId, critical)
            if (effect != null && isEnemy(caster, target)) direct(fight, caster, target, target.getCell(), PLONGEE, data.grade, effect, effectId, critical)
        }
        SteamerTurretManager.INSTANCE.triggerOffensive(fight, caster, target, PLONGEE, data.grade, 7, 9, bestElementEffect(caster))
    }

    private fun applyCompas(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData) {
        if (target == null || target.getTeam() != caster.getTeam()) return
        if (SteamerTurretManager.INSTANCE.isOwnedTurret(caster, target)) {
            val before = SteamerTurretManager.INSTANCE.evolution(fight, target)
            SteamerTurretManager.INSTANCE.setMaxEvolution(fight, target)
            val percent = if (before < 3) 100 else 50
            val heal = Math.max(1, target.getPdvMax() * percent / 100)
            SteamerTurretManager.INSTANCE.heal(fight, caster, target, COMPAS, data.grade, heal, heal)
        } else {
            val power = data.firstEffect(138, false)
            if (power != null) direct(fight, caster, target, target.getCell(), COMPAS, data.grade, power, 138, false)
        }
    }

    private fun applyAssistance(fight: Fight, caster: Fighter, target: Fighter?, data: SteamerRuntimeData.RankData, critical: Boolean) {
        if (target == null) return
        if (isEnemy(caster, target)) direct(fight, caster, target, target.getCell(), ASSISTANCE, data.grade, data.firstEffect(98, critical), 98, critical)
        pushFrom(fight, caster, target, caster.getCell(), value(data, 5, critical, 2), ASSISTANCE, data.grade)
        SteamerTurretManager.INSTANCE.triggerFoeneAfterPush(fight, target)
    }

    private fun direct(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase?, spellId: Int, grade: Int, data: SteamerRuntimeData.EffectData?, retroEffectId: Int, critical: Boolean) {
        if (data == null || target == null || target.isDead()) return
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, retroEffectId, data.min(), data.max(), -1,
                Effect.demonisModernRuntimeDuration(retroEffectId, data.duration), critical)
    }

    private fun value(data: SteamerRuntimeData.RankData, effectId: Int, critical: Boolean, fallback: Int): Int {
        val effect = data.firstEffect(effectId, critical)
        return if (effect == null) fallback else Math.max(0, effect.min())
    }

    private fun isEnemy(caster: Fighter, target: Fighter?): Boolean {
        return target != null && !target.isDead() && target.getTeam() != caster.getTeam()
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

    private fun pushFrom(fight: Fight, caster: Fighter, target: Fighter?, origin: GameCase?, distance: Int, spellId: Int, grade: Int) {
        if (target == null || origin == null || distance <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, origin, spellId, grade, 5, distance, distance, -1, 0, false)
        SteamerTurretManager.INSTANCE.triggerFoeneAfterPush(fight, target)
    }

    private fun pullToward(fight: Fight, caster: Fighter, target: Fighter?, center: GameCase?, distance: Int, spellId: Int, grade: Int) {
        if (target == null || center == null || distance <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, center, spellId, grade, 6, distance, distance, -1, 0, false)
    }

    private fun symmetricTeleport(fight: Fight?, fighter: Fighter?, center: GameCase?) {
        if (fight == null || fighter == null || fighter.getCell() == null || center == null || fighter.getCell()!!.getId() == center.getId()) return
        val distance = PathFinding.getDistanceBetween(fight.getMap(), fighter.getCell()!!.getId(), center.getId())
        val cellId = PathFinding.newCaseAfterPush(fight, fighter.getCell()!!, center, distance)
        if (cellId <= 0) return
        val destination = fight.getMap().getCase(cellId)
        teleport(fight, fighter, destination)
    }

    private fun teleportTowardCaster(fight: Fight, caster: Fighter, target: Fighter?, maxDistance: Int) {
        if (target == null || target === caster || caster.getCell() == null || target.getCell() == null) return
        val distance = PathFinding.getDistanceBetween(fight.getMap(), target.getCell()!!.getId(), caster.getCell()!!.getId())
        val steps = Math.min(Math.max(0, distance - 1), Math.max(1, maxDistance))
        for (current in steps downTo 1) {
            val cellId = PathFinding.newCaseAfterPush(fight, caster.getCell()!!, target.getCell()!!, -current)
            if (cellId > 0) {
                val destination = fight.getMap().getCase(cellId)
                if (teleport(fight, target, destination)) return
            }
        }
    }

    private fun teleport(fight: Fight, fighter: Fighter, destination: GameCase?): Boolean {
        if (destination == null || !destination.isWalkable(true) || (!destination.getFighters().isEmpty() && destination.getFirstFighter() !== fighter)) return false
        if (fighter.getCell() == null || fighter.getCell()!!.getId() == destination.getId()) return false
        fighter.getCell()!!.removeFighter(fighter)
        fighter.setCell(destination)
        destination.addFighter(fighter)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, fighter.getId().toString() + "", fighter.getId().toString() + "," + destination.getId())
        return true
    }

    private fun refundAp(fight: Fight?, caster: Fighter?, spellId: Int, amount: Int) {
        if (fight == null || caster == null || amount <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, caster, caster.getCell(), spellId, 1, 120, amount, amount, -1, 0, false)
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
}
