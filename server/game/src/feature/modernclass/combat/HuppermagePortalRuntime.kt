package feature.modernclass.combat
import area.map.GameCase
import feature.modernclass.ModernClassEffectRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import kernel.Constant
import java.util.*
import client.getTotalStats

/** Primary 22-spell catálogo; no blanket fallback of mutually exclusive effects. */
object HuppermagePortalRuntime {
    private const val FIRE = 290
    private const val WATER = 291
    private const val EARTH = 292
    private const val AIR = 293
    private const val SHIELD = 3645
    private val CYCLE: MutableMap<Fight, MutableMap<Int, MutableSet<Fighter>>> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun apply(f: Fight, c: Fighter, cell: GameCase, alias: Int, grade: Int, crit: Boolean) {
        val r = HuppermageRuntimeData.rank(alias, grade)
        if (r == null || !HuppermageRuntimeCatalog.canCast(c, alias, cell)) return
        if (HuppermagePortalEffects.apply(f, c, cell, r, crit)) return
        val t = cell.getFirstFighter()
        when (alias) {
            25033 -> runification(f, c, cell, r)
            25010 -> cycle(f, c, t, r)
            25007 -> contribution(f, c, t, r)
            25003 -> shield(f, c, t, r)
            25028 -> polarity(f, c, t, r)
            25038 -> overload(f, c, t, r)
            25030 -> propagation(f, c, t, r)
            25037 -> supernova(f, c, t, r, crit)
            else -> throw IllegalStateException("Unmapped Huppermage alias " + alias)
        }
    }

    private fun runification(f: Fight, c: Fighter, selected: GameCase, r: PortalRuntimeData.RankData) {
        for (rune in HuppermageRuneManager.INSTANCE.snapshot(f, c)) {
            if (selected.getFirstFighter() !== c && rune.cellId != selected.getId()) continue
            val cell = f.getMap().getCase(rune.cellId)
            val t = if (cell == null) null else cell.getFirstFighter()
            if (t == null || t.isDead()) continue
            val stat = 20 + 10 * r.grade
            val steal = 6 + 3 * r.grade
            val heal = 3 + r.grade
            if (enemy(c, t)) {
                primitive(f, c, t, r, damageId(rune.elementState) - 5, steal, steal, 0, false)
                applyElementState(f, c, t, r, rune.elementState)
            } else {
                rawHeal(f, c, t, r, heal)
                runeCharacteristic(t, c, r, characteristic(rune.elementState), stat)
            }
            if (t !== c) runeCharacteristic(c, c, r, characteristic(rune.elementState), stat)
            HuppermageRuneManager.INSTANCE.consumeAt(f, c, rune.cellId)
        }
    }

    private fun runeCharacteristic(t: Fighter, c: Fighter, r: PortalRuntimeData.RankData, id: Int, value: Int) {
        val buffs = ArrayList<Effect>()
        for (e in t.getFightBuff()) if (e.getSpell() == 25033 && e.effectID == id && e.caster === c && e.duration != 0) buffs.add(e)
        if (buffs.size >= 6) t.getFightBuff().remove(buffs[0])
        buff(t, c, r, id, value, 3, 0, false)
    }

    private fun cycle(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (!enemy(c, t)) return
        val old = HuppermageRuntimeCatalog.existingElementState(t)
        val next = if (old == 0) HuppermageRuneManager.INSTANCE.lastElement(f, c) else if (old == EARTH) WATER else if (old == WATER) FIRE else if (old == FIRE) AIR else EARTH
        if (next == 0) return
        clearAllElementStates(t)
        PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, next, -1)
        if (old != 0 && !t!!.haveState(1930)) {
            primitive(f, c, c, r, 111, 1, 1, 0, false)
            PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, 1930, 1)
            CYCLE.computeIfAbsent(f) { HashMap() }.computeIfAbsent(c.getId()) { HashSet() }.add(t)
        }
    }

    private fun contribution(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (!ally(c, t)) return
        val counts = HashMap<Int, Int>()
        for (e in ArrayList(f.getFighters(3))) if (enemy(c, e)) {
            val state = HuppermageRuntimeCatalog.existingElementState(e)
            if (state == 0) continue
            counts[state] = counts.getOrDefault(state, 0) + 1
            HuppermageRuneManager.INSTANCE.place(f, c, e.getCell()!!.getId(), state)
            clearAllElementStates(e)
        }
        for (count in counts.entries) for (i in 0 until Math.min(2, count.value)) when (count.key) {
            EARTH -> primitive(f, c, t!!, r, 128, 1, 1, 2, false)
            FIRE -> t!!.addDemonisShieldLevelPercent(200, 2, c, r.alias)
            WATER -> primitive(f, c, t!!, r, 138, 150, 150, 2, false)
            AIR -> primitive(f, c, t!!, r, 111, 1, 1, 2, false)
        }
    }

    private fun shield(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (!ally(c, t)) return
        t!!.getFightBuff().removeIf { b -> b.getSpell() == r.alias }
        if (t.haveState(SHIELD)) t.setState(SHIELD, 0)
        val value = if (r.grade == 1) 20 else 25
        for (id in intArrayOf(210, 211, 212, 213, 214)) primitive(f, c, t, r, id, value, value, 2, false)
        PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, SHIELD, 2, true)
        marker(t, c, r.alias, 3793, if (r.grade == 1) 4 else 5, 2, SHIELD, true)
    }

    /** Reaction is tied to its live marker/estado and the actual elemental daño evento. */
    @JvmStatic
    fun onElementalDamage(f: Fight?, attacker: Fighter?, t: Fighter?, element: Int, damage: Int) {
        if (f == null || attacker == null || t == null || damage <= 0 || !t.haveState(SHIELD)) return
        var marker: Effect? = null
        for (e in t.getFightBuff()) if (e.getSpell() == 25003 && e.effectID == 3793 && e.args3 == SHIELD && e.duration != 0) {
            marker = e
            break
        }
        if (marker == null || marker.caster == null || marker.caster!!.isDead()) return
        val rem: Int
        val state: Int
        when (element) {
            Constant.ELEMENT_NEUTRE -> {
                rem = 219
                state = 0
            }
            Constant.ELEMENT_TERRE -> {
                rem = 215
                state = EARTH
            }
            Constant.ELEMENT_FEU -> {
                rem = 218
                state = FIRE
            }
            Constant.ELEMENT_EAU -> {
                rem = 216
                state = WATER
            }
            Constant.ELEMENT_AIR -> {
                rem = 217
                state = AIR
            }
            else -> return
        }
        val owner = marker.caster!!
        val r = HuppermageRuntimeData.rank(25003, if (marker.fixvalue == 4) 1 else 2)!!
        primitive(f, owner, t, r, rem, marker.fixvalue, marker.fixvalue, 2, false)
        if (state != 0 && enemy(owner, attacker)) {
            HuppermageRuneManager.INSTANCE.place(f, owner, attacker.getCell()!!.getId(), state)
            applyElementState(f, owner, attacker, r, state)
        }
    }

    private fun polarity(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (!enemy(c, t)) return
        val state = HuppermageRuntimeCatalog.existingElementState(t)
        if (state == 0) return
        clearAllElementStates(t)
        if (state == EARTH || state == WATER) primitive(f, c, t!!, r, if (state == EARTH) 5 else 6, if (r.grade == 1) 2 else 3, if (r.grade == 1) 2 else 3, 0, false)
        else if (state == FIRE) HuppermagePortalEffects.swap(f, c, t!!, r.alias)
        else HuppermagePortalEffects.reflect(f, c, t!!.getCell()!!, r.alias)
    }

    private fun overload(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (t == null || t.isDead()) return
        val runes = HuppermageRuneManager.INSTANCE.consumeAll(f, c)
        for (rune in runes) if (enemy(c, t)) primitive(f, c, t, r, damageId(rune.elementState), if (r.grade == 1) 7 else 10, if (r.grade == 1) 7 else 10, 0, false)
        else if (ally(c, t)) rawHeal(f, c, t, r, if (r.grade == 1) 3 else 4)
    }

    private fun propagation(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData) {
        if (!enemy(c, t)) return
        val state = HuppermageRuntimeCatalog.existingElementState(t)
        if (state == 0) return
        val value = if (state == EARTH) (if (r.grade == 1) 30 else 40) else if (state == FIRE) (if (r.grade == 1) 10 else 15) else if (r.grade == 1) 10 else 20
        for (e in PortalModernRuntimeCatalog.fightersInRadius(f, t!!.getCell(), 3)) if (enemy(c, e)) {
            if (state == WATER || state == AIR) marker(e, c, r.alias, if (state == WATER) ModernClassEffectRegistry.ZOBAL_FLEE else ModernClassEffectRegistry.ZOBAL_TACKLE, -value, 1, 0, true)
            else if (state == EARTH) marker(e, c, r.alias, 417, value, 1, 0, true)
            else primitive(f, c, e, r, 171, value, value, 1, false)
            if (e !== t) applyElementState(f, c, e, r, state)
        }
    }

    private fun supernova(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData, crit: Boolean) {
        if (t == null || t.isDead()) return
        t.reduceDispellableEffectDurations(1)
        if (!enemy(c, t)) return
        val best = element(c, true)
        val worst = element(c, false)
        for (line in r.effects(crit).map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.contains("meilleur élément") || line.contains("pire élément")) {
            val m = java.util.regex.Pattern.compile("^(\\d+) à (\\d+)").matcher(line)
            if (!m.find()) throw IllegalStateException(line)
            primitive(f, c, t, r, damageId(if (line.contains("meilleur")) best else worst), Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), 0, crit)
        }
        HuppermageRuneManager.INSTANCE.place(f, c, t.getCell()!!.getId(), worst)
        applyElementState(f, c, t, r, worst)
    }

    @JvmStatic
    fun applyElementState(f: Fight, c: Fighter, t: Fighter?, r: PortalRuntimeData.RankData, state: Int) {
        if (t == null || t.isDead() || !HuppermageRuneManager.isElementState(state)) return
        val old = HuppermageRuntimeCatalog.existingElementState(t)
        if (old != 0 && old != state) {
            combination(f, c, t, r, old, state)
            clearAllElementStates(t)
            return
        }
        clearAllElementStates(t)
        PortalModernRuntimeCatalog.applyState(f, c, t, r.alias, state, -1)
    }

    private fun combination(f: Fight, c: Fighter, t: Fighter, r: PortalRuntimeData.RankData, old: Int, next: Int) {
        val combo = HuppermageRuntimeCatalog.resolveElementalCombination(old, next)
        if (combo == null) return
        val key = Math.min(old, next) * 1000 + Math.max(old, next)
        // One cumulative efecto per pair: different hechizo aliases must not bypass that tope.
        buff(c, c, r, 138, 50, 3, key, true)
        when (combo.targetEffect) {
            DofusDbFallbackCatalog.HupperCombination.FLEE -> pairModifier(t, c, r, ModernClassEffectRegistry.ZOBAL_FLEE, -60, key)
            DofusDbFallbackCatalog.HupperCombination.AP -> pairRemoval(f, t, c, r, 101, 2, key)
            DofusDbFallbackCatalog.HupperCombination.MP -> pairRemoval(f, t, c, r, 127, 3, key)
            DofusDbFallbackCatalog.HupperCombination.RANGE -> {
                buff(t, c, r, 116, 3, 1, key, true)
                buff(c, c, r, 117, 3, 1, key, true)
            }
            DofusDbFallbackCatalog.HupperCombination.OUTGOING_FINAL -> buff(t, c, r, 1172, 15, 1, key, true)
            DofusDbFallbackCatalog.HupperCombination.INCOMING_MULTIPLIER -> buff(t, c, r, 1163, 115, 1, key, true)
        }
    }

    private fun pairRemoval(f: Fight, t: Fighter, c: Fighter, r: PortalRuntimeData.RankData, id: Int, value: Int, key: Int) {
        t.getFightBuff().removeIf { b -> HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == id && b.caster === c && b.args3 == key }
        val before = HashSet(t.getFightBuff())
        primitive(f, c, t, r, id, value, value, 1, false)
        for (b in t.getFightBuff()) if (!before.contains(b) && b.effectID == id && b.caster === c && b.getSpell() == r.alias) b.args3 = key
    }

    private fun pairModifier(t: Fighter, c: Fighter, r: PortalRuntimeData.RankData, id: Int, value: Int, key: Int) {
        t.getFightBuff().removeIf { b -> HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == id && b.caster === c && b.args3 == key }
        t.addBuff(id, value, 1, value, -1, key, true, r.alias, c, true)
    }

    private fun buff(t: Fighter, c: Fighter, r: PortalRuntimeData.RankData, id: Int, value: Int, duration: Int, key: Int, refresh: Boolean) {
        marker(t, c, r.alias, id, value, duration, key, refresh)
    }

    @JvmStatic
    fun marker(t: Fighter, c: Fighter, alias: Int, id: Int, value: Int, duration: Int, key: Int, refresh: Boolean) {
        if (refresh) t.getFightBuff().removeIf { b -> HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == id && b.caster === c && b.args3 == key }
        t.addBuff(id, value, duration, value, -1, key, true, alias, c, true)
    }

    @JvmStatic
    fun primitive(f: Fight, c: Fighter, t: Fighter, r: PortalRuntimeData.RankData, id: Int, min: Int, max: Int, duration: Int, crit: Boolean) {
        Effect.applyDemonisDirectEffect(f, c, t, EliotropeSpellProjection.origin(c), r.alias, r.grade, id, min, max, -1, duration, crit)
    }

    private fun rawHeal(f: Fight, c: Fighter, t: Fighter, r: PortalRuntimeData.RankData, percent: Int) {
        EliotropePortalEffects.rawHeal(f, c, t, r.alias, EliotropeFinalEffect.adjust(c, t, r.alias, t.getPdvMax() * percent / 100))
    }

    @JvmStatic
    fun adjustFinalDamage(c: Fighter, t: Fighter, value: Int): Int {
        var outgoing = 0
        var incoming = 0
        for (b in c.getFightBuff()) if (HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == 1172 && b.duration != 0) outgoing += b.fixvalue
        for (b in t.getFightBuff()) if (HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == 1163 && b.duration != 0) incoming += b.fixvalue - 100
        return Math.round(value * Math.max(0, 100 - outgoing) / 100.0 * Math.max(0, 100 + incoming) / 100.0).toInt()
    }

    @JvmStatic
    fun pushResistancePenalty(t: Fighter): Int {
        var n = 0
        for (b in t.getFightBuff()) if (HuppermageRuntimeCatalog.isHuppermageAlias(b.getSpell()) && b.effectID == 417 && b.duration != 0) n += b.fixvalue
        return n
    }

    private fun clearAllElementStates(t: Fighter?) {
        if (t == null) return
        for (state in intArrayOf(FIRE, WATER, EARTH, AIR)) {
            t.setState(state, 0)
            t.debuffState(state)
        }
    }

    private fun damageId(state: Int): Int {
        return if (state == EARTH) 97 else if (state == WATER) 96 else if (state == FIRE) 99 else 98
    }

    private fun characteristic(state: Int): Int {
        return if (state == EARTH) 118 else if (state == WATER) 123 else if (state == FIRE) 126 else 119
    }

    private fun element(c: Fighter, best: Boolean): Int {
        var state = EARTH
        var value = c.getTotalStats().getEffect(118)
        for (s in intArrayOf(WATER, FIRE, AIR)) {
            val n = c.getTotalStats().getEffect(characteristic(s))
            if (if (best) n > value else n < value) {
                state = s
                value = n
            }
        }
        return state
    }

    private fun enemy(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && t.getTeam() != c.getTeam()
    }

    private fun ally(c: Fighter, t: Fighter?): Boolean {
        return t != null && !t.isDead() && t.getTeam() == c.getTeam()
    }

    @JvmStatic
    fun onTurnStart(f: Fight, c: Fighter) {
        HuppermageRuneManager.INSTANCE.onTurnStart(f, c)
    }

    @JvmStatic
    fun onTurnEnd(f: Fight, c: Fighter) {
        val map = CYCLE[f]
        val targets = if (map == null) null else map.remove(c.getId())
        if (targets != null) for (t in targets) {
            t.setState(1930, 0)
            t.debuffState(1930)
        }
    }

    @JvmStatic
    fun onFighterDeath(f: Fight, t: Fighter) {
        clearAllElementStates(t)
        HuppermageRuneManager.INSTANCE.cleanupOwner(f, t)
        onTurnEnd(f, t)
    }

    @JvmStatic
    fun cleanupFight(f: Fight?) {
        if (f == null) return
        for (t in f.getFighters(3)) clearAllElementStates(t)
        HuppermageRuneManager.INSTANCE.cleanupFight(f)
        CYCLE.remove(f)
    }
}
