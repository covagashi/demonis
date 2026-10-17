/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaEffect.java
Descripción: Primitives y condiciones Gladiatrool isolées del motor de clases ordinarios.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / combate Gladiatrool exclusivement / grados dedicados 30000.
*/
package feature.gladiatrool

import fight.*
import fight.spells.*
import kernel.Constant
import common.*
import area.map.GameCase
import game.world.World
import fight.traps.Trap
import client.getTotalStats
import fight.getFighterByOrdreJeu
import fight.onFighterDie

class GladiaEffect(effect: Int, spell: Int, private val rank: Int, private val first: Int, private val second: Int, private val third: Int, private val area: String, private val chance: Int, private val turn2: Int, critical: Boolean, jet: String, targets: Int, private val condition: String, private val dispellable: Boolean) :
    Effect(effect, spell, rank, first, second, third, area, chance, turn2, critical, jet, targets, -1, -1) {

    private val critical = critical
    private val targetMask = targets

    override fun getCopy(): Effect = GladiaEffect(effectID, getSpell(), rank, first, second, third, area, chance, turn2, critical, jet!!, targetMask, condition, dispellable)

    override var isUnbuffable: Boolean = dispellable

    fun accepts(fight: Fight, caster: Fighter): Boolean {
        if (condition.isEmpty() || condition == "PB=86") return true
        if (condition == "PB!86") return false // Antiguo critique létal de Moon, prohibido en el arena.
        if (condition.startsWith("FS")) return caster.haveState(105) == (condition == "FS=105")
        if (condition == "FT>0") return fight.getTurnTotal() > 0
        if (condition.startsWith("FT%2:")) return fight.getTurnTotal() % 2 == Integer.parseInt(condition.substring(5))
        if (condition.startsWith("Cm") || condition.startsWith("Cp")) {
            val wanted = Integer.parseInt(condition.substring(3))
            val actual = if (caster === fight.getFighterByOrdreJeu())
                (if (condition[1] == 'm') fight.getCurFighterPm() else fight.getCurFighterPa())
            else (if (condition[1] == 'm') caster.getPm() else caster.getPa())
            return if (condition[2] == '=') actual == wanted else if (condition[2] == '>') actual > wanted else actual < wanted
        }
        return false
    }

    private fun allowed(fight: Fight?): Boolean = fight != null && this.caster != null && (fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL || getSpell() == 30165 && GladiaRuntime.boufteaCaster(this.caster))

    override fun applyEffectOnTarget(fight: Fight, target0: Fighter, dmge: Int) {
        val target = target0
        val value = dmge
        if (!allowed(fight) || target.isDead) return
        val prior = APPLYING.get()
        APPLYING.set(this)
        try {
            applyTarget(fight, target, value)
        } finally {
            if (prior == null) APPLYING.remove() else APPLYING.set(prior)
        }
    }

    private fun applyTarget(fight: Fight, target: Fighter, value: Int) {
        val caster = this.caster!!
        val effect = effectID
        // El efecto 2127 del catálogo Carga desplaza el lanzador. El motor
        // histórico el procesa como una attraction de la objetivo (efecto 6).
        // Adapter solo este hechizo dedicado, sin cambiar los hechizos ordinarios.
        if (effect == 2127 && getSpell() == 30165) {
            direct(fight, target, 423, value, value, third, turn2)
            return
        }
        if (effect == 2126 || effect == 2134) {
            val nativeEffect = bestDamageEffect(caster) - (if (effect == 2134) 5 else 0)
            direct(fight, target, nativeEffect, value, value, third, turn2)
            return
        }
        if (effect == 2135) {
            for (nativeEffect in intArrayOf(266, 268, 269, 271)) direct(fight, target, nativeEffect, value, value, third, turn2)
            return
        }
        if (effect == 2169 || effect == 2170) {
            buff(target, if (effect == 2169) 145 else 171, value, caster)
            buff(caster, if (effect == 2169) 112 else 115, value, caster)
            return
        }
        if (effect == 2182 || effect == 2183) {
            for (stat in (if (effect == 2182) 210 else 215)..(if (effect == 2182) 214 else 219)) buff(target, stat, value, caster)
            return
        }
        if (effect == 2008 || effect == 2112 || effect == 2157) {
            buff(target, if (effect == 2112) 182 else effect, if (effect == 2112) -value else value, caster)
            return
        }
        if (effect == 2171) {
            direct(fight, target, 108, value, value, third, turn2)
            return
        }
        if (effect == 2136 || effect == 2174 || effect == 2175) {
            percentLife(fight, target, value, if (effect == 2136) 100 else if (effect == 2174) 97 else bestDamageEffect(caster))
            return
        }
        if (effect == 2139) {
            symmetry(fight, target)
            return
        }
        if (effect == 300) {
            GladiaFightRules.register(fight, target, getSpell(), first, second)
            return
        }
        if (effect == 788) {
            target.addBuff(788, first, turn2, first, second, third, dispellable, getSpell(), caster, true)
            val triggered = Effect(first, 0, third, second, 0, 0, caster, getSpell(), dispellable)
            val trigger = EffectTrigger(30854, "91,92,93,94,95,96,97,98,99,100,82", 0, if (dispellable) 1 else 0, "Castigo Gladiatrool")
            target.addBuffOnHit(788, first, second, third, 0, turn2, trigger, triggered, caster, getSpell(), 0)
            return
        }
        if ((effect == 181 || effect == 185) && first < 1) throw IllegalStateException("Invocación Gladiatrool no adaptada")
        super.applyEffectOnTarget(fight, target, value)
    }

    override fun applyEffectWithoutTarget(fight: Fight, dmge: Int) {
        val value = dmge
        if (!allowed(fight)) return
        if ((effectID == 181 || effectID == 185) && first < 1) throw IllegalStateException("Invocación Gladiatrool no adaptada")
        if (effectID == 2136) {
            applyEffectOnTarget(fight, this.caster!!, value)
            return
        }
        val prior = APPLYING.get()
        APPLYING.set(this)
        try {
            super.applyEffectWithoutTarget(fight, value)
        } finally {
            if (prior == null) APPLYING.remove() else APPLYING.set(prior)
        }
    }

    private fun direct(fight: Fight, target: Fighter, effect: Int, min: Int, max: Int, args: Int, duration: Int) {
        Effect.applyDemonisDirectEffect(fight, this.caster, target, this.cell, getSpell(), rank, effect, min, max, args, duration, critical)
    }

    private fun buff(target: Fighter, effect: Int, value: Int, caster: Fighter) {
        target.addBuff(effect, value, turn2, Math.abs(value), 0, third, dispellable, getSpell(), caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(caster.getFight()!!, 7, effect, "" + caster.getId(), target.getId().toString() + "," + value + "," + turn2)
    }

    private fun percentLife(fight: Fight, target: Fighter, percent: Int, damageEffect: Int) {
        val caster = this.caster!!
        val element = if (damageEffect == 100) 0 else if (damageEffect == 97) 1 else if (damageEffect == 99) 2 else if (damageEffect == 96) 3 else 4
        val fixed = intArrayOf(244, 240, 243, 241, 242)
        val resist = intArrayOf(214, 210, 213, 211, 212)
        var raw = Math.max(0, caster.pdv).toLong() * Math.max(0, percent) / 100
        val resistance = target.getTotalStats().getEffect(resist[element])
        raw = Math.max(0, raw - target.getTotalStats().getEffect(fixed[element]))
        raw = raw * (100L - Math.min(100, resistance.toLong())) / 100
        raw = raw * (100L + caster.getTotalStats().getEffect(2008)) / 100
        var damage = applySpecificCasesBeforeDamage(Math.min(Int.MAX_VALUE.toLong(), Math.max(0, raw)).toInt(), target, caster, fight, element)
        damage = Math.max(0, Math.min(target.pdv, damage))
        target.removePdv(caster, damage)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, "" + caster.getId(), target.getId().toString() + ",-" + damage + "," + element)
        if (target.pdv <= 0 && !target.isDead) fight.onFighterDie(target, caster)
    }

    private fun symmetry(fight: Fight, target: Fighter) {
        if (target.haveState(6) || target.haveState(7) || target.haveState(8) || target.cell == null) return
        val x = 2 * PathFinding.getCellXCoord(fight.getMap(), this.caster!!.cell!!.getId()) - PathFinding.getCellXCoord(fight.getMap(), target.cell!!.getId())
        val y = 2 * PathFinding.getCellYCoord(fight.getMap(), this.caster!!.cell!!.getId()) - PathFinding.getCellYCoord(fight.getMap(), target.cell!!.getId())
        for (cell in fight.getMap().getCases()) if (PathFinding.getCellXCoord(fight.getMap(), cell.getId()) == x && PathFinding.getCellYCoord(fight.getMap(), cell.getId()) == y) {
            if (!cell.isWalkable(true) || !cell.getFighters().isEmpty()) return
            target.cell!!.removeFighter(target)
            target.cell = cell
            cell.addFighter(target)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, "" + this.caster!!.getId(), target.getId().toString() + "," + cell.getId())
            Trap.doTraps(fight, target)
            return
        }
    }

    companion object {
        private val APPLYING = ThreadLocal<GladiaEffect>()

        @JvmStatic
        fun buffDispellable(fight: Fight?, spell: Int, nativeValue: Boolean): Boolean {
            val source = APPLYING.get()
            return if (fight != null && fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL && source != null && source.getSpell() == spell) source.dispellable else nativeValue
        }

        @JvmStatic
        fun knownCondition(condition: String): Boolean = condition.isEmpty() || condition.matches("FT%2:[01]|FT>0|C[mp][=<>][0-9]+|FS[=!]105|PB[=!]86".toRegex())

        @JvmStatic
        fun bestDamageEffect(caster: Fighter): Int {
            val stats = intArrayOf(118, 126, 123, 119)
            val damage = intArrayOf(97, 99, 96, 98)
            var best = 0
            for (i in 1 until stats.size) if (caster.getTotalStats().getEffect(stats[i]) > caster.getTotalStats().getEffect(stats[best])) best = i
            return damage[best]
        }
    }
}
