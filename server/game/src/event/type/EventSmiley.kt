package event.type

import area.map.GameCase
import client.Player
import common.Formulas
import common.PathFinding
import common.SocketManager
import entity.npc.Npc
import event.EventManager
import event.EventReward
import game.world.World
import `object`.GameObject
import util.TimerWaiter

import java.util.ArrayList
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import client.addObjet

private val log = LoggerFactory.getLogger("event.type.EventSmiley")

/**
 * Creado por Locos el 02/10/2016.
 */
class EventSmiley(id: Byte, maxPlayers: Byte, name: String, description: String, first: Array<EventReward>) :
    Event(id, maxPlayers, name, description, first) {

    private val emotes: MutableList<Byte> = ArrayList()
    private val answers: MutableList<World.Couple<Player, MutableList<Byte>>> = ArrayList()
    private var state: Byte = 0
    private var count: Byte = 0
    private val cells = shortArrayOf(239, 253, 225, 267, 211, 281, 197, 295, 183, 309, 169)
    private var animator: Npc? = null

    init {
        this.map = World.world.getMap(9862.toShort())
    }

    override fun prepare() {
        this.answers.clear()
        this.emotes.clear()
        this.state = 0
        this.count = 0
        this.animator = this.map!!.addNpc(EventManager.NPC, 221, 1)

        if (this.map!!.players.isNotEmpty()) {
            SocketManager.GAME_SEND_ADD_NPC_TO_MAP(this.map!!, this.animator!!)
        }

        TimerWaiter.addNext(Runnable {
            var ok = true
            while (EventManager.getInstance().state == EventManager.State.INITIALIZE || EventManager.getInstance().state == EventManager.State.PROCESSED) {
                moveAnimatorToCellId(if (ok) 137 else 221)
                Event.wait(2500)
                ok = !ok
            }
        }, 0L, TimeUnit.SECONDS)
    }

    override fun perform() {
        this.moveAnimatorToCellId(179)
        Event.wait(1500)
        val animator = this.animator!!
        animator.orientation = 1.toByte()
        SocketManager.GAME_SEND_eD_PACKET_TO_MAP(this.map!!, animator.id.toLong(), 1)
        Event.wait(1000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "¡Hola a todos y bienvenidos al evento Smiley!")
        Event.wait(3000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "Antes de empezar, déjame explicarte las reglas del juego.")
        Event.wait(4000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "El objetivo es reproducir los smileys que usaré.")
        Event.wait(5000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "Por ejemplo, si uso este smiley :")
        Event.wait(1500)
        SocketManager.GAME_SEND_EMOTICONE_TO_MAP(this.map!!, animator.id, 10)
        Event.wait(2000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "También deberás usar este smiley.")
        Event.wait(3500)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "Atención, si te equivocas de smiley, serás eliminado(a).")
        Event.wait(4000)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "No olvides esperar a que el cronómetro arranque antes de usar un smiley.")
        Event.wait(5500)
        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", animator.id, "Event", "¿Estáis listos? ¡Empezamos!")
        this.execute()
    }

    override fun execute() {
        this.count = 0

        val participants = ArrayList(EventManager.getInstance().participants)
        var nbPlayers = participants.size

        for (player in participants)
            if (player != null && player.isOnline)
                this.answers.add(World.Couple(player, ArrayList()))

        //239 celda emote pnj, 179 celda no emote
        while (nbPlayers > 1) {
            this.count++

            this.moveAnimatorToCellId(134)
            Event.wait(2000)

            this.emotes.add((Formulas.random.nextInt(14) + 1).toByte())

            for (e in this.emotes) {
                SocketManager.GAME_SEND_EMOTICONE_TO_MAP(this.map!!, this.animator!!.id, e.toInt())
                Event.wait(1500 - 100)
            }
            Event.wait(1500)


            this.moveAnimatorToCellId(179)
            Event.wait(1500)

            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "Faites vos jeux !")
            Event.wait(750)

            this.initializeTurn((3000 + 1000 * this.count).toShort())
            Event.wait(1500 + 650 * this.count)
            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "Rien ne va plus !")
            Event.wait(1500 + 650 * this.count)
            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "¡Las apuestas están hechas!")
            this.state = 0

            for (pair in ArrayList(this.answers)) {
                if (pair.second.size == this.count.toInt()) {
                    var c: Byte = 0
                    var kick = false
                    for (b1 in pair.second) {
                        val b2 = this.emotes[c.toInt()]
                        if (b1 != b2) {
                            kick = true
                            break
                        }
                        c++
                    }
                    if (kick) {
                        this.kickPlayer(pair.first)
                        nbPlayers--
                    } else {
                        pair.second.clear()
                        pair.first.sendMessage("(<b>Infos</b>) : Bien joué camarade !")
                    }
                } else {
                    this.kickPlayer(pair.first)
                    nbPlayers--
                }
            }

            Event.wait(1000)
            if (EventManager.getInstance().participants.size > 1) {
                SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "Empezamos con el " + (this.count + 1) + "º turnos !")
            }
            Event.wait(2000)
        }

        this.close()
    }

    override fun close() {
        if (EventManager.getInstance().participants.isNotEmpty()) {
            val winner = EventManager.getInstance().participants[0]

            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "Felicidades a " + winner.name + " por su victoria !")
            winner.sendMessage("(<b>Info</b>) : ¡Acabas de ganar 1 ficha!")
            val template = World.world.getObjTemplate(EventManager.TOKEN)

            if (template != null) {
                val gameObject = template.createNewItem(1, false, 0)

                if (gameObject != null && winner.addObjet(gameObject, true)) {
                    World.world.addGameObject(gameObject, true)
                }
            }
        } else {
            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.map!!, "", this.animator!!.id, "Event", "Nadie ha ganado, otra vez.. ¡quizá!")
        }

        Event.wait(2000)
        this.moveAnimatorToCellId(344)
        Event.wait(2500)
        this.map!!.removeNpcOrMobGroup(this.animator!!.id)
        this.map!!.send("GM|-" + this.animator!!.id)
        this.map!!.send("GV")
        EventManager.getInstance().finishCurrentEvent()
    }

    override fun getEmptyCellForPlayer(player: Player): GameCase? {
        return map!!.getCase(this.cells[(this.count++).toInt()].toInt())
    }

    override fun kickPlayer(player: Player) {
        EventManager.getInstance().participants.remove(player)
        val iterator = this.answers.iterator()

        while (iterator.hasNext()) {
            val pair = iterator.next()

            if (pair.first.id == player.id) {
                this.map!!.send("GA;208;" + player.id + ";" + player.curCell!!.id + ",2916,11,8,1")
                player.sendMessage("(<b>Info</b>) : Has perdido.. ¡Quizá otra vez!")
                player.teleportOldMap()
                player.blockMovement = false
                iterator.remove()
                break
            }
        }
    }

    @Throws(Exception::class)
    override fun onReceivePacket(manager: EventManager, player: Player, packet: String): Boolean {
        if (packet.startsWith("BS") && this.state.toInt() == 1) {
            val emote = java.lang.Byte.parseByte(packet.substring(2))
            for (pair in this.answers) {
                if (pair.first.id == player.id) {
                    pair.second.add(emote)
                    if (pair.second.size == this.count.toInt())
                        player.sendMessage("(<b>Info</b>) : ¡Cuenta correcta!")
                    break
                }
            }

        }
        return false
    }

    private fun initializeTurn(time: Short) {
        this.state = 1
        for (player in EventManager.getInstance().participants) {
            player.send("GTS" + player.id + "|" + time)
        }
    }

    private fun moveAnimatorToCellId(cellId: Int) {
        val path: String?

        try {
            path = PathFinding.getShortestStringPathBetween(this.map!!, this.animator!!.cellId, cellId, 20)
        } catch (e: Exception) {
            log.error("Error en moveAnimatorToCellId", e)
            return
        }

        if (path != null) {
            val animator = this.animator!!
            animator.cellId = cellId
            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(this.map!!, "0", 1, animator.id.toString(), path)
        }
    }
}
