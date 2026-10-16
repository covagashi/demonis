package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import feature.modernclass.ModernClassEffectRegistry
import java.util.ArrayList
import client.teleport

/** Structured complements, never numeric valores from the obsoleto Zobal catálogo. */
object ZobalPortalOffense {
    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean): Boolean {
        val effects = ZobalPortalEffectData.rank(data.alias, data.grade, critical)
        if (effects == null) return false
        var center = cell
        for (e in effects) {
            if (e.id == 1042) {
                approach(fight, caster, cell, e.min)
                continue
            }
            if (e.id == 1041) {
                primitive(fight, caster, caster, cell, data, e, 5, 0, critical)
                continue
            }
            if (e.id == 4) {
                if (caster.haveState(7)) continue
                val destination = if (data.alias == 22025) cabrioleDestination(fight, caster, cell) else cell
                if (destination != null) PortalModernRuntimeCatalog.teleport(fight, caster, destination)
                if (data.alias == 22025) center = caster.getCell()!!
                continue
            }
            if (e.target == "C") {
                primitive(fight, caster, caster, caster.getCell()!!, data, e, e.id, e.duration, critical)
                continue
            }
            // Snapshot one efecto's zona: displacement must not mutate its recipient iteration.
            val targets = if (e.shape == 'P') ArrayList(cell.getFighters()) else zone(fight, center, e)
            for (target in targets) {
                if (target.isDead() || !matches(caster, target, e.target)) continue
                if (e.id == 754) {
                    target.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, -e.min, e.duration, caster, data.alias)
                    continue
                }
                if (e.id == 950) {
                    target.setState(e.value, e.duration)
                    target.addBuff(950, e.value, e.duration, e.value, -1, -1, false, data.alias, caster, true)
                    ModernStateProtocol.send(fight, caster, target, data.alias, e.value, true)
                    continue
                }
                primitive(fight, caster, target, center, data, e, e.id, e.duration, critical)
            }
        }
        return true
    }

    private fun matches(caster: Fighter, target: Fighter, mask: String): Boolean {
        if (mask == "A") return target.getTeam() != caster.getTeam()
        if (mask == "a") return target.getTeam() == caster.getTeam()
        // g=allied fighters other than the caster; A=enemy fighters.
        if (mask == "g,A") return target !== caster
        if (mask == "a,A" || mask == "A,a") return true
        if (mask == "g,A,*e7") return target !== caster
        throw IllegalStateException("Unsupported Zobal target mask " + mask)
    }

    private fun primitive(fight: Fight, caster: Fighter, target: Fighter, center: GameCase,
                          data: PortalRuntimeData.RankData, e: ZobalPortalEffectData.Entry, id: Int, duration: Int, critical: Boolean) {
        // Giny SubMpRoll handles 1080 and 127 with the same esquiva roll.
        val nativeId = if (id == 1080) 127 else id
        if (duration > 0 && e.stack == 1) target.getFightBuff().removeIf { b -> b.getSpell() == data.alias && b.effectID == nativeId && b.caster != null && b.caster!!.getId() == caster.getId() }
        val distance = ModernZones.falloffDistance(center, target.getCell()!!, e.shape)
        ModernAreaDamage.scope(caster, target, data.alias, distance, if (e.shape == 'P') 0 else e.decrease, e.cap).use { scope ->
            Effect.applyDemonisDirectEffect(fight, caster, target, center, data.alias, data.grade, nativeId, e.min, e.max, -1, duration, critical)
        }
    }

    @JvmStatic
    fun zone(fight: Fight, center: GameCase, e: ZobalPortalEffectData.Entry): List<Fighter> {
        val result = ArrayList<Fighter>()
        for (f in fight.getFighters(3)) {
            if (f.isDead() || f.getCell() == null) continue
            val dx = Math.abs(f.getCell()!!.getModernCoordX() - center.getModernCoordX())
            val dy = Math.abs(f.getCell()!!.getModernCoordY() - center.getModernCoordY())
            val distance = PathFinding.getDistanceBetween(fight.getMap(), center.getId(), f.getCell()!!.getId())
            if (e.shape == '+') {
                if (dx != dy || dx > e.radius || dx < e.minRadius) continue
            } else if (e.shape == 'X' || e.shape == 'Q') {
                if (dx != 0 && dy != 0) continue
                if (distance > e.radius || distance < Math.max(e.minRadius, if (e.shape == 'Q') 1 else 0)) continue
            } else throw IllegalStateException("Unsupported Zobal zone " + e.shape)
            result.add(f)
        }
        return result
    }

    @JvmStatic
    fun cabrioleDestination(fight: Fight, caster: Fighter, requested: GameCase?): GameCase? {
        if (requested == null || !requested.isWalkable(true)) return null
        if (requested.getFighters().isEmpty() || requested.getFirstFighter() === caster) return requested
        // Exacto reflection, not the old one-celda extension beyond the target.
        val x = 2 * requested.getModernCoordX() - caster.getCell()!!.getModernCoordX()
        val y = 2 * requested.getModernCoordY() - caster.getCell()!!.getModernCoordY()
        for (c in fight.getMap().getCases()) if (c.getModernCoordX() == x && c.getModernCoordY() == y && c.isWalkable(true) && c.getFighters().isEmpty()) return c
        return null
    }

    @JvmStatic
    fun approach(fight: Fight, caster: Fighter, target: GameCase, requested: Int) {
        val distance = PathFinding.getDistanceBetween(fight.getMap(), caster.getCell()!!.getId(), target.getId())
        val steps = Math.min(requested, Math.max(0, distance - 1))
        for (n in steps downTo 1) {
            val id = PathFinding.newCaseAfterPush(fight, target, caster.getCell()!!, -n)
            if (id > 0 && PortalModernRuntimeCatalog.teleport(fight, caster, fight.getMap().getCase(id))) return
        }
    }
}
