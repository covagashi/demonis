package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA44(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA44") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var action = false
            val E = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
            var A = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 0, 5)//2 = po min 1 + 1;
            var A1 = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;

            if (A != null && (A.pdv * 100) / A.pdvMax > 90) A = null
            if (A1 != null && (A1.pdv * 100) / A1.pdvMax > 90) A1 = null
            if (C != null && C.isHide()) C = null

            if (this.fighter.getCurPm(this.fight) > 0 && A != null && A1 == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, A)
                if (value != 0) {
                    time = value
                    action = true
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    A1 = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                }
            } else if (this.fighter.getCurPm(this.fight) > 0 && C == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, E)
                if (value != 0) {
                    time = value
                    action = true
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && A1 != null && !action) {
                val value = Function.getInstance().attackIfPossiblevisee(this.fight, this.fighter, A1, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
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
