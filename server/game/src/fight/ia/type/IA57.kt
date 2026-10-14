package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA57(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA57") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
            val A = Function.getInstance().getNearestAminbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;

            if (maxPo == 1) L = null
            if (C != null && C.isHide()) C = null
            if (L != null && L.isHide()) L = null

            if (this.fighter.getCurPm(this.fight) > 0 && L == null && C == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    if (maxPo == 1) L = null
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, ennemy)) {
                    time = 2000
                    action = true
                }
                if (this.fighter.getCurPm(this.fight) > 0 && L != null && C == null) {
                    val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                    if (value != 0) {
                        time = value
                        action = true
                        L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                        C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                        if (maxPo == 1) L = null
                    }
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && A != null) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, A, this.buffs)) {
                    time = 400
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && L != null && C == null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
