package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA21(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA21") {

    override fun apply() {
        @Suppress("unused")
        var time = 100
        var maxPo = 1
        var action = false
        @Suppress("unused")
        val E = Function.getNearestEnnemy2(this.fight, this.fighter)

        maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

        val firstEnnemy = Function.getNearestEnnemynbrcasemaxNoHide(this.fight, this.fighter, 1, maxPo + 1)
        val secondEnnemy = Function.getNearestEnnemynbrcasemaxNoHide(this.fight, this.fighter, 0, 2)

        if (this.fighter.getCurPa(this.fight) > 0 && !action) {
            if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                time = 400
                action = true
            }
        }

        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            Function.getInstance().buffIfPossibleKrala(this.fight, this.fighter, this.fighter)
            Function.getInstance().invoctantaIfPossible(this.fight, this.fighter)
            //System.out.println("Ella ha invocado si puede " );
            if (this.fighter.getCurPa(this.fight) > 0 && firstEnnemy != null && secondEnnemy == null && !action) {
                val num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (num != 0) {
                    time = num
                    action = true
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && secondEnnemy != null && !action) {
                val num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (num != 0) {
                    time = num
                    action = true
                }
            }
            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
