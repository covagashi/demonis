package fight.ia.type

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA28(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA28") {

    private var tp = false
    private var invoc = false

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var target = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 11)
            var time = 1000
            var dist = 1000

            if (target == null) {
                for (t in Function.getLowHpEnnemyList(this.fight, this.fighter)!!.values) {
                    if (t != null && !t.isHide()) {
                        val tDist = PathFinding.getDistanceBetweenTwoCase(this.fight.getMap(), this.fighter.cell, t.cell)
                        if (tDist < dist) {
                            target = t
                            dist = tDist
                        }
                    }
                }
            }

            if (dist == 1000) {
                if (target != null) {
                    dist = PathFinding.getDistanceBetweenTwoCase(this.fight.getMap(), this.fighter.cell, target!!.cell)
                } else {
                    target = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 50)
                    dist = PathFinding.getDistanceBetweenTwoCase(this.fight.getMap(), this.fighter.cell, target!!.cell)
                }
            }

            if (!this.invoc && Function.getInstance().tryTurtleInvocation(this.fight, this.fighter)) {
                time = 1500
                this.invoc = true
            }

            if (!this.tp && Function.getInstance().TPIfPossiblesphinctercell(this.fight, this.fighter, target)) {
                this.tp = true
                time = 400
            }
            if (dist <= 5 && this.fighter.getCurPm(this.fight) >= dist && Function.getInstance().moveNearIfPossible(this.fight, this.fighter, target)) {
                time = 600
            }
            if (!this.tp && Function.getInstance().TPIfPossiblesphinctercell(this.fight, this.fighter, target)) {
                this.tp = true
                time = 400
            }

            if (Function.getInstance().attackIfPossiblesphinctercell(this.fight, this.fighter, target) == 0) {
                time = 800
            }

            this.addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
