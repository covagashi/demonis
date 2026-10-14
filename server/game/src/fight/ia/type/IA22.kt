package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA22(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA22") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            if (Function.getInstance().IfPossibleRasboulvulner(this.fight, this.fighter, this.fighter) == 0)
                if (Function.getInstance().moveFarIfPossible(this.fight, this.fighter) == 0)
                    if (Function.getInstance().tpIfPossibleRasboul(this.fight, this.fighter, ennemy) == 0)
                        Function.getInstance().invocIfPossible(this.fight, this.fighter)

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
