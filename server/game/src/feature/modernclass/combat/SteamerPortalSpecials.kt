package feature.modernclass.combat
import area.map.GameCase
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import java.util.ArrayList
import java.util.Collections
import java.util.regex.Pattern
import client.getTotalStats

/** Parent values from Portal; child effects use the documented semantic complement. */
object SteamerPortalSpecials {
    private val VALUE = Pattern.compile("(\\d+) à (\\d+) (dommages|soins) du meilleur élément")

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean): Boolean {
        if (data.alias != 23037 && data.alias != 23036 && data.alias != 23030) return false
        val target = cell.getFirstFighter()
        if (target == null || target.isDead()) return true
        val manager = SteamerTurretManager.INSTANCE
        if (data.alias == 23037) {
            if (target === caster) return true
            if (target.getTeam() != caster.getTeam()) {
                for (turret in ArrayList(manager.ownedTurrets(fight, caster))) if (manager.isOffensive(turret) && manager.evolution(fight, turret) == 3)
                    child(fight, turret, target, data.alias, "ARMADA")
                primary(fight, caster, target, data, critical, false)
            } else {
                val zone = SteamerPortalOffense.zone(fight, caster, cell, 'C', 2, 0)
                // Resolve farthest targets first so a pushed unit does not block the next.
                zone.sortWith { a, b -> Integer.compare(distance(fight, cell, b), distance(fight, cell, a)) }
                for (affected in zone) if (affected !== caster && affected !== target) {
                    Effect.applyDemonisDirectEffect(fight, caster, affected, cell, data.alias, data.grade, 5, 2, 2, -1, 0, false)
                }
                Effect.applyDemonisReveal(fight, caster, cell, 2, data.alias)
            }
        } else if (data.alias == 23036) {
            if (target === caster || target.getTeam() != caster.getTeam()) return true
            for (turret in ArrayList(manager.ownedTurrets(fight, caster))) if (manager.isDefensive(turret) && manager.evolution(fight, turret) == 3)
                child(fight, turret, target, data.alias, "INTERVENTION")
            primary(fight, caster, target, data, critical, true)
        } else {
            for (turret in ArrayList(manager.ownedTurrets(fight, caster))) if (manager.isTactical(turret) && manager.evolution(fight, turret) == 3)
                child(fight, turret, target, data.alias, "ECOUTILLE")
            if (target.getTeam() != caster.getTeam()) Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), data.alias, data.grade, 127, 3, 3, -1, 1, false)
        }
        return true
    }

    private fun distance(f: Fight, cell: GameCase, target: Fighter): Int {
        return PathFinding.getDistanceBetween(f.getMap(), cell.getId(), target.getCell()!!.getId())
    }

    @JvmStatic
    fun child(fight: Fight, turret: Fighter, target: Fighter, parentAlias: Int, name: String) {
        if (target.isDead() || turret.isDead()) return
        val grade = SteamerTurretManager.INSTANCE.summonRank(fight, turret)
        val data = SteamerChildData.rank(name, if (name == "ECOUTILLE") 1 else grade, false)
        val distance = distance(fight, turret.getCell()!!, target)
        if (distance < data.minRange || distance > data.range || data.los && !PathFinding.checkLoSBetween2Cells(fight.getMap(), turret.getCell()!!.getId(), target.getCell()!!.getId())) return
        for (e in data.effects) {
            if (target.isDead()) break
            if (e.id == 1075) target.reduceDispellableEffectDurations(e.min)
            else if (e.id == 2822) Effect.applyDemonisDirectEffect(fight, turret, target, target.getCell(), parentAlias, grade, best(turret), e.min, e.max, -1, 0, false)
            else if (e.id == 1109) SteamerPortalSupport.healMax(fight, turret, target, parentAlias, e.min)
            else if (e.id == 128) {
                target.getFightBuff().removeIf { b -> b.getSpell() == parentAlias && b.effectID == 128 && b.caster === turret }
                Effect.applyDemonisDirectEffect(fight, turret, target, target.getCell(), parentAlias, grade, 128, e.min, e.max, -1, e.duration, false)
            } else if (e.id == 8 && movable(turret) && movable(target)) PortalModernRuntimeCatalog.swapFighters(fight, turret, target)
        }
    }

    @JvmStatic
    fun movable(f: Fighter): Boolean {
        return !f.isDead() && !f.haveState(6) && !f.haveState(7)
    }

    @JvmStatic
    fun best(f: Fighter): Int {
        var effect = 97
        var value = f.getTotalStats().getEffect(118)
        for (candidate in arrayOf(intArrayOf(123, 96), intArrayOf(126, 99), intArrayOf(119, 98))) if (f.getTotalStats().getEffect(candidate[0]) > value) {
            value = f.getTotalStats().getEffect(candidate[0])
            effect = candidate[1]
        }
        return effect
    }

    private fun primary(fight: Fight, caster: Fighter, target: Fighter, data: PortalRuntimeData.RankData, critical: Boolean, heal: Boolean) {
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) {
            val m = VALUE.matcher(line)
            if (!m.matches()) continue
            val min = Integer.parseInt(m.group(1))
            val max = Integer.parseInt(m.group(2))
            if (heal) Effect.applyDemonisBestElementHeal(fight, caster, target, data.alias, data.grade, min, max, critical)
            else Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), data.alias, data.grade, best(caster), min, max, -1, 0, critical)
            return
        }
        throw IllegalStateException("Primary numeric effect missing: " + data.alias)
    }
}
