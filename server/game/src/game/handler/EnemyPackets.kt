package game.handler

import client.Account
import client.Player
import common.SocketManager
import game.GameClient
import game.world.World
import java.util.*

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class EnemyPackets(private val client: GameClient) {
    private var account: Account? get() = client.account; set(v) { client.account = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Housse Paquete **/
    /**
     * Enemigo Paquete *
     */
    fun parseEnemyPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addEnemy(packet)
            }
            'D' -> {
                removeEnemy(packet)
            }
            'L' -> {
                SocketManager.GAME_SEND_ENEMY_LIST((this.player)!!)
            }
        }
    }

    private fun addEnemy(packet: String) {
        var packet = packet
        val player = this.player ?: return
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                val P = World.world.getPlayerByName(packet)
                if (P == null) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                val C = World.world.getAccountByPseudo(packet)
                if (C == null) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                val Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline()) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || guid == this.account!!.id) {
            SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
            return
        }
        account!!.addEnemy(packet, guid)
    }

    private fun removeEnemy(packet: String) {
        var packet = packet
        val player = this.player ?: return
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                val P = World.world.getPlayerByName(packet)
                if (P == null) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                val C = World.world.getAccountByPseudo(packet)
                if (C == null) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                val Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline()) {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || !account!!.isEnemyWith(guid)) {
            SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
            return
        }
        account!!.removeEnemy(guid)
    }
}
