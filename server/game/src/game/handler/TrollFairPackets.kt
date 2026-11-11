package game.handler

import area.map.entity.Tutorial
import client.Player
import game.GameClient
import game.action.ExchangeAction
import java.util.*
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.handler.TrollFairPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class TrollFairPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Waypoint Paquete **/
    /**
     * Other *
     */
    fun parseFoireTroll(packet: String) {
        val player = this.player ?: return
        if(player.getExchangeAction() == null || player.getExchangeAction().type != ExchangeAction.IN_TUTORIAL)
            return
        val param = java.util.regex.Pattern.compile("\\|").split(packet)
        val tutorial = (player.getExchangeAction().value as Tutorial)
        player.setExchangeAction(null)
        when (packet.getOrElse(1) { '\u0000' }) {
            'V' -> {
                if (packet.length > 2 && packet[2] != '0' && packet[2] != '4')
                    try {
                        val index = (packet[2] + "").toInt() - 1
                        // Sprint 52: un premio vacío (la ruleta 31 no tiene ninguno) no es un error.
                        tutorial.getReward().getOrNull(index)?.apply(this.player!!, null, -1, (-1).toShort().toInt())
                    } catch (e: Exception) {
                        log.error("Error en parseFoireTroll", e)
                    }
                try {
                    val end = tutorial.getEnd()
                    if (end != null && this.player != null)
                        end.apply(this.player!!, null, -1, (-1).toShort().toInt())
                } catch (e: Exception) {
                    log.error("Error en parseFoireTroll", e)
                }
                this.player!!.setAway(false)
                try {
                    if (param.size > 2)
                        this.player!!.set_orientation(((param[2]).toByte()).toInt())
                    if (param.size > 1)
                        this.player!!.setCurCell(this.player!!.getCurMap().getCase((param[1]).toInt()))
                } catch (e: Exception) {
                    log.error("Error en parseFoireTroll", e)
                }
            }
        }
    }
}
