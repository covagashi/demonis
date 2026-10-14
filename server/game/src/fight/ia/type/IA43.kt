package fight.ia.type

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA43(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA43") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var action = false

            val E = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, 50)// pomax +1;
            var L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, 5)// pomax +1;

            if (PathFinding.getcasebetwenenemie(this.fighter.cell!!.id, this.fight.getMap(), this.fight, this.fighter)) {
                action = true
                this.isStop = true
            }
            if (L != null && L.isHide())
                L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, 10)// pomax +1;
            if (this.fighter.getCurPm(this.fight) > 0 && L != null && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, L)
                if (value != 0) {
                    time = value
                    Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, 5)// pomax +1;
                }
            } else if (this.fighter.getCurPm(this.fight) > 0 && L == null && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, E)
                if (value != 0) {
                    time = value
                    Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, 5)// pomax +1;
                }
            }

            if (this.fighter.getCurPm(this.fight) == 0) this.isStop = true

            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
