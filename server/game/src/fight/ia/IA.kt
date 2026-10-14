package fight.ia

import fight.Fight
import fight.Fighter

/**
 * Creado por Locos el 18/09/2015.
 */
interface IA {

    val fight: Fight
    val fighter: Fighter
    var isStop: Boolean
    fun addNext(runnable: Runnable, time: Int)

    fun apply()
    fun endTurn()
}
