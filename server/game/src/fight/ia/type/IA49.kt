package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA49(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA49") {

    private var attack: Byte = 0
    private var boost = false

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false

            var E = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 100)
            if (this.attack >= 1) E = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            var L = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
            var C = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;

            if (this.attack >= 1) {
                L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
            }

            if (C != null) if (C.isHide()) C = null
            if (L != null) if (L.isHide()) L = null
            if (maxPo == 1) L = null

            if (this.fighter.getCurPm(this.fight) > 0 && L == null && C == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, E)
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    C = Function.getInstance().getNearestAllnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    if (this.attack >= 1) {
                        L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                        C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    }
                    if (maxPo == 1) L = null
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && !this.boost) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 1000
                    action = true
                    boost = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && L != null && C == null && !action) {
                val value = Function.getInstance().attackAllIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                    this.attack++
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackAllIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                    this.attack++
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, E)
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
