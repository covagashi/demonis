package feature.frigost.quests

import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import java.util.*

/** Reusable companion support primitives. No modern efecto ID is dispatched to
 * Retro blindly. Callers still own hechizo cost, cooldown, timing and target verificaciones. */
object QuestCompanionSupport {
    // 666 is Retro's no-op primitive; the private arg3 namespace is checked
    // together with companion ownership, never interpreted como a modern ID.
    private const val DELAYED_HEAL = 1842109
    private const val DELAYED_SHIELD = 1842020
    private const val FIRST_DAMAGE = 1842163
    private const val TAX_ALLY = 1842164
    private const val TAX_CASTER = 1842165

    private fun live(fight: Fight?, f: Fighter?): Boolean =
        fight != null && f != null && f.fight === fight && !f.isDead() && !f.hasLeft() && f.cell != null

    private fun caster(fight: Fight?, f: Fighter?): Boolean = live(fight, f) && QuestCompanionCombat.isCompanion(f)

    /** Modern1109 is a percentage of the RECIPIENT's current máximo HP. Native
     * 108 adds inteligencia/cura stats, so it cannot be reused for this primitiva. */
    @JvmStatic
    fun healPercent(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int): Int {
        if (percent < 0 || percent > 100) throw IllegalArgumentException("Invalid percent heal")
        if (!caster(fight, caster) || !live(fight, target) || target!!.team != caster!!.team || target.haveState(76)) return 0
        val c = caster; val t = target
        val missing = Math.max(0, t.pdvMax - t.pdv)
        val requested = (t.pdvMax.toLong() * percent / 100L).toInt(); val amount = Math.min(missing, requested)
        if (amount == 0) return 0
        val before = t.pdv; t.addPdv(c, amount); val actual = Math.max(0, t.pdv - before)
        if (actual > 0) SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight!!, 7, 108, c.getId().toString(), t.getId().toString() + "," + actual, 108)
        return actual
    }

    /** Each aliado is visited at most once. Ties use timeline order, then native ID,
     * not HashMap order; this is the documented Demonis tie-break adaptation. */
    @JvmStatic
    fun bounce(fight: Fight?, caster: Fighter?, first: Fighter?, radius: Int, lineOfSight: Boolean): List<Fighter> {
        if (radius < 1 || radius > 63) throw IllegalArgumentException("Invalid bounce radius")
        val chain = ArrayList<Fighter>()
        if (!caster(fight, caster) || !live(fight, first) || first === caster || first!!.team != caster!!.team) return chain
        val c = caster; val seen = HashSet<Fighter>(); seen.add(c); var current: Fighter? = first
        while (current != null) {
            chain.add(current); seen.add(current); val from = current
            current = fight!!.getFighters(3).filter { f -> live(fight, f) && f.team == c.team && !seen.contains(f) }
                .filter { f -> distance(fight, from, f) <= radius && (!lineOfSight || PathFinding.checkLoSBetween2Cells(fight.getMap(), from.cell!!.id, f.cell!!.id)) }
                .minWithOrNull(compareBy<Fighter> { f -> distance(fight, from, f) }.thenBy { f -> val n = fight.getOrderPlaying().indexOf(f); if (n < 0) Integer.MAX_VALUE else n }.thenBy { f -> f.getId() })
        }
        return chain
    }

    /** Dividende: first aliado in each orthogonal dirección, excluding the lanzador.
     * A farther aligned aliado never receives a second escudo in the same ray. */
    @JvmStatic
    fun nearestAlignedAllies(fight: Fight?, caster: Fighter?): List<Fighter> {
        val targets = ArrayList<Fighter>(); if (!caster(fight, caster)) return targets
        val c = caster!!
        val cx = PathFinding.getCellXCoord(fight!!.getMap(), c.cell!!.id); val cy = PathFinding.getCellYCoord(fight!!.getMap(), c.cell!!.id)
        val rays = TreeMap<Int, Fighter>()
        for (f in fight!!.getFighters(3)) if (f !== c && live(fight, f) && f.team == c.team) {
            val x = PathFinding.getCellXCoord(fight!!.getMap(), f.cell!!.id) - cx; val y = PathFinding.getCellYCoord(fight!!.getMap(), f.cell!!.id) - cy
            if ((x == 0) == (y == 0)) continue
            val ray = if (x == 0) (if (y < 0) 0 else 1) else (if (x < 0) 2 else 3)
            val previous = rays[ray]
            if (previous == null || distance(fight!!, c, f) < distance(fight!!, c, previous) || distance(fight!!, c, f) == distance(fight!!, c, previous) && f.getId() < previous.getId()) rays[ray] = f
        }
        targets.addAll(rays.values); return targets
    }

    @JvmStatic
    fun shieldLevelPercent(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int, duration: Int, spell: Int): Int {
        if (percent < 0 || percent > 10000 || duration < 1 || duration > 63 || spell <= 0) throw IllegalArgumentException("Invalid shield")
        if (!caster(fight, caster) || !live(fight, target) || target!!.team != caster!!.team || percent == 0) return 0
        // A single native buff carries the fuente hechizo/lanzador and participates
        // in existing dispel, duration, escudo consumption and teardown logic.
        val points = Math.max(1, Math.round(caster.lvl * (percent / 100.0)).toInt())
        target.addDemonisShieldFlat(points, duration, caster, spell); return points
    }

    @JvmStatic
    fun vitalityPercent(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int, duration: Int, spell: Int): Int {
        if (percent < 0 || percent > 100 || duration < 1 || duration > 63 || spell <= 0) throw IllegalArgumentException("Invalid vitality buff")
        if (!caster(fight, caster) || !live(fight, target) || target!!.team != caster!!.team || percent == 0) return 0
        // Reapplication replaces this hechizo's vitalidad instead of multiplying it.
        // Native debuff(spell) is scoped to this spell, never a global dispel.
        target.debuff(spell); val points = (target.pdvMax.toLong() * percent / 100L).toInt()
        if (points > 0) target.addBuff(125, points, duration, points, -1, -1, true, spell, caster, true)
        return points
    }

    @JvmStatic
    fun delayedHeal(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int, delay: Int, spell: Int) {
        if (percent < 1 || percent > 100 || delay < 1 || delay > 63 || spell <= 0) throw IllegalArgumentException("Invalid delayed heal")
        if (!caster(fight, caster) || !live(fight, target) || caster!!.team != target!!.team) return
        val c = caster; val t = target
        t.fightBuff.removeIf { e -> marker(e, DELAYED_HEAL) && e.caster === c && e.getSpell() == spell && e.args2 == delay }
        t.fightBuff.add(Effect(666, percent, delay + 1 + (if (t.canPlay()) 1 else 0), percent, delay, DELAYED_HEAL, c, spell, true))
    }

    @JvmStatic
    fun delayedShield(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int, delay: Int, duration: Int, spell: Int) {
        if (percent < 1 || percent > 10000 || delay < 1 || delay > 63 || duration < 1 || duration > 63 || spell <= 0) throw IllegalArgumentException("Invalid delayed shield")
        if (!caster(fight, caster) || !live(fight, target) || caster!!.team != target!!.team) return
        val c = caster; val t = target
        t.fightBuff.removeIf { e -> marker(e, DELAYED_SHIELD) && e.caster === c && e.getSpell() == spell && e.args2 == delay }
        t.fightBuff.add(Effect(666, percent, delay + 1 + (if (t.canPlay()) 1 else 0), duration, delay, DELAYED_SHIELD, c, spell, true))
    }

    /** Orfievre: next and following recipient turns, using the normal native
     * buff lifetime/dispel lista. No wall clock or persistent jugador mutation. */
    @JvmStatic
    fun turnStart(target: Fighter?) {
        if (target == null || target.fight == null) return
        for (e in ArrayList(target.fightBuff)) if (marker(e, DELAYED_HEAL) || marker(e, DELAYED_SHIELD)) {
            if (!caster(target.fight, e.caster) || !live(target.fight, target)) { target.fightBuff.remove(e); continue }
            if (e.duration == 2) { target.fightBuff.remove(e); if (marker(e, DELAYED_HEAL)) healPercent(target.fight, e.caster, target, e.fixvalue) else shieldLevelPercent(target.fight, e.caster, target, e.fixvalue, e.args1, e.getSpell()) }
        }
    }

    @JvmStatic
    fun firstDamageMultiplier(fight: Fight?, caster: Fighter?, target: Fighter?, percent: Int, duration: Int, spell: Int) {
        if (percent < 0 || percent > 1000 || duration < 1 || duration > 63 || spell <= 0) throw IllegalArgumentException("Invalid incoming multiplier")
        if (!caster(fight, caster) || !live(fight, target)) return
        addMultiplier(target!!, caster!!, percent, duration, spell, FIRST_DAMAGE)
    }

    @JvmStatic
    fun taxation(fight: Fight?, caster: Fighter?, allies: Collection<Fighter>, duration: Int, spell: Int) {
        if (duration < 1 || duration > 63 || spell <= 0) throw IllegalArgumentException("Invalid taxation duration")
        if (!caster(fight, caster)) return
        val c = caster!!
        clearTax(fight!!, c, spell); var applied = false
        for (ally in LinkedHashSet(allies)) if (ally !== c && live(fight, ally) && ally.team == c.team) {
            addMultiplier(ally, c, 25, duration, spell, TAX_ALLY); applied = true
        }
        if (applied) addMultiplier(c, c, 130, duration, spell, TAX_CASTER)
    }

    private fun addMultiplier(target: Fighter, caster: Fighter, percent: Int, duration: Int, spell: Int, kind: Int) {
        target.fightBuff.removeIf { e -> marker(e, kind) && e.caster === caster && e.getSpell() == spell }
        target.fightBuff.add(Effect(666, percent, duration + (if (target.canPlay()) 1 else 0), percent, -1, kind, caster, spell, true))
    }

    /** Called only in actual native daño calculation (not un HE prediction).
     * Consume after taking a snapshot: Taxation expires se all recipients at
     * the first protected aliado's daño, while that golpe retains the reduction. */
    @JvmStatic
    fun hasIncomingBuff(target: Fighter?): Boolean =
        target != null && target.fightBuff.any { e -> marker(e, FIRST_DAMAGE) || marker(e, TAX_ALLY) || marker(e, TAX_CASTER) }

    @JvmStatic
    fun incomingDamage(fight: Fight?, target: Fighter?, damage: Int): Int {
        if (damage <= 0 || !live(fight, target)) return damage
        var adjusted = damage.toDouble()
        for (e in ArrayList(target!!.fightBuff)) {
            if (!marker(e, FIRST_DAMAGE) && !marker(e, TAX_ALLY) && !marker(e, TAX_CASTER)) continue
            if (!caster(fight, e.caster) || e.duration == 0) continue
            adjusted *= e.fixvalue / 100.0
            if (marker(e, FIRST_DAMAGE)) target.fightBuff.remove(e)
            if (marker(e, TAX_ALLY)) clearTax(fight!!, e.caster, e.getSpell())
        }
        return Math.min(Integer.MAX_VALUE.toDouble(), Math.max(0.0, Math.floor(adjusted))).toInt()
    }

    private fun clearTax(fight: Fight, caster: Fighter?, spell: Int) {
        for (f in fight.getFighters(3)) f.fightBuff.removeIf { e -> e.caster === caster && e.getSpell() == spell && (marker(e, TAX_ALLY) || marker(e, TAX_CASTER)) }
    }

    private fun marker(e: Effect?, tag: Int): Boolean = e != null && e.effectID == 666 && e.args3 == tag && QuestCompanionCombat.isCompanion(e.caster)

    private fun distance(fight: Fight, a: Fighter, b: Fighter): Int = PathFinding.getDistanceBetween(fight.getMap(), a.cell!!.id, b.cell!!.id)
}
