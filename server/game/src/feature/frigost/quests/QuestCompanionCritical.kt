package feature.frigost.quests

import fight.Fighter
import fight.spells.Effect
import java.util.*

/** Modern critical percentages are NOT Retro inverso critical denominators.
 * These private no-op buffs never reinterpret ordinary native effects418/421. */
object QuestCompanionCritical {
    private const val CHANCE = 1842115
    private const val FLAT = 1842418
    private const val RESIST_LOSS = 1842421
    private const val PROC = 1842160
    private const val PROC_FLAT = 1842419
    private val calculation = ThreadLocal<Scope>()

    class Scope internal constructor(c: Fighter?, t: Fighter?, cc: Boolean) : AutoCloseable {
        private val previous: Scope? = calculation.get()
        internal val caster: Fighter? = c
        internal val target: Fighter? = t
        internal val critical: Boolean = cc

        init {
            calculation.set(this)
        }

        override fun close() {
            if (previous == null) calculation.remove() else calculation.set(previous)
        }
    }

    @JvmStatic
    fun calculation(caster: Fighter?, target: Fighter?, critical: Boolean): Scope = Scope(caster, target, critical)

    @JvmStatic
    fun calculate(fight: fight.Fight?, caster: Fighter?, target: Fighter?, stat: Int, jet: Int, heal: Boolean, weapon: Boolean, spell: Int, critical: Boolean): Int {
        calculation(caster, target, critical && !heal).use {
            return common.Formulas.calculFinalDommagee(fight!!, caster!!, target!!, stat, jet, heal, weapon, spell)
        }
    }

    private fun live(f: Fighter?): Boolean = f != null && f.getFight() != null && !f.isDead() && !f.hasLeft()

    private fun marker(e: Effect, kind: Int, target: Fighter): Boolean = e.effectID == 666 && e.args3 == kind && e.duration != 0 && QuestCompanionCombat.isCompanion(e.caster) && live(e.caster) && e.caster!!.getFight() === target.getFight()

    private fun sum(f: Fighter?, kind: Int): Int {
        if (!live(f)) return 0
        var n = 0
        for (e in f!!.getFightBuff()) if (marker(e, kind, f!!)) n += e.fixvalue
        return n
    }

    @JvmStatic
    fun chanceDelta(f: Fighter?): Int = sum(f, CHANCE)

    @JvmStatic
    fun chance(f: Fighter?, base: Double): Double = if (base <= 0) 0.0 else Math.max(0.0, Math.min(100.0, base + chanceDelta(f)))

    /** Native formula hook is inside the pre-resistance flat daño term.
     * Nested efectos restaurar the previous contexto, including se excepciones. */
    @JvmStatic
    fun damage(caster: Fighter?, target: Fighter?): Int {
        val scope = calculation.get(); if (scope == null || !scope.critical || scope.caster !== caster || scope.target !== target) return 0
        return sum(caster, FLAT) + sum(caster, PROC_FLAT) + sum(target, RESIST_LOSS)
    }

    private fun add(caster: Fighter?, target: Fighter?, value: Int, duration: Int, spell: Int, kind: Int, maxStack: Int) {
        if (!QuestCompanionCombat.isCompanion(caster) || !live(caster) || !live(target) || caster!!.getFight() !== target!!.getFight()) return
        if (duration < 1 || duration > 63 || spell <= 0 || maxStack < 1 || Math.abs(value.toLong()) > 10000) throw IllegalArgumentException("Invalid companion critical buff")
        val prior = ArrayList<Effect>(); for (e in target.getFightBuff()) if (e.effectID == 666 && e.args3 == kind && e.getSpell() == spell && e.caster === caster) prior.add(e)
        while (prior.size >= maxStack) target.getFightBuff().remove(prior.removeAt(0))
        target.getFightBuff().add(Effect(666, value, duration + (if (target.canPlay()) 1 else 0), value, maxStack, kind, caster, spell, true))
    }

    @JvmStatic
    fun chanceBuff(caster: Fighter?, target: Fighter?, value: Int, duration: Int, spell: Int, maxStack: Int) = add(caster, target, value, duration, spell, CHANCE, maxStack)

    @JvmStatic
    fun resistanceLoss(caster: Fighter?, target: Fighter?, value: Int, duration: Int, spell: Int, maxStack: Int) = add(caster, target, value, duration, spell, RESIST_LOSS, maxStack)

    @JvmStatic
    fun eclecticism(caster: Fighter?, base: Int, perCritical: Int, duration: Int, spell: Int, maxStack: Int) {
        add(caster, caster, base, duration, spell, FLAT, 1); add(caster, caster, perCritical, duration, spell, PROC, maxStack)
    }

    /** One trigger per completed critical cast, not per daño línea/recipient.
     * The extra flat bonus starts se the following cast (documented adaptation). */
    @JvmStatic
    fun afterCast(caster: Fighter?, critical: Boolean) {
        if (!critical || !live(caster)) return
        for (e in ArrayList(caster!!.getFightBuff())) if (marker(e, PROC, caster!!)) add(caster, caster, e.fixvalue, 3, e.getSpell(), PROC_FLAT, e.args2)
    }
}
