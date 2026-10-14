package fight.ia.type

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 24/01/2017.
 */
class IA71(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA71") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            val nearestEnnemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            val ennemy1 = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 13)// pomax +1;
            val ennemy2 = this.getNearestLowerHpEnemy()// low hp enemigo

            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 40) != 0) {
                    time = 1000
                }
            }

            if (ennemy1 == null) {
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, nearestEnnemy)
            }

            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, ennemy1)) {
                    time = 1000
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 1200
                    if (this.fighter.getCurPa(this.fight) > 0) {
                        if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                            time = 1200
                        }
                    }
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && ennemy2 != null) {
                val value = Function.getInstance().attackIfPossibleAll(this.fight, this.fighter, ennemy2)
                if (value != 0) {
                    time = value
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && ennemy1 != null) {
                val value = Function.getInstance().attackIfPossibleAll(this.fight, this.fighter, ennemy1)
                if (value != 0) {
                    time = value
                }
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            this.addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }

    private fun getNearestLowerHpEnemy(): Fighter? {
        for (fighter in Function.getLowHpEnnemyList(this.fight, this.fighter)!!.values)
            if (fighter != null && PathFinding.getDistanceBetweenTwoCase(this.fight.getMap(), this.fighter.cell, fighter.cell) < 8)
                return fighter
        return null
    }
}
