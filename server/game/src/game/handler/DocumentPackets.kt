package game.handler

import client.Player
import game.GameClient
import java.util.*

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class DocumentPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Dialog Paquete **/
    /**
     * Document Paquete *
     */
    fun parseDocumentPacket(packet: String) {
        when (packet[1]) {
            'V' -> {
                this.player!!.send("dV")
            }
        }
    }
}
