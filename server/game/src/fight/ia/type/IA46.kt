package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA46(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA46") {

    private var boost = false
    private var heal = false

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false
            val A = Function.getInstance().getNearestFriend(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            var L = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 3, maxPo + 1)// pomax +1;
            if (this.fighter.getCurPa(this.fight) > 0 && (L != null || A != null) && !this.boost) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, (if (L == null) A else L), this.buffs)) {
                    time = 1000
                    action = true
                    this.boost = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && !this.heal) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 50) != 0) {
                    time = 2000
                    action = true
                    this.heal = true
                }
            }


            if (L != null && (L.pdv * 100) / L.pdvMax > 99)
                L = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 1, maxPo)
            if (L != null) if (L.isHide()) L = null

            if (this.fighter.getCurPm(this.fight) > 0 && L == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, A)
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestAminoinvocnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    if (maxPo == 1) L = null
                }
            }
            if (this.fighter.getCurPm(this.fight) > 0 && !action && L != null && !this.heal) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, A)
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestinvocateurnbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    if (maxPo == 1) L = null
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && !this.heal) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 50) != 0) {
                    time = 2000
                    action = true
                    this.heal = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, false, 99) != 0) {
                    time = 2000
                    action = true
                    this.heal = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action && this.heal || this.fighter.getCurPm(this.fight) > 0 && !action && this.boost) {
                val value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0 || this.heal && this.boost && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
