package game.handler

import client.Player
import common.SocketManager
import game.GameClient
import java.util.*
import org.slf4j.LoggerFactory
import fight.toggleHelp
import fight.toggleLockSpec
import fight.toggleLockTeam
import fight.toggleOnlyGroup

private val log = LoggerFactory.getLogger("game.handler.FightPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class FightPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Friend Paquete **/
    /**
     * Pelea Paquete *
     */
    fun parseFightPacket(packet: String) {
        try {
            when (packet[1]) {
                'D' -> {
                    var key = -1
                    try {
                        key = (packet.substring(2).replace((0x0).toString()+ "", "")).toInt()
                    } catch (e: Exception) {
                        log.error("Error en parseFightPacket", e)
                    }
                    if (key == -1)
                        return
                    SocketManager.GAME_SEND_FIGHT_DETAILS(client, this.player!!.getCurMap().getFight(key))
                }
                'H' -> {
                    val player = this.player!!
                    if (player.getFight() == null)
                        return
                    player.getFight().toggleHelp(player.getId())
                }
                'L' -> {
                    SocketManager.GAME_SEND_FIGHT_LIST_PACKET(client, this.player!!.getCurMap())
                }
                'N' -> {
                    val player = this.player!!
                    if (player.getFight() == null)
                        return
                    player.getFight().toggleLockTeam(player.getId())
                }
                'P' -> {
                    val player = this.player!!
                    if (player.getFight() == null || player.getParty() == null)
                        return
                    player.getFight().toggleOnlyGroup(player.getId())
                }
                'S' -> {
                    val player = this.player!!
                    if (player.getFight() != null)
                        player.getFight().toggleLockSpec(player)
                }
            }
        } catch (e: Exception) {
            log.error("Error en parseFightPacket", e)
        }
    }
}
