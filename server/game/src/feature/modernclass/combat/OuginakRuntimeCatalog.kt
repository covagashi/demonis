/*
Versión: 1.0.121-r149
Author: Demonis contributor
Script/File: OuginakRuntimeCatalog.java
Descripción: Runtime oficio dedicado Ouginak con Flair resuelto alrededor de la Proie y curación direct de Apaisement.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import feature.dualclass.ClassOwnership
import feature.modernclass.ModernClassRegistry
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import client.teleport

object OuginakRuntimeCatalog {
    const val BUSINESS_ROQUET = "OUGINAK_ROQUET_R147"
    val ROQUET_GFX = ModernClassVisualRegistry.OUGINAK_ROQUET

    @JvmStatic
    fun isOuginakAlias(spellId: Int): Boolean {
        return OuginakRuntimeData.isAlias(spellId)
    }

    @JvmStatic
    fun isSupportedSpell(spellId: Int): Boolean {
        return isOuginakAlias(spellId)
    }

    @JvmStatic
    fun supportedCount(): Int {
        return OuginakRuntimeData.spellCount()
    }

    @JvmStatic
    fun guardedCount(): Int {
        return 0
    }

    @JvmStatic
    fun canCast(caster: Fighter?, spellId: Int, cell: GameCase?): Boolean {
        if (caster == null || caster.getFight() == null || caster.getPlayer() == null || cell == null
                || !ClassOwnership.matches(caster, ModernClassRegistry.OUGINAK) || !isSupportedSpell(spellId)) return false
        val target = cell.getFirstFighter()
        val bestial = caster.haveState(DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE)
        val rage = PortalMechanicStateManager.INSTANCE.rage(caster.getFight(), caster)
        if ((spellId == 26008 || spellId == 26006 || spellId == 26022) && rage <= 0 && !bestial) return false
        if (bestial && spellId == 26034) return false
        if (bestial && isOffensive(spellId) && !isBestialRangeExempt(spellId) && caster.getCell() != null
                && PathFinding.getDistanceBetween(caster.getFight()!!.getMap(), caster.getCell()!!.getId(), cell.getId()) > 2) return false
        if (spellId == 26037) return isEnemy(caster, target)
        if (spellId == 26026) return target == null && cell.isWalkable(true)
        if (spellId == 26034 || spellId == 26006) return isAlly(caster, target)
        if (spellId == 26002) return target != null && !target.isDead()
        if (spellId == 26016) return target != null && !target.isDead() && target !== caster
        if (spellId == 26007) return target === caster || (target != null && PortalMechanicStateManager.INSTANCE.isPrey(caster.getFight(), target))
        if (spellId == 26022) {
            val prey = PortalMechanicStateManager.INSTANCE.preyOf(caster.getFight(), caster)
            return prey != null && !prey.isDead() && prey.getCell() != null
                    && !caster.haveState(6) && !caster.haveState(7)
                    && OuginakPortalRuntime.flair(caster.getFight(), prey, cell) != null
        }
        if (spellId == 26008 || spellId == 26042) return cell.getId() == caster.getCell()!!.getId()
        if (spellId == 26005 || spellId == 26042 || spellId == 26033) return true
        return !isOffensive(spellId) || (target != null && !target.isDead())
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = OuginakRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || cell == null || data == null || caster.getPlayer() == null
                || !ClassOwnership.matches(caster, ModernClassRegistry.OUGINAK)) return
        OuginakPortalRuntime.apply(fight, caster, cell, data, critical)
    }

    private fun applyLegacy(fight: Fight?, caster: Fighter?, cell: GameCase?, spellId: Int, grade: Int, critical: Boolean) {
        val data = OuginakRuntimeData.rank(spellId, grade)
        if (fight == null || caster == null || cell == null || data == null || caster.getPlayer() == null
                || !ClassOwnership.matches(caster, ModernClassRegistry.OUGINAK)) return
        val target = cell.getFirstFighter()
        when (spellId) {
            26029 -> applyMolosse(fight, caster, target, cell, data, critical)
            26032 -> applyStackingAttack(fight, caster, target, cell, data, critical)
            26014 -> applySimpleAttack(fight, caster, target, cell, data, critical, true)
            26043 -> applyTraque(fight, caster, target, cell, data, critical)
            26037 -> applyPrey(fight, caster, target, data)
            26016 -> applyConvergence(fight, caster, target, cell, data)
            26026 -> applyLanceRoquet(fight, caster, cell, data.grade)
            26005 -> applyAmarok(fight, caster, cell, data, critical)
            26017 -> applyCubitus(fight, caster, target, cell, data, critical)
            26008 -> applyArcanin(fight, caster, data)
            26038 -> applyRabattage(fight, caster, target, cell, data, critical)
            26012 -> applyStackingAttack(fight, caster, target, cell, data, critical)
            26034 -> applyPelage(fight, caster, target, data)
            26015 -> applyChasse(fight, caster, target, cell, data, critical)
            26042 -> applyTibia(fight, caster, cell, data, critical)
            26006 -> applyApaisement(fight, caster, target, data)
            26020 -> applyDogue(fight, caster, target, cell, data, critical)
            26033 -> applyPanique(fight, caster, cell, data)
            26002 -> applyAboiement(fight, caster, target, data)
            26027 -> applyLimier(fight, caster, target, cell, data, critical)
            26022 -> applyFlair(fight, caster, cell, data)
            26007 -> applyPackCall(fight, caster, target, cell, data)
            else -> {
            }
        }
    }

    private fun applyMolosse(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                             data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        applyLineContaining(fight, caster, target, cell, data, critical, "dommages Terre")
        PortalMechanicStateManager.INSTANCE.setIncomingMultiplier(fight, caster, 90, 1)
        addRage(fight, caster, 1)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyStackingAttack(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                    data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            PortalMechanicStateManager.INSTANCE.incrementSpellBaseDamage(fight, caster, data.alias,
                    DofusDbFallbackCatalog.baseDamageBonus(data.alias, data.grade), 4, 3)
        }
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applySimpleAttack(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                  data: PortalRuntimeData.RankData, critical: Boolean, rage: Boolean) {
        if (!isEnemy(caster, target)) return
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (line.contains("Rage")) continue
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, line, critical, 0)
        }
        if (rage) addRage(fight, caster, 1)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyTraque(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            applyLineContaining(fight, caster, target, cell, data, critical, "Avance")
        }
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyPrey(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (!isEnemy(caster, target)) return
        PortalMechanicStateManager.INSTANCE.setPrey(fight, caster, target, DofusDbFallbackCatalog.preyHealPercent(data.grade))
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, DofusDbFallbackCatalog.OUGINAK_PREY_STATE, -1)
    }

    private fun applyConvergence(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                 data: PortalRuntimeData.RankData) {
        if (isAlly(caster, target)) applyLineContaining(fight, caster, target, cell, data, false, "Avance")
        else if (isEnemy(caster, target)) applyLineContaining(fight, caster, target, cell, data, false, "Attire")
    }

    private fun applyLanceRoquet(fight: Fight, caster: Fighter, cell: GameCase, grade: Int) {
        val existing = PortalModernRuntimeCatalog.findOwnedBusiness(fight, caster, BUSINESS_ROQUET)
        if (existing != null && !existing.isDead()) return
        PortalModernRuntimeCatalog.spawnShell(fight, caster, cell, "Roquet", ROQUET_GFX, BUSINESS_ROQUET, true, grade)
    }

    private fun applyAmarok(fight: Fight, caster: Fighter, cell: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        for (fighter in PortalModernRuntimeCatalog.fightersInRadius(fight, cell, 1)) {
            if (isAlly(caster, fighter)) PortalMechanicStateManager.INSTANCE.setMeleeResistancePercent(fight, fighter, 10, 1)
            else if (isEnemy(caster, fighter)) applyFirstNumeric(fight, caster, fighter, cell, data, critical)
        }
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyCubitus(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                             data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, "1 PM", false, 0)
        }
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyArcanin(fight: Fight, caster: Fighter, data: PortalRuntimeData.RankData) {
        val power = if (data.grade == 1) 50 else if (data.grade == 2) 70 else 100
        PortalModernRuntimeCatalog.directTimed(fight, caster, caster, caster.getCell(), data.alias, data.grade,
                EffectConstant.STATS_ADD_PERDOM, power, power, 3, false)
        addRage(fight, caster, -1)
    }

    private fun applyRabattage(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                               data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            applyLineContaining(fight, caster, target, cell, data, false, "Vole 2 PM")
        }
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyPelage(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (!isAlly(caster, target)) return
        val shield = if (data.grade == 1) 120 else if (data.grade == 2) 180 else 240
        target!!.addDemonisShieldLevelPercent(shield, 2, caster, data.alias)
        target.addDemonisShieldLevelPercent(shield, 2, caster, data.alias)
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, DofusDbFallbackCatalog.OUGINAK_PELAGE_STATE, 2)
        PortalMechanicStateManager.INSTANCE.markPelage(fight, caster, target)
    }

    private fun applyChasse(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            applyLineContaining(fight, caster, target, cell, data, false, "Avance")
        }
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        applyLineContaining(fight, caster, target, cell, data, false, "Repousse")
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyTibia(fight: Fight, caster: Fighter, center: GameCase,
                           data: PortalRuntimeData.RankData, critical: Boolean) {
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 2)) {
            if (!isEnemy(caster, target)) continue
            applyFirstNumeric(fight, caster, target, center, data, critical)
            applyLineContaining(fight, caster, target, center, data, false, "Repousse")
        }
        addRage(fight, caster, 1)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyApaisement(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (!isAlly(caster, target)) return
        val heal = apaisementHeal(target!!.getPdvMax(), data.grade)
        PortalModernRuntimeCatalog.directTimed(fight, caster, target, target.getCell(), data.alias, data.grade,
                108, heal, heal, 0, false)
        addRage(fight, caster, -1)
        removeBestialForm(fight, caster, data.alias)
    }

    @JvmStatic
    fun apaisementHeal(maximumHp: Int, grade: Int): Int {
        val percent = if (grade <= 1) 11 else if (grade == 2) 13 else 15
        return Math.max(1, Math.round(Math.max(1, maximumHp) * (percent / 100.0)).toInt())
    }

    private fun applyDogue(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                           data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            applyLineContaining(fight, caster, target, cell, data, false, "Fuite")
        }
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyPanique(fight: Fight, caster: Fighter, center: GameCase, data: PortalRuntimeData.RankData) {
        for (target in PortalModernRuntimeCatalog.fightersInRadius(fight, center, 3)) {
            if (target == null || target.isDead() || target.getCell()!!.getId() == center.getId()) continue
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, center, data, "Repousse de 2 case", false, 0)
            if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
                applyLineContaining(fight, caster, target, center, data, false, "-2 PM")
                applyLineContaining(fight, caster, target, center, data, false, "Fuite")
            }
        }
    }

    private fun applyAboiement(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (!isAlly(caster, target)) return
        PortalModernRuntimeCatalog.applyLine(fight, caster, target, target!!.getCell(), data, "2 PM", false, 0)
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, 157, 1)
        PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, DofusDbFallbackCatalog.OUGINAK_ABOIEMENT_STATE, 1)
        PortalMechanicStateManager.INSTANCE.markAboiement(fight, caster, target)
    }

    private fun applyLimier(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        if (!isEnemy(caster, target)) return
        if (PortalMechanicStateManager.INSTANCE.isPrey(fight, target)) {
            for (nearby in PortalModernRuntimeCatalog.fightersInRadius(fight, target!!.getCell(), 3)) {
                if (nearby !== target && nearby != null && !nearby.isDead()) {
                    PortalModernRuntimeCatalog.applyLine(fight, caster, nearby, target.getCell(), data, "Attire de 2 case", false, 0)
                }
            }
        }
        applyFirstNumeric(fight, caster, target, cell, data, critical)
        triggerRoquet(fight, caster, data.grade)
    }

    private fun applyFlair(fight: Fight, caster: Fighter, destination: GameCase, data: PortalRuntimeData.RankData) {
        val prey = PortalMechanicStateManager.INSTANCE.preyOf(fight, caster)
        val resolved = resolveFlairDestination(fight, prey, destination)
        if (resolved != null && PortalModernRuntimeCatalog.teleport(fight, caster, resolved)) addRage(fight, caster, -1)
    }

    private fun resolveFlairDestination(fight: Fight?, prey: Fighter?, requested: GameCase?): GameCase? {
        if (fight == null || prey == null || prey.isDead() || prey.getCell() == null || requested == null) return null
        if (requested.isWalkable(true) && requested.getFighters().isEmpty()
                && PathFinding.getDistanceBetween(fight.getMap(), prey.getCell()!!.getId(), requested.getId()) <= 1) {
            return requested
        }
        val fallback = PortalModernRuntimeCatalog.nearestFreeCell(fight, prey.getCell())
        return if (fallback != null
                && PathFinding.getDistanceBetween(fight.getMap(), prey.getCell()!!.getId(), fallback.getId()) <= 1)
            fallback else null
    }

    private fun applyPackCall(fight: Fight, caster: Fighter, target: Fighter?, center: GameCase,
                              data: PortalRuntimeData.RankData) {
        LaunchedSpell.reduceCooldown(caster, 26026, 1, 0)
        val prey = target != null && PortalMechanicStateManager.INSTANCE.isPrey(fight, target)
        if (target !== caster && !prey) return
        val distance = if (prey) 4 else 2
        for (ally in fight.getFighters(3)) {
            if (!isAlly(caster, ally) || ally === target) continue
            PortalModernRuntimeCatalog.applyLine(fight, caster, ally, center, data, "Attire de $distance case", false, 0)
        }
        if (prey) PortalModernRuntimeCatalog.applyLine(fight, caster, target, center, data, "10% Érosion", false, 0)
    }

    @JvmStatic
    fun addRage(fight: Fight?, caster: Fighter?, delta: Int) {
        OuginakPortalRuntime.addRage(fight, caster, delta)
    }

    private fun addRageLegacy(fight: Fight?, caster: Fighter?, delta: Int) {
        if (fight == null || caster == null || delta == 0) return
        val rage = PortalMechanicStateManager.INSTANCE.addRage(fight, caster, delta)
        if (rage < 3 || delta < 0 || caster.haveState(DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE)) return
        PortalModernRuntimeCatalog.applyState(fight, caster, caster, 23988, DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE, 2)
        PortalModernRuntimeCatalog.applyState(fight, caster, caster, 23988, DofusDbFallbackCatalog.UNTACKLEABLE_STATE, 2)
        PortalModernRuntimeCatalog.applyState(fight, caster, caster, 23988, DofusDbFallbackCatalog.WEAKENED_STATE, 2)
        PortalModernRuntimeCatalog.directTimed(fight, caster, caster, caster.getCell(), 23988, 1,
                EffectConstant.STATS_ADD_PM, 2, 2, 2, false)
        PortalMechanicStateManager.INSTANCE.setOutgoingFinalPercent(fight, caster, 20, 2)
        PortalMechanicStateManager.INSTANCE.clearRage(fight, caster)
    }

    private fun removeBestialForm(fight: Fight, caster: Fighter, spellId: Int) {
        ModernStateProtocol.remove(fight, caster, caster, spellId, DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE)
        ModernStateProtocol.remove(fight, caster, caster, spellId, DofusDbFallbackCatalog.UNTACKLEABLE_STATE)
        ModernStateProtocol.remove(fight, caster, caster, spellId, DofusDbFallbackCatalog.WEAKENED_STATE)
        PortalMechanicStateManager.INSTANCE.clearRage(fight, caster)
    }

    private fun triggerRoquet(fight: Fight, caster: Fighter, grade: Int) {
        val roquet = PortalModernRuntimeCatalog.findOwnedBusiness(fight, caster, BUSINESS_ROQUET)
        val prey = PortalMechanicStateManager.INSTANCE.preyOf(fight, caster)
        if (roquet == null || roquet.isDead() || prey == null || prey.isDead() || roquet.getCell() == null || prey.getCell() == null) return
        var distance = PathFinding.getDistanceBetween(fight.getMap(), roquet.getCell()!!.getId(), prey.getCell()!!.getId())
        if (distance > 1) PortalModernRuntimeCatalog.moveToward(fight, roquet, prey.getCell(), Math.min(4, distance - 1))
        distance = PathFinding.getDistanceBetween(fight.getMap(), roquet.getCell()!!.getId(), prey.getCell()!!.getId())
        if (distance <= 1) {
            val min = 5 + grade * 2
            PortalModernRuntimeCatalog.directTimed(fight, roquet, prey, prey.getCell(), 26026, grade, 95, min, min + 2, 0, false)
        }
    }

    @JvmStatic
    fun isBestialRangeExempt(alias: Int): Boolean {
        return alias == 26017 || alias == 26043 || alias == 26027
    }

    @JvmStatic
    fun areaRadius(alias: Int): Int {
        return if (alias == 26042) 2 else if (alias == 26033) 3 else if (alias == 26005) 1 else 0
    }

    @JvmStatic
    fun hasPreyConditional(alias: Int): Boolean {
        return alias == 26032 || alias == 26043 || alias == 26017 || alias == 26038 || alias == 26012
                || alias == 26015 || alias == 26020 || alias == 26033 || alias == 26027 || alias == 26022 || alias == 26007
    }

    private fun isOffensive(alias: Int): Boolean {
        return alias == 26029 || alias == 26032 || alias == 26014 || alias == 26043 || alias == 26005
                || alias == 26017 || alias == 26038 || alias == 26012 || alias == 26015 || alias == 26042
                || alias == 26020 || alias == 26027
    }

    private fun isEnemy(caster: Fighter?, target: Fighter?): Boolean {
        return caster != null && target != null && !target.isDead() && target.getTeam() != caster.getTeam()
    }

    private fun isAlly(caster: Fighter?, target: Fighter?): Boolean {
        return caster != null && target != null && !target.isDead() && target.getTeam() == caster.getTeam()
    }

    private fun applyFirstNumeric(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                  data: PortalRuntimeData.RankData, critical: Boolean) {
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (line.contains("dommages ") || line.contains(" vol ")) {
                PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, line, critical, 0)
                return
            }
        }
    }

    private fun applyLineContaining(fight: Fight, caster: Fighter, target: Fighter?, cell: GameCase,
                                    data: PortalRuntimeData.RankData, critical: Boolean, fragment: String) {
        val lines = data.effects(critical)
        for (line in lines.map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.contains(fragment)) {
            PortalModernRuntimeCatalog.applyLine(fight, caster, target, cell, data, line, critical, 0)
            return
        }
    }
}
