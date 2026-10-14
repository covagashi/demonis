package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA39(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA39") {

    private var attack: Byte = 0

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val time = 100
            var maxPo = 1
            var minPo = 0
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            if (this.fighter.getCurPa(this.fight) > 0) {
                Function.getInstance().attackIfPossibleCroca(this.fight, this.fighter, ennemy)
            }
            Function.getInstance().invocIfPossible(this.fight, this.fighter)
            Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter)
            if (this.fighter.getCurPm(this.fight) > 0) {
                Function.getInstance().moveenfaceIfPossibleWithLOS(this.fight, this.fighter, ennemy, maxPo + 1 + this.fighter.getBuffValue(117))
                if (this.fighter.getCurPa(this.fight) > 0) {
                    Function.getInstance().attackIfPossibleCroca(this.fight, this.fighter, ennemy)
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                Function.getInstance().attackIfPossibleCroca(this.fight, this.fighter, ennemy)
            }
            if (this.fighter.getCurPm(this.fight) > 0) {
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                if (this.fighter.getCurPa(this.fight) > 0) {
                    Function.getInstance().attackIfPossibleCroca(this.fight, this.fighter, ennemy)
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0) {
                Function.getInstance().attackIfPossibleCroca(this.fight, this.fighter, ennemy)
            }
            addNext(this::decrementCount, time)
            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
