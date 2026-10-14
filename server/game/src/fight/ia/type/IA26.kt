package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA26(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA26") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            Function.getInstance().attackIfPossibleAll(this.fight, this.fighter, ennemy)

            if (!Function.getInstance().invocIfPossible(this.fight, this.fighter))
                if (!Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy))
                    if (!Function.getInstance().buffIfPossibleKitsou(this.fight, this.fighter, this.fighter))
                        if (Function.getInstance().attackIfPossibleAll(this.fight, this.fighter, ennemy) == 0)
                            Function.getInstance().moveFarIfPossible(this.fight, this.fighter)

            addNext(this::decrementCount, 2000)
        } else {
            this.isStop = true
        }
    }
}
