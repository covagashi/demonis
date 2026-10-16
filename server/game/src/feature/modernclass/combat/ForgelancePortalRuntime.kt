package feature.modernclass.combat
import area.map.GameCase
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.LaunchedSpell
import java.util.*
import client.teleport
import client.getTotalStats

/** Frozen primary numbers and source-defined branches; Retro uses its native damage/movement pipeline. */
object ForgelancePortalRuntime {
    private val NOA: MutableMap<Fight, MutableList<Noa>> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun apply(f: Fight, c: Fighter, selected: GameCase, r: PortalRuntimeData.RankData, crit: Boolean) {
        val manager = ForgelanceSpearManager.INSTANCE
        manager.refresh(f)
        var spear = manager.spear(f, c)
        val target = selected.getFirstFighter()
        val origin = EliotropeSpellProjection.origin(c)
        // Resolve the zona before recalling its anchor. Recall removes the entity,
        // pero must not move the daño centro back to the selected/lanzador celda.
        val spearCell = if (spear == null) null else spear.getCell()
        var center = if (spearCell != null && ForgelanceRuntimeCatalog.isSpearCenteredWhenDisarmed(r.alias)) spearCell else selected
        val adjacentRecall = spear != null && ForgelanceRuntimeCatalog.hasAdjacentRecall(r.alias) && manager.isNear(c, spear)
        if (adjacentRecall) {
            manager.recall(f, c)
            spear = null
        }
        val entries = ForgelancePortalEffectData.rank(r.alias, r.grade, crit)
        if (entries == null) throw IllegalStateException("Unpublished Forgelance rank")
        when (r.alias) {
            27010 -> if (!adjacentRecall && !manager.recall(f, c)) manager.summon(f, c, selected)
            27002, 27039 -> {
                val initial = ModernZones.distance(c.getCell()!!, selected)
                manager.recall(f, c)
                if (target != null && !target.isDead()) {
                    val advance = find(entries, 1042, 0)
                    approach(f, c, selected, advance.min, r)
                    if (enemy(c, target)) damage(f, c, target, r, crit, findDamage(entries, 0), origin, 0, 0)
                    if (r.alias == 27002 && !target.isDead() && ModernZones.distance(c.getCell()!!, target.getCell()!!) == 1) primitive(f, c, target, c.getCell()!!, r, 5, Math.min(5, initial), 0, false)
                }
            }
            27023, 27024, 27017, 27021 -> {
                generic(f, c, origin, center, r, crit, entries)
                if (!manager.isDisarmed(f, c) && selected.getFighters().isEmpty()) manager.summon(f, c, selected)
            }
            27001 -> {
                val line = zone(f, origin, selected, findDamage(entries, 0))
                if (!c.haveState(6) && !c.haveState(7)) {
                    val steps = Math.max(0, ModernZones.distance(c.getCell()!!, selected) - (if (target == null) 0 else 1))
                    var end = c.getCell()
                    val sx = Integer.signum(selected.getModernCoordX() - end!!.getModernCoordX())
                    val sy = Integer.signum(selected.getModernCoordY() - end.getModernCoordY())
                    val start = c.getCell()
                    for (i in 1..steps) {
                        val next = ModernZones.at(f, start!!.getModernCoordX() + sx * i, start.getModernCoordY() + sy * i)
                        if (free(next)) end = next!!
                    }
                    move(f, c, end, r.alias)
                    if (target != null && target !== c && ModernZones.distance(c.getCell()!!, target.getCell()!!) == 1) {
                        HuppermagePortalEffects.reflect(f, c, target.getCell()!!, r.alias)
                        primitive(f, c, c, target.getCell()!!, r, 5, 2, 0, false)
                    }
                }
                for (t in line) if (enemy(c, t)) damage(f, c, t, r, crit, findDamage(entries, 0), origin, 0, 0)
            }
            27020 -> {
                val crossed = zone(f, origin, selected, findDamage(entries, 0))
                manager.recall(f, c)
                move(f, c, selected, r.alias)
                for (t in crossed) if (enemy(c, t)) {
                    damage(f, c, t, r, crit, findDamage(entries, 0), origin, 0, 0)
                    marker(t, c, r.alias, 1172, find(entries, 1172, 0).min, 1, false, 1, 0)
                }
            }
            27028 -> {
                if (spear != null) center = spear.getCell()!!
                val muspel = findDamage(entries, 0)
                val blast = zone(f, origin, center, muspel)
                var enemies = 0
                for (t in blast) if (enemy(c, t)) enemies++
                val bonus = enemies * find(entries, 293, 0).min
                for (t in blast) if (enemy(c, t)) damage(f, c, t, r, crit, muspel, origin, ModernZones.falloffDistance(center, t.getCell()!!, muspel.shape), bonus)
                manager.recall(f, c)
            }
            27040 -> {
                val earth = findDamage(entries, 0)
                val square = zone(f, origin, center, earth)
                var count = 0
                for (t in square) if (enemy(c, t)) count++
                if (count > 0) marker(c, c, r.alias, 138, count * find(entries, 138, 0).min, 2, true, 4, 0)
                for (t in square) if (enemy(c, t)) damage(f, c, t, r, crit, earth, origin, 0, 0)
            }
            27003 -> {
                generic(f, c, origin, selected, r, false, entries)
                manager.recall(f, c)
            }
            27019 -> {
                val affected = LinkedHashMap<Fighter, ForgelancePortalEffectData.Entry>()
                if (selected === c.getCell()) {
                    val ring = findDamage(entries, 1)
                    for (t in zone(f, origin, c.getCell()!!, ring)) affected[t] = ring
                    if (spearCell != null) for (t in zone(f, origin, spearCell, ring)) affected.putIfAbsent(t, ring)
                } else {
                    val lineHit = findDamage(entries, 0)
                    for (t in zone(f, origin, selected, lineHit)) affected[t] = lineHit
                    // Selecting the planted Lanza also resolves its published C2 recall
                    // explosion; overlap with the returning line is hit only once.
                    if (selected === spearCell) {
                        val ring = findDamage(entries, 1)
                        for (t in zone(f, origin, spearCell, ring)) affected.putIfAbsent(t, ring)
                    }
                }
                for (e in affected.entries) if (enemy(c, e.key)) damage(f, c, e.key, r, crit, e.value, origin, 0, 0)
                manager.recall(f, c)
            }
            27035 -> {
                if (selected === c.getCell()) punchAura(f, c, c, r)
                else {
                    manager.recall(f, c)
                    val lance = manager.summon(f, c, selected)
                    if (lance != null) {
                        PortalModernRuntimeCatalog.applyState(f, lance, lance, r.alias, 6023, -1)
                        ModernStateProtocol.remove(f, c, lance, 27010, 95)
                        marker(lance, lance, r.alias, feature.modernclass.ModernClassEffectRegistry.ZOBAL_TACKLE, 100, -1, false, 1, 0)
                        marker(lance, lance, r.alias, 125, lance.getPdvMax(), -1, false, 1, 0)
                        punchAura(f, lance, lance, r)
                    }
                }
            }
            27029 -> {
                val hit = findDamage(entries, 0)
                val reaction = findDamage(entries, 1)
                for (t in zone(f, origin, center, hit)) if (enemy(c, t)) {
                    damage(f, c, t, r, crit, hit, origin, 0, 0)
                    if (t.isDead()) continue
                    for (b in ArrayList(t.getFightBuff())) if (b.getSpell() == r.alias && b.caster === c) t.removeModernBuff(b)
                    PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, if (r.grade == 1) 3929 else 6990, 2, true)
                    val mark = t.getFightBuff().stream().filter { b -> b.getSpell() == r.alias && b.effectID == 950 && b.caster === c }.findFirst().orElseThrow { IllegalStateException("Missing Noa marker") }
                    val pending = NOA.computeIfAbsent(f) { ArrayList() }
                    pending.removeIf { p -> p.target === t && p.caster === c }
                    pending.add(Noa(c, t, r, crit, reaction, mark))
                }
            }
            27006 -> {
                manager.recall(f, c)
                PortalModernRuntimeCatalog.applyState(f, c, c, r.alias, if (r.grade == 1) 6993 else 6994, 1)
                PortalModernRuntimeCatalog.applyState(f, c, c, r.alias, 3735, 1)
                for (t in f.getFighters(3)) if (!t.isDead()) {
                    marker(t, c, r.alias, 116, 6, 1, false, 1, 0)
                    if (ally(c, t) && ModernZones.distance(c.getCell()!!, t.getCell()!!) <= 3) t.addDemonisShieldLevelPercent(200, 2, c, r.alias)
                }
                PortalMechanicStateManager.INSTANCE.scheduleEclipse(f, c, selected.getId(), r.grade)
            }
            else -> generic(f, c, origin, center, r, crit, entries)
        }
        manager.refresh(f)
    }

    private fun generic(f: Fight, c: Fighter, origin: GameCase, center: GameCase, r: PortalRuntimeData.RankData, crit: Boolean, entries: Array<ForgelancePortalEffectData.Entry>) {
        val snapshots = LinkedHashMap<ForgelancePortalEffectData.Entry, List<Fighter>>()
        val falloff = HashMap<Fighter, Int>()
        for (e in entries) {
            val targets = zone(f, origin, center, e)
            snapshots[e] = targets
            for (t in targets) falloff[t] = ModernZones.falloffDistance(center, t.getCell()!!, e.shape)
        }
        val bonus = if (r.alias == 27021) OuginakPortalRuntime.baseBonus(c, r.alias) else 0
        for (e in entries) {
            if (e.id == 293) {
                marker(c, c, r.alias, 293, e.min, e.duration, e.dispellable, e.stack, r.alias)
                continue
            }
            val targets = ArrayList(snapshots[e]!!)
            if (e.target == "C") {
                targets.clear()
                targets.add(c)
            }
            if (e.id == 5) targets.sortWith(Comparator.comparingInt<Fighter> { ModernZones.distance(center, it.getCell()!!) }.reversed())
            if (e.id == 6) targets.sortWith(Comparator.comparingInt<Fighter> { ModernZones.distance(center, it.getCell()!!) })
            for (t in targets) {
                if (!matches(c, t, e.target)) continue
                if (isDamage(e.id)) {
                    damage(f, c, t, r, crit, e, origin, falloff.getOrDefault(t, 0), bonus)
                    continue
                }
                when (e.id) {
                    5, 6 -> {
                        var n = e.min
                        if (r.alias == 27007) n = ModernZones.distance(center, t.getCell()!!)
                        else if (Math.abs(t.getCell()!!.getModernCoordX() - center.getModernCoordX()) == Math.abs(t.getCell()!!.getModernCoordY() - center.getModernCoordY()) && r.alias == 27041) n *= 2
                        primitive(f, c, t, if (r.alias == 27011) origin else if (e.shape == 'P') origin else center, r, e.id, n, 0, crit)
                    }
                    1020 -> t.addDemonisShieldLevelPercent(e.min, e.duration, c, r.alias)
                    416 -> marker(t, c, r.alias, 415, e.min, e.duration, e.dispellable, e.stack, 0)
                    138 -> marker(t, c, r.alias, 138, e.min, e.duration, e.dispellable, e.stack, 0)
                    1075 -> t.reduceDispellableEffectDurations(e.min)
                    1109 -> EliotropePortalEffects.rawHeal(f, c, t, r.alias, EliotropeFinalEffect.adjust(c, t, r.alias, t.getPdvMax() * e.min / 100))
                    128 -> {
                        marker(t, c, r.alias, 128, e.min, e.duration, e.dispellable, e.stack, 0)
                        if (t.canPlay()) t.setCurPm(f, e.min)
                    }
                    else -> throw IllegalStateException("Unmapped Forgelance primitive " + r.alias + ":" + e.id)
                }
            }
        }
    }

    private fun matches(c: Fighter, t: Fighter, mask: String): Boolean {
        return if (mask == "C") c === t else HuppermagePortalEffects.matches(c, t, mask)
    }

    private fun zone(f: Fight, origin: GameCase, center: GameCase, e: ForgelancePortalEffectData.Entry): List<Fighter> {
        return ModernZones.targets(f, origin, center, e.shape, e.radius, e.minimum, e.stop)
    }

    private fun isDamage(id: Int): Boolean {
        return id in 91..99 || id == 2822 || id == 2828
    }

    private fun findDamage(entries: Array<ForgelancePortalEffectData.Entry>, index: Int): ForgelancePortalEffectData.Entry {
        var index = index
        for (e in entries) if (isDamage(e.id) && index-- == 0) return e
        throw IllegalArgumentException("Missing damage")
    }

    private fun find(entries: Array<ForgelancePortalEffectData.Entry>, id: Int, index: Int): ForgelancePortalEffectData.Entry {
        var index = index
        for (e in entries) if (e.id == id && index-- == 0) return e
        throw IllegalArgumentException("Missing effect " + id)
    }

    private fun damage(f: Fight, c: Fighter, t: Fighter, r: PortalRuntimeData.RankData, crit: Boolean, e: ForgelancePortalEffectData.Entry, origin: GameCase, distance: Int, bonus: Int) {
        val id = if (e.id == 2822) best(c, false) else if (e.id == 2828) best(c, true) else e.id
        ModernAreaDamage.scope(c, t, r.alias, distance, e.decrease, e.cap).use { area ->
            Effect.applyDemonisDirectEffect(f, c, t, origin, r.alias, r.grade, id, e.min + bonus, e.max + bonus, -1, 0, crit)
        }
    }

    private fun best(c: Fighter, steal: Boolean): Int {
        val stats = intArrayOf(118, 123, 119, 126)
        val effects = intArrayOf(97, 96, 98, 99)
        var index = 0
        for (n in 1 until 4) if (c.getTotalStats().getEffect(stats[n]) > c.getTotalStats().getEffect(stats[index])) index = n
        return effects[index] - (if (steal) 5 else 0)
    }

    private fun primitive(f: Fight, c: Fighter, t: Fighter, origin: GameCase, r: PortalRuntimeData.RankData, id: Int, value: Int, duration: Int, crit: Boolean) {
        Effect.applyDemonisDirectEffect(f, c, t, origin, r.alias, r.grade, id, value, value, -1, duration, crit)
    }

    private fun approach(f: Fight, c: Fighter, target: GameCase, max: Int, r: PortalRuntimeData.RankData) {
        val n = Math.min(max, Math.max(0, ModernZones.distance(c.getCell()!!, target) - 1))
        if (n > 0 && !c.haveState(6) && !c.haveState(7) && !c.haveState(157)) primitive(f, c, c, target, r, 6, n, 0, false)
    }

    private fun move(f: Fight, c: Fighter, dest: GameCase?, alias: Int) {
        if (dest == null || dest === c.getCell()) return
        val from = c.getCell()!!.getId()
        if (PortalModernRuntimeCatalog.teleport(f, c, dest)) {
            feature.frigost.FrigostRuntime.INSTANCE.onForcedMoveResolved(f, c, c, from, dest.getId(), 4, alias)
            fight.traps.Trap.doTraps(f, c)
        }
    }

    private fun marker(t: Fighter, c: Fighter, alias: Int, id: Int, value: Int, duration: Int, dispellable: Boolean, cap: Int, key: Int) {
        if (cap > 0) {
            val same = ArrayList<Effect>()
            for (b in t.getFightBuff()) if (b.caster === c && b.getSpell() == alias && b.effectID == id && b.args3 == key) same.add(b)
            while (same.size >= cap) t.getFightBuff().remove(same.removeAt(0))
        }
        t.addBuff(id, value, duration, value, -1, key, dispellable, alias, c, true)
    }

    private fun punchAura(f: Fight, c: Fighter, center: Fighter, r: PortalRuntimeData.RankData) {
        val lance = ForgelanceSpearManager.INSTANCE.isSpear(center)
        for (t in ModernZones.targets(f, center.getCell()!!, center.getCell()!!, 'X', 1, 0, false)) if (lance || t !== center) PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, 97, if (lance) -1 else 1)
    }

    @JvmStatic
    fun onPush(t: Fighter?) {
        if (t == null || t.getFight() == null) return
        val list = NOA[t.getFight()] ?: return
        for (p in ArrayList(list)) {
            if (p.target.isDead() || p.caster.isDead() || !p.target.getFightBuff().contains(p.marker) || p.marker.duration == 0) {
                list.remove(p)
                continue
            }
            if (p.target !== t) continue
            list.remove(p)
            t.removeModernBuff(p.marker)
            damage(t.getFight()!!, p.caster, t, p.rank, p.critical, p.hit, p.caster.getCell()!!, 0, 0)
        }
    }

    @JvmStatic
    fun resolveEclipse(f: Fight, c: Fighter, pending: PortalMechanicStateManager.PendingEclipse) {
        val center = f.getMap().getCase(pending.cellId)
        if (center == null || c.isDead()) return
        val r = PortalRuntimeData.rank(27006, pending.grade)
        for (s in intArrayOf(6993, 6994, 3735)) ModernStateProtocol.remove(f, c, c, r!!.alias, s)
        if (c.getCell() === center) {
            for (t in ModernZones.targets(f, center, center, 'C', 3, 0, false)) {
                PortalModernRuntimeCatalog.applyState(f, c, t, r!!.alias, 7, 1)
                if (ally(c, t)) t.addDemonisShieldLevelPercent(400, 1, c, r.alias)
            }
            ForgelanceSpearManager.INSTANCE.recall(f, c)
            LaunchedSpell.reduceCooldown(c, r!!.alias, 2, 0)
        } else {
            for (t in ModernZones.targets(f, c.getCell()!!, center, 'C', 3, 0, false)) if (enemy(c, t)) {
                ModernAreaDamage.scope(c, t, r!!.alias, ModernZones.distance(center, t.getCell()!!), 10, 4).use { area ->
                    Effect.applyDemonisDirectEffect(f, c, t, c.getCell(), r.alias, r.grade, best(c, false), if (r.grade == 1) 54 else 67, if (r.grade == 1) 61 else 76, -1, 0, false)
                }
            }
            if (free(center)) ForgelanceSpearManager.INSTANCE.summon(f, c, center)
        }
        ForgelanceSpearManager.INSTANCE.refresh(f)
    }

    @JvmStatic
    fun outgoing(c: Fighter?, value: Int): Int {
        if (c == null) return value
        var minus = 0
        for (e in c.getFightBuff()) if (e.getSpell() == 27020 && e.effectID == 1172 && e.duration != 0) minus += e.fixvalue
        return Math.round(value * Math.max(0, 100 - minus) / 100.0).toInt()
    }

    @JvmStatic
    fun cleanup(f: Fight) {
        NOA.remove(f)
    }

    @JvmStatic
    fun onDeath(f: Fight, dead: Fighter) {
        val list = NOA[f]
        if (list != null) for (p in ArrayList(list)) if (p.caster === dead || p.target === dead) {
            p.target.removeModernBuff(p.marker)
            list.remove(p)
        }
        if (ForgelanceSpearManager.INSTANCE.isSpear(dead)) for (t in f.getFighters(3)) for (b in ArrayList(t.getFightBuff())) if (b.getSpell() == 27035 && b.caster === dead) t.removeModernBuff(b)
    }

    private fun free(c: GameCase?): Boolean {
        return c != null && c.isWalkable(true) && c.getFighters().isEmpty()
    }

    private fun enemy(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && c.getTeam() != t.getTeam()
    }

    private fun ally(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && c.getTeam() == t.getTeam()
    }

    private class Noa(@JvmField val caster: Fighter, @JvmField val target: Fighter, @JvmField val rank: PortalRuntimeData.RankData,
                      @JvmField val critical: Boolean, @JvmField val hit: ForgelancePortalEffectData.Entry, @JvmField val marker: Effect)
}
