package game.handler

import client.Player
import database.Database
import game.GameClient
import java.util.*
import client.addChanel

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class ChannelPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Conquest Paquete **/
    /**
     * Gato Paquete *
     */
    fun parseChanelPacket(packet: String) {
        when (packet[1]) {
            'C' -> {
                subscribeChannels(packet)
            }
        }
    }

    private fun subscribeChannels(packet: String) {
        val chan = packet[3] + ""
        when (packet[2]) {
            '+' -> this.player!!.addChanel(chan)
            '-' -> {
                this.player!!.removeChanel(chan)
            }
        }
        Database.getStatics().playerData.update((this.player)!!)
    }
}
