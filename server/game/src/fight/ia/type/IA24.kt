package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA24(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA24") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val friend = Function.getInstance().getNearestFriendNoInvok(this.fight, this.fighter)

            if (!Function.getInstance().moveNearIfPossible(this.fight, this.fighter, friend))
                if (!Function.getInstance().buffIfPossible(this.fight, this.fighter, friend))
                    Function.getInstance().moveFarIfPossible(this.fight, this.fighter)

            addNext(this::decrementCount, 800)
        } else {
            this.isStop = true
        }
    }
}
