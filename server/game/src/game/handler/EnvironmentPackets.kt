package game.handler

import client.Player
import common.Formulas
import common.SocketManager
import entity.mount.Mount
import game.GameClient
import game.world.World
import java.util.*
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.handler.EnvironmentPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class EnvironmentPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Exchange Paquete **/
    /**
     * Emote Paquete *
     */
    fun parseEnvironementPacket(packet: String) {
        when (packet[1]) {
            'D' -> {
                setDirection(packet)
            }
            'U' -> {
                useEmote(packet)
            }
        }
    }

    private fun setDirection(packet: String) {
        try {
            val player = this.player ?: return
            if (player.getFight() != null || player.isDead().toInt() == 1)
                return
            val dir = (packet.substring(2)).toInt()
            if (dir > 7 || dir < 0)
                return
            player.set_orientation(dir)
            SocketManager.GAME_SEND_eD_PACKET_TO_MAP(player.getCurMap(), (player.getId()).toLong(), dir)
        } catch (e: NumberFormatException) {
            log.error("Error en setDirection", e)
        }
    }

    private fun useEmote(packet: String) {
        val emote = (packet.substring(2)).toInt()
        if (emote == -1)
            return
        if (this.player == null)
            return
        val player = this.player!!
        if (player.getFight() != null)
            return //No de ?mote en combate
        if (!player.getEmotes().contains(emote))
            return
        if (emote != 1 || emote != 19 && player.isSitted())
            player.setSitted(false)
        when ((emote).toInt()) {
            20, 19, 1 -> {
                player.setSitted(!player.isSitted())
            }
        }

        if (player.emoteActive() == 1 || player.emoteActive() == 19 || player.emoteActive() == 21)
            player.setEmoteActive(0)
        else
            player.setEmoteActive(emote)
        val MP = player.getCurMap().getMountPark()
        SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(player.getCurMap(), (player.getId()).toLong(), player.emoteActive())
        if((emote == 2 || emote == 4 || emote == 3 || emote == 6 || emote == 8 || emote == 10) && MP != null)
        {
            val mounts: ArrayList<Mount> = ArrayList()
            for (id in MP.getListOfRaising()) {
                val mount = World.world.getMountById(id)
                if(mount != null)
                    if(mount.getOwner() == this.player!!.getId())
                        mounts.add(mount)
            }
            val player = this.player
            if(mounts.isEmpty()) return
            val mount = mounts.get(Formulas.getRandomValue(0, mounts.size - 1))
            if(mounts.size > 0) {
                var cells = 0
                when ((emote).toInt()) {
                    2, 4 -> {
                        cells = 1
                    }
                    3, 8 -> {
                        cells = Formulas.getRandomValue(2, 3)
                    }
                    6, 10 -> {
                        cells = Formulas.getRandomValue(4, 7)
                    }
                }

                mount.moveMounts((player)!!, cells, !(emote == 2 || emote == 3 || emote == 10))
            }
        }
    }
}
