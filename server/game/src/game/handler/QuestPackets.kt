package game.handler

import area.map.entity.MountPark
import client.Player
import common.SocketManager
import game.GameClient
import java.util.*
import quest.Quest

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class QuestPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin MountPark Paquete **/
    /**
     * Misión Paquete *
     */
    fun parseQuestData(packet: String) {
        when (packet[1]) {
            'L' -> {
                SocketManager.QuestList(client, (this.player)!!)
            }
            'S' -> {
                try {
                    val QuestID = (packet.substring(2)).toInt()
                    val quest = Quest.getQuestById(QuestID)
                    if (quest == null) return
                    SocketManager.QuestGep(client, quest, (this.player)!!)
                } catch (e: NumberFormatException) {
                    return
                }
            }
        }
    }
}
