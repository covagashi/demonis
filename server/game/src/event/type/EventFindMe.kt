package event.type

import area.map.GameCase
import client.Player
import entity.npc.Npc
import event.EventManager
import event.EventReward

import java.util.ArrayList

/**
 * Creado por Locos el 22/10/2016.
 */
class EventFindMe(id: Byte, maxPlayers: Byte, name: String, description: String, first: Array<EventReward>) :
    Event(id, maxPlayers, name, description, first) {

    private var animator: Npc? = null

    override fun prepare() {
        this.animator = this.map!!.addNpc(16000, 221, 1)

    }

    override fun perform() {

    }

    override fun execute() {

    }

    override fun close() {

    }

    @Throws(Exception::class)
    override fun onReceivePacket(manager: EventManager, player: Player, packet: String): Boolean {
        return false
    }

    override fun getEmptyCellForPlayer(player: Player): GameCase? {
        return null
    }

    override fun kickPlayer(player: Player) {

    }

    class FindMeRow(val map: Short, val cell: Short, private val indices: Array<String>) {
        private var actual: Byte = 0

        init {
            findMeRows.add(this)
        }

        fun getNextIndice(): String? {
            if (this.actual > this.indices.size - 1) return null
            val indice = this.indices[this.actual.toInt()]
            this.actual++
            return indice
        }
    }

    companion object {
        private val findMeRows: MutableList<FindMeRow> = ArrayList()
    }
}
