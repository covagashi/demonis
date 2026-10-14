package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA56(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA56") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1 + this.fighter.getBuffValue(117))// pomax +1;
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;

            if (maxPo == 1) L = null
            if (C != null && C.isHide()) C = null
            if (L != null && L.isHide()) L = null

            if (this.fighter.getCurPa(this.fight) > 0) {
                val value = Function.getInstance().attackIfPossibleCMAttirance(this.fight, this.fighter, this.fighter.getCurPa(this.fight))

                if (value != 0) {
                    time = value
                    action = true
                } else {
                    if (!Function.getInstance().attackCacIfPossibleCM(this.fight, this.fighter, this.fighter.getCurPa(this.fight))) {
                        time = 1000
                        action = true
                    }
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0) {
                val value = Function.getInstance().moveenfaceIfPossible(this.fight, this.fighter, ennemy, maxPo + 1 + this.fighter.getBuffValue(117))
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1 + this.fighter.getBuffValue(117))// pomax +1;
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    if (maxPo == 1)
                        L = null
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0) {
                if (Function.getInstance().moveNearIfPossible(fight, this.fighter, ennemy)) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                val value = Function.getInstance().attackIfPossibleCMAttirance(this.fight, this.fighter, this.fighter.getCurPa(this.fight))
                if (value != 0) {
                    time = value
                    action = true
                } else {

                    if (!Function.getInstance().attackCacIfPossibleCM(this.fight, this.fighter, this.fighter.getCurPa(this.fight))) {
                        time = 1000
                        action = true
                    }
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && L != null && C == null) {
                val value = Function.getInstance().attackIfPossibleCM1(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && C != null) {
                val value = Function.getInstance().attackIfPossibleCM1(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && L != null && C == null) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0) {

                val value = Function.getInstance().moveenfaceIfPossible(this.fight, this.fighter, ennemy, maxPo + 1 + this.fighter.getBuffValue(117))
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
