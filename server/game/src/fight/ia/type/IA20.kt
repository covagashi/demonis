package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function

import java.util.ArrayList
import java.util.stream.Collectors

/**
 * Creado por Locos el 04/10/2015.
 */
class IA20(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA20") {

    private var attack: Byte = 0

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            val nearestEnnemy = Function.getNearestEnnemynbrcasemaxNoHide(this.fight, this.fighter, 0, 10)
            val highestEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 30)
            val cells = ArrayList<Short>()
            var attack = 0
            var tp = 0
            var action = false

            cells.addAll(this.fight.getAllGlyphs().stream().filter { glyph -> glyph != null && glyph.caster.id == this.fighter.id }.map { glyph -> glyph.cell.id.toShort() }.collect(Collectors.toList()))

            if (nearestEnnemy == null)
                if (Function.getInstance().moveNearIfPossible(this.fight, this.fighter, highestEnnemy))
                    action = true
            if (this.attack.toInt() == 0 && !action)
                attack = Function.getInstance().attackIfPossibleKaskargo(this.fight, this.fighter, this.fighter)

            if (attack != 0) {
                this.attack++
                action = true
            }


            if (!action && !cells.isEmpty()) {
                if (cells.contains(this.fighter.cell!!.id.toShort())) {
                    tp = Function.getInstance().tpIfPossibleKaskargo(this.fight, this.fighter, nearestEnnemy)
                    action = true
                }

            }

            if (this.fighter.getCurPa(this.fight) > 0 && nearestEnnemy != null && !action) {
                val num = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (num != -1 && num != 0) {
                    action = true
                }
            }

            if (!action && !cells.isEmpty()) {
                if (cells.contains(this.fighter.cell!!.id.toShort()))
                    tp = Function.getInstance().tpIfPossibleKaskargo(this.fight, this.fighter, nearestEnnemy)
            }

            if (tp != 0) action = true
            if (!action) Function.getInstance().moveNearIfPossible(this.fight, this.fighter, highestEnnemy)

            addNext(this::decrementCount, 1000)
        } else {
            this.isStop = true
        }
    }
}
