package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import game.world.World

import java.util.ArrayList

/**
 * Creado por Locos el 04/10/2015.
 */
class IA81(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA81") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPoDammage = 1
            var maxPoHeal = 1
            var MaxPoBuff = 1
            var action = false

            // MÁX PO DAMMAGE
            maxPoDammage = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            // MÁX PO APOYO
            MaxPoBuff = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.buffs)

            // MÁX PO CURA
            maxPoHeal = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.heals)

            val AllyToHeal = Function.getInstance().getAlliesToHeal(this.fight, this.fighter, 80)
            val AllyToBuff = Function.getInstance().getAllyToBuff(this.fight, this.fighter)


            // Se intenta la cura de zona
            if (AllyToHeal.size >= 2) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, this.fighter, World.world.getSort(1274)!!.getStatsByLevel(1)) != 0) {
                    time = 1000
                    action = true
                }
            }

            // Se intenta la cura de aliado
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, false, 50) != 0) {
                    time = 1000
                    action = true
                }
            }

            // Se intenta el autoheal
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 50) != 0) {
                    time = 1000
                    action = true
                }
            }

            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, maxPoDammage + 1)//2 = po min 1 + 1;
            val A = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 1, maxPoHeal + 1)// pomax +1;

            if (C != null && C.isHide()) C = null

            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, false, 98) != 0) {
                    time = 1000
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && AllyToBuff != null && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, AllyToBuff)
                if (value != 0) {
                    time = value
                    action = true
                }
            } else {
                val value = Function.getInstance().movetoAttackwithLOS(this.fight, this.fighter, ennemy, maxPoDammage + this.fighter.getBuffValue(117) - this.fighter.getBuffValue(116))
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action && AllyToBuff != null) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, AllyToBuff, this.buffs)) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && A != null) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, A, this.buffs)) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 1000
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && A == null && AllyToHeal.size > 0 && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, AllyToHeal[0])
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (num != 0) {
                    time = num
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                if (value != 0) time = value
            }

            if ((this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) || !action) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
