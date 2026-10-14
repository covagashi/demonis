package event

import area.map.GameCase
import client.Player

/**
 * Creado por Locos el 02/10/2016.
 */
interface IEvent {

    fun prepare()
    fun perform()
    fun execute()
    fun close()

    @Throws(Exception::class)
    fun onReceivePacket(manager: EventManager, player: Player, packet: String): Boolean
    fun getEmptyCellForPlayer(player: Player): GameCase?
}
