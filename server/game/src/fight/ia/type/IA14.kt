package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function
import fight.spells.SpellGrade
import fight.canCastSpell1
import fight.tryCastSpell

/**
 * Creado por Locos el 04/10/2015.
 */
class IA14(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA14") {

    override fun apply() {
        if (this.count > 0 && this.fighter.canPlay() && !this.isStop) {
            if (!this.fighter.haveInvocation()) {
                if (!Function.getInstance().invocIfPossible(this.fight, this.fighter)) {
                    val target = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
                    val value = Function.getInstance().moveToAttackIfPossible(this.fight, this.fighter)
                    val cellId = value - (value / 1000) * 1000
                    val spellStats = this.fighter.mob!!.spells[value / 1000]

                    if (this.fight.canCastSpell1(this.fighter, spellStats!!, this.fighter.cell!!, cellId)) this.fight.tryCastSpell(this.fighter, spellStats, cellId)
                    else Function.getInstance().moveNearIfPossible(fight, this.fighter, target)
                }
            } else {
                val target = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
                val value = Function.getInstance().moveToAttackIfPossible(this.fight, this.fighter)
                val cellId = value - (value / 1000) * 1000
                val spellStats = this.fighter.mob!!.spells[value / 1000]

                if (this.fight.canCastSpell1(this.fighter, spellStats!!, this.fighter.cell!!, cellId)) this.fight.tryCastSpell(this.fighter, spellStats, cellId)
                else Function.getInstance().moveNearIfPossible(this.fight, this.fighter, target)
            }

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
