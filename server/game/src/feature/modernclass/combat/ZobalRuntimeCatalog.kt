/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: ZobalRuntimeCatalog.kt
Descripción: Ejecuta los 22 hechizos Zobal reconstruits según los mecánicas Dofus Portal y su adaptation Demonis Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.dualclass.ClassOwnership
import area.map.GameCase
import client.other.Stats
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassRegistry
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import game.world.World
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.WeakHashMap
import client.getSortStatBySortIfHas
import client.getTotalStats
import client.getTotalStatsWithoutFightBuffs
import fight.onFighterDie
import fight.getGTL

object ZobalRuntimeCatalog {
    const val BRINCADEIRA = 22001
    const val CATALEPSIE = 22003
    const val PARAFUSO = 22005
    const val CAVALCADE = 22007
    const val MASQUE_INTREPIDE = 22009
    const val PLASTRON = 22011
    const val APPUI = 22013
    const val MASQUE_PLEUTRE = 22015
    const val PONTEIRA = 22017
    const val MASQUE_PSYCHOPATHE = 22019
    const val FURIA = 22021
    const val TORTORUGA = 22023
    const val CABRIOLE = 22025
    const val DEBANDADE = 22027
    const val INFERNO = 22029
    const val REUCHE = 22031
    const val APATHIE = 22033
    const val BOLICHE = 22035
    const val FOUGUE = 22037
    const val TRANSE = 22039
    const val GRIMACE = 22041
    const val CARNAVALO = 22043

    const val BUSINESS_GRIMACE = "ZOBAL_GRIMACE"
    const val GRIMACE_VISUAL_TEMPLATE = 211
    const val GRIMACE_VISUAL_GFX = ModernClassVisualRegistry.ZOBAL_GRIMACING_MASK
    private const val GRIMACE_SHARE_PERCENT = 50

    private val STATES = Collections.synchronizedMap(WeakHashMap<Fight, FightState>())
    private val DAMAGE_SHARE_GUARD = ThreadLocal.withInitial { false }

    @JvmStatic
    fun isZobalAlias(spellId: Int): Boolean {
        return ZobalRuntimeData.isZobalAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isZobalAlias(spellId)
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || cell == null || !isZobalAlias(spellId)) {
            return false
        }
        if (caster.getPlayer() != null && !ClassOwnership.matches(caster, ModernClassRegistry.ZOBAL)) {
            return false
        }
        val data = ZobalRuntimeData.rank(spellId, resolveGrade(caster, spellId))
        if (data == null || !matchesCriterion(caster, data.criterion)) {
            return false
        }

        val target = cell.getFirstFighter()
        return when (spellId) {
            MASQUE_INTREPIDE, MASQUE_PLEUTRE, MASQUE_PSYCHOPATHE, PLASTRON, CATALEPSIE ->
                cell.getId() == caster.getCell()!!.getId()
            BRINCADEIRA, PONTEIRA, APATHIE, BOLICHE ->
                isLivingTarget(caster, target)
            FURIA, INFERNO ->
                isEnemy(caster, target)
            PARAFUSO ->
                target == null || isEnemy(caster, target)
            CAVALCADE, APPUI, REUCHE ->
                target != null && target !== caster && !target.isDead()
            TORTORUGA ->
                target != null && !target.isDead() && target.getTeam() == caster.getTeam()
            CABRIOLE, DEBANDADE ->
                canLandOrResolveSymmetry(caster.getFight()!!, caster, cell, spellId == CABRIOLE)
            FOUGUE ->
                target != null && !target.isDead()
            TRANSE ->
                PathFinding.getDistanceBetween(caster.getFight()!!.getMap(), caster.getCell()!!.getId(), cell.getId()) <= 1
            GRIMACE ->
                canCastGrimace(caster, cell)
            CARNAVALO ->
                isLivingTarget(caster, target)
            else -> false
        }
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        if (fight == null || caster == null || cell == null || !isSupportedSpell(spellId)) {
            return
        }
        val data = ZobalRuntimeData.rank(spellId, grade)
            ?: throw IllegalStateException("Rang Zobal absent pour alias=" + spellId + " grade=" + grade)
        when (spellId) {
            BRINCADEIRA -> applyBrincadeira(fight, caster, cell, data, critical)
            CATALEPSIE -> applyCatalepsie(fight, caster, data, critical)
            PARAFUSO -> applyParafuso(fight, caster, cell, data, critical)
            CAVALCADE -> applyCavalcade(fight, caster, cell, data, critical)
            MASQUE_INTREPIDE -> ZobalMaskManager.INSTANCE.setMask(fight, caster, ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE, grade, data)
            PLASTRON -> applyAreaShield(fight, caster, caster.getCell(), data, critical, 3, PLASTRON)
            APPUI -> applyAppui(fight, caster, cell, data, critical)
            MASQUE_PLEUTRE -> ZobalMaskManager.INSTANCE.setMask(fight, caster, ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE, grade, data)
            PONTEIRA -> applyDamageAndBuff(fight, caster, cell.getFirstFighter(), cell, data, critical, 96, 145)
            MASQUE_PSYCHOPATHE -> ZobalMaskManager.INSTANCE.setMask(fight, caster, ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE, grade, data)
            FURIA -> applyFuria(fight, caster, cell, data, critical)
            TORTORUGA -> applySingleShield(caster, cell.getFirstFighter(), data, critical, TORTORUGA)
            CABRIOLE -> applyCabriole(fight, caster, cell, data, critical)
            DEBANDADE -> applyDebandade(fight, caster, cell, data)
            INFERNO -> applyInferno(fight, caster, cell, data, critical)
            REUCHE -> moveCasterToward(fight, caster, cell.getFirstFighter(), value(data, 1042, critical, 1))
            APATHIE -> applyApathie(fight, caster, cell, data, critical)
            BOLICHE -> applyBoliche(fight, caster, cell, data, critical)
            FOUGUE -> applyFougue(fight, caster, cell.getFirstFighter())
            TRANSE -> applyTranse(fight, caster, data, critical)
            GRIMACE -> applyGrimace(fight, caster, cell, grade)
            CARNAVALO -> applyCarnavalo(fight, caster, cell, data, critical)
            else -> throw IllegalStateException("Sort Zobal sans route métier : " + spellId)
        }
    }

    private fun applyBrincadeira(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        direct(fight, caster, target, cell, BRINCADEIRA, data.grade, data.firstEffect(99, critical), 99, critical)
        direct(fight, caster, target, cell, BRINCADEIRA, data.grade, data.firstEffect(116, critical), 116, critical)
    }

    private fun applyCatalepsie(fight: Fight, caster: Fighter, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val steal = data.firstEffect(92, critical)
        val flee = data.firstEffect(754, critical)
        for (target in fightersInCross(fight, caster.getCell(), Math.max(1, steal?.param1 ?: 1))) {
            if (!isEnemy(caster, target)) continue
            direct(fight, caster, target, caster.getCell()!!, CATALEPSIE, data.grade, steal, 92, critical)
            if (flee != null) target!!.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, -Math.abs(flee.min()), Math.max(1, flee.duration), caster, CATALEPSIE)
        }
    }

    private fun applyParafuso(fight: Fight, caster: Fighter, center: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val steal = data.firstEffect(91, critical)
        val pull = value(data, 6, critical, 1)
        for (target in fightersInRadius(fight, center, 1)) {
            if (!isEnemy(caster, target)) continue
            direct(fight, caster, target, center, PARAFUSO, data.grade, steal, 91, critical)
            applyMovementPrimitive(fight, caster, target, center, PARAFUSO, data.grade, 6, pull)
        }
    }

    private fun applyCavalcade(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        moveCasterToward(fight, caster, target, value(data, 1042, critical, 4))
        if (isEnemy(caster, target)) direct(fight, caster, target, cell, CAVALCADE, data.grade, data.firstEffect(98, critical), 98, critical)
    }

    private fun applyAppui(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        val away = value(data, 1041, critical, 2)
        moveCasterAway(fight, caster, if (target == null) cell else target.getCell(), away)
        if (isEnemy(caster, target)) {
            for (effectId in intArrayOf(99, 97, 96, 98)) {
                direct(fight, caster, target, cell, APPUI, data.grade, data.firstEffect(effectId, critical), effectId, critical)
            }
        }
        if (target != null && target !== caster && !target.isDead()) {
            applyMovementPrimitive(fight, caster, target, caster.getCell(), APPUI, data.grade, 5, value(data, 5, critical, 3))
        }
    }

    private fun applyDamageAndBuff(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                   data: ZobalRuntimeData.RankData, critical: Boolean, damageId: Int, buffId: Int) {
        direct(fight, caster, target, cell, PONTEIRA, data.grade, data.firstEffect(damageId, critical), damageId, critical)
        direct(fight, caster, target, cell, PONTEIRA, data.grade, data.firstEffect(buffId, critical), buffId, critical)
    }

    private fun applyFuria(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        direct(fight, caster, target, cell, FURIA, data.grade, data.firstEffect(97, critical), 97, critical)
        val power = data.firstEffect(112, critical)
        if (power != null) direct(fight, caster, caster, caster.getCell()!!, FURIA, data.grade, power, 112, critical)
    }

    private fun applySingleShield(caster: Fighter, target: Fighter?, data: ZobalRuntimeData.RankData, critical: Boolean, spellId: Int) {
        if (target == null) return
        val percent = shieldPercentForTarget(data, critical, target)
        val duration = shieldDuration(data, critical)
        target.addDemonisShieldLevelPercent(percent, duration, caster, spellId)
    }

    private fun applyAreaShield(fight: Fight, caster: Fighter, center: GameCase?, data: ZobalRuntimeData.RankData,
                                critical: Boolean, radius: Int, spellId: Int) {
        for (target in fightersInRadius(fight, center, radius)) {
            if (target!!.getTeam() != caster.getTeam() || target.isDead()) continue
            applySingleShield(caster, target, data, critical, spellId)
        }
    }

    private fun applyCabriole(fight: Fight, caster: Fighter, requested: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val destination = resolveCabrioleDestination(fight, caster, requested) ?: return
        teleport(fight, caster, destination)
        val damage = data.firstEffect(98, critical)
        for (target in fightersInRadius(fight, destination, 1)) {
            if (isEnemy(caster, target)) direct(fight, caster, target, destination, CABRIOLE, data.grade, damage, 98, critical)
        }
    }

    private fun applyDebandade(fight: Fight, caster: Fighter, destination: GameCase, data: ZobalRuntimeData.RankData) {
        teleport(fight, caster, destination)
        val mp = data.firstEffect(128, false)
        if (mp != null) direct(fight, caster, caster, caster.getCell()!!, DEBANDADE, data.grade, mp, 128, false)
    }

    private fun applyInferno(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        if (isEnemy(caster, target)) direct(fight, caster, target, cell, INFERNO, data.grade, data.firstEffect(99, critical), 99, critical)
        val power = data.firstEffect(138, critical)
        if (power != null) direct(fight, caster, caster, caster.getCell()!!, INFERNO, data.grade, power, 138, critical)
    }

    private fun applyApathie(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        direct(fight, caster, target, cell, APATHIE, data.grade, data.firstEffect(97, critical), 97, critical)
        val mpLoss = data.firstEffect(1080, critical)
        if (mpLoss != null) Effect.applyDemonisDirectEffect(fight, caster, target, cell, APATHIE, data.grade,
                EffectConstant.STATS_REM_PM, mpLoss.min(), mpLoss.max(), -1, Math.max(1, mpLoss.duration), critical)
    }

    private fun applyBoliche(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        moveCasterToward(fight, caster, target, value(data, 1042, critical, 3))
        if (isEnemy(caster, target)) {
            direct(fight, caster, target, cell, BOLICHE, data.grade, data.firstEffect(96, critical), 96, critical)
        }
        if (target != null && target !== caster && !target.isDead()) {
            applyMovementPrimitive(fight, caster, target, caster.getCell(), BOLICHE, data.grade, 5, value(data, 5, critical, 3))
        }
    }

    private fun applyFougue(fight: Fight, caster: Fighter, target: Fighter?) {
        if (target == null) return
        val state = if (target.getTeam() == caster.getTeam())
            ModernClassEffectRegistry.STATE_ZOBAL_UNTACKLABLE
        else
            ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE
        target.setState(state, 1)
        target.addBuff(950, state, 1, state, -1, -1, false, FOUGUE, caster, true)
        ModernStateProtocol.send(fight, caster, target, FOUGUE, state, true)
    }

    private fun applyTranse(fight: Fight, caster: Fighter, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val sacrifice = data.firstEffect(1048, critical) ?: return
        val percent = Math.max(0, Math.min(99, sacrifice.min()))
        val current = Math.max(1, caster.getPdv())
        val removed = calculateTranseRemovedHp(current, percent)
        if (removed > 0) {
            caster.removePdv(caster, removed)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster.getId().toString() + "", caster.getId().toString() + ",-" + removed)
            caster.addBuff(ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE, removed, Math.max(1, sacrifice.duration),
                    removed, -1, -1, true, TRANSE, caster, true)
        }
        applyAreaShield(fight, caster, caster.getCell(), data, critical, 1, TRANSE)
    }

    @JvmStatic
    fun applyPortalGrimace(fight: Fight, caster: Fighter, cell: GameCase, grade: Int) {
        if (PortalRuntimeData.rank(GRIMACE, grade) == null) throw IllegalArgumentException("Unknown Portal Grimace rank")
        applyGrimace(fight, caster, cell, grade)
    }

    fun registerPortalGrimace(fight: Fight, owner: Fighter, grimace: Fighter, grade: Int) {
        val state = state(fight, true)!!
        grimace.setDemonisBusinessType(BUSINESS_GRIMACE)
        state.grimaceByOwner[owner.getId()] = grimace.getId()
        state.grimaceGrade[grimace.getId()] = grade
    }

    private fun applyGrimace(fight: Fight, caster: Fighter, cell: GameCase, grade: Int) {
        state(fight, true)
        val existing = findGrimace(fight, caster)
        if (existing != null && !existing.isDead()) {
            teleport(fight, existing, cell)
            return
        }
        if (caster.getPlayer() == null || !cell.getFighters().isEmpty()) return
        val template = World.world.getMonstre(GRIMACE_VISUAL_TEMPLATE)
            ?: throw IllegalStateException("Template visuel Grimace 211 absent.")
        // 2.68 monster5152 ranks1/3: fuente HP=100% summoner base HP,
        // AP6, MP4/6, resistance20%. The Retro shell supplies visuals only.
        val baseHp = Math.max(1, caster.getDemonisBasePdvMax() - caster.getPlayer()!!.getTotalStatsWithoutFightBuffs().getEffect(125))
        val mobGrade = Monster.MobGrade(template, 1, caster.getLvl(), 6, if (grade == 1) 4 else 6,
                "0;0;0;0;0;0;0", "20,20,20,20,20", "0;0;0;1", "", baseHp, 0, 0, 0)
        mobGrade.setInFightID(fight.getNextLowerFighterGuid())
        mobGrade.stats.clear()
        mobGrade.stats[111] = 6
        mobGrade.stats[128] = if (grade == 1) 4 else 6
        for (id in intArrayOf(210, 211, 212, 213, 214)) mobGrade.stats[id] = 20
        mobGrade.spells.clear()

        val grimace = ModernInvocationControl.createSourceDefined(fight, caster, mobGrade,
                "Masque Grimaçant", GRIMACE_VISUAL_GFX, BUSINESS_GRIMACE)!!
        grimace.setCell(cell)
        cell.addFighter(grimace)
        grimace.fullPdv()
        fight.getOrderPlaying().add(fight.getOrderPlaying().indexOf(caster) + 1, grimace)
        fight.addFighterInTeam(grimace, caster.getTeam())
        caster.nbrInvoc++
        registerPortalGrimace(fight, caster, grimace, grade)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, caster.getId().toString() + "", grimace.getGmPacket('+', true).substring(3))
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.getId().toString() + "", fight.getGTL())
        onMaskChanged(fight, caster, ZobalMaskManager.INSTANCE.getCurrentMask(caster))
    }

    private fun applyCarnavalo(fight: Fight, caster: Fighter, cell: GameCase, data: ZobalRuntimeData.RankData, critical: Boolean) {
        val target = cell.getFirstFighter()
        val intrepide = caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE)
        val pleutre = caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE)
        val psycho = caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE)

        val shields = data.effectsById(1020, critical)
        if (!shields.isEmpty()) {
            val percent = if (intrepide) maxMin(shields) else minMin(shields)
            caster.addDemonisShieldLevelPercent(percent, Math.max(1, shields[0].duration), caster, CARNAVALO)
        }
        val bestDamage = data.effectsById(2822, critical)
        if (!bestDamage.isEmpty() && isEnemy(caster, target)) {
            val chosen = if (psycho) maxDamage(bestDamage) else minDamage(bestDamage)
            val effectId = bestElementEffect(caster)
            Effect.applyDemonisDirectEffect(fight, caster, target, cell, CARNAVALO, data.grade, effectId,
                    chosen.min(), chosen.max(), -1, 0, critical)
        }
        val pushes = data.effectsById(5, critical)
        if (!pushes.isEmpty() && target != null) {
            val distance = if (pleutre) maxMin(pushes) else minMin(pushes)
            applyMovementPrimitive(fight, caster, target, caster.getCell(), CARNAVALO, data.grade, 5, distance)
        }
    }

    @JvmStatic
    fun onMaskChanged(fight: Fight?, owner: Fighter?, stateId: Int) {
        if (fight == null || owner == null) return
        LaunchedSpell.reduceCooldown(owner, CARNAVALO, 1, 0)
        val grimace = findGrimace(fight, owner)
        if (grimace == null || grimace.isDead() || grimace.getCell() == null) return
        grimace.removeZobalModifiersFromSpell(GRIMACE)
        grimace.removeZobalMaskBuffs(GRIMACE)
        val state = state(fight, false)
        val grade = state?.grimaceGrade?.get(grimace.getId()) ?: 1
        val data = PortalRuntimeData.rank(GRIMACE, grade) ?: return
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE) {
            val radius = 3 // DofusDB semantic Grimace 13424, Q3.
            val distance = ZobalPortalSupport.value(data.normalEffects, "Attire de ", " case")
            for (target in fightersInCross(fight, grimace.getCell(), radius)) {
                if (target === grimace || target!!.isDead()) continue
                applyMovementPrimitive(fight, grimace, target, grimace.getCell(), GRIMACE, grade, 6, distance)
            }
        } else if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE) {
            val mp = ZobalPortalSupport.value(data.normalEffects, "", " PM")
            Effect.applyDemonisDirectEffect(fight, owner, grimace, grimace.getCell(), GRIMACE, grade,
                    EffectConstant.STATS_ADD_PM, mp, mp, -1, -1, false)
        } else if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE) {
            val radius = 1 // Semantic Grimace 13424, Q1.
            val distance = ZobalPortalSupport.value(data.normalEffects, "Repousse de ", " case")
            for (target in fightersInCross(fight, grimace.getCell(), radius)) {
                if (target === grimace || target!!.isDead()) continue
                applyMovementPrimitive(fight, grimace, target, grimace.getCell(), GRIMACE, grade, 5, distance)
            }
        }
    }

    @JvmStatic
    fun onTackleFailure(fight: Fight?, mover: Fighter?, tackler: Fighter?) {
        if (fight == null || mover == null || tackler == null || !tackler.hasDemonisBusinessType(BUSINESS_GRIMACE)) return
        val owner = tackler.getInvocator()
        if (owner == null || owner.isDead() || mover.getTeam() == tackler.getTeam()) return
        val state = state(fight, false)
        val grade = state?.grimaceGrade?.get(tackler.getId()) ?: 1
        val data = PortalRuntimeData.rank(GRIMACE, grade) ?: return
        val percent = ZobalPortalSupport.value(data.normalEffects, "Bouclier : ", "% du niveau")
        val duration = 2 // Semantic Grimace 13424: tacle-triggered escudo.
        tackler.addDemonisShieldLevelPercent(percent, duration, owner, GRIMACE)
        owner.addDemonisShieldLevelPercent(percent, duration, owner, GRIMACE)
    }

    /**
     * Calcula los PV temporalmente quitados por Transe sin permitir de matar el lanzador.
     */
    @JvmStatic
    fun calculateTranseRemovedHp(currentHp: Int, percent: Int): Int {
        val current = Math.max(0, currentHp)
        if (current <= 1) return 0
        val safePercent = Math.max(0, Math.min(99, percent))
        return Math.min(current - 1, Math.floor(current * (safePercent / 100.0)).toInt())
    }

    /**
     * Vuelve la parte de daños transférée de Grimace hacia su propietario.
     */
    @JvmStatic
    fun grimaceSharedDamage(incomingDamage: Int): Int {
        return Math.max(0, incomingDamage) * GRIMACE_SHARE_PERCENT / 100
    }

    /**
     * Vuelve la parte de daños conservée por Grimace después comparte.
     */
    @JvmStatic
    fun grimaceRetainedDamage(incomingDamage: Int): Int {
        val incoming = Math.max(0, incomingDamage)
        return incoming - grimaceSharedDamage(incoming)
    }

    @JvmStatic
    fun shareIncomingDamage(target: Fighter?, source: Fighter?, incomingDamage: Int): Int {
        if (target == null || incomingDamage <= 0 || target.getFight() == null || DAMAGE_SHARE_GUARD.get()) return incomingDamage
        val partner = damageSharePartner(target)
        if (partner == null || partner.isDead() || partner.getFight() !== target.getFight()) return incomingDamage
        val shared = grimaceSharedDamage(incomingDamage)
        if (shared <= 0) return incomingDamage
        val retained = grimaceRetainedDamage(incomingDamage)
        DAMAGE_SHARE_GUARD.set(true)
        try {
            var partnerDamage = Math.min(shared, Math.max(0, partner.getPdv()))
            val absorbed = partner.consumeDemonisShield(partnerDamage)
            partnerDamage -= absorbed
            if (absorbed > 0) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(target.getFight()!!, 7, EffectConstant.EFFECTID_REDUCEDAMAGE,
                        (if (source == null) target.getId().toString() else source.getId().toString()) + "", partner.getId().toString() + "," + absorbed)
            }
            if (partnerDamage > 0) {
                partner.removePdv(if (source == null) target else source, partnerDamage)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(target.getFight()!!, 7, 100,
                        (if (source == null) target.getId().toString() else source.getId().toString()) + "", partner.getId().toString() + ",-" + partnerDamage)
                if (partner.getPdv() <= 0 && !partner.isDead()) {
                    partner.setPdv(0)
                    target.getFight()!!.onFighterDie(partner, if (source == null) target else source)
                }
            }
        } finally {
            DAMAGE_SHARE_GUARD.set(false)
        }
        return if (target.isDead()) 0 else retained
    }

    @JvmStatic
    fun onFighterDeath(fight: Fight?, target: Fighter?) {
        if (fight == null || target == null) return
        val state = state(fight, false) ?: return
        if (target.hasDemonisBusinessType(BUSINESS_GRIMACE)) {
            val owner = target.getInvocator()
            if (owner != null) {
                state.grimaceByOwner.remove(owner.getId())
                val grade = state.grimaceGrade[target.getId()] ?: 1
                if (!owner.isDead()) {
                    forceCooldown(owner, GRIMACE, grade, 2)
                }
                restoreGrimaceControl(owner, target, state)
            }
            if (state.grimaceGrade.remove(target.getId()) != null && owner != null && owner.nbrInvoc > 0) owner.nbrInvoc--
        } else {
            val grimaceId = state.grimaceByOwner.remove(target.getId())
            if (grimaceId != null) state.grimaceGrade.remove(grimaceId)
        }
        target.clearZobalRuntimeState()
    }

    @JvmStatic
    fun cleanupFight(fight: Fight?) {
        if (fight == null) return
        val state = state(fight, false)
        for (fighter in ArrayList(fight.getFighters(3))) {
            if (fighter == null) continue
            if (state != null && fighter.getPlayer() != null && state.grimaceByOwner.containsKey(fighter.getId())) {
                val grimace = findGrimace(fight, fighter)
                restoreGrimaceControl(fighter, grimace, state)
            }
            fighter.clearZobalRuntimeState()
        }
        STATES.remove(fight)
    }

    private fun restoreGrimaceControl(owner: Fighter?, grimace: Fighter?, state: FightState?) {
        if (owner == null || owner.getPlayer() == null || state == null) return
        if (grimace != null && grimace.getPlayer() != null) {
            grimace.getPlayer()?.let { owner.getPlayer()!!.getAllCompagnons().remove(it) }
        }
    }

    @JvmStatic
    fun findGrimace(fight: Fight, owner: Fighter?): Fighter? {
        val state = state(fight, false)
        if (state == null || owner == null) return null
        val id = state.grimaceByOwner[owner.getId()] ?: return null
        for (fighter in fight.getFighters(3)) if (fighter != null && fighter.getId() == id) return fighter
        return null
    }

    private fun damageSharePartner(target: Fighter): Fighter? {
        // El contrato physique décrit el comparte de daños sufridos por el Máscara hacia su invocateur, no el inverso.
        return if (target.hasDemonisBusinessType(BUSINESS_GRIMACE)) target.getInvocator() else null
    }

    private fun forceCooldown(owner: Fighter, spellId: Int, grade: Int, cooldown: Int) {
        if (LaunchedSpell.forceCooldown(owner, spellId, cooldown)) return
        if (World.world.getSort(spellId) == null) return
        val spellGrade = World.world.getSort(spellId)!!.getStatsByLevel(Math.max(1, grade)) ?: return
        owner.addLaunchedSort(null, spellGrade, owner)
        LaunchedSpell.forceCooldown(owner, spellId, cooldown)
    }

    fun resolveGrade(caster: Fighter?, spellId: Int): Int {
        if (caster != null && caster.getPlayer() != null) {
            val grade = caster.getPlayer()!!.getSortStatBySortIfHas(spellId)
            if (grade != null) {
                return Math.max(1, grade.level)
            }
        }
        return 1
    }

    private fun matchesCriterion(caster: Fighter, criterion: String?): Boolean {
        var maskState = 0
        if (caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE)) maskState = ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE
        else if (caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE)) maskState = ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE
        else if (caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE)) maskState = ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE
        return matchesMaskCriterion(criterion, maskState, caster.haveState(EffectConstant.ETAT_PESANTEUR))
    }

    /**
     * Evalúa la parte máscara/gravedad de critères del runtime Zobal sin depender de una instancia de combate.
     */
    @JvmStatic
    fun matchesMaskCriterion(criterion: String?, maskState: Int, gravity: Boolean): Boolean {
        if (criterion == null || criterion.trim().isEmpty()) return true
        val intrepide = maskState == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE
        val pleutre = maskState == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE
        val psycho = maskState == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE
        if (criterion.contains("HS=98|HS=100")) return intrepide || pleutre
        if (criterion.contains("HS=98|HS=99")) return intrepide || psycho
        if (criterion.contains("HS=98") && !intrepide) return false
        if (criterion.contains("HS=100") && !pleutre) return false
        if (criterion.contains("HS=99") && !psycho) return false
        return !criterion.contains("HS!7") || !gravity
    }

    private fun canCastGrimace(caster: Fighter, cell: GameCase): Boolean {
        val existing = findGrimace(caster.getFight()!!, caster)
        if (existing != null && !existing.isDead()) return canLand(caster.getFight(), cell, existing)
        return canLand(caster.getFight(), cell, null) && PathFinding.getDistanceBetween(caster.getFight()!!.getMap(), caster.getCell()!!.getId(), cell.getId()) == 1
    }

    private fun canLandOrResolveSymmetry(fight: Fight, caster: Fighter, cell: GameCase, symmetry: Boolean): Boolean {
        if (canLand(fight, cell, caster)) return true
        return symmetry && resolveCabrioleDestination(fight, caster, cell) != null
    }

    private fun canLand(fight: Fight?, cell: GameCase?, moving: Fighter?): Boolean {
        if (fight == null || cell == null || !cell.isWalkable(false)) return false
        val occupant = cell.getFirstFighter()
        return occupant == null || occupant === moving
    }

    private fun resolveCabrioleDestination(fight: Fight, caster: Fighter, requested: GameCase?): GameCase? {
        if (canLand(fight, requested, caster)) return requested
        if (requested == null || requested.getFirstFighter() == null) return null
        val symmetricId = PathFinding.newCaseAfterPush(fight, caster.getCell()!!, requested, 1)
        if (symmetricId <= 0) return null
        val symmetric = fight.getMap().getCase(symmetricId)
        return if (canLand(fight, symmetric, caster)) symmetric else null
    }

    /**
     * Avanza el lanzador hacia su objetivo sin intentar de occuper la celda ya ocupada por aquella-ci.
     * La distancia réellement parcourue es limitada a la celda adyacente a la objetivo y réduite
     * progresivamente si un obstáculo interrompt el déplacement.
     */
    private fun moveCasterToward(fight: Fight?, caster: Fighter?, target: Fighter?, distance: Int) {
        if (fight == null || caster == null || caster.getCell() == null || target == null || target.getCell() == null || distance <= 0) {
            return
        }
        val currentDistance = PathFinding.getDistanceBetween(fight.getMap(), caster.getCell()!!.getId(), target.getCell()!!.getId())
        val maxSteps = calculateApproachDistance(distance, currentDistance)
        for (steps in maxSteps downTo 1) {
            val newCellId = PathFinding.newCaseAfterPush(fight, target.getCell()!!, caster.getCell()!!, -steps)
            if (newCellId > 0) {
                relocateIfFree(fight, caster, newCellId)
                return
            }
        }
    }

    /**
     * Calcula el número máximo de celdas parcourables hacia una objetivo en conservant una celda
     * distinta para el lanzador y la objetivo. Esta regla pure es compartida con los self-tests B1.
     */
    @JvmStatic
    fun calculateApproachDistance(requestedDistance: Int, currentDistance: Int): Int {
        if (requestedDistance <= 0 || currentDistance <= 1) {
            return 0
        }
        return Math.min(requestedDistance, currentDistance - 1)
    }

    private fun moveCasterAway(fight: Fight, caster: Fighter, from: GameCase?, distance: Int) {
        if (from == null || distance <= 0) return
        val newCellId = PathFinding.newCaseAfterPush(fight, from, caster.getCell()!!, distance)
        relocateIfFree(fight, caster, newCellId)
    }

    private fun relocateIfFree(fight: Fight, fighter: Fighter, newCellId: Int) {
        if (newCellId <= 0) return
        val destination = fight.getMap().getCase(newCellId)
        if (!canLand(fight, destination, fighter)) return
        teleport(fight, fighter, destination)
    }

    private fun teleport(fight: Fight, fighter: Fighter, destination: GameCase?) {
        if (!canLand(fight, destination, fighter) || fighter.getCell() == null || fighter.getCell()!!.getId() == destination!!.getId()) return
        fighter.getCell()!!.removeFighter(fighter)
        fighter.setCell(destination)
        destination.addFighter(fighter)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, fighter.getId().toString() + "", fighter.getId().toString() + "," + destination.getId())
    }

    private fun applyMovementPrimitive(fight: Fight, caster: Fighter, target: Fighter?, center: GameCase?,
                                       spellId: Int, grade: Int, effectId: Int, distance: Int) {
        if (target == null || distance <= 0) return
        Effect.applyDemonisDirectEffect(fight, caster, target, center, spellId, grade, effectId,
                distance, distance, -1, 0, false)
    }

    private fun direct(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase, spellId: Int, grade: Int,
                       data: ZobalRuntimeData.EffectData?, retroEffectId: Int, critical: Boolean) {
        if (data == null || target == null || target.isDead()) return
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellId, grade, retroEffectId,
                data.min(), data.max(), -1,
                Effect.demonisModernRuntimeDuration(retroEffectId, data.duration), critical)
    }

    private fun value(data: ZobalRuntimeData.RankData, effectId: Int, critical: Boolean, fallback: Int): Int {
        val effect = data.firstEffect(effectId, critical)
        return if (effect == null) fallback else Math.max(0, effect.min())
    }

    private fun shieldPercentForTarget(data: ZobalRuntimeData.RankData, critical: Boolean, target: Fighter): Int {
        val values = data.effectsById(1020, critical)
        if (values.isEmpty()) return 0
        if (target.isInvocation() && values.size > 1) return minMin(values)
        return maxMin(values)
    }

    private fun shieldDuration(data: ZobalRuntimeData.RankData, critical: Boolean): Int {
        val values = data.effectsById(1020, critical)
        return if (values.isEmpty()) 1 else Math.max(1, values[0].duration)
    }

    private fun minMin(values: List<ZobalRuntimeData.EffectData>): Int {
        var result = Int.MAX_VALUE
        for (value in values) result = Math.min(result, value.min())
        return if (result == Int.MAX_VALUE) 0 else result
    }

    private fun maxMin(values: List<ZobalRuntimeData.EffectData>): Int {
        var result = 0
        for (value in values) result = Math.max(result, value.min())
        return result
    }

    private fun minDamage(values: List<ZobalRuntimeData.EffectData>): ZobalRuntimeData.EffectData {
        var best = values[0]
        for (value in values) if (value.min() < best.min()) best = value
        return best
    }

    private fun maxDamage(values: List<ZobalRuntimeData.EffectData>): ZobalRuntimeData.EffectData {
        var best = values[0]
        for (value in values) if (value.min() > best.min()) best = value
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

    private fun isEnemy(caster: Fighter, target: Fighter?): Boolean {
        return target != null && !target.isDead() && target.getTeam() != caster.getTeam()
    }

    private fun isLivingTarget(caster: Fighter, target: Fighter?): Boolean {
        return target != null && target !== caster && !target.isDead()
    }

    private fun fightersInRadius(fight: Fight?, center: GameCase?, radius: Int): MutableList<Fighter?> {
        val result = ArrayList<Fighter?>()
        if (fight == null || center == null) return result
        for (fighter in fight.getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.getCell() == null) continue
            if (PathFinding.getDistanceBetween(fight.getMap(), center.getId(), fighter.getCell()!!.getId()) <= radius) result.add(fighter)
        }
        return result
    }

    private fun fightersInCross(fight: Fight?, center: GameCase?, radius: Int): MutableList<Fighter?> {
        val result = ArrayList<Fighter?>()
        if (fight == null || center == null) return result
        val origin = GameCase.getCaseCoordonnee(fight.getMap(), center.getId())
        for (fighter in fight.getFighters(3)) {
            if (fighter == null || fighter.isDead() || fighter.getCell() == null) continue
            val point = GameCase.getCaseCoordonnee(fight.getMap(), fighter.getCell()!!.getId())
            val aligned = origin.x == point.x || origin.y == point.y
            if (aligned && PathFinding.getDistanceBetween(fight.getMap(), center.getId(), fighter.getCell()!!.getId()) <= radius) result.add(fighter)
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

    private class FightState {
        val grimaceByOwner = HashMap<Int, Int>()
        val grimaceGrade = HashMap<Int, Int>()
    }
}
