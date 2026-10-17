// Port de upstream 1.8.102 (feature/modernclass/combat/ModernCombatPreview.java, sprint S07).
package feature.modernclass.combat

import area.map.GameCase
import common.Formulas
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import java.util.ArrayList
import java.util.Collections
import java.util.IdentityHashMap
import java.util.regex.Pattern

/** Read-only adapter of the installed seven modern runtimes. Never calls apply,
 * project, refresh, spawn, a manager setter or a random roll. Values and zones
 * come from the same frozen descriptors/helpers as execution, not SQL fallbacks. */
object ModernCombatPreview {

    class Hit(
        @JvmField val alias: Int, @JvmField val grade: Int, @JvmField val critical: Boolean, @JvmField val id: Int,
        @JvmField val min: Int, @JvmField val max: Int, @JvmField val duration: Int,
        @JvmField val step: Int, @JvmField val cap: Int, targets: List<Fighter>, center: GameCase, shape: Char,
        nativeDistance: Boolean, f: Fight
    ) {
        @JvmField
        var healCharacteristic = -1

        @JvmField
        val targets: List<Fighter> = Collections.unmodifiableList(ArrayList(targets))

        // En el Java es privado y lo lee damage(); en Kotlin la clase externa no ve
        // los privados de la anidada, así que se expone como mapa de solo lectura.
        val distances: Map<Fighter, Int>

        init {
            val map = IdentityHashMap<Fighter, Int>()
            for (t in targets) {
                val cell = checkNotNull(t.getCell())
                map[t] = if (nativeDistance) PathFinding.getDistanceBetween(f.getMap(), center.getId(), cell.getId())
                else ModernZones.falloffDistance(center, cell, shape)
            }
            distances = map
        }

        fun descriptor(): Effect = Effect(id, alias, grade, min, max, -1, "Pa", 0, 0, critical, "", 0, -1, -1)
    }

    class Plan {
        @JvmField
        val hits = ArrayList<Hit>()

        @JvmField
        var status = "ok"

        @JvmField
        var critical = false
    }

    private val ZOBAL_UTILITY = listOf(22009, 22015, 22019, 22011, 22023, 22027, 22031, 22037, 22041)
    private val STEAMER_UTILITY = listOf(23018, 23035, 23027, 23004, 23005, 23012, 23025, 23022, 23041, 23030)
    private val HUPPERMAGE_UTILITY = listOf(25010, 25007, 25003, 25028, 25030)
    private val OUGINAK_UTILITY = listOf(26037, 26026, 26034, 26002, 26022, 26007)
    private val FORGELANCE_CONDITIONAL = listOf(27001, 27002, 27039, 27020, 27028, 27040, 27019, 27029, 27006)
    private val STEAMER_BEST_ELEMENT = Pattern.compile("(\\d+) à (\\d+) (dommages|soins) du meilleur élément")

    @JvmStatic
    fun plan(f: Fight, c: Fighter, alias: Int, grade: Int, center: GameCase): Plan {
        val p = Plan()
        if (alias / 1000 == 21) {
            if (grade < 1 || grade > 3 || RoublardRuntimeData.sourceSpellId(alias) == 0) {
                p.status = "unavailable"
                return p
            }
            if (!RoublardPortalRuntime.handles(alias)) {
                p.status = "conditional"
                return p
            }
            if (alias == 21015 || alias == 21021) { // collision/bomb movement
                p.status = "conditional"
                return p
            }
            val normal: Array<RoublardPortalEffectData.Entry>
            val critical: Array<RoublardPortalEffectData.Entry>
            try {
                normal = RoublardPortalEffectData.rank(alias, grade, false)
                critical = RoublardPortalEffectData.rank(alias, grade, true)
            } catch (expectedAbsent: IllegalArgumentException) {
                // Rango no publicado: se responde "unavailable" como en el Java.
                p.status = "unavailable"
                return p
            }
            for (crit in booleanArrayOf(false, true)) for (e in if (crit) critical else normal) {
                val shape = if (alias == 21019) 'T' else e.shape
                val radius = if (alias == 21019) 2 else e.radius
                val targets = ArrayList(ModernZones.targets(f, checkNotNull(c.getCell()), center, shape, radius, e.minimum, false))
                targets.removeIf { t -> if (alias == 21039) t === c || RoublardBombManager.INSTANCE.isOwnedBomb(c, t) else !roublardMatch(c, t, e.mask) }
                add(p, f, alias, grade, crit, e.id, e.min, e.max, e.duration, e.decrease, e.cap, targets, center, shape, false)
            }
        } else {
            val r = PortalRuntimeData.rank(alias, grade)
            if (r == null) {
                p.status = "unavailable"
                return p
            }
            when (alias / 1000) {
                22 -> zobal(p, f, c, center, r)
                23 -> steamer(p, f, c, center, r)
                24 -> eliotrope(p, f, c, center, r)
                25 -> huppermage(p, f, c, center, r)
                26 -> ouginak(p, f, c, center, r)
                27 -> forgelance(p, f, c, center, r)
                else -> p.status = "conditional"
            }
        }
        // Preflight each branch in execution order. A pre-hit move/debuff/state
        // cannot reuse the original position/stats. Post-hit complements do not
        // suppress a valid immediate component, but aren't advertised as totals.
        if (p.status == "ok") {
            var numeric = false
            var annex = false
            for (i in p.hits.indices) {
                val h = p.hits[i]
                if (numeric(h)) {
                    numeric = true
                } else {
                    annex = true
                    for (j in i + 1 until p.hits.size) if (p.hits[j].critical == h.critical && numeric(p.hits[j]) && !independent(h.id)) p.status = "conditional"
                }
            }
            if (p.status == "ok") p.status = if (numeric) (if (annex) "partial" else "ok") else "utility"
        }
        return p
    }

    @JvmStatic
    fun numeric(h: Hit): Boolean = h.duration == 0 && (h.id in 91..100 || h.id == 81 || h.id == 108 || h.id == 1109 || h.id == 2998 || h.id == 2999 || h.id == 3000)

    private fun independent(id: Int): Boolean = id == 101 || id == 1079 || id == 1080 || id == 127 || id == 128 || id == 116 || id == 117 || id == 320 || id == 754 || id == 293 || id == 120 || id == 2022

    @JvmStatic
    fun published(alias: Int, grade: Int): Boolean {
        if (alias / 1000 != 21) return PortalRuntimeData.rank(alias, grade) != null
        return try {
            RoublardPortalEffectData.rank(alias, grade, false)
            true
        } catch (expectedAbsent: IllegalArgumentException) {
            // Rango no publicado, como en el Java.
            false
        }
    }

    private fun add(p: Plan, f: Fight, a: Int, g: Int, cc: Boolean, id: Int, lo: Int, hi: Int, duration: Int, step: Int, cap: Int, ts0: List<Fighter?>, center: GameCase, shape: Char, nativeDistance: Boolean) {
        val ts = ArrayList<Fighter>()
        for (t in ts0) if (t != null && !t.isDead() && t.getCell() != null) ts.add(t)
        p.hits.add(Hit(a, g, cc, id, lo, Math.max(lo, hi), duration, if (shape == 'P') 0 else step, cap, ts, center, shape, nativeDistance, f))
        if (cc && numeric(p.hits[p.hits.size - 1])) p.critical = true
    }

    private fun roublardMatch(c: Fighter, t: Fighter, mask: String): Boolean =
        if (mask == "A") t.getTeam() != c.getTeam() else if (mask == "a") t.getTeam() == c.getTeam() else t !== c

    private fun filter(c: Fighter, ts: List<Fighter>, mask: String): List<Fighter> {
        val result = ArrayList<Fighter>()
        for (t in ts) if (if (mask == "C") t === c else OuginakPortalRuntime.matches(c, t, mask)) result.add(t)
        return result
    }

    private fun zobal(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (ZOBAL_UTILITY.contains(r.alias)) {
            p.status = "utility"
            return
        }
        if (r.alias == 22039 || r.alias == 22043) {
            p.status = "conditional"
            return
        }
        for (cc in booleanArrayOf(false, true)) {
            val entries = ZobalPortalEffectData.rank(r.alias, r.grade, cc) ?: continue
            for (e in entries) {
                var ts: List<Fighter> = if (e.target == "C") Collections.singletonList(c)
                else if (e.shape == 'P') ArrayList(center.getFighters()) else ZobalPortalOffense.zone(f, center, e)
                if (e.target != "C") ts = filter(c, ts, e.target)
                add(p, f, r.alias, r.grade, cc, e.id, e.min, e.max, e.duration, e.decrease, e.cap, ts, center, e.shape, false)
            }
        }
    }

    private fun steamer(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (STEAMER_UTILITY.contains(r.alias)) {
            p.status = "utility"
            return
        }
        if (r.alias == 23009) {
            p.status = "conditional"
            return
        }
        if (r.alias == 23037 || r.alias == 23036) {
            val t = center.getFirstFighter()
            if (t == null || t === c || r.alias == 23036 && t.getTeam() != c.getTeam() || r.alias == 23037 && t.getTeam() == c.getTeam()) {
                p.status = "utility"
                return
            }
            for (cc in booleanArrayOf(false, true)) for (line in r.effects(cc)) {
                val m = STEAMER_BEST_ELEMENT.matcher(line)
                if (m.matches()) {
                    add(p, f, r.alias, r.grade, cc, if (r.alias == 23036) 108 else SteamerPortalSpecials.best(c), Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), 0, 0, 0, Collections.singletonList(t), center, 'P', true)
                    if (r.alias == 23036) p.hits[p.hits.size - 1].healCharacteristic = -2 // native best-element heal
                }
            }
            return
        }
        val high = PortalMechanicStateManager.INSTANCE.isSteamerHighTide(f, c)
        for (cc in booleanArrayOf(false, true)) {
            val entries = SteamerPortalEffectData.rank(r.alias, r.grade, cc) ?: continue
            var bonus = 0
            if (r.alias == 23033) for (e in entries) if (e.id == 293) for (t in SteamerPortalOffense.zone(f, c, center, 'C', 2, 0)) if (SteamerTurretManager.INSTANCE.isTurret(t) && SteamerTurretManager.INSTANCE.evolution(f, t) > 1) bonus += e.min
            for (e in entries) {
                val skip = e.target.contains("*E5282") && !high || e.target.contains("*e5282") && high || e.id == 293 || e.id == 1160 && e.min == 0
                if (!skip) {
                    val ts = SteamerPortalOffense.zone(f, c, center, e.shape, e.radius, e.minRadius)
                    ts.removeIf { t -> if (e.target.startsWith("C,a,")) t.getTeam() != c.getTeam() else if (e.target.startsWith("a,A")) false else t.getTeam() == c.getTeam() }
                    val b = if (e.id in 96..99) bonus else 0
                    add(p, f, r.alias, r.grade, cc, e.id, e.min + b, e.max + b, e.duration, e.decrease, e.cap, ts, center, e.shape, true)
                }
            }
        }
    }

    private fun eliotrope(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (r.alias == 24031 || r.alias == 24024) {
            p.status = "utility"
            return
        }
        if (r.alias == 24038 || r.alias == 24035) {
            p.status = "conditional"
            return
        }
        // Projection.resolve changes network/turn metadata: never call it at hover.
        if (EliotropePortalManager.INSTANCE.hasPreviewContext(f)) {
            p.status = "conditional"
            return
        }
        for (cc in booleanArrayOf(false, true)) {
            val entries = EliotropePortalEffectData.rank(r.alias, r.grade, cc)
            if (entries == null) {
                p.status = "conditional"
                return
            }
            for (e in entries) {
                val tokens = e.target.split(",")
                if (tokens.contains("R")) continue
                if (e.trigger == "TB" || e.trigger == "TE" || e.id == 2973) {
                    p.status = "conditional"
                    return
                }
                val ts = if (tokens.contains("C")) Collections.singletonList(c)
                else filter(c, EliotropePortalEffects.zone(f, checkNotNull(c.getCell()), center, e.shape, e.radius, e.minimum), e.target)
                add(p, f, r.alias, r.grade, cc, e.id, e.min, e.max, e.duration, e.decrease, e.cap, ts, center, e.shape, true)
            }
        }
    }

    private fun huppermage(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (HUPPERMAGE_UTILITY.contains(r.alias)) {
            p.status = "utility"
            return
        }
        for (cc in booleanArrayOf(false, true)) {
            val entries = HuppermagePortalEffectData.rank(r.alias, r.grade, cc)
            if (entries == null) {
                p.status = "conditional"
                return
            }
            for (e in entries) add(p, f, r.alias, r.grade, cc, e.id, e.min, e.max, e.duration, e.decrease, e.cap, filter(c, HuppermagePortalEffects.zone(f, checkNotNull(c.getCell()), center, e), e.target), center, e.shape, false)
        }
    }

    private fun ouginak(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (OUGINAK_UTILITY.contains(r.alias)) {
            p.status = "utility"
            return
        }
        if (r.alias == 26006) {
            val t = center.getFirstFighter()
            if (t != null && t.getTeam() == c.getTeam()) for (cc in booleanArrayOf(false)) {
                val v = OuginakRuntimeCatalog.apaisementHeal(t.getPdvMax(), r.grade)
                add(p, f, r.alias, r.grade, cc, 1109, v, v, 0, 0, 0, Collections.singletonList(t), center, 'P', true)
                p.hits[p.hits.size - 1].healCharacteristic = -3 // raw, already scaled to maxHP
            }
            return
        }
        val prey = PortalMechanicStateManager.INSTANCE.isPrey(f, center.getFirstFighter())
        for (cc in booleanArrayOf(false, true)) {
            val entries = OuginakPortalEffectData.rank(r.alias, r.grade, cc)
            if (entries == null) {
                p.status = "conditional"
                return
            }
            val bonus = OuginakPortalRuntime.baseBonus(c, r.alias)
            for (e in entries) {
                val skip = e.id == 293 || e.id == 128 || e.id == 1163 || r.alias == 26027 && e.id == 6 && !prey
                if (!skip) {
                    val ts = ArrayList(EliotropePortalEffects.zone(f, checkNotNull(c.getCell()), center, e.shape, e.radius, e.minimum))
                    if (e.target.contains("C") && !ts.contains(c)) ts.add(c)
                    val b = if (e.id in 91..99) bonus else 0
                    add(p, f, r.alias, r.grade, cc, e.id, e.min + b, e.max + b, e.duration, e.decrease, e.cap, filter(c, ts, e.target), center, e.shape, true)
                }
            }
        }
    }

    private fun forgelance(p: Plan, f: Fight, c: Fighter, center: GameCase, r: PortalRuntimeData.RankData) {
        if (r.alias == 27010 || r.alias == 27035) {
            p.status = "utility"
            return
        }
        if (FORGELANCE_CONDITIONAL.contains(r.alias)) {
            p.status = "conditional"
            return
        }
        // Spear refresh mutates: decline an existing spear instead of reading stale geometry.
        for (t in f.getFighters(3)) if (ForgelanceSpearManager.INSTANCE.isSpear(t)) {
            p.status = "conditional"
            return
        }
        for (cc in booleanArrayOf(false, true)) {
            val entries = ForgelancePortalEffectData.rank(r.alias, r.grade, cc)
            if (entries == null) {
                p.status = "conditional"
                return
            }
            val bonus = if (r.alias == 27021) OuginakPortalRuntime.baseBonus(c, r.alias) else 0
            for (e in entries) {
                val id = if (e.id == 2822) best(c, false) else if (e.id == 2828) best(c, true) else e.id
                val ts = if (e.target == "C") Collections.singletonList(c)
                else filter(c, ModernZones.targets(f, checkNotNull(c.getCell()), center, e.shape, e.radius, e.minimum, e.stop), e.target)
                val b = if (id in 91..99) bonus else 0
                add(p, f, r.alias, r.grade, if (r.alias == 27003) false else cc, id, e.min + b, e.max + b, e.duration, e.decrease, e.cap, ts, center, e.shape, false)
            }
            if (r.alias == 27003) break
        }
    }

    private fun best(c: Fighter, steal: Boolean): Int {
        val stats = intArrayOf(118, 123, 119, 126)
        val effects = intArrayOf(97, 96, 98, 99)
        var index = 0
        for (n in 1 until 4) if (c.getTotalStats().getEffect(stats[n]) > c.getTotalStats().getEffect(stats[index])) index = n
        return effects[index] - (if (steal) 5 else 0)
    }

    @JvmStatic
    fun damage(f: Fight, c: Fighter, t: Fighter, h: Hit, amount: Int): Int {
        return ModernAreaDamage.scope(c, t, h.alias, h.distances.getOrDefault(t, 0), h.step, h.cap).use {
            EliotropeFinalEffect.scope(c, t, h.alias, 0).use {
                var value = Formulas.previewDamage(f, c, t, EffectConstant.getElemSwitchEffect(h.id), amount, h.alias)
                value = Formulas.applyZobalMeleeDamageModifier(f, c, t, value, false, false)
                EliotropeFinalEffect.adjust(c, t, h.alias, HuppermagePortalRuntime.adjustFinalDamage(c, t, value))
            }
        }
    }

    @JvmStatic
    fun heal(c: Fighter, t: Fighter, h: Hit, amount: Int): Int {
        if (h.healCharacteristic == -3) return amount
        if (h.id == 1109) return t.getPdvMax() * amount / 100
        val stat = if (h.id == 2998) 123 else if (h.id == 3000) 118 else if (h.id == 2999) 119 else h.healCharacteristic
        if (stat == -2) return Formulas.calculFinalHealWithCharacteristic(c, amount, false, h.alias, Math.max(Math.max(c.getTotalStats().getEffect(118), c.getTotalStats().getEffect(123)), Math.max(c.getTotalStats().getEffect(126), c.getTotalStats().getEffect(119))))
        return if (stat < 0) Formulas.calculFinalHeal(c, amount, false, h.alias) else Formulas.calculFinalHealWithCharacteristic(c, amount, false, h.alias, c.getTotalStats().getEffect(stat))
    }
}
