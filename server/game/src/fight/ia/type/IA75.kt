package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

class IA75(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA75") {

    override fun apply() {

        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 1000
            val target = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            if ((this.fighter.getCurPa(this.fight) > 0) and (target != null)) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 1500
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, false)) {
                    time = 1500
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, target)) {
                    time = 1500
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0) {
                if (Function.getInstance().moveNearIfPossible(this.fight, this.fighter, target)) {
                    time = 1500
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().attackIfPossibleTot(this.fight!!, this.fighter!!, target!!)) {
                    time = 1500
                }
            }
            if ((this.fighter.getCurPa(this.fight) == 0 || this.fighter.getCurPa(this.fight) < 4) && this.fighter.getCurPm(this.fight) == 0)
                this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
