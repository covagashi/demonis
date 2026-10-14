package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA29(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA29") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            if (!Function.getInstance().buffIfPossibleTortu(this.fight, this.fighter, this.fighter))
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
            Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
