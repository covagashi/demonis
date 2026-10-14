package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA76(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA76") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            val ennemyBuffed = Function.getInstance().getEnnemyWithBuff(this.fight, this.fighter)

            for (S in this.highests!!) {
                if (S != null && S.maxPO > maxPo) {
                    maxPo = S.maxPO
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0) {
                val value = Function.getInstance().moveToAttackIfPossibleAll(this.fight, this.fighter)
                if (value != -1) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (ennemyBuffed != null) {
                    if (Function.getInstance().debuffIfPossiblePerco(this.fight, this.fighter, ennemyBuffed)) {
                        time = 800
                        action = true
                    }
                } else {
                    if (Function.getInstance().debuffIfPossiblePerco(this.fight, this.fighter, ennemy)) {
                        time = 800
                        action = true
                    }
                }

            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().attackIfPossiblePerco(this.fight, this.fighter, ennemy, this.highests) != 0) {
                    time = 500
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, false)) {
                    time = 500
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                if (Function.getInstance().moveFarIfPossible(this.fight, this.fighter) == 0) {
                    time = 1000
                }
            }



            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
