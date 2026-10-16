package game.handler

import client.Player
import common.SocketManager
import game.GameClient
import java.util.*

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class JobPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Enemigo Paquete **/
    /**
     * JobOption Paquete *
     */
    fun parseJobOption(packet: String) {
        when (packet[1]) {
            'O' -> {
                val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
                val pos = (infos[0]).toInt()
                val option = (infos[1]).toInt()
                val slots = (infos[2]).toInt()
                val player = this.player!!
                val SM = player.getJobByClientIndex(pos)
                if (SM == null)
                    return
                SM.setOptBinValue(option)
                SM.slotsPublic = slots
                SocketManager.GAME_SEND_JO_PACKET(player, SM)
            }
        }
    }
}
