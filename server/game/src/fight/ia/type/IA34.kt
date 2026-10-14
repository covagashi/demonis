package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA34(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA34") {

    private var attack = 0

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false

            var ennemy0 = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 100)
            if (this.attack >= 1) ennemy0 = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            var ennemy1 = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
            var ennemy2 = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;

            if (this.attack >= 1) {
                ennemy1 = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                ennemy2 = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
            }

            if (ennemy2 != null) if (ennemy2.isHide()) ennemy2 = null
            if (ennemy1 != null) if (ennemy1.isHide()) ennemy1 = null
            if (maxPo == 1) ennemy1 = null

            if (this.fighter.getCurPm(this.fight) > 0 && ennemy1 == null && ennemy2 == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy0)
                if (value != 0) {
                    time = value
                    action = true
                    ennemy1 = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    ennemy2 = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    if (this.attack >= 1) {
                        ennemy1 = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                        ennemy2 = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    }
                    if (maxPo == 1) ennemy1 = null
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossible(this.fight, this.fighter, this.invocations)) {
                    time = 2000
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && ennemy1 != null && ennemy2 == null && !action) {
                val value = Function.getInstance().attackAllIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                    this.attack++
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && ennemy2 != null && !action) {
                val value = Function.getInstance().attackAllIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                    this.attack++
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy0)
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
