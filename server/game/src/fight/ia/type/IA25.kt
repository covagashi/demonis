package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA25(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA25") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            val secondEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 5)//2 = po min 1 + 1;
            var target = Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 2)//2 = po min 1 + 1;

            if (target != null) if (target.isHide()) target = null

            if (this.fighter.getCurPm(this.fight) > 0 && secondEnnemy == null && target == null) {
                val num = Function.getInstance().moveautourIfPossible(fight, this.fighter, ennemy)
                if (num != 0) {
                    time = num
                    action = true
                    Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 5)//2 = po min 1 + 1;
                    target = Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                }
            } else if (this.fighter.getCurPm(this.fight) > 0 && secondEnnemy != null && target == null) {
                val num = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, secondEnnemy)
                if (num != 0) {
                    time = num
                    action = true
                    Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 5)//2 = po min 1 + 1;
                    target = Function.getInstance().getNearestEnnemynbrcasemax(fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && target != null && !action) {
                val num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (num != 0) {
                    time = num
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val num = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                if (num != 0) time = num
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
