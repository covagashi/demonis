package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA31(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA31") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val nearestEnnemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            val longestEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 3)

            if (!Function.getInstance().moveNearIfPossible(this.fight, this.fighter, nearestEnnemy))
                if (Function.getInstance().attackIfPossiblerat(this.fight, this.fighter, nearestEnnemy, longestEnnemy == null) == 0)
                    Function.getInstance().moveNearIfPossible(this.fight, this.fighter, nearestEnnemy)

            addNext(this::decrementCount, 800)
        } else {
            this.isStop = true
        }
    }
}
