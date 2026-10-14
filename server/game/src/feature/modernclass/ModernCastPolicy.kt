package feature.modernclass

import area.map.GameCase
import fight.Fight
import fight.Fighter
import fight.spells.SpellGrade
import fight.spells.LaunchedSpell
import feature.modernclass.combat.ForgelanceSpearManager
import feature.modernclass.combat.PortalMechanicStateManager

/** Additional modern-only constraints. Native AP/alcance/LOS/quotas remain verificado in Pelea. */
object ModernCastPolicy {
    @JvmStatic
    fun isFixedRemoteRange(caster: Fighter, spell: SpellGrade, cell: GameCase): Boolean = spell.spellID != 27010 && feature.modernclass.combat.ForgelanceRuntimeCatalog.isRemoteSpearCast(caster, spell.spellID, cell)

    @JvmStatic
    fun maximum(caster: Fighter, spell: SpellGrade, cell: GameCase): Int = if (isFixedRemoteRange(caster, spell, cell)) 63 else spell.maxPO

    @JvmStatic
    fun requiresLOS(caster: Fighter, spell: SpellGrade, cell: GameCase): Boolean {
        if (spell.spellID == 27010 && ForgelanceSpearManager.INSTANCE.isDisarmed(caster.getFight()!!, caster)) return false
        if (feature.modernclass.combat.ForgelanceRuntimeCatalog.isRemoteSpearCast(caster, spell.spellID, cell)
            && spell.spellID != 27028) return false
        return spell.hasLDV
    }

    @JvmStatic
    fun allows(fight: Fight?, caster: Fighter?, spell: SpellGrade, cell: GameCase?, origin: Int): Boolean {
        if (!ModernSpellRegistry.isModernSpell(spell.spellID)) return true
        val r = ModernPortalCastData.rank(spell.spellID, spell.level)
        if (r == null || fight == null || caster == null || cell == null) return false
        if (fight.getTurnTotal() <= r.initial && r.initial > 0) return false
        val effective = feature.modernclass.combat.EliotropeSpellProjection.effective(fight, caster, spell, cell) ?: return false
        if (r.free && (!effective.isWalkable(true) || !effective.getFighters().isEmpty())) return false
        if (r.taken && effective.getFighters().isEmpty()) return false
        val start = fight.getMap().getCase(origin) ?: return false
        val line = start.getModernCoordX() == cell.getModernCoordX() || start.getModernCoordY() == cell.getModernCoordY()
        val diagonal = Math.abs(start.getModernCoordX() - cell.getModernCoordX()) == Math.abs(start.getModernCoordY() - cell.getModernCoordY())
        if (r.diagonal && !r.line && !diagonal) return false
        // When both are allowed, the native orthogonal verificación must not reject a diagonal.
        if (r.diagonal && r.line && !line && !diagonal) return false
        if (!matches(caster, r.criterion)) return false
        var globalCount = 0
        var targetCount = 0
        val target = effective.getFirstFighter()
        for (ally in fight.getFighters(3)) {
            if (ally.getTeam() != caster.getTeam()) continue
            for (cast in ally.getLaunchedSorts()) if (cast.spellId == r.alias) {
                if (r.globalCooldown < 0 && ally !== caster && cast.cooldown > 0) return false
                if (cast.createdRound != fight.getTurnTotal()) continue
                globalCount++
                if (target != null && cast.target === target) targetCount++
            }
        }
        return (LaunchedSpell.hasRemainingLaunches(r.globalUses, globalCount)
                && LaunchedSpell.hasRemainingLaunches(r.globalTarget, targetCount))
    }

    @JvmStatic
    fun acceptsNativeLine(spell: SpellGrade, start: GameCase?, target: GameCase?): Boolean {
        val r = ModernPortalCastData.rank(spell.spellID, spell.level)
        return (r != null && r.diagonal && start != null && target != null
                && Math.abs(start.getModernCoordX() - target.getModernCoordX()) == Math.abs(start.getModernCoordY() - target.getModernCoordY()))
    }

    @JvmStatic
    fun distance(spell: SpellGrade, start: GameCase, target: GameCase, nativeDistance: Int): Int {
        // Giny Luchador.GetSpellRangeCells uses CrossSet: diagonal radius is
        // coordinate distancia, not the orthogonal/Manhattan distancia.
        return if (acceptsNativeLine(spell, start, target)) Math.abs(start.getModernCoordX() - target.getModernCoordX()) else nativeDistance
    }

    @JvmStatic
    fun matches(caster: Fighter, criterion: String?): Boolean {
        if (criterion == null || criterion.isEmpty()) return true
        var s: String = criterion
        while (s.startsWith("(") && closing(s, 0) == s.length - 1) s = s.substring(1, s.length - 1)
        for (op in charArrayOf('|', '&')) {
            var depth = 0
            for (i in s.indices) {
                if (s[i] == '(') depth++
                else if (s[i] == ')') depth--
                else if (depth == 0 && s[i] == op)
                    return if (op == '|') matches(caster, s.substring(0, i)) || matches(caster, s.substring(i + 1))
                    else matches(caster, s.substring(0, i)) && matches(caster, s.substring(i + 1))
            }
        }
        if (!s.matches(Regex("HS[=!]\\d+"))) throw IllegalArgumentException("Unmapped state criterion " + s)
        val state = Integer.parseInt(s.substring(3))
        val present = state(caster, state)
        return if (s[2] == '=') present else !present
    }

    private fun closing(s: String, begin: Int): Int {
        var depth = 0
        for (i in begin until s.length) {
            if (s[i] == '(') depth++
            if (s[i] == ')' && --depth == 0) return i
        }
        return -1
    }

    private fun state(caster: Fighter, state: Int): Boolean {
        if (state == 3360) return !state(caster, 3735) && !ForgelanceSpearManager.INSTANCE.isDisarmed(caster.getFight()!!, caster)
        if (state == 3361) return state(caster, 3735) || ForgelanceSpearManager.INSTANCE.isDisarmed(caster.getFight()!!, caster)
        if (state == 3735) return caster.haveState(3735) || caster.haveState(6993) || caster.haveState(6994)
        if (state == 515) return PortalMechanicStateManager.INSTANCE.rage(caster.getFight(), caster) > 0
        return caster.haveState(state)
    }
}
