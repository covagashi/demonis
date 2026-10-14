package fight.ia.type

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA19(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA19") {

    private var tp = false

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val friend = Function.getInstance().getAllyClosestToEnnemy(this.fight, this.fighter)
            val friend2 = Function.getInstance().getNearestFriend(this.fight, this.fighter)
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            var dist1 = PathFinding.getDistanceBetween(this.fight.getMap(), friend!!.cell!!.id, ennemy!!.cell!!.id)
            val dist2 = PathFinding.getDistanceBetween(this.fight.getMap(), this.fighter!!.cell!!.id, ennemy!!.cell!!.id)

            var needTp = dist2 > dist1

            if (dist2 <= 3) {
                needTp = false
                this.tp = true
            }

            if (needTp && !this.tp && Function.getInstance().tpIfPossibleTynril(this.fight, this.fighter, friend) == 0) {
                this.tp = true
            } else if (!needTp) {
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                dist1 = -5
            }

            if (this.fighter.getCurPm(this.fight) > 0 && dist1 != -5) {
                val dist = PathFinding.getDirBetweenTwoCase(this.fighter!!.cell!!.id, ennemy!!.cell!!.id, this.fight.getMap(), true).code
                if (dist > 1) {
                    Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                }
            }

            if (!Function.getInstance().HealIfPossiblefriend(fight, this.fighter, friend2)) {
                Function.getInstance().attackIfPossibleTynril(this.fight, this.fighter, ennemy)
            }
            this.addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
