package game.handler

import client.Player
import common.SocketManager
import game.GameClient
import game.action.ExchangeAction
import game.world.World
import java.util.*
import org.slf4j.LoggerFactory
import client.boostSpell
import client.downgradeSpell
import client.forgetSpell
import client.getSortStatBySortIfHas
import client.remove_SpellPlace
import client.set_SpellPlace

private val log = LoggerFactory.getLogger("game.handler.SpellPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class SpellPackets(private val client: GameClient) {
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Misión Paquete **/
    /**
     * Hechizo Paquete *
     */
    fun parseSpellPacket(packet: String) {
        when (packet[1]) {
            'B' -> {
                boostSpell(packet)
            }
            'F' -> {
                forgetSpell(packet)
            }
            'D' -> {
                downgradeSpell(packet)
            }
            'M' -> {
                moveToUsed(packet)
            }
            'R' -> {
                removeFromUsed(packet)
            }
        }
    }

    fun boostSpell(packet: String) {
        try {
            val id = (packet.substring(2)).toInt()
            val player = this.player!!
            if (player.boostSpell(id)) {
                SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(client, id, player.getSortStatBySortIfHas(id)!!.level)
                SocketManager.GAME_SEND_STATS_PACKET(player)
            } else {
                SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(client)
            }
        } catch (e: NumberFormatException) {
            log.error("Error en boostSpell", e)
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(client)
        }
    }

    private fun downgradeSpell(packet: String) {
        val player = this.player ?: return
        if (this.player == null || player.getFight() != null || player.isAway()) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(client)
            return
        }
        try {
            val id = (packet.substring(2)).toInt()
            if (!player.downgradeSpell(id)) {
                SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(client)
                return
            }
            val grade = player.getSortStatBySortIfHas(id)
            SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(client, id, grade!!.level)
            SocketManager.GAME_SEND_SPELL_LIST(player)
            SocketManager.GAME_SEND_STATS_PACKET(player)
        } catch (e: RuntimeException) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(client)
        }
    }

    private fun forgetSpell(packet: String) {
        val player = this.player ?: return
        if (player.getExchangeAction() == null || player.getExchangeAction().type != ExchangeAction.FORGETTING_SPELL)
            return
        val id = (packet.substring(2)).toInt()
        if (id == -1)
            player.setExchangeAction(null)
        if (player.forgetSpell(id)) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(client, id, player.getSortStatBySortIfHas(id)!!.level)
            SocketManager.GAME_SEND_STATS_PACKET(player)
            player.setExchangeAction(null)
        }
    }

    private fun moveToUsed(packet: String) {
        try {
            val SpellID = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
            val Position = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[1].toInt()
            val player = this.player ?: return
            val Spell = player.getSortStatBySortIfHas(SpellID)
            if (Spell != null) {
                player.set_SpellPlace(SpellID, World.world.getCryptManager().getHashedValueByInt(Position))
                // El paquete SM aplica el déplacement immédiatement. La lista completa
                // sincroniza luego el modelo cliente y borra el antiguo emplazamiento visuel.
                client.send("SM" + SpellID + "|" + Position)
                SocketManager.GAME_SEND_SPELL_LIST(player)
            } else {
                SocketManager.GAME_SEND_BN(client)
            }
        } catch (e: Exception) {
            log.error("Error en moveToUsed", e)
        }
    }

    private fun removeFromUsed(packet: String) {
        try {
            val position = (packet.substring(2)).toInt()
            if (position < 1 || position > 31) {
                SocketManager.GAME_SEND_BN(client)
                return
            }

            val place = World.world.getCryptManager().getHashedValueByInt(position)
            val player = this.player!!
            player.remove_SpellPlace(place)
            // SR borra immédiatement la casilla pedida. SL garantiza que la barra
            // y la collection de hechizos repartent del mismo estado persistant.
            client.send("SR" + position)
            SocketManager.GAME_SEND_SPELL_LIST(player)
        } catch (e: Exception) {
            log.error("Error en removeFromUsed", e)
            SocketManager.GAME_SEND_BN(client)
        }
    }
}
