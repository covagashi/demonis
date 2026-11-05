// Port de upstream 1.8.102 (feature/runeshield/RuneShieldFeedingSession.java, sprint S07).
package feature.runeshield

import client.Player
import common.SocketManager
import feature.frigost.quests.QuestPersistenceFence
import game.GameClient
import game.action.ExchangeAction
import job.maging.Rune
import `object`.GameObject
import java.util.UUID

/** Native FM protocol, separate server-authoritative workflow. Every method
 * uses the PLAYER monitor; no session -> player inverse lock ordering. */
class RuneShieldFeedingSession private constructor(private val player: Player, shield: GameObject) {
    // Los getters de Player que hacen uncheckedCast pueden devolver null aunque el tipo
    // diga lo contrario: aquí se guardan como nullable y se comparan por identidad.
    private val connection: GameClient? = player.getGameClient()
    private val map: Any? = player.curMap
    private val shieldGuid: Long = shield.getGuid()
    private val selection = LinkedHashMap<Long, Int>()
    private var closed = false
    private var inFlight = false
    private var operation: UUID? = null

    fun current(): Boolean {
        val action = player.exchangeAction
        return !closed && connection === player.getGameClient() && map === player.curMap && player.isOnline() &&
            action != null && action.type == ExchangeAction.RUNE_SHIELD_FEEDING && action.value === this
    }

    private fun validate() {
        require(
            current() && !inFlight && player.fight == null && player.gladiaRun == null && !player.getDoAction() &&
                player.isDead().toInt() == 0 && !QuestPersistenceFence.unsafe(player.getId()),
        ) { "Sesión rúnica cerrada o actividad incompatible." }
        RuneShieldSystem.validateFeedShield(player.getItems()[shieldGuid])
    }

    fun move(guid: Long, delta: Int) {
        synchronized(player) {
            validate()
            require(delta != 0 && delta != Int.MIN_VALUE) { "Cantidad no válida." }
            if (guid == shieldGuid) {
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", "$shieldGuid|1|0")
                return
            }
            val component = player.getItems()[guid]
            requireNotNull(component) { "Falta la runa en el inventario." }
            RuneShieldSystem.validateFeedRune(component, Math.min(component.getQuantity(), 1))
            require(selection.containsKey(guid) || selection.size < 8) { "Máximo ocho pilas de runas." }
            val next = selection.getOrDefault(guid, 0).toLong() + delta
            require(next >= 0 && next <= component.getQuantity() && next <= 100000) { "Cantidad no válida." }
            if (next == 0L) selection.remove(guid) else selection[guid] = next.toInt()
            operation = null
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', if (next == 0L) "-" else "+", if (next == 0L) guid.toString() else "$guid|$next|0")
        }
    }

    fun apply() {
        synchronized(player) {
            val selected: Map<Long, Int> = LinkedHashMap(selection)
            try {
                validate()
                require(selected.isNotEmpty()) { "Añade una runa compatible antes de validar." }
                val shield = player.getItems()[shieldGuid]
                // Consume the selection, not the inventory, BEFORE executing. A
                // duplicate native EKO cannot issue a new UUID or second debit.
                val op = UUID.randomUUID()
                operation = op
                selection.clear()
                inFlight = true
                val result = RuneShieldSystem.feed(player, shield, selected, this, op)
                player.sendMessage(result)
                player.send("EcK") // Native craft result, not EK (exchange ready-state).
            } catch (ignored: RuneShieldCommitUncertainException) {
                // Como en Java: solo se avisa al jugador y se cierra la sesión; la valla ya bloquea los objetos.
                player.sendMessage("Resultado SQL sin confirmar. Objetos protegidos: no lo repitas y contacta con el staff.")
                close()
            } catch (e: IllegalArgumentException) {
                player.sendMessage(e.message.orEmpty())
                if (current()) player.send("EcE")
            } finally {
                inFlight = false
                if (current() && selection.isEmpty()) {
                    for (guid in selected.keys) SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "-", guid.toString())
                    SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", "$shieldGuid|1|0")
                }
            }
        }
    }

    fun close() {
        synchronized(player) {
            if (closed) return
            closed = true
            selection.clear()
            val action = player.exchangeAction
            if (action != null && action.value === this) {
                player.setExchangeAction(null)
                if (connection === player.getGameClient()) player.send("EV")
            }
        }
    }

    fun getShieldGuid(): Long = shieldGuid

    fun getRuneGuid(): Long {
        synchronized(player) { return if (selection.isEmpty()) -1 else selection.keys.iterator().next() }
    }

    fun getRuneQuantity(): Int {
        synchronized(player) { return if (selection.isEmpty()) 0 else selection.values.iterator().next() }
    }

    companion object {
        const val UI_SKILL_ID = 169
        const val UI_SLOT_COUNT = 9

        @JvmStatic
        fun open(player: Player?, shield: GameObject?): Boolean {
            if (player == null || shield == null || !RuneShieldSystem.isRuneShield(shield.getTemplate())) return false
            synchronized(player) {
                if (player.account == null || !player.isOnline() || player.fight != null || player.exchangeAction != null ||
                    player.getDoAction() || player.isBusyForJob() || player.isDead().toInt() != 0 || player.gladiaRun != null ||
                    QuestPersistenceFence.unsafe(player.getId())
                ) {
                    player.sendMessage("Escudo: termina la actividad en curso antes de esta acción.")
                    return true
                }
                try {
                    RuneShieldSystem.validateFeedShield(shield)
                    require(player.getItems()[shield.getGuid()] === shield) { "No tienes el escudo en el inventario." }
                } catch (e: IllegalArgumentException) {
                    player.sendMessage(e.message.orEmpty())
                    return true
                }
                val session = RuneShieldFeedingSession(player, shield)
                player.setAway(true)
                player.setExchangeAction(ExchangeAction(ExchangeAction.RUNE_SHIELD_FEEDING, session))
                val runes = StringBuilder()
                for (rune in Rune.runes) {
                    if (RuneShieldSystem.config().caps.containsKey(rune.getCharacteristic())) {
                        if (runes.isNotEmpty()) runes.append(',')
                        runes.append(rune.id)
                    }
                }
                SocketManager.GAME_SEND_ECK_PACKET(player, 3, "$UI_SLOT_COUNT;$UI_SKILL_ID;RUI1;" + shield.getGuid() + ";" + runes)
                SocketManager.GAME_SEND_EXCHANGE_MOVE_OK(player, 'O', "+", shield.getGuid().toString() + "|1|0")
                return true
            }
        }
    }
}
