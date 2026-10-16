package area.map.entity

import org.nfunk.jep.JEP
import org.nfunk.jep.ParseException
import area.map.GameCase
import area.map.GameMap
import client.Player
import entity.monster.Monster
import game.world.World
import game.world.World.Couple
import `object`.GameObject
import util.TimerWaiter

import java.util.ArrayList
import java.util.HashMap
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("area.map.entity.InteractiveDoor")

/**
 * Creado por Locos el 12/06/2015.
 */

class InteractiveDoor(maps: String, doorsEnable: String, doorsDisable: String, cellsEnable: String,
                      cellsDisable: String, requiredCells: String, button: String, time: Short) {

    private val maps = ArrayList<Short>()
    private val doorsEnable = HashMap<Short, ArrayList<Short>>()
    private val doorsDisable = HashMap<Short, ArrayList<Short>>()
    private val cellsEnable = HashMap<Short, ArrayList<Short>>()
    private val cellsDisable = HashMap<Short, ArrayList<Short>>()
    private val requiredCells = HashMap<Short, ArrayList<Couple<Short, String?>>>()

    private var button: Couple<Short, Short>? = null
    private var time: Short = 30
    private var state = false

    init {
        for (map in maps.javaSplit(",")) this.maps.add(java.lang.Short.parseShort(map))

        if (doorsEnable.isNotEmpty()) this.stock(this.doorsEnable, doorsEnable)
        if (doorsDisable.isNotEmpty()) this.stock(this.doorsDisable, doorsDisable)
        if (cellsEnable.isNotEmpty()) this.stock(this.cellsEnable, cellsEnable)
        if (cellsDisable.isNotEmpty()) this.stock(this.cellsDisable, cellsDisable)

        if (requiredCells.isNotEmpty()) {
            for (data in requiredCells.javaSplit("@")) {
                var split = data.javaSplit(":")
                val map = java.lang.Short.parseShort(split[0])
                val cells = split[1]

                for (cell in cells.javaSplit(";")) {
                    split = cell.javaSplit(",")
                    if (!this.requiredCells.containsKey(map))
                        this.requiredCells[map] = ArrayList()
                    this.requiredCells[map]!!.add(Couple(java.lang.Short.parseShort(split[0]), if (split.size > 1) split[1] else null))
                }
            }
        }

        if (button != "-1") {
            val split = button.javaSplit(",")
            this.button = Couple(java.lang.Short.parseShort(split[0]), java.lang.Short.parseShort(split[1]))
        }

        this.time = time
        interactiveDoors.add(this)
    }

    private fun stock(arrayListMap: MutableMap<Short, ArrayList<Short>>, value: String) {
        for (data in value.javaSplit("@")) {
            val split = data.javaSplit(":")
            val map = java.lang.Short.parseShort(split[0])
            val cells = split[1]

            for (cell in cells.javaSplit(",")) {
                if (!arrayListMap.containsKey(map))
                    arrayListMap[map] = ArrayList()
                arrayListMap[map]!!.add(java.lang.Short.parseShort(cell))
            }
        }
    }

    @Synchronized
    fun check(player: Player): Boolean {
        if (this.state) return false
        var ok = true

        for (requiredCells in this.requiredCells.entries) {
            val gameMap = World.world.getMap(requiredCells.key) ?: continue
            var loc = false
            for (couple in requiredCells.value) {
                val gameCase = gameMap.getCase(couple.first.toInt()) ?: continue

                when (player.curMap!!.id.toInt()) {
                    1884 -> if (gameCase.players.size > 0) {
                        loc = true
                        ok = true
                    }
                }
                if (loc) break

                if (couple.second != null) {
                    if (!Condition.isValid(player, gameCase, couple.second!!)) {
                        ok = false
                        break
                    }
                } else if (gameCase.players.size == 0) {
                    ok = false
                    break
                }
            }

            if (!ok) break
        }

        if (ok) {
            this.open()
            TimerWaiter.addNext(Runnable { this.close() }, this.time.toLong(), TimeUnit.SECONDS)
        }
        return ok
    }

    private fun open() {
        if (this.state) return

        this.setState(this.cellsEnable, true, false, null)
        this.setState(this.cellsDisable, false, false, null)
        this.setState(this.doorsEnable, true, true, null)
        this.setState(this.doorsDisable, false, true, null)
        this.state = true
    }

    private fun close() {
        if (!this.state) return

        this.setState(this.cellsEnable, false, false, null)
        this.setState(this.cellsDisable, true, false, null)
        this.setState(this.doorsEnable, false, true, null)
        this.setState(this.doorsDisable, true, true, null)
        this.state = false
    }

    private fun setState(arrayListMap: Map<Short, ArrayList<Short>>, active: Boolean, doors: Boolean, player: Player?) {
        var packet = "GDF"

        for (entry in arrayListMap.entries) {
            val gameMap = World.world.getMap(entry.key) ?: continue
            if (player != null && player.curMap != null && player.curMap!!.id != gameMap.id) continue

            for (cell in entry.value) {
                if (doors)
                    packet += this.setStateDoor(cell.toInt(), active, player != null)
                else
                    this.setStateCell(gameMap, cell, active, player)
            }

            if (player != null)
                player.send(packet)
            else for (target in gameMap.players)
                target.send(packet)
        }
    }

    private fun setStateDoor(cell: Int, active: Boolean, fast: Boolean): String {
        return "|" + cell + (if (!fast) (if (active) ";2" else ";4") else (if (active) ";3" else ";1"))
    }

    private fun setStateCell(gameMap: GameMap, cell: Short, active: Boolean, player: Player?) {
        var packet = "GDC$cell"
        val gameCase = gameMap.getCase(cell.toInt())
        var temporaryCell: GameCase
        gameMap.removeCase(cell.toInt())

        if (active) {
            temporaryCell = GameCase(gameMap, cell.toInt(), true, true, java.lang.Byte.parseByte("1"), java.lang.Byte.parseByte("0"), true, -1)
            temporaryCell.onCellStop = gameCase!!.onCellStop
            gameMap.cases.add(temporaryCell)
            packet += ";aaGaaaaaaa801;1"
        } else {
            temporaryCell = GameCase(gameMap, cell.toInt(), false, false, java.lang.Byte.parseByte("1"), java.lang.Byte.parseByte("0"), true, -1)
            temporaryCell.onCellStop = gameCase!!.onCellStop
            gameMap.cases.add(temporaryCell)
            packet += ";aaaaaaaaaa801;1"
        }

        if (player != null)
            player.send(packet)
        else for (target in gameMap.players)
            target.send(packet)
    }

    private object Condition {

        fun isValid(player: Player, gameCase: GameCase, request: String): Boolean {
            var request = request
            val jep = JEP()
            request = request.replace("&", "&&").replace("=", "==").replace("|", "||").replace("!", "!=").replace("~", "==")
            try {
                // Objeto template celda
                val `object` = gameCase.getDroppedItem(false)
                jep.addVariable("ITC", if (`object` != null) `object`.template.id else -1)

                //Mob Grupo Celda
                if (request.contains("MGC")) request = parseMGC(player, request)
                //Parsea request..
                val node = jep.parse(request)
                val result = jep.evaluate(node)
                return if (result != null) java.lang.Boolean.valueOf(result.toString()) else false
            } catch (e: ParseException) {
                log.error("Error en isValid", e)
            }
            return false
        }

        private fun parseMGC(player: Player, request: String): String {
            val data = request.javaSplit("==")[1].javaSplit("-")
            for (mobGroup in player.curMap!!.mobGroups.values)
                for (id in data)
                    if (mobGroup.cellId == java.lang.Short.parseShort(id).toInt())
                        return "1==1"
            return "1==0"
        }
    }

    companion object {
        private val interactiveDoors = ArrayList<InteractiveDoor>()

        @JvmStatic
        fun tryActivate(player: Player, gameCase: GameCase): Boolean {
            for (interactiveDoor in interactiveDoors) {
                if (interactiveDoor.button != null && player.curMap!!.id == interactiveDoor.button!!.first && gameCase.id == interactiveDoor.button!!.second.toInt()) {
                    interactiveDoor.check(player)
                    return true
                }
            }
            return false
        }

        @JvmStatic
        fun show(player: Player) {
            interactiveDoors.stream().filter { interactiveDoor -> interactiveDoor.state }.forEach { interactiveDoor ->
                interactiveDoor.setState(interactiveDoor.cellsEnable, true, false, player)
                interactiveDoor.setState(interactiveDoor.cellsDisable, false, false, player)
                interactiveDoor.setState(interactiveDoor.doorsEnable, true, true, player)
                interactiveDoor.setState(interactiveDoor.doorsDisable, false, true, player)
            }
        }

        @JvmStatic
        fun check(player: Player, gameMap: GameMap) {
            try {
                for (interactiveDoor in interactiveDoors)
                    if (interactiveDoor.maps.contains(gameMap.id))
                        if (interactiveDoor.button == null && interactiveDoor.check(player))
                            break
            } catch (e: Exception) {
                log.error("Error en check", e)
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

