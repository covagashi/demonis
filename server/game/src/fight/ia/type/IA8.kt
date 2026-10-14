package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA8(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA8") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var action = false
            var PA = 0
            var PM = this.fighter.getCurPm(this.fight)
            var maxPo = 1
            var time = 100

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            var target = Function.getInstance().getNearestInvocnbrcasemax(this.fight, this.fighter, 0, maxPo)//2 = po min 1 + 1;

            if (PM > 0 && target == null) {
                val num = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                if (num != 0) {
                    time = num
                    action = true
                    target = Function.getInstance().getNearestInvocnbrcasemax(this.fight, this.fighter, 0, maxPo)//2 = po min 1 + 1;
                }
            }

            PA = this.fighter.getCurPa(this.fight)
            PM = this.fighter.getCurPm(this.fight)

            if (PA > 0 && !action) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, ennemy)) {
                    time = 400
                    action = true
                }
            }
            if (PA > 0 && !action && target != null) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, target, this.buffs)) {
                    time = 400
                    action = true
                }
            }

            if (PM > 0 && !action) {
                val num = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                if (num != 0) time = num
            }

            if (this.fighter.getCurPa(fight) == 0 && this.fighter.getCurPm(fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
