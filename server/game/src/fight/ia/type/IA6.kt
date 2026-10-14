package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA6(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA6") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            if (!Function.getInstance().invocIfPossible(this.fight, this.fighter)) {
                val friend = Function.getInstance().getNearestFriend(this.fight, this.fighter)
                val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

                if (!Function.getInstance().HealIfPossible(this.fight, this.fighter, false)) {
                    if (!Function.getInstance().buffIfPossible(this.fight, this.fighter, friend)) {
                        if (!Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter)) {
                            if (!Function.getInstance().HealIfPossible(this.fight, this.fighter, true)) {
                                val attack = Function.getInstance().attackIfPossibleAll(fight, this.fighter, ennemy)

                                if (attack != 0) {
                                    if (attack == 5) this.isStop = true
                                    if (Function.getInstance().moveFarIfPossible(this.fight, this.fighter) != 0) this.isStop = true
                                }
                            }
                        }
                    }
                }
            }

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
