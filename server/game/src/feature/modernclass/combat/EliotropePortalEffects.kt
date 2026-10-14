package feature.modernclass.combat
import area.map.GameCase
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import common.PathFinding
import java.util.*

/** Primary values; explicit masks/zones/triggers, never mutually exclusive branches run together. */
object EliotropePortalEffects {
    private val PENDING = Collections.synchronizedMap(WeakHashMap<Fight, MutableList<Pending>>())

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, center: GameCase, rank: PortalRuntimeData.RankData, crit: Boolean, projection: EliotropePortalManager.Projection): Boolean {
        val entries = EliotropePortalEffectData.rank(rank.alias, rank.grade, crit)
        if (entries == null) return false
        val origin = projection.origin(fight, caster)
        // Efectos in a hechizo resolve se the initially selected luchadores, even after movement.
        val snapshot = HashMap<String, List<Fighter>>()
        for (e in entries) {
            val key = e.shape.toString() + ":" + e.radius + ":" + e.minimum
            snapshot.computeIfAbsent(key) { zone(fight, origin, center, e.shape, e.radius, e.minimum) }
        }
        for (e in entries) {
            val tokens = e.target.javaSplit(",")
            if (tokens.contains("r") && projection.isProjected() || tokens.contains("R") && !projection.isProjected()) continue
            val recipients = if (tokens.contains("C")) ArrayList(Collections.singletonList(caster)) else ArrayList(snapshot[e.shape.toString() + ":" + e.radius + ":" + e.minimum])
            if (e.id == 5) recipients.sortWith(Comparator.comparingInt<Fighter> { PathFinding.getDistanceBetween(fight.getMap(), center.getId(), it.getCell()!!.getId()) }.reversed())
            for (target in recipients) {
                if (!matches(caster, target, tokens)) continue
                if ((e.id == 5 || e.id == 6) && target === caster && !projection.isProjected()) continue
                if (e.id == 1042 || e.id == 1041) {
                    if (caster.haveState(6) || caster.haveState(7)) continue
                    if (e.id == 1042) ZobalPortalOffense.approach(fight, caster, target.getCell()!!, e.min)
                    else Effect.applyDemonisDirectEffect(fight, caster, caster, target.getCell(), rank.alias, rank.grade, 5, e.min, e.max, -1, 0, crit)
                    continue
                }
                if (e.trigger == "TB" || e.trigger == "TE" || e.id == 2973) {
                    register(fight, caster, target, rank, crit, e, projection.bonusPercent)
                    continue
                }
                primitive(fight, caster, target, rank, crit, e, center, if (e.shape == 'P') origin else center, projection.bonusPercent)
            }
        }
        return true
    }

    private fun matches(c: Fighter, t: Fighter, tokens: List<String>): Boolean {
        if (t.isDead()) return false
        if (tokens.contains("C")) return t === c
        return tokens.contains("a") && t.getTeam() == c.getTeam() || tokens.contains("g") && t !== c && t.getTeam() == c.getTeam() || tokens.contains("A") && t.getTeam() != c.getTeam()
    }

    @JvmStatic
    fun zone(fight: Fight, origin: GameCase, center: GameCase, shape: Char, radius: Int, minimum: Int): List<Fighter> {
        val result = ArrayList<Fighter>()
        val sx = Integer.signum(center.getModernCoordX() - origin.getModernCoordX())
        val sy = Integer.signum(center.getModernCoordY() - origin.getModernCoordY())
        for (target in fight.getFighters(3)) {
            if (target.isDead() || target.getCell() == null) continue
            val dx = target.getCell()!!.getModernCoordX() - center.getModernCoordX()
            val dy = target.getCell()!!.getModernCoordY() - center.getModernCoordY()
            val d = Math.abs(dx) + Math.abs(dy)
            val hit: Boolean
            when (shape) {
                'P' -> hit = dx == 0 && dy == 0
                'C' -> hit = d >= minimum && d <= radius
                'X', 'Q' -> hit = (dx == 0 || dy == 0) && d >= Math.max(minimum, if (shape == 'Q') 1 else 0) && d <= radius
                'L' -> {
                    var h = false
                    for (i in minimum..radius) if (dx == sx * i && dy == sy * i) h = true
                    hit = h
                }
                'T' -> {
                    var h = false
                    for (i in -radius..radius) if (dx == -sy * i && dy == sx * i) h = true
                    hit = h
                }
                else -> throw IllegalStateException("Unsupported Eliotrope zone " + shape)
            }
            if (hit) result.add(target)
        }
        return result
    }

    private fun primitive(f: Fight, c: Fighter, t: Fighter, rank: PortalRuntimeData.RankData, crit: Boolean, e: EliotropePortalEffectData.Entry, center: GameCase, origin: GameCase, bonus: Int) {
        val percent = EliotropePortalManager.INSTANCE.adjustFinalValue(f, c, 100, bonus) - 100
        val d = PathFinding.getDistanceBetween(f.getMap(), center.getId(), t.getCell()!!.getId())
        ModernAreaDamage.scope(c, t, rank.alias, d, if (e.shape == 'P') 0 else e.decrease, e.cap).use { area ->
            EliotropeFinalEffect.scope(c, t, rank.alias, percent).use { finals ->
                if (e.id == 1109) {
                    rawHeal(f, c, t, rank.alias, EliotropeFinalEffect.adjust(c, t, rank.alias, t.getPdvMax() * e.min / 100))
                    return@use
                }
                if (e.id == 2998 || e.id == 3000 || e.id == 2999) {
                    Effect.applyDemonisElementHeal(f, c, t, rank.alias, rank.grade, e.min, e.max, crit, if (e.id == 2998) 123 else if (e.id == 3000) 118 else 119)
                    return@use
                }
                if (e.id == 320) {
                    Effect.applyDemonisDirectEffect(f, c, t, origin, rank.alias, rank.grade, 116, e.min, e.max, -1, e.duration, crit)
                    Effect.applyDemonisDirectEffect(f, c, c, c.getCell(), rank.alias, rank.grade, 117, e.min, e.max, -1, e.duration, crit)
                    return@use
                }
                val id = if (e.id == 1080) 127 else e.id
                if (e.duration > 0 && e.stack == 1) t.getFightBuff().removeIf { b -> b.getSpell() == rank.alias && b.effectID == id && b.caster === c }
                Effect.applyDemonisDirectEffect(f, c, t, origin, rank.alias, rank.grade, id, e.min, e.max, -1, e.duration, crit)
            }
        }
    }

    @JvmStatic
    fun rawHeal(f: Fight, c: Fighter, t: Fighter?, alias: Int, amount: Int) {
        if (t == null || t.isDead() || amount <= 0) return
        val before = t.getPdv()
        t.addPdv(c, Math.min(amount, Math.max(0, t.getPdvMax() - before)))
        val added = t.getPdv() - before
        if (added > 0) common.SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(f, 7, 108, "" + c.getId(), t.getId().toString() + "," + added)
    }

    private fun register(f: Fight, c: Fighter, t: Fighter, rank: PortalRuntimeData.RankData, crit: Boolean, e: EliotropePortalEffectData.Entry, bonus: Int) {
        val list = PENDING.computeIfAbsent(f) { ArrayList() }
        for (p in ArrayList(list)) if (p.target === t && p.caster === c && p.rank.alias == rank.alias && p.entry.trigger == e.trigger) {
            t.getFightBuff().remove(p.marker)
            list.remove(p)
        }
        t.addBuff(if (e.id == 2973) 2973 else 3793, e.min, Math.max(1, e.triggerDuration), e.min, e.max, -1, true, rank.alias, c, false)
        list.add(Pending(c, t, rank, crit, e, bonus, t.getFightBuff()[t.getFightBuff().size - 1]))
    }

    @JvmStatic
    fun onTurn(f: Fight, t: Fighter, start: Boolean) {
        val list = PENDING[f] ?: return
        for (p in ArrayList(list)) {
            if (!valid(p)) {
                list.remove(p)
                continue
            }
            if (p.target !== t || p.entry.trigger != (if (start) "TB" else "TE")) continue
            list.remove(p)
            t.getFightBuff().remove(p.marker)
            primitive(f, p.caster, t, p.rank, p.crit, p.entry, t.getCell()!!, t.getCell()!!, p.bonus)
        }
    }

    @JvmStatic
    fun onDamage(t: Fighter, attacker: Fighter?, damage: Int) {
        val list = PENDING[t.getFight()] ?: return
        if (damage <= 0) return
        for (p in ArrayList(list)) {
            if (!valid(p)) {
                list.remove(p)
                continue
            }
            if (p.target !== t || p.entry.id != 2973) continue
            for (ally in zone(t.getFight()!!, t.getCell()!!, t.getCell()!!, 'C', 2, 1)) if (ally.getTeam() == p.caster.getTeam()) rawHeal(t.getFight()!!, p.caster, ally, p.rank.alias, damage * p.entry.min / 100)
        }
    }

    private fun valid(p: Pending): Boolean {
        return !p.caster.isDead() && !p.target.isDead() && p.target.getFightBuff().contains(p.marker) && p.marker.duration != 0
    }

    @JvmStatic
    fun cleanup(f: Fight) {
        PENDING.remove(f)
    }

    private class Pending(val caster: Fighter, val target: Fighter, val rank: PortalRuntimeData.RankData, val crit: Boolean, val entry: EliotropePortalEffectData.Entry, val bonus: Int, val marker: Effect)
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

