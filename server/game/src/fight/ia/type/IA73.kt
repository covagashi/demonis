package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function
import fight.canCastSpell1
import fight.tryCastSpell

/**
 * Creado por Locos el 04/10/2015.
 */
class IA73(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA73") {

    override fun apply() {
        if (this.count > 0 && this.fighter.canPlay() && !this.isStop) {
            val target = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            val invocator = this.fighter.invocator
            if (target == null) return

            if (!Function.getInstance().buffIfPossible(this.fight, this.fighter, invocator)) {
                Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter)
            }

            val value = Function.getInstance().moveToAttackIfPossible(this.fight, this.fighter)
            val cellId = value - (value / 1000) * 1000
            val spellStats = this.fighter.mob!!.spells[value / 1000]

            if (cellId != -1) {
                if (this.fight.canCastSpell1(this.fighter, spellStats!!, this.fighter.cell!!, cellId))
                    this.fight.tryCastSpell(this.fighter, spellStats, cellId)
            } else if (Function.getInstance().moveFarIfPossible(this.fight, this.fighter) != 0) {
                this.isStop = true
            }

            addNext(this::decrementCount, 800)
        } else {
            this.isStop = true
        }
    }
}
