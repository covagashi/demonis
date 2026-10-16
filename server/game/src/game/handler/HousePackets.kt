package game.handler

import area.map.entity.House
import area.map.entity.Trunk
import client.Player
import common.SocketManager
import game.GameClient
import game.action.ExchangeAction
import game.world.World
import java.util.*
import org.slf4j.LoggerFactory
import client.boostStatFixedCount

private val log = LoggerFactory.getLogger("game.handler.HousePackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class HousePackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Gremio Paquete **/
    /**
     * Housse Paquete *
     */
    fun parseHousePacket(packet: String) {
        var packet = packet
        when (packet[1]) {
            'B' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().buy((this.player)!!)
            }
            'G' -> {
                val hg: String? = packet.substring(2).ifEmpty { null } // HG vacío = null, como el Java
                World.world.getHouseManager().parseHG((this.player)!!, hg)
            }
            'Q' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().leave((this.player)!!, packet)
            }
            'S' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().sell((this.player)!!, packet)
            }
            'V' -> {
                World.world.getHouseManager().closeBuy((this.player)!!)
            }
        }
    }

    /** Fin JobOption Paquete **/
    /**
     * House Código Paquete *
     */
    fun parseHouseKodePacket(packet: String) {
        when (packet[1]) {
            'V' -> {
                World.world.getHouseManager().closeCode((this.player)!!)
            }
            'K' -> {
                sendKey(packet)
            }
        }
    }

    private fun sendKey(packet: String) {
        var packet = packet
        when (packet[2]) {
            '0' -> {
                packet = packet.substring(4)
                val player = this.player!!
                if (player.get_savestat() > 0) {
                    try {
                        var code = 0
                        code = (packet).toInt()
                        if (code < 0)
                            return
                        if (player.get_capital() < code)
                            code = player.get_capital()
                        player.boostStatFixedCount(player.get_savestat(), code)
                    } catch (e: Exception) {
                        log.error("Error en sendKey", e)
                    } finally {
                        player.set_savestat(0)
                        SocketManager.GAME_SEND_KODE(player, "V")
                    }
                } else if (player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.IN_TRUNK) {
                    Trunk.open(player, packet, false)
                } else {
                    if (player.getInHouse() != null)
                        player.getInHouse()!!.open(player, packet, false)
                }
            }
            '1' -> {
                val player = this.player!!
                if (player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.IN_TRUNK)
                    Trunk.lock(player, packet.substring(4))
                else
                    World.world.getHouseManager().lockIt(player, packet.substring(4))
            }
        }
    }
}
