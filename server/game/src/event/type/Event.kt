package event.type

import area.map.GameMap
import client.Player
import event.EventReward
import event.IEvent
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("event.type.Event")

/**
 * Creado por Locos el 02/10/2016.
 */
abstract class Event : Thread, IEvent {

    @JvmField
    protected val id: Byte
    @JvmField
    protected val maxPlayers: Byte
    @JvmField
    protected val name: String
    @JvmField
    protected val description: String
    @JvmField
    protected var map: GameMap? = null
    @JvmField
    protected var first: Array<EventReward>
    @JvmField
    protected var second: Array<EventReward>? = null
    @JvmField
    protected var third: Array<EventReward>? = null

    constructor(id: Byte, maxPlayers: Byte, name: String, description: String, first: Array<EventReward>) {
        this.id = id
        this.maxPlayers = maxPlayers
        this.name = name
        this.description = description
        this.first = first
        this.setName("Event-$name")
        this.isDaemon = true
        this.start()
    }

    constructor(id: Byte, maxPlayers: Byte, name: String, description: String, first: Array<EventReward>,
                second: Array<EventReward>, third: Array<EventReward>) : this(id, maxPlayers, name, description, first) {
        this.second = second
        this.third = third
    }

    fun getEventId(): Byte {
        return id
    }

    fun getMaxPlayers(): Byte {
        return maxPlayers
    }

    fun getEventName(): String {
        return name
    }

    fun getDescription(): String {
        return description
    }

    fun getMap(): GameMap? {
        return map
    }

    fun getFirst(): Array<EventReward> {
        return first
    }

    fun getSecond(): Array<EventReward>? {
        return second
    }

    fun getThird(): Array<EventReward>? {
        return third
    }

    abstract fun kickPlayer(player: Player)

    companion object {
        @JvmStatic
        fun wait(time: Int) {
            val newTime = System.currentTimeMillis() + time

            while (System.currentTimeMillis() < newTime) {
                try {
                    Thread.sleep(50)
                } catch (e: InterruptedException) {
                    log.error("Error en wait", e)
                }
            }
        }
    }
}
