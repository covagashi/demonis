package game.handler

import client.Account
import client.Player
import common.SocketManager
import game.GameClient
import game.world.World
import java.util.*
import client.meetWife

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class FriendPackets(private val client: GameClient) {
    private var account: Account? get() = client.account; set(v) { client.account = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Emote Paquete **/
    /**
     * Friend Paquete *
     */
    fun parseFrienDDacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addFriend(packet)
            }
            'D' -> {
                removeFriend(packet)
            }
            'L' -> {
                SocketManager.GAME_SEND_FRIENDLIST_PACKET((this.player)!!)
            }
            'O' -> {
                when (packet[2]) {
                    '-' -> {
                        val player = this.player!!
                        player.SetSeeFriendOnline(false)
                        SocketManager.GAME_SEND_BN(player)
                    }
                    '+' -> {
                        val player = this.player!!
                        player.SetSeeFriendOnline(true)
                        SocketManager.GAME_SEND_BN(player)
                        }
                }
            }
            'J' -> {
                joinWife(packet)
            }
        }
    }

    private fun addFriend(packet: String) {
        var packet = packet
        val player = this.player ?: return
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                val P = World.world.getPlayerByName(packet)
                if (P == null || !P.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FA_PACKET(player, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                val C = World.world.getAccountByPseudo(packet)
                if (C == null || !C.isOnline()) {
                    SocketManager.GAME_SEND_FA_PACKET(player, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                val Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FA_PACKET(player, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || guid == this.account!!.id) {
            SocketManager.GAME_SEND_FA_PACKET(player, "Ef")
            return
        }
        account!!.addFriend(guid)
    }

    private fun removeFriend(packet: String) {
        var packet = packet
        val player = this.player ?: return
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                val P = World.world.getPlayerByName(packet)
                if (P == null)//Si P es nulo, o si P es nonNul y P desconectado
                {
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
                if (Pr == null || !Pr.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || !account!!.isFriendWith(guid)) {
            SocketManager.GAME_SEND_FD_PACKET(player, "Ef")
            return
        }
        account!!.removeFriend(guid)
    }

    private fun joinWife(packet: String) {
        val Wife = World.world.getPlayer(this.player!!.getWife())
        if (Wife == null)
            return
        if (!Wife.isOnline()) {
            if (Wife.getSexe() == 0)
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "140")
            else
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "139")
            SocketManager.GAME_SEND_FRIENDLIST_PACKET(this.player!!)
            return
        }
        when (packet[2]) {
            'S' -> {
                // TP Mariage : mettre une condition!! de donjon ...
                if (Wife.getCurMap().mapNoTeleport() || Wife.getCurMap().haveMobFix()) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Una barrera mágica te impide reunirte con tu cónyuge.")
                    return
                }
                val player = this.player!!
                if (player.getFight() != null)
                    return
                else
                    player.meetWife(Wife)
            }
            'C' -> {
                if (packet[3] == '+')//Si lanzamiento de la traque
                {
                    val player = this.player!!
                    if (player.follow != null)
                        player.follow!!.follower.remove(player.getId())
                    SocketManager.GAME_SEND_FLAG_PACKET(player, Wife)
                    player.follow = Wife
                    Wife.follower.put(player.getId(), player)
                } else
                //On arrete de suivre!!
                {
                    val player = this.player!!
                    SocketManager.GAME_SEND_DELETE_FLAG_PACKET(player)
                    player.follow = null
                    Wife.follower.remove(player.getId())
                }
            }
        }
    }
}
