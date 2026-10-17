package fight.ia.type

import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import fight.canCastSpell1
import fight.tryCastSpell

/**
 * Creado por Locos el 24/01/2017.
 */
class IA70(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA70") {

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            //12 PA - 5 PM
            // invocación corbac : 3 PA
            // sanción tenebrosa : 4 PA
            //carapaces de alas : 2 PA    ya no juega durante 3 turnos
            // Enlace volatile : 2 PA   +CC
            var time = 100
            var action = false

            val sanction = this.fighter.mob!!.spells[627]
            val lien = this.fighter.mob!!.spells[628]
            val invocation = this.fighter.mob!!.spells[629]
            val carapce = this.fighter.mob!!.spells[630]

            if (!this.fighter.haveInvocation()) {
                val cell = PathFinding.getAvailableCellArround(this.fight, this.fighter.cell!!.id, null)
                if (this.fight.canCastSpell1(this.fighter, invocation!!, this.fighter.cell!!, cell)) {
                    this.fight.tryCastSpell(this.fighter, invocation, cell)
                    time = 1500
                    action = true
                }
            }

            if (this.fight.canCastSpell1(this.fighter, lien!!, this.fighter.cell!!, this.fighter.cell!!.id) && !action) {
                this.fight.tryCastSpell(this.fighter, lien, this.fighter.cell!!.id)
                time = 1000
                action = true
            }

            if (this.fight.canCastSpell1(this.fighter, carapce!!, this.fighter.cell!!, this.fighter.cell!!.id) && !action) {
                this.fight.tryCastSpell(this.fighter, carapce, this.fighter.cell!!.id)
                time = 1500
                action = true
            }

            var ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            var nearestEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 3)//2 = po min 1 + 1;

            if (nearestEnnemy != null) if (nearestEnnemy.isHide()) nearestEnnemy = null
            if (ennemy != null) if (ennemy.isHide()) ennemy = null

            if (this.fighter.getCurPm(this.fight) > 0 && nearestEnnemy != null && !action) {
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, nearestEnnemy)
                time = 1000
            } else if (this.fighter.getCurPm(this.fight) > 0 && nearestEnnemy == null && !action) {
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, ennemy)
                time = 1000
            }

            if (this.fighter.getCurPa(this.fight) > 0 && nearestEnnemy != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && ennemy != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                nearestEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 20)//2 = po min 1 + 1;
                Function.getInstance().moveNearIfPossible(this.fight, this.fighter, nearestEnnemy)
                time = 1000
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
