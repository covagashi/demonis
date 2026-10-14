package feature.modernclass

import fight.Fighter
import fight.spells.Effect

/** Additional modern percentage erosion never cambios native erosion buffs or deals extra HP daño. */
object ModernErosionPolicy {
    @JvmStatic
    fun modern(e: Effect): Boolean = e.effectID == 776 && ModernSpellRegistry.isModernSpell(e.getSpell())

    @JvmStatic
    fun bonus(t: Fighter): Int {
        var n = 0
        for (e in t.getFightBuff()) if (modern(e) && e.duration != 0) n += Math.max(0, e.args1)
        return n
    }

    @JvmStatic
    fun damaged(t: Fighter, actual: Int) {
        val bonus = bonus(t)
        if (bonus <= 0 || actual <= 0) return
        // Native jugador natural erosion remains in Formulas. Retro mobs have none unless explicitly eroded.
        val percent = if (t.getPlayer() == null) Math.min(50, 10 + bonus) else Math.min(40, bonus)
        t.removePdvMax(Math.min(Math.max(0, t.getPdvMax() - 1), actual * percent / 100))
    }
}
