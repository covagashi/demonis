package entity.npc

import area.map.GameMap
import client.Player
import common.PathFinding
import common.SocketManager
import game.world.World

import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("entity.npc.NpcMovable")

class NpcMovable(id: Int, cellid: Int, orientation: Byte, mapid: Short, template: NpcTemplate) :
    Npc(id, cellid, orientation, template) {

    private var map: GameMap? = null
    private var position: Short = 0
    private var path: Array<String>

    init {
        this.map = World.world.getMap(mapid)
        this.path = template.path!!.javaSplit(";").toTypedArray()
        movables.add(this)
    }

    private fun move() {
        val dir = this.path[this.position.toInt()][0]
        var nbr: Short

        if (dir == 'E') {
            nbr = java.lang.Short.parseShort(this.path[this.position.toInt()].substring(1))

            for (player in this.map!!.players)
                player.send("eUK" + this.id + "|" + nbr)
        } else {
            nbr = java.lang.Short.parseShort(this.path[this.position.toInt()][1].toString())

            var oldCell = this.cellId
            var cell = this.cellId

            for (i in 0..nbr.toInt()) {
                cell = PathFinding.getCaseIDFromDirrection(cell, getDirByChar(dir), this.map!!)
                if (!this.map!!.getCase(cell)!!.isWalkable(true)) break
                oldCell = cell
            }

            val path: String?
            try {
                path = PathFinding.getShortestStringPathBetween(this.map!!, this.cellId, oldCell, 25)
            } catch (e: Exception) {
                log.error("Error en move", e)
                return
            }

            if (path == null)
                return

            for (player in this.map!!.players) {
                if (player.gameClient == null) {
                    continue
                }

                SocketManager.GAME_SEND_GA_PACKET(player.gameClient, "0", "1", this.id.toString(), path)
            }

            this.cellId = oldCell
        }

        this.position++

        if (this.position.toInt() == this.path.size) {
            this.path = (if (getPath(this.path) == this.template.path) inverseOfPath(this.template.path!!).javaSplit(";") else this.template.path!!.javaSplit(";")).toTypedArray()
            this.position = 0
        }
    }

    companion object {
        private val movables = ArrayList<NpcMovable>()

        private fun inverseOfPath(arg: String): String {
            val split = arg.javaSplit(";")
            var `var` = ""

            for (i in split.size - 1 downTo 0) {
                var loc0 = split[i]

                if (loc0.contains("R"))
                    continue

                when (loc0[0]) {
                    'H' -> loc0 = loc0.replace("H", "B")
                    'B' -> loc0 = loc0.replace("B", "H")
                    'G' -> loc0 = loc0.replace("G", "D")
                    'D' -> loc0 = loc0.replace("D", "G")
                }

                `var` += (if (`var`.isEmpty()) "" else ";") + loc0
            }
            return `var`
        }

        private fun getPath(path: Array<String>): String {
            var original = ""

            for (arg in path)
                original += (if (original.isEmpty()) "" else ";") + arg

            return original
        }

        private fun getDirByChar(letter: Char): Char {
            return when (letter) {
                'H' -> 'f'
                'B' -> 'b'
                'G' -> 'd'
                'D' -> 'h'
                else -> '?'
            }
        }

        @JvmStatic
        fun moveAll() {
            movables.forEach { it.move() }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

