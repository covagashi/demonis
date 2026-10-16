package feature.modernclass

import fight.Fighter
import fight.spells.SpellGrade
import fight.spells.EffectConstant
import common.Formulas
import client.Player
import client.getValueOfClassObject
import client.getTotalStats

/** Percentage critical system scoped to the frozen modern aliases, never Retro armas/hechizos. */
object ModernCriticalPolicy {
    @JvmStatic
    fun chance(caster: Fighter, spell: SpellGrade): Double {
        val data = ModernPortalCastData.rank(spell.spellID, spell.level)
        val base = when {
            spell is feature.modernclass.combat.SteamerTurretSpellGrade -> spell.criticalChance()
            spell is feature.modernclass.combat.RoquetSpellGrade -> 20
            data == null -> -1
            else -> data.cc
        }
        if (base < 0) throw IllegalArgumentException("Unpublished modern rank")
        if (base == 0 || caster.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE)) return 0.0
        var bonus = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_CC)
        val player = caster.getPlayer()
        if (caster.getType() == 1 && player!!.getObjectsClassSpell().keys.contains(Integer.valueOf(spell.spellID)))
            bonus += player.getValueOfClassObject(spell.spellID, EffectConstant.STATS_SPELL_ADD_CRIT)
        if (caster.hasBuff(EffectConstant.STATS_SPELL_ADD_CRIT) && spell.spellID == caster.getBuff(EffectConstant.STATS_SPELL_ADD_CRIT)!!.fixvalue)
            bonus += caster.getBuff(EffectConstant.STATS_SPELL_ADD_CRIT)!!.args3
        return feature.frigost.quests.QuestCompanionCritical.chance(caster, Math.max(0, Math.min(100, base + bonus)).toDouble())
    }

    @JvmStatic
    fun roll(caster: Fighter, spell: SpellGrade): Boolean = succeeds(chance(caster, spell), Formulas.getRandomValue(1, 10000))

    @JvmStatic
    fun succeeds(percentage: Double, roll: Int): Boolean {
        if (roll < 1 || roll > 10000) throw IllegalArgumentException("Critical die outside 1..10000")
        return roll <= Math.round(100 * Math.max(0.0, Math.min(100.0, percentage)))
    }
}
