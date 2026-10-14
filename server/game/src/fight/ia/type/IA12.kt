package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

/**
 * Creado por Locos el 04/10/2015.
 */
class IA12(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA12") {

    private var attack = 0
    private var boost = false

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var PA = this.fighter.getCurPa(this.fight)
            var PM = this.fighter.getCurPm(this.fight)
            var time = 100
            var maxPo = 1
            var action = false

            if (this.fighter.mob!!.pa < PA) this.boost = true

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)

            var target = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 3)

            if (target != null)
                if (target.isHide())
                    target = null


            PA = this.fighter.getCurPa(this.fight)
            PM = this.fighter.getCurPm(this.fight)

            if (PA > 0 && ennemy != null) {
                var num = 0
                while (PA > 3) {
                    num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                    if (num != 0) {
                        PM = this.fighter.getCurPm(this.fight)
                        if (PM > 0) {
                            num = Function.getInstance().movediagIfPossible(this.fight, this.fighter, ennemy)
                            if (num == 0) {
                                val numable = Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                                if (!numable) {
                                    time = num
                                    action = true
                                    break
                                }
                            }
                        } else {
                            time = num
                            action = true
                            this.attack++
                            break
                        }
                    } else {
                        PA = this.fighter.getCurPa(this.fight)
                    }
                }
                if (num == 0 && PM > 0) {
                    num = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                    if (num != 0) {
                        time = num
                        action = true
                    }
                }
            }

            if ((this.fighter.getCurPa(this.fight) == 0 || this.fighter.getCurPa(this.fight) < 4) && this.fighter.getCurPm(this.fight) == 0)
                this.isStop = true

            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
