package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import fight.spells.SpellGrade

import java.util.ArrayList

/**
 * Creado por Locos el 04/10/2015.
 */
class IA74(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA74") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            val E = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            val spells = ArrayList<SpellGrade>()
            spells.addAll(this.fighter.mob!!.spells.values)

            var ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            if (ennemy != null) if (ennemy.isHide()) ennemy = null
            var PA = this.fighter.getCurPa(this.fight)
            val PM = this.fighter.getCurPm(this.fight)
            if (PM > 0) {
                var value = Function.getInstance().movecacIfPossible(this.fight, this.fighter, ennemy)
                if (value == 0) {
                    val boolvalue = Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                    if (!boolvalue) {
                        while (PA > 3) {
                            value = Function.getInstance().attackIfPossible(this.fight, this.fighter, spells)
                            if (value != 0) {
                                if (value == 800) {
                                    PA = this.fighter.getCurPa(this.fight)
                                } else {
                                    time = 200
                                    break
                                }
                            } else {
                                PA = this.fighter.getCurPa(this.fight)
                            }
                        }
                    } else {
                        while (PA > 3) {
                            value = Function.getInstance().attackIfPossible(this.fight, this.fighter, spells)
                            if (value != 0) {
                                if (value == 800) {
                                    PA = this.fighter.getCurPa(this.fight)
                                } else {
                                    time = 200
                                    break
                                }
                            } else {
                                PA = this.fighter.getCurPa(this.fight)
                            }
                        }
                    }
                } else {
                    while (PA > 3) {
                        value = Function.getInstance().attackIfPossible(this.fight, this.fighter, spells)
                        if (value != 0) {
                            if (value == 800) {
                                PA = this.fighter.getCurPa(this.fight)
                            } else {
                                time = 200
                                break
                            }
                        } else {
                            PA = this.fighter.getCurPa(this.fight)
                        }
                    }
                }
            }

            if ((this.fighter.getCurPa(this.fight) == 0 || PA < 4) && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
