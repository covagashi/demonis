package feature.modernclass.combat
import area.map.GameCase
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.LaunchedSpell
import java.util.*

/** Structured Portal offensive ramas. Shapes follow the reference cliente, not legacy generic texto matching. */
object SteamerPortalOffense {
    private val CURRENT: MutableMap<Fight, MutableMap<String, Int>> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, center: GameCase, data: PortalRuntimeData.RankData, critical: Boolean): Boolean {
        val entries = SteamerPortalEffectData.rank(data.alias, data.grade, critical)
        if (entries == null) return false
        var baseBonus = 0
        if (data.alias == 23033) {
            for (e in entries) if (e.id == 293) {
                for (t in zone(fight, caster, center, 'C', 2, 0)) if (SteamerTurretManager.INSTANCE.isTurret(t) && SteamerTurretManager.INSTANCE.evolution(fight, t) > 1) baseBonus += e.min
            }
        }
        val high = PortalMechanicStateManager.INSTANCE.isSteamerHighTide(fight, caster)
        for (e in entries) {
            if (e.id == 293 || e.id == 1160 && e.min == 0) continue
            if (e.target.contains("*E5282") && !high || e.target.contains("*e5282") && high) continue
            if (e.id == 120) {
                val shape = if (data.alias == 23003) 'X' else 'P'
                var turret = false
                for (t in zone(fight, caster, center, shape, 1, 0)) if (SteamerTurretManager.INSTANCE.isTurret(t)) turret = true
                if (turret) caster.setCurPa(fight, e.min)
                continue
            }
            var targets = zone(fight, caster, center, e.shape, e.radius, e.minRadius)
            if (e.id == 117) {
                targets = ArrayList(targets)
                if (!targets.contains(caster)) targets.add(caster)
            }
            // Ressac's visible enemigo push is supplemented by its turret-only
            // no-collision subeffect; ordinary allies are not pushed.
            for (target in targets) {
                val turret = SteamerTurretManager.INSTANCE.isTurret(target)
                if (e.id == 1160) {
                    if (!turret) continue
                    if (e.min > 0) SteamerTurretManager.INSTANCE.evolve(fight, target, e.min)
                    else {
                        val before = SteamerTurretManager.INSTANCE.evolution(fight, target)
                        SteamerTurretManager.INSTANCE.downgrade(fight, target)
                        // Semantic child29162 rank4 effect1036: -1 invocación cooldown.
                        if (before > 1 && target.getInvocator() != null) LaunchedSpell.reduceCooldown(target.getInvocator(), SteamerTurretManager.INSTANCE.summonSpellId(target), 1, 0)
                    }
                    continue
                }
                if (e.id == 5 && data.alias == 23032 && turret) {
                    Effect.applyDemonisNoDamagePush(fight, caster, target, caster.getCell(), data.alias, data.grade, e.min)
                    continue
                }
                if (!matches(caster, target, e.target)) continue
                if (data.alias == 23014 && (e.id == 5 || e.id == 6) && !firstCurrent(fight, target, high)) continue
                val nativeId = if (e.id == 1080) 127 else e.id
                var min = e.min
                var max = e.max
                if (e.id in 96..99) {
                    min += baseBonus
                    max += baseBonus
                }
                if (e.duration > 0 && e.stack == 1) target.getFightBuff().removeIf { b -> b.getSpell() == data.alias && b.effectID == nativeId && b.caster === caster }
                val origin = if (e.shape == 'P') EliotropeSpellProjection.origin(caster) else center
                val distance = PathFinding.getDistanceBetween(fight.getMap(), center.getId(), target.getCell()!!.getId())
                ModernAreaDamage.scope(caster, target, data.alias, distance, if (e.shape == 'P') 0 else e.decrease, e.cap).use { scope ->
                    Effect.applyDemonisDirectEffect(fight, caster, target, origin, data.alias, data.grade, nativeId, min, max, -1, e.duration, critical)
                }
            }
        }
        return true
    }

    private fun firstCurrent(fight: Fight, target: Fighter, high: Boolean): Boolean {
        synchronized(CURRENT) {
            val turns = CURRENT.computeIfAbsent(fight) { HashMap() }
            val key = target.getId().toString() + ":" + high
            val last = turns[key]
            if (last != null && last == fight.getTurnTotal()) return false
            turns[key] = fight.getTurnTotal()
            return true
        }
    }

    private fun matches(caster: Fighter, target: Fighter, mask: String): Boolean {
        if (mask.startsWith("C,a,")) return target.getTeam() == caster.getTeam()
        if (mask.startsWith("a,A") || mask == "a,A") return true
        if (mask == "A" || mask.startsWith("A,")) return target.getTeam() != caster.getTeam()
        throw IllegalStateException("Unsupported Steamer target mask " + mask)
    }

    @JvmStatic
    fun zone(fight: Fight, caster: Fighter, center: GameCase, shape: Char, radius: Int, minimum: Int): ArrayList<Fighter> {
        val result = ArrayList<Fighter>()
        val origin = EliotropeSpellProjection.origin(caster)
        val dirX = Integer.signum(center.getModernCoordX() - origin.getModernCoordX())
        val dirY = Integer.signum(center.getModernCoordY() - origin.getModernCoordY())
        for (target in fight.getFighters(3)) {
            if (target.isDead() || target.getCell() == null) continue
            val dx = target.getCell()!!.getModernCoordX() - center.getModernCoordX()
            val dy = target.getCell()!!.getModernCoordY() - center.getModernCoordY()
            val distance = Math.abs(dx) + Math.abs(dy)
            var contains: Boolean
            when (shape) {
                'P' -> contains = dx == 0 && dy == 0
                'C' -> contains = distance <= radius && distance >= minimum
                'X', 'Q' -> contains = (dx == 0 || dy == 0) && distance <= radius && distance >= Math.max(minimum, if (shape == 'Q') 1 else 0)
                'F' -> {
                    // Fork.as: selected cell, then three rays of length radius+1.
                    // The spell is orthogonal-only; reject ambiguous diagonal origins.
                    contains = dx == 0 && dy == 0
                    if (dirX != 0 && dirY == 0) {
                        val n = dx * dirX
                        contains = contains || (n >= 1 && n <= radius + 1 && (dy == 0 || Math.abs(dy) == n))
                    } else if (dirY != 0 && dirX == 0) {
                        val n = dy * dirY
                        contains = contains || (n >= 1 && n <= radius + 1 && (dx == 0 || Math.abs(dx) == n))
                    }
                }
                else -> throw IllegalStateException("Unsupported Steamer shape " + shape)
            }
            if (contains) result.add(target)
        }
        return result
    }
}
