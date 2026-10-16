package game.handler

import client.Player
import client.other.Party
import common.SocketManager
import game.GameClient
import game.world.World
import java.util.*
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.handler.PartyPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class PartyPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Objeto Paquete **/
    /**
     * Grupo Paquete *
     */
    fun parseGroupPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                acceptInvitation()
            }
            'F' -> {
                followMember(packet)
            }
            'G' -> {
                followAllMember(packet)
            }
            'I' -> {
                inviteParty(packet)
            }
            'R' -> {
                refuseInvitation()
            }
            'V' -> {
                leaveParty(packet)
            }
            'W' -> {
                whereIsParty()
            }
        }
    }

    private fun acceptInvitation() {
        val player = this.player ?: return
        if (this.player == null || player.getInvitation() == 0)
            return

        val target = World.world.getPlayer(player.getInvitation())
        if (target == null)
            return

        var party = target.getParty()
        if (party == null) {
            party = Party(target, player)
            SocketManager.GAME_SEND_GROUP_CREATE(client, party)
            SocketManager.GAME_SEND_PL_PACKET(client, party)
            SocketManager.GAME_SEND_GROUP_CREATE(target.getGameClient(), party)
            SocketManager.GAME_SEND_PL_PACKET(target.getGameClient(), party)
            target.setParty(party)
            SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(target.getGameClient(), party)
        } else {
            SocketManager.GAME_SEND_GROUP_CREATE(client, party)
            SocketManager.GAME_SEND_PL_PACKET(client, party)
            SocketManager.GAME_SEND_PM_ADD_PACKET_TO_GROUP(party, player)
            party.addPlayer(player)
        }

        player.setParty(party)
        SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(client, party)
        SocketManager.GAME_SEND_PR_PACKET(target)
    }

    private fun followMember(packet: String) {
        val player = this.player ?: return
        val g = player.getParty()
        if (g == null)
            return
        var pGuid = -1
        try {
            pGuid = (packet.substring(3)).toInt()
        } catch (e: NumberFormatException) {
            log.error("Error en followMember", e)
            return
        }
        if (pGuid == -1)
            return
        val P = World.world.getPlayer(pGuid)
        if (P == null || !P.isOnline())
            return
        if (packet[2] == '+')//Suivre!!
        {
            if (player.follow != null)
                player.follow!!.follower.remove(player.getId())
            SocketManager.GAME_SEND_FLAG_PACKET(player, P)
            SocketManager.GAME_SEND_PF(player, "+" + P.getId())
            player.follow = P
            P.follower.put(player.getId(), player)
            P.send("Im052;" + player.getName())
        } else if (packet[2] == '-')//Ya no e seguir
        {
            SocketManager.GAME_SEND_DELETE_FLAG_PACKET(player)
            SocketManager.GAME_SEND_PF(player, "-")
            player.follow = null
            P.follower.remove(player.getId())
            P.send("Im053;" + player.getName())
        }
    }

    private fun followAllMember(packet: String) {
        val player = this.player ?: return
        val g2 = player.getParty()
        if (g2 == null)
            return
        var pGuid2 = -1
        try {
            pGuid2 = (packet.substring(3)).toInt()
        } catch (e: NumberFormatException) {
            log.error("Error en followAllMember", e)
            return
        }

        if (pGuid2 == -1)
            return
        val P2 = World.world.getPlayer(pGuid2)
        if (P2 == null || !P2.isOnline())
            return
        if (packet[2] == '+')//Seguir
        {
            for (T in g2.getPlayers()) {
                if (T.getId() == P2.getId())
                    continue
                if (T.follow != null)
                    T.follow!!.follower.remove(player.getId())
                SocketManager.GAME_SEND_FLAG_PACKET(T, P2)
                SocketManager.GAME_SEND_PF(T, "+" + P2.getId())
                T.follow = P2
                P2.follower.put(T.getId(), T)
                P2.send("Im0178")
            }
        } else if (packet[2] == '-')//Ya no e seguir
        {
            for (T in g2.getPlayers()) {
                if (T.getId() == P2.getId())
                    continue
                SocketManager.GAME_SEND_DELETE_FLAG_PACKET(T)
                SocketManager.GAME_SEND_PF(T, "-")
                T.follow = null
                P2.follower.remove(T.getId())
                P2.send("Im053;" + T.getName())
            }
        }
    }

    private fun inviteParty(packet: String) {
        val player = this.player ?: return
        if (this.player == null)
            return

        val name = packet.substring(2)
        val target = World.world.getPlayerByName(name)
        if (target == null || !target.isOnline() || target.getId() == player.getId()) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(client, "n" + name)
            return
        }
        if (target.getParty() != null) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(client, "a" + name)
            return
        }
        if (target.getGroupe() != null && player.getGroupe() == null) {
            if (target.getGroupe()?.isPlayer() == false) {
                SocketManager.GAME_SEND_MESSAGE(player, "No tienes permiso para invitar a este jugador al grupo.")
                return
            }
        }
        if (player.getParty() != null && player.getParty()!!.getPlayers().size == 8) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(client, "f")
            return
        }

        target.setInvitation(player.getId())
        player.setInvitation(target.getId())
        SocketManager.GAME_SEND_GROUP_INVITATION(client, player.getName(), name)
        SocketManager.GAME_SEND_GROUP_INVITATION(target.getGameClient(), player.getName(), name)
    }

    private fun refuseInvitation() {
        if (this.player == null || this.player!!.getInvitation() == 0)
            return

        val player = World.world.getPlayer(this.player!!.getInvitation())
        if (player != null) {
            player.setInvitation(0)
            SocketManager.GAME_SEND_PR_PACKET(player)
        }

        this.player!!.setInvitation(0)
    }

    private fun leaveParty(packet: String) {
        val player = this.player ?: return
        if (this.player == null)
            return
        val g = player.getParty()
        if (g == null)
            return
        if (packet.length == 2)//Si ningún guid es sp?cifi?, entonces es que el jugador sucio
        {
            g.leave(player)
            SocketManager.GAME_SEND_PV_PACKET(client, "")
            SocketManager.GAME_SEND_IH_PACKET(player, "")
        } else if (g.isChief(player.getId()))//Si no, es que él expulsa un jugador del grupo
        {
            var guid = -1
            try {
                guid = (packet.substring(2)).toInt()
            } catch (e: NumberFormatException) {
                log.error("Error en leaveParty", e)
                return
            }

            if (guid == -1)
                return
            val t = World.world.getPlayer(guid)
            g.leave(t!!)
            SocketManager.GAME_SEND_PV_PACKET(t.getGameClient(), "" + player.getId())
            SocketManager.GAME_SEND_IH_PACKET(t, "")
        }
    }

    private fun whereIsParty() {
        val player = this.player ?: return
        if (this.player == null)
            return
        val g = player.getParty()
        if (g == null)
            return
        var str = ""
        var isFirst = true
        for (GroupP in player.getParty()!!.getPlayers()) {
            if (!isFirst)
                str += "|"
            str +=(GroupP.getCurMap().getX()).toString()+ ";" + GroupP.getCurMap().getY() + ";" + GroupP.getCurMap().getId() + ";2;" + GroupP.getId() + ";" + GroupP.getName()
            isFirst = false
        }
        SocketManager.GAME_SEND_IH_PACKET(player, str)
    }
}
