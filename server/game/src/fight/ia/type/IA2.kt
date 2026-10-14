package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA2(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA2") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val target = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            if (target == null) return
            if (!Function.getInstance().moveNearIfPossible(this.fight, this.fighter, target)) this.isStop = true

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
