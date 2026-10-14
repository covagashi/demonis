package feature.modernclass.combat
import area.map.GameCase
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.SpellGrade
import feature.modernclass.ModernPortalCastData

/** One scoped projection per hechizo cast. Never relocate the physical lanzador. */
object EliotropeSpellProjection {
    private val ACTIVE = ThreadLocal<Scope?>()

    @JvmStatic
    fun resolve(f: Fight, c: Fighter?, selected: GameCase?, alias: Int, rank: Int, trap: Boolean): EliotropePortalManager.Projection {
        val data = ModernPortalCastData.rank(alias, rank)
        if (trap || c == null || selected == null || data != null && (data.noProjection || data.max == 0 || data.noPortal)
            || alias == 24024 || SteamerTurretSpellGrade.isTechnicalId(alias)) return EliotropePortalManager.Projection.none(selected)
        return EliotropePortalManager.INSTANCE.project(f, c, selected)
    }

    @JvmStatic
    fun effective(f: Fight, c: Fighter, s: SpellGrade, selected: GameCase): GameCase? {
        return resolve(f, c, selected, s.spellID, s.level, false).effective
    }

    @JvmStatic
    fun allowed(f: Fight, c: Fighter, s: SpellGrade, selected: GameCase): Boolean {
        val data = ModernPortalCastData.rank(s.spellID, s.level)
        if (data != null && data.noPortal && EliotropePortalManager.INSTANCE.hasPortal(f, selected)) return false
        val p = resolve(f, c, selected, s.spellID, s.level, false)
        val effective = p.effective
        return effective != null && (!p.isProjected() || !feature.modernclass.ModernCastPolicy.requiresLOS(c, s, effective) || PathFinding.checkView(f.getMap(), p.origin(f, c).getId(), effective.getId()))
    }

    @JvmStatic
    fun enter(f: Fight, c: Fighter?, s: SpellGrade, selected: GameCase, trap: Boolean): Scope {
        val p = resolve(f, c, selected, s.spellID, s.level, trap)
        if (p.isProjected()) EliotropePortalManager.INSTANCE.onProjectedCast(f, c, p)
        return Scope(f, c, s.spellID, p)
    }

    @JvmStatic
    fun origin(c: Fighter?, spell: Int): GameCase {
        val s = ACTIVE.get()
        return if (s != null && s.caster === c && s.spell == spell) s.projection.origin(s.fight, c) else c!!.getCell()!!
    }

    @JvmStatic
    fun origin(c: Fighter?): GameCase {
        val s = ACTIVE.get()
        return if (s != null && s.caster === c) s.projection.origin(s.fight, c) else c!!.getCell()!!
    }

    @JvmStatic
    fun adjust(c: Fighter?, t: Fighter?, spell: Int, amount: Int): Int {
        val s = ACTIVE.get()
        return if (s == null || s.caster !== c || s.spell != spell) amount else EliotropePortalManager.INSTANCE.adjustFinalValue(s.fight, c, amount, s.projection.bonusPercent)
    }

    class Scope(f: Fight, c: Fighter?, alias: Int, p: EliotropePortalManager.Projection) : AutoCloseable {
        val previous: Scope? = ACTIVE.get()
        val fight: Fight = f
        val caster: Fighter? = c
        val spell: Int = alias
        val projection: EliotropePortalManager.Projection = p
        @JvmField val effective: GameCase? = p.effective

        init {
            ACTIVE.set(this)
        }

        override fun close() {
            if (previous == null) ACTIVE.remove() else ACTIVE.set(previous)
        }
    }
}
