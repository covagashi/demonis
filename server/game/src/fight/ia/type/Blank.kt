package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractIA

/**
 * Creado por Locos el 18/09/2015.
 */
class Blank(fight: Fight, fighter: Fighter) : AbstractIA(fight, fighter, 1.toByte(), "IABlank") {

    override fun apply() {
        this.isStop = true
    }
}
