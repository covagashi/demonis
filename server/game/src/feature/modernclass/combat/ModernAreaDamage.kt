package feature.modernclass.combat

import fight.Fighter

/** Per-primitiva área modificar. Native casts and nested unrelated efectos stay unchanged. */
object ModernAreaDamage {
    private val ACTIVE = ThreadLocal<Scope?>()

    class Scope(val caster: Fighter?, val target: Fighter?, val spell: Int, val percent: Int) : AutoCloseable {
        private val previous: Scope? = ACTIVE.get()

        init {
            ACTIVE.set(this)
        }

        override fun close() {
            if (previous == null) ACTIVE.remove() else ACTIVE.set(previous)
        }
    }

    @JvmStatic
    fun scope(caster: Fighter?, target: Fighter?, spell: Int, distance: Int, step: Int, cap: Int): Scope {
        if (distance < 0 || step < 0 || cap < 0) throw IllegalArgumentException("Negative zone parameter")
        return Scope(caster, target, spell, Math.max(0, 100 - Math.min(distance, cap) * step))
    }

    @JvmStatic
    fun percent(caster: Fighter?, target: Fighter?, spell: Int, percent: Int): Scope = Scope(caster, target, spell, Math.max(0, percent))

    @JvmStatic
    fun adjust(caster: Fighter?, target: Fighter?, spell: Int, heal: Boolean, weapon: Boolean, damage: Double): Double {
        val scope = ACTIVE.get()
        return if (scope == null || heal || weapon || scope.caster !== caster || scope.target !== target || scope.spell != spell)
            damage
        else
            damage * scope.percent / 100.0
    }
}
