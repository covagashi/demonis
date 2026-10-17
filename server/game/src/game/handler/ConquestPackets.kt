package game.handler

import client.Player
import common.SocketManager
import entity.Prism
import game.GameClient
import game.world.World
import java.util.*
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import util.TimerWaiter
import client.getGrade
import client.isInPrison
import client.parsePrisme
import client.teleport
import fight.joinPrismFight

private val log = LoggerFactory.getLogger("game.handler.ConquestPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class ConquestPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Basics Paquete **/
    /**
     * Conquest Paquete *
     */
    fun parseConquestPacket(packet: String) {
        when (packet[1]) {
            'b' -> {
                requestBalance()
            }
            'B' -> {
                getAlignedBonus()
            }
            'W' -> {
                worldInfos(packet)
            }
            'I' -> {
                prismInfos(packet)
            }
            'F' -> {
                prismFight(packet)
            }
        }
    }

    fun requestBalance() {
        val player = this.player ?: return
        if(player.getCurMap().getSubArea()!!.alignement == player.get_align().toInt()) {
            SocketManager.SEND_Cb_BALANCE_CONQUETE(player,(World.world.getBalanceWorldPercent((player.get_align()).toInt())).toString()+ ";" + World.world.getBalanceWorldNew((player.get_align()).toInt()))
        }
        else{
            SocketManager.SEND_Cb_BALANCE_CONQUETE(player,(World.world.getBalanceWorldPercent((player.get_align()).toInt())).toString()+ ";"+0)
        }
    }

    fun getAlignedBonus() {
        val porc = World.world.getBalanceWorldNew((this.player!!.get_align()).toInt())
        var porcN = (((java.lang.Math.rint((player!!.getGrade()) / 2.5) + 1)) * 4)
         porcN = 1.0 + porcN/100
        SocketManager.SEND_CB_BONUS_CONQUETE(this.player!!,(porc).toString()+ "," + porc + "," + porc + ";" + porcN + "," + porcN + "," + porcN + ";")
    }

    private fun worldInfos(packet: String) {
        when (packet[2]) {
            'J' -> {
                val player = this.player!!
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE(player, World.world.PrismesGeoposition((player.get_align()).toInt()))
            }
            'V' -> {
                val player = this.player!!
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE(player, World.world.PrismesGeoposition(1))
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE(player, World.world.PrismesGeoposition(2))
            }
        }
    }

    private fun prismInfos(packet: String) {
        if (packet[2] == 'J' || packet[2] == 'V') {
            when (packet[2]) {
                'J' -> {
                    val prism = World.world.getPrisme(this.player!!.getCurMap().getSubArea()!!.prismId)
                    if (prism != null) {
                        val player = this.player!!
                        Prism.parseAttack(player)
                        Prism.parseDefense(player)
                    }
                    val player = this.player!!
                    SocketManager.SEND_CIJ_INFO_JOIN_PRISME(player, player.parsePrisme())
                }
            }
        }
    }

    private fun prismFight(packet: String) {
        when (packet[2]) {
            'J' -> {
                val player = this.player!!
                if (player.isInPrison())
                    return

                val PrismeID = player.getCurMap().getSubArea()!!.prismId
                val prism = World.world.getPrisme(PrismeID)
                if (prism == null)
                    return

                var FightID = -1
                var cellID = -1
                var MapID: Short = -1
                try {
                    FightID = prism.fightId
                    MapID = prism.map
                    cellID = prism.cell
                } catch (e: Exception) {
                    log.error("Error en prismFight", e)
                }

                if (PrismeID == -1 || FightID == -1 || MapID.toInt() == -1 || cellID == -1)
                    return
                if (player.getFight() != null  || prism.alignement != player.get_align().toInt() || player.isDead().toInt() == 1 || World.world.getMap(MapID) == null){
                    SocketManager.GAME_SEND_BN(player)
                    return
                }

                val map = MapID
                val cell = cellID
                val fight = World.world.getMap(map)?.getFight(FightID)
                if(fight == null) {
                    SocketManager.GAME_SEND_BN(player)
                    return
                }

                if (player.getCurMap().getId().toInt() != MapID.toInt()) {
                    player.setCurMap(player.getCurMap())
                    player.setCurCell(player.getCurCell())
                    player.teleport(map, cell)
                }

                TimerWaiter.addNext( {
                    fight.joinPrismFight(this.player!!, (if (fight.getInit0().isPrisme()) fight.getInit0() else fight.getInit1()).getTeam())
                    World.world.getOnlinePlayers().stream().filter { player -> player != null }.filter { player -> player!!.get_align() == player.get_align() }.forEach(Prism::parseDefense)
                }, 2, TimeUnit.SECONDS)
            }
        }
    }
}
