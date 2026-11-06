package fight.ia

import fight.Fight
import fight.Fighter
import fight.spells.SpellGrade
import game.world.World
import guild.Guild

import java.util.ArrayList
import java.util.HashMap

/**
 * Creado por Locos el 04/10/2015.
 */
abstract class AbstractNeedSpell(fight: Fight, fighter: Fighter, count: Byte, IA: String)
    : AbstractIA(fight, fighter, count, "$IA - NeedSpell") {

    protected var buffs: MutableList<SpellGrade>? = null
    protected var glyphs: MutableList<SpellGrade>? = null
    protected var invocations: MutableList<SpellGrade>? = null
    protected var cacs: MutableList<SpellGrade>? = null
    protected var highests: MutableList<SpellGrade>? = null
    protected var moveable: MutableList<SpellGrade>? = null
    protected var heals: MutableList<SpellGrade>? = null

    init {
        if (fighter.isCollector) {
            val spellPerco = getPercoSpells(fighter)
            if (spellPerco != null) {
                this.buffs = spellPerco["BUFF"]
                this.heals = spellPerco["BUFF"]
                this.glyphs = spellPerco["GLYPH"]
                this.invocations = spellPerco["INVOCATION"]
                this.cacs = spellPerco["CAC"]
                this.highests = spellPerco["HIGHEST"]
                this.moveable = spellPerco["DEPLACEMENT"]
            }
        } else {
            this.buffs = getListSpellOf(fighter, "BUFF")
            this.heals = getListSpellOf(fighter, "HEAL")
            this.glyphs = getListSpellOf(fighter, "GLYPH")
            this.invocations = getListSpellOf(fighter, "INVOCATION")
            this.cacs = getListSpellOf(fighter, "CAC")
            this.highests = getListSpellOf(fighter, "HIGHEST")
            this.moveable = getListSpellOf(fighter, "DEPLACEMENT")
        }
    }

    private fun getPercoSpells(fighter: Fighter): MutableMap<String, MutableList<SpellGrade>>? {
        val guild = World.world.getGuild(fighter.collector!!.guildId)
        if (guild != null) {
            val spellsPerco = guild.spells
            val spellsExploit = HashMap<String, MutableList<SpellGrade>>()
            val spellBuff = ArrayList<SpellGrade>()
            val spellHighest = ArrayList<SpellGrade>()
            val spellGlyph = ArrayList<SpellGrade>()
            val spellInvocation = ArrayList<SpellGrade>()
            val spellMove = ArrayList<SpellGrade>()
            val spellCac = ArrayList<SpellGrade>()
            for (spell in spellsPerco.values) {
                if (spell != null) {
                    if (spell.level > 0) {
                        if (spell.spellID == 451 || spell.spellID == 452 || spell.spellID == 453 || spell.spellID == 454 || spell.spellID == 459 || spell.spellID == 461) {
                            spellBuff.add(spell)
                        } else if (spell.spellID == 455 || spell.spellID == 456 || spell.spellID == 457 || spell.spellID == 458 || spell.spellID == 460 || spell.spellID == 462) {
                            spellHighest.add(spell)
                        }
                    }
                }
            }
            spellsExploit["BUFF"] = spellBuff
            spellsExploit["HIGHEST"] = spellHighest
            spellsExploit["GLYPH"] = spellGlyph
            spellsExploit["INVOCATION"] = spellInvocation
            spellsExploit["CAC"] = spellCac
            spellsExploit["DEPLACEMENT"] = spellMove
            return spellsExploit
        }
        return null
    }

    companion object {
        /**
         * Hechizos con los que decide la IA: los del monstruo o, para un doble (el fantasma del
         * sprint 44) o un personaje, los que tiene aprendidos.
         */
        @JvmStatic
        fun spellsOf(fighter: Fighter): Collection<SpellGrade> =
            fighter.mob?.spells?.values ?: fighter.getDouble()?._sorts?.values ?: fighter.getPlayer()?._sorts?.values ?: emptyList()

        private fun getListSpellOf(fighter: Fighter, type: String): MutableList<SpellGrade> {
            val spells = ArrayList<SpellGrade>()
            for (spell in spellsOf(fighter)) {
                if (spells.contains(spell)) continue
                when (type) {
                    "BUFF" -> if (spell.typeSwitchSpellEffects == 1) spells.add(spell)
                    "DEPLACEMENT" -> if (spell.typeSwitchSpellEffects == 5) spells.add(spell)
                    "HEAL" -> if (spell.typeSwitchSpellEffects == 3) spells.add(spell)
                    "GLYPH" -> if (spell.typeSwitchSpellEffects == 4) spells.add(spell)
                    "INVOCATION" -> if (spell.typeSwitchSpellEffects == 2) spells.add(spell)
                    "CAC" -> {
                        if (spell.typeSwitchSpellEffects == 0) {
                            val effect = false
                            /* for (Effect spellEffect : spell.getEffects())
                                if (spellEffect.getEffectID() == 4 || spellEffect.getEffectID() == 6)
                                    effect = true;*/
                            if (!effect && spell.maxPO < 3) spells.add(spell)
                        }
                    }
                    "HIGHEST" -> {
                        if (spell.typeSwitchSpellEffects == 0) {
                            val effect = false
                            /*for (Effect spellEffect : spell.getEffects())
                                if (spellEffect.getEffectID() == 4 || spellEffect.getEffectID() == 6)
                                    effect = true;*/
                            if (effect && spell.spellID != 805) continue
                            if (spell.maxPO > 1) spells.add(spell)
                        }
                    }
                }
            }
            return spells
        }
    }
}
