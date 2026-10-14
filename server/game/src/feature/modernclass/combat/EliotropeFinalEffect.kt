package feature.modernclass.combat

import fight.Fighter

/** Scoped final scaling, never raw dice scaling; unrelated nested effects stay unchanged. */
object EliotropeFinalEffect {
    private val ACTIVE = ThreadLocal<Scope?>()

    class Scope(c: Fighter?, t: Fighter?, s: Int, p: Int) : AutoCloseable {
        val previous: Scope? = ACTIVE.get()
        val caster: Fighter? = c
        val target: Fighter? = t
        val spell: Int = s
        val percent: Int = p

        init {
            ACTIVE.set(this)
        }

        override fun close() {
            if (previous == null) ACTIVE.remove() else ACTIVE.set(previous)
        }
    }

    @JvmStatic
    fun scope(c: Fighter?, t: Fighter?, s: Int, p: Int): Scope = Scope(c, t, s, p)

    @JvmStatic
    fun adjust(c: Fighter?, t: Fighter?, spell: Int, amount: Int): Int {
        val s = ACTIVE.get()
        return if (s == null || s.caster !== c || s.target !== t || s.spell != spell)
            EliotropeSpellProjection.adjust(c, t, spell, amount)
        else
            Math.max(0, Math.round(amount * (1 + s.percent / 100.0)).toInt())
    }
}
