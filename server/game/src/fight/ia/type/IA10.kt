package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA
import fight.ia.util.Function
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import fight.canCastSpell1
import fight.tryCastSpell

/**
 * Creado por Locos el 04/10/2015.
 */
class IA10(fight: Fight, fighter: Fighter, count: Byte) : AbstractIA(fight, fighter, count, "IA10") {

    override fun apply() {
        if (count > 0 && this.fighter.canPlay() && !this.isStop) {
            val target = Function.getInstance().getNearestEnnemy(fight, this.fighter)
            if (target == null) return

            val value = Function.getInstance().moveToAttackIfPossible(fight, this.fighter)
            val cellId = value - (value / 1000) * 1000
            val spellStats = this.fighter.mob!!.spells[value / 1000]

            if (cellId != -1) {
                if (fight.canCastSpell1(this.fighter, spellStats!!, this.fighter.cell!!, cellId))
                    fight.tryCastSpell(this.fighter, spellStats, cellId)
            } else if (this.fighter.haveState(EffectConstant.ETAT_PORTE)) {
                if (!Function.getInstance().HealIfPossible(fight, this.fighter, true))
                    if (!Function.getInstance().HealIfPossible(fight, this.fighter, false))
                        this.isStop = true
            } else {
                this.isStop = true
            }

            addNext(this::decrementCount, 800)
        } else {
            this.isStop = true
        }
    }
}
