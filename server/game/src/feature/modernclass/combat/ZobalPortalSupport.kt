package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import feature.dualclass.ClassOwnership
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import java.util.ArrayList
import client.getTotalStats

/**
 * Targeting and duration complements for Portal's flattened Zobal líneas.
 * Valores remain PortalRuntimeData valores. References collected 2026-10-02:
 * api.dofusdb.fr/spells/{13386,13387,13388,13397,13398} (semantic matches).
 * Giny ZoneManager confirms C=lozenge, X=cross, Q=cross without centro.
 * Deliberately does not reactivate the obsoleto Zobal numeric catálogo.
 */
object ZobalPortalSupport {
    @JvmStatic
    fun matchesStates(caster: Fighter?, alias: Int): Boolean {
        if (caster == null) return false
        val mask = ZobalMaskManager.INSTANCE.getCurrentMask(caster)
        val criterion = criterion(alias)
        if (alias == 22041 && caster.haveState(4106)) return false
        return ZobalRuntimeCatalog.matchesMaskCriterion(criterion, mask, caster.haveState(7))
    }

    @JvmStatic
    fun criterion(alias: Int): String {
        return when (alias) {
            22001, 22017 -> "HS=98|HS=100"
            22003, 22005, 22011 -> "HS=98"
            22007, 22031, 22035 -> "HS=98|HS=99"
            22021, 22025, 22029, 22039 -> "HS=99"
            22023, 22033 -> "HS=100"
            22027 -> "HS=100&HS!7"
            else -> ""
        }
    }

    @JvmStatic
    fun canTarget(caster: Fighter, alias: Int, cell: GameCase): Boolean {
        if (!matchesStates(caster, alias)) return false
        val target = cell.getFirstFighter()
        return when (alias) {
            22003, 22009, 22011, 22015, 22019, 22039 -> caster.getCell() != null && cell.getId() == caster.getCell()!!.getId()
            22005 -> cell.isWalkable(true)
            22023 -> target != null && !target.isDead() && target.getTeam() == caster.getTeam()
            22025 -> ZobalPortalOffense.cabrioleDestination(caster.getFight()!!, caster, cell) != null
            22027 -> cell.isWalkable(true) && cell.getFighters().isEmpty()
            22041 -> cell.isWalkable(true) && cell.getFighters().isEmpty()
            22021, 22029 ->
                // Published mín alcance 0: a self-cast applies the personal bonus,
                // while target masks exclude self from daño.
                target != null && !target.isDead()
            else -> target != null && !target.isDead() && target !== caster
        }
    }

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, cell: GameCase,
              data: PortalRuntimeData.RankData, critical: Boolean): Boolean {
        if (data.classId != ModernClassRegistry.ZOBAL) return false
        val mask = PortalModernRuntimeCatalog.zobalMaskState(data.alias)
        if (mask != 0) {
            applyMask(fight, caster, data, mask)
            return true
        }
        if (data.alias == 22011 || data.alias == 22023) {
            applyShield(fight, caster, cell, data, critical)
            return true
        }
        if (data.alias == 22039) {
            applyTranse(fight, caster, data, critical)
            return true
        }
        if (data.alias == 22043) {
            applyCarnavalo(fight, caster, cell, data, critical)
            return true
        }
        if (data.alias == 22041) {
            ZobalRuntimeCatalog.applyPortalGrimace(fight, caster, cell, data.grade)
            return true
        }
        return ZobalPortalOffense.apply(fight, caster, cell, data, critical)
    }

    private fun applyTranse(fight: Fight, caster: Fighter, data: PortalRuntimeData.RankData, critical: Boolean) {
        // Restaurar the previous temporary sacrificio before refreshing maxStack=1.
        caster.debuff(data.alias)
        val percent = value(data.effects(critical), "-", "% PV")
        val removed = ZobalRuntimeCatalog.calculateTranseRemovedHp(caster.getPdv(), percent)
        if (removed > 0) {
            caster.removePdv(caster, removed)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, "" + caster.getId(), caster.getId().toString() + ",-" + removed)
            caster.addBuff(ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE, removed, 2, removed, -1, -1, true, data.alias, caster, true)
        }
        val values = shieldValues(data, critical)
        for (ally in zone(fight, caster.getCell()!!, 1, true, true)) if (!ally.isDead() && ally.getTeam() == caster.getTeam())
            shield(caster, ally, data.alias, values[if (ally.isInvocation()) 1 else 0], 2, true)
    }

    private fun applyCarnavalo(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean) {
        val mask = ZobalMaskManager.INSTANCE.getCurrentMask(caster)
        val shields = shieldValues(data, critical)
        shield(caster, caster, data.alias, shields[if (mask == 98) 1 else 0], 2, false)
        val lines = data.effects(critical)
        val damage = ArrayList<IntArray>()
        val push = ArrayList<Int>()
        for (line in lines.map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            if (line.endsWith(" dommages du meilleur élément")) {
                val numbers = line.substring(0, line.indexOf(" dommages")).javaSplit(" à ")
                damage.add(intArrayOf(Integer.parseInt(numbers[0]), Integer.parseInt(numbers[1])))
            }
            if (line.startsWith("Repousse de ")) push.add(Integer.parseInt(line.substring(12, line.indexOf(" case"))))
        }
        if (damage.size != 2 || push.size != 2) throw IllegalStateException("Carnavalo conditional lines missing")
        val target = cell.getFirstFighter()
        if (target != null && !target.isDead() && target.getTeam() != caster.getTeam()) {
            val range = damage[if (mask == 99) 1 else 0]
            var element = 97
            var best = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC)
            for (pair in arrayOf(intArrayOf(126, 99), intArrayOf(123, 96), intArrayOf(119, 98))) {
                val score = caster.getTotalStats().getEffect(pair[0])
                if (score > best) {
                    best = score
                    element = pair[1]
                }
            }
            Effect.applyDemonisDirectEffect(fight, caster, target, cell, data.alias, data.grade, element, range[0], range[1], -1, 0, critical)
        }
        if (target != null && target !== caster && !target.isDead()) {
            val distance = push[if (mask == 100) 1 else 0]
            Effect.applyDemonisDirectEffect(fight, caster, target, cell, data.alias, data.grade, 5, distance, distance, -1, 0, false)
        }
    }

    private fun shieldValues(data: PortalRuntimeData.RankData, critical: Boolean): List<Int> {
        val values = ArrayList<Int>()
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.startsWith("Bouclier : ")) values.add(Integer.parseInt(line.substring(11, line.indexOf('%'))))
        if (values.size != 2) throw IllegalStateException("Zobal shield target values missing: " + data.alias)
        return values
    }

    private fun shield(caster: Fighter, recipient: Fighter, alias: Int, percent: Int, duration: Int, refresh: Boolean) {
        if (refresh) recipient.getFightBuff().removeIf { e -> e.getSpell() == alias && e.effectID == ModernClassEffectRegistry.ZOBAL_SHIELD && e.caster != null && e.caster!!.getId() == caster.getId() }
        recipient.addDemonisShieldLevelPercent(percent, duration, caster, alias)
    }

    private fun applyShield(fight: Fight, caster: Fighter, cell: GameCase,
                            data: PortalRuntimeData.RankData, critical: Boolean) {
        val values = shieldValues(data, critical)
        val targets = if (data.alias == 22011) zone(fight, caster.getCell()!!, 3, false, true)
        else ArrayList(cell.getFighters())
        for (recipient in targets) {
            if (recipient.isDead() || recipient.getTeam() != caster.getTeam()) continue
            // Both lanzador and other no-summoned aliados recibe lleno escudo.
            // The second Portal línea represents invocaciones, not 'every other target'.
            recipient.getFightBuff().removeIf { e -> e.getSpell() == data.alias && e.effectID == ModernClassEffectRegistry.ZOBAL_SHIELD
                    && e.caster != null && e.caster!!.getId() == caster.getId() }
            recipient.addDemonisShieldLevelPercent(values[if (recipient.isInvocation()) 1 else 0],
                    if (data.alias == 22011) 2 else 3, caster, data.alias)
        }
    }

    private fun applyMask(fight: Fight, caster: Fighter, data: PortalRuntimeData.RankData, mask: Int) {
        ZobalMaskManager.INSTANCE.setPortalMask(fight, caster, data.alias, mask)
        addMaskBonus(fight, caster, caster, data, -1, -1)
        for (ally in zone(fight, caster.getCell()!!, 1, true, false)) {
            if (ally.isDead() || ally.getTeam() != caster.getTeam() || ClassOwnership.matches(ally, ModernClassRegistry.ZOBAL)
                    || ally.hasDemonisBusinessType(ZobalRuntimeCatalog.BUSINESS_GRIMACE)) continue
            val ordinaryDuration = if (data.alias == 22009) (if (data.grade == 3) 2 else 1) else 2
            val meleeDuration = if (data.alias == 22019) (if (data.grade == 1) 1 else 2) else ordinaryDuration
            addMaskBonus(fight, caster, ally, data, ordinaryDuration, meleeDuration)
        }
        if (data.alias == 22009) {
            val pull = value(data.normalEffects, "Attire de ", " case")
            // Snapshot recipients before displacement: a first pull must not
            // accidentally cambio membership for the rest of this same cast.
            val targets = zone(fight, caster.getCell()!!, if (data.grade == 1) 2 else 3, true, false)
            for (target in targets) if (!target.isDead()) Effect.applyDemonisDirectEffect(fight, caster, target, caster.getCell(),
                    data.alias, data.grade, 6, pull, pull, -1, 0, false)
        }
    }

    private fun addMaskBonus(fight: Fight, caster: Fighter, recipient: Fighter,
                             data: PortalRuntimeData.RankData, duration: Int, meleeDuration: Int) {
        if (data.alias == 22009) {
            Effect.applyDemonisDirectEffect(fight, caster, recipient, recipient.getCell(), data.alias, data.grade,
                    EffectConstant.STATS_ADD_PA, 1, 1, -1, duration, false)
        } else if (data.alias == 22015) {
            Effect.applyDemonisDirectEffect(fight, caster, recipient, recipient.getCell(), data.alias, data.grade,
                    EffectConstant.STATS_ADD_PM, 1, 1, -1, duration, false)
            recipient.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, value(data.normalEffects, "", " Fuite"), duration, caster, data.alias)
        } else {
            recipient.addZobalModifier(ModernClassEffectRegistry.ZOBAL_MELEE_DAMAGE,
                    value(data.normalEffects, "", "% Dommages mêlée"), meleeDuration, caster, data.alias)
            recipient.addZobalModifier(ModernClassEffectRegistry.ZOBAL_TACKLE,
                    value(data.normalEffects, "", " Tacle"), duration, caster, data.alias)
        }
    }

    @JvmStatic
    fun value(lines: List<String>, prefix: String, suffix: String): Int {
        for (line in lines) if (line.startsWith(prefix) && line.endsWith(suffix))
            return Integer.parseInt(line.substring(prefix.length, line.length - suffix.length))
        throw IllegalStateException("Required Portal value missing: " + prefix + suffix)
    }

    @JvmStatic
    fun zone(fight: Fight, center: GameCase, radius: Int, cross: Boolean, includeCenter: Boolean): List<Fighter> {
        val result = ArrayList<Fighter>()
        for (f in fight.getFighters(3)) {
            val c = f.getCell()
            if (c == null || (c.getId() == center.getId() && !includeCenter)) continue
            if (PathFinding.getDistanceBetween(fight.getMap(), center.getId(), c.getId()) > radius) continue
            if (cross && c.getModernCoordX() != center.getModernCoordX() && c.getModernCoordY() != center.getModernCoordY()) continue
            result.add(f)
        }
        return result
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

