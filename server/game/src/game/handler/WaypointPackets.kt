package game.handler

import client.Player
import common.SocketManager
import game.GameClient
import java.util.*
import org.slf4j.LoggerFactory
import client.Zaapi_close
import client.Zaapi_use
import client.stopZaaping
import client.usePrisme
import client.useZaap

private val log = LoggerFactory.getLogger("game.handler.WaypointPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class WaypointPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Hechizo Paquete **/
    /**
     * Waypoint Paquete *
     */
    fun parseWaypointPacket(packet: String) {
        when (packet[1]) {
            'U' -> {
                waypointUse(packet)
            }
            'u' -> {
                zaapiUse(packet)
            }
            'p' -> {
                prismUse(packet)
            }
            'V' -> {
                waypointLeave()
            }
            'v' -> {
                zaapiLeave()
            }
            'w' -> {
                client.prismLeave()
            }
        }
    }

    private fun waypointUse(packet: String) {
        try {
            val id = (packet.substring(2).toShort())
            /*final Party party = this.player.getParty()
            if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                party.getPlayers().stream().filter({ follower1 -> party.isWithTheMaster(follower1, false) && follower1.getExchangeAction() == null }).forEach { follower -> 
                    follower.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAAPING, null))
                    follower.useZaap(id) }
            }*/

            val player = this.player ?: return
            // Upstream 1.8.102 (GameClient.java:10140): una sesión de exploración de Frigost elige destino.
            if (!feature.frigost.FrigostExploration.select(player, id)) player.useZaap(id)
        } catch (e: Exception) {
            log.error("Error en waypointUse", e)
        }
    }

    private fun zaapiUse(packet: String) {
        val player = this.player ?: return
        if (player.getDeshonor() >= 2) {
            SocketManager.GAME_SEND_Im_PACKET(player, "183")
            return
        }
        /*final Party party = this.player.getParty()
        if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
            party.getPlayers().stream().filter({ follower1 -> party.isWithTheMaster(follower1, false) && follower1.getExchangeAction() == null }).forEach { follower -> 
                follower.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAPPI, null))
                follower.getGameClient().waypointPackets.zaapiUse(packet) }
        }*/

        player.Zaapi_use(packet)
    }

    private fun prismUse(packet: String) {
        val player = this.player ?: return
        if (player.getDeshonor() >= 2) {
            SocketManager.GAME_SEND_Im_PACKET(player, "183")
            return
        }
        player.usePrisme(packet)
    }

    private fun waypointLeave() {
        val player = this.player ?: return
        player.stopZaaping()
    }

    private fun zaapiLeave() {
        val player = this.player ?: return
        player.Zaapi_close()
    }
}
