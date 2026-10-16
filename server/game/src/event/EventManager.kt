package event

import client.Player
import common.Formulas
import common.SocketManager
import database.Database
import event.type.Event
import game.scheduler.Updatable
import game.world.World
import kernel.Config
import util.TimerWaiter

import java.util.ArrayList
import java.util.concurrent.TimeUnit
import client.teleport

/**
 * Creado por Locos el 02/10/2016.
 */
class EventManager private constructor(private val events: Array<Event?>) : Updatable(60000) {

    enum class State {
        WAITING, INITIALIZE, PROCESSED, STARTED, FINISHED
    }

    /** EvenetManager **/

    var state: State = State.WAITING
        private set
    var current: Event? = null
        private set
    private var lastest: Event? = null
    private var count: Short = 0
    val participants = ArrayList<Player>()

    fun getCurrentEvent(): Event? {
        return current
    }

    fun startNewEvent() {
        val event = this.events[Formulas.random.nextInt(this.events.size)]

        if (event != null) {
            if (this.events.size > 1 && this.lastest != null && event.getEventId() == this.lastest!!.getEventId()) {
                this.startNewEvent()
                return
            }

            event.prepare()
            this.lastTime = System.currentTimeMillis()
            this.current = event
            this.state = State.PROCESSED
            World.world.sendMessageToAll("(<b>Info</b>) : El evento '<b>" + event.getEventName() + "</b>' acaba de comenzar, <b>.event</b> para inscribirte.")
        } else {
            this.startNewEvent()
        }
    }

    @Synchronized
    private fun startCurrentEvent() {
        if (this.state == State.STARTED)
            return
        this.state = State.STARTED

        if (!this.hasEnoughPlayers()) {
            this.count = 0
            this.lastTime = System.currentTimeMillis()
            this.state = State.PROCESSED
        } else if (this.moveAllPlayersToEventMap(true)) {
            this.lastTime = System.currentTimeMillis()
            TimerWaiter.addNext(Runnable { this.current!!.perform() }, 0L, TimeUnit.SECONDS)
        }
    }

    fun finishCurrentEvent() {
        this.participants.stream().filter { player -> player != null }.forEach { player ->
            player.teleportOldMap()
            player.blockMovement = false
        }

        this.current!!.interrupt()
        this.lastest = this.current
        this.current = null
        this.lastTime = System.currentTimeMillis()
        this.count = 0
        this.state = State.WAITING
    }

    @Synchronized
    fun subscribe(player: Player): Byte {
        if (this.current == null || this.state == State.WAITING) {
            return 0
        } else {
            if (this.state == State.PROCESSED) {
                for (p in this.participants) {
                    if (player.account != null && p != null && p.account != null) {
                        if (player.account!!.currentIp.compareTo(p.account!!.currentIp) == 0) {
                            SocketManager.GAME_SEND_MESSAGE(player, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                            return 1
                        }
                    }
                }
                if (this.participants.size >= this.current!!.getMaxPlayers()) {
                    player.sendMessage("(<b>Info</b>) : El evento '<b>" + this.current!!.getEventName() + "</b>' ya está completo.")
                } else if (this.participants.contains(player)) {
                    this.participants.remove(player)
                    player.sendMessage("(<b>Info</b>) : Acabas de darte de baja del evento '<b>" + this.current!!.getEventName() + "</b>'.")
                } else if (this.hasSameIP(player)) {
                    player.sendMessage("(<b>Info</b>) : Ya tienes un miembro de tu red de internet en juego en el evento.")
                } else if (player.party != null && player.party!!.getMaster() != null) {
                    player.sendMessage("(<b>Info</b>) : No puedes unirte a un evento estando en modo maestro.")
                } else {
                    this.participants.add(player)
                    player.sendMessage("(<b>Info</b>) : Acabas de inscribirte al evento '<b>" + this.current!!.getEventName() + "</b>'.")

                    if (this.participants.size >= this.current!!.getMaxPlayers()) {
                        this.startCurrentEvent()
                    } else {
                        this.participants.forEach { target -> target.sendMessage("(<b>Infos</b>) : En attente de " +
                                (this.current!!.getMaxPlayers() - this.participants.size) + " jugador(es).") }
                    }
                }
            } else {
                player.sendMessage("(<b>Info</b>) : El evento '<b>" + this.current!!.getEventName() + "</b>' ya ha comenzado.")
            }
        }
        return 1
    }

    private fun hasSameIP(player: Player?): Boolean {
        if (player != null && player.account != null) {
            val ip = player.account!!.currentIp

            if (ip == "127.0.0.1")
                return false
            for (target in this.participants) {
                if (target != null && target.account != null) {
                    return ip == target.account!!.currentIp
                }

            }
        }
        return false
    }

    private fun hasEnoughPlayers(): Boolean {
        if (this.current == null)
            return false
        val percent = ((100 * this.participants.size) / this.current!!.getMaxPlayers()).toShort()
        return percent >= 30
    }

    override fun update() {
        if (Config.INSTANCE.AUTO_EVENT && this.verify()) {
            if (this.state == State.WAITING) {
                val result = (Config.INSTANCE.TIME_PER_EVENT - ++count).toShort()
                if (result.toInt() == 0) {
                    this.count = 0
                    this.lastTime = System.currentTimeMillis()
                    this.state = State.INITIALIZE
                    TimerWaiter.addNext(Runnable { this.startNewEvent() }, 0L, TimeUnit.SECONDS)
                } else if (result.toInt() == 60 || result.toInt() == 30 || result.toInt() == 15 || result.toInt() == 5) {
                    World.world.sendMessageToAll("(<b>Info</b>) : Un <b>evento</b> comenzará en " + result + " minutes.")
                }
            } else if (this.state == State.PROCESSED) {
                val result = ((if (this.hasEnoughPlayers()) 5 else 10) - (++count)).toShort()
                this.moveAllPlayersToEventMap(false)

                if (result <= 0) {
                    this.startCurrentEvent()
                } else if (result.toInt() == 1 && this.hasEnoughPlayers()) {
                    for (player in this.participants) {
                        player.sendMessage("(<b>Info</b>) : El evento comenzará en 1 minuto.")
                    }
                }
            }
        }
    }

    override fun get(): Any? {
        return lastTime
    }

    private fun moveAllPlayersToEventMap(teleport: Boolean): Boolean {
        var ok = true
        val afk = if (teleport) StringBuilder("") else null

        for (player in this.participants) {
            if (player.fight != null || !player.isOnline || player.isGhost || player.doAction) {
                ok = false
                this.participants.remove(player)
                player.sendMessage("¡La próxima vez procura estar disponible!")
                player.sendMessage("(<b>Info</b>) : Acabas de ser expulsado del juego por indisponibilidad.")

                if (teleport) {
                    afk!!.append(if (afk.length == 0) ("<b>" + player.name + "</b>") else (", <b>" + player.name + "</b>"))
                }
            }
        }

        if (!ok || !teleport) {
            if (teleport) {
                this.participants.forEach { player -> player.sendMessage("(<b>Info</b> : Gracias a " + afk.toString() + " expulsado por inactividad.") }
                World.world.getOnlinePlayers().stream().filter { target -> !afk.toString().contains(target.getName()) }
                    .forEach { target -> target.sendMessage("(<b>Info</b> : Te quedan 30 segundos para inscribirte al evento '<b>" + this.current!!.getEventName() + "</b>' (<b>.event</b>).") }
            }
            return false
        }

        for (player in this.participants) {
            if (player.fight == null && player.isOnline && !player.isGhost && !player.doAction) {
                player.setOldPosition()
                player.blockMovement = true
                val current = this.current!!
                player.teleport(current.getMap()!!.id, current.getEmptyCellForPlayer(player)!!.id)
                SocketManager.GAME_SEND_eD_PACKET_TO_MAP(current.getMap()!!, player.id.toLong(), 4)
            } else {
                ok = false
                this.participants.remove(player)
                player.sendMessage("¡La próxima vez procura estar disponible!")
                player.sendMessage("(<b>Info</b>) : Acabas de ser expulsado del juego por indisponibilidad.")
            }
        }

        return ok
    }

    companion object {
        const val TOKEN = 50007
        const val NPC = 16000

        private val singleton = EventManager(Database.getStatics().eventData.load())

        @JvmStatic
        fun getInstance(): EventManager {
            return singleton
        }

        @JvmStatic
        fun isInEvent(player: Player): Boolean {
            if (Config.INSTANCE.AUTO_EVENT && getInstance().state == State.STARTED)
                for (target in getInstance().participants)
                    if (target.id == player.id)
                        return true
            return false
        }
    }
}
