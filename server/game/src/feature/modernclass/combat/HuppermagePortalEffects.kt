package feature.modernclass.combat
import area.map.GameCase
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import common.PathFinding
import java.util.*
import client.teleport

/** Frozen primary numbers and complete targeting/movement complements. */
object HuppermagePortalEffects {
    @JvmStatic
    fun apply(f: Fight, c: Fighter, center: GameCase, rank: PortalRuntimeData.RankData, crit: Boolean): Boolean {
        val entries = HuppermagePortalEffectData.rank(rank.alias, rank.grade, crit)
        if (entries == null) return false
        val origin = EliotropeSpellProjection.origin(c)
        val snapshots = HashMap<String, List<Fighter>>()
        val positions = HashMap<Fighter, GameCase>()
        for (t in f.getFighters(3)) if (t.getCell() != null) positions[t] = t.getCell()!!
        for (e in entries) snapshots.computeIfAbsent(key(e)) { zone(f, origin, center, e) }
        for (e in entries) {
            if (e.id == 4) {
                if (!c.haveState(6) && !c.haveState(7)) move(f, c, c, center, rank.alias)
                continue
            }
            if (e.id == 2022) {
                HuppermageRuneManager.INSTANCE.place(f, c, center.getId(), e.min)
                continue
            }
            val targets = ArrayList(snapshots[key(e)]!!)
            if (e.id == 1106) {
                val done = HashSet<Fighter>()
                for (t in targets) if (matches(c, t, e.target) && !done.contains(t)) {
                    val swapped = reflect(f, c, t, center, rank.alias)
                    done.add(t)
                    if (swapped != null) done.add(swapped)
                }
                continue
            }
            if (e.id == 5) targets.sortWith(Comparator.comparingInt<Fighter> { distance(f, center, it.getCell()!!) }.reversed())
            if (e.id == 6) targets.sortWith(Comparator.comparingInt<Fighter> { distance(f, center, it.getCell()!!) })
            for (t in targets) {
                if (!matches(c, t, e.target)) continue
                if (e.id == 950) {
                    HuppermagePortalRuntime.applyElementState(f, c, t, rank, e.min)
                    continue
                }
                if (e.id == 1104) {
                    reflect(f, c, c, t.getCell()!!, rank.alias)
                    continue
                }
                if (e.id == 8) {
                    swap(f, c, t, rank.alias)
                    continue
                }
                if (e.id == 1042) {
                    if (!c.haveState(6) && !c.haveState(7)) ZobalPortalOffense.approach(f, c, t.getCell()!!, e.min)
                    continue
                }
                if (e.id == 1172) {
                    HuppermagePortalRuntime.marker(t, c, rank.alias, 1172, e.min, e.duration, 0, true)
                    continue
                }
                val id = if (e.id == 1080) 127 else if (e.id == 1079) 101 else e.id
                if (e.duration > 0 && e.stack == 1) t.getFightBuff().removeIf { b -> b.caster === c && b.getSpell() == rank.alias && b.effectID == id }
                val d = ModernZones.falloffDistance(center, positions.getOrDefault(t, t.getCell())!!, e.shape)
                ModernAreaDamage.scope(c, t, rank.alias, d, if (e.shape == 'P') 0 else e.decrease, e.cap).use { scope ->
                    Effect.applyDemonisDirectEffect(f, c, t, if (e.id == 5 || e.id == 6) (if (e.shape == 'P') origin else center) else origin, rank.alias, rank.grade, id, e.min, e.max, -1, e.duration, crit)
                }
                // Elemental child hechizo posiciones the runa se the recipient after displacement.
                if (e.id in 91..99 && rank.alias != 25013 && rank.alias != 25042 && !t.isDead()) {
                    val state = if (e.id == 91 || e.id == 96) 291 else if (e.id == 92 || e.id == 97) 292 else if (e.id == 93 || e.id == 98) 293 else 290
                    HuppermageRuneManager.INSTANCE.place(f, c, t.getCell()!!.getId(), state)
                }
            }
        }
        return true
    }

    private fun key(e: HuppermagePortalEffectData.Entry): String {
        return e.shape.toString() + ":" + e.radius + ":" + e.minimum + ":" + e.stop
    }

    @JvmStatic
    fun matches(c: Fighter, t: Fighter?, mask: String): Boolean {
        if (t == null || t.isDead()) return false
        val tokens = mask.javaSplit(",")
        val team = tokens.contains("a") && t.getTeam() == c.getTeam() || tokens.contains("g") && t !== c && t.getTeam() == c.getTeam() || tokens.contains("A") && t.getTeam() != c.getTeam()
        if (!team) return false
        for (token in tokens) if (token.startsWith("E") && token.substring(1).matches("[0-9]+".toRegex()) && !t.haveState(Integer.parseInt(token.substring(1)))) return false
        return true
    }

    private fun distance(f: Fight, a: GameCase, b: GameCase): Int {
        return PathFinding.getDistanceBetween(f.getMap(), a.getId(), b.getId())
    }

    @JvmStatic
    fun zone(f: Fight, origin: GameCase, center: GameCase, e: HuppermagePortalEffectData.Entry): List<Fighter> {
        if (e.shape != 'l') return EliotropePortalEffects.zone(f, origin, center, e.shape, e.radius, e.minimum)
        // Lowercase l is a ray starting at the original lanzador, not a circle at arrival.
        val result = ArrayList<Fighter>()
        val sx = Integer.signum(center.getModernCoordX() - origin.getModernCoordX())
        val sy = Integer.signum(center.getModernCoordY() - origin.getModernCoordY())
        var limit = e.radius + e.minimum - 1
        if (e.stop) limit = Math.min(limit, distance(f, origin, center))
        for (t in f.getFighters(3)) if (!t.isDead() && t.getCell() != null) for (step in e.radius..limit) if (t.getCell()!!.getModernCoordX() == origin.getModernCoordX() + sx * step && t.getCell()!!.getModernCoordY() == origin.getModernCoordY() + sy * step) {
            result.add(t)
            break
        }
        return result
    }

    @JvmStatic
    fun swap(f: Fight, a: Fighter, b: Fighter, alias: Int) {
        if (a !== b && !ModernMovementPolicy.immovable(a) && !ModernMovementPolicy.immovable(b) && !a.haveState(6) && !a.haveState(7) && !b.haveState(6) && !b.haveState(7)) {
            val from = a.getCell()!!.getId()
            val other = b.getCell()!!.getId()
            PortalModernRuntimeCatalog.swapFighters(f, a, b)
            if (a.getCell()!!.getId() != other || b.getCell()!!.getId() != from) return
            feature.frigost.FrigostRuntime.INSTANCE.onForcedMoveResolved(f, a, a, from, other, 8, alias)
            feature.frigost.FrigostRuntime.INSTANCE.onForcedMoveResolved(f, a, b, other, from, 8, alias)
            fight.traps.Trap.doTraps(f, a)
            fight.traps.Trap.doTraps(f, b)
        }
    }

    @JvmStatic
    fun reflect(f: Fight, mover: Fighter, pivot: GameCase, alias: Int) {
        reflect(f, mover, mover, pivot, alias)
    }

    @JvmStatic
    fun reflect(f: Fight, source: Fighter, mover: Fighter, pivot: GameCase, alias: Int): Fighter? {
        if (ModernMovementPolicy.immovable(mover) || mover.haveState(6) || mover.haveState(7) || mover.getCell() == null) return null
        val x = 2 * pivot.getModernCoordX() - mover.getCell()!!.getModernCoordX()
        val y = 2 * pivot.getModernCoordY() - mover.getCell()!!.getModernCoordY()
        for (cell in f.getMap().getCases()) if (cell.getModernCoordX() == x && cell.getModernCoordY() == y) {
            val other = cell.getFirstFighter()
            if (other != null && other !== mover) {
                swap(f, mover, other, alias)
                return other
            }
            move(f, source, mover, cell, alias)
            return null
        }
        return null
    }

    private fun move(f: Fight, source: Fighter, mover: Fighter, destination: GameCase, alias: Int) {
        val from = mover.getCell()!!.getId()
        if (!PortalModernRuntimeCatalog.teleport(f, mover, destination)) return
        feature.frigost.FrigostRuntime.INSTANCE.onForcedMoveResolved(f, source, mover, from, destination.getId(), 4, alias)
        fight.traps.Trap.doTraps(f, mover)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

