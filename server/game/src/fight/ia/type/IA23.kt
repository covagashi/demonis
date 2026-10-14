package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA23(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA23") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestFriendNoInvok(this.fight, this.fighter)

            if (!Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy))
                Function.getInstance().HealIfPossible(this.fight, this.fighter, false)

            addNext(this::decrementCount, 500)
        } else {
            this.isStop = true
        }
    }
}
