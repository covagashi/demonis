package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA61(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA61") {

    private var attack: Byte = 0

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, maxPo + 1)//po max+ 1;

            if (C != null && C.isHide()) C = null
            if (this.fighter.getCurPm(this.fight) > 0 && C == null && this.attack.toInt() == 0) {
                val value = Function.getInstance().movediagIfPossible(this.fight, this.fighter, ennemy)
                if (value != 0) {
                    time = value
                    action = true
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, maxPo + 1)
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossible(this.fight, this.fighter, this.invocations)) {
                    time = 2000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 400
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                var value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                    this.attack++
                } else if (this.fighter.getCurPm(this.fight) > 0 && this.attack.toInt() == 0) {
                    value = Function.getInstance().movediagIfPossible(this.fight, this.fighter, ennemy)
                    if (value != 0) {
                        time = value
                        action = true
                        Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, maxPo + 1)
                    }
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0 && !action && this.attack > 0) {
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
