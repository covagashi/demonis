/*
Versión: 1.0.5
Author: Demonis contributor
Script/File: WorldBotManager.kt
Descripción: Gestiona un pool centralise de personajes bots, sus delais de acción, sus deplacements intra-mapa y sus transitions inter-mapa.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.bot

import area.map.GameMap
import client.Player
import common.PathFinding
import common.SocketManager
import feature.navigation.WorldNavigation
import game.world.World
import kernel.Config

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.HashSet
import java.util.Random
import org.slf4j.LoggerFactory
import client.parseToGM

private val log = LoggerFactory.getLogger("feature.bot.WorldBotManager")

class WorldBotManager private constructor() {

    private val bots = HashMap<Int, WorldBot>()
    private val random = Random()
    private val configuredMapIds = HashSet<Short>()
    private var restrictMaps = false
    private var lastUpdate: Long = 0

    @Synchronized
    fun initialize() {
        bots.clear()

        if (!Config.INSTANCE.WORLD_BOTS_ENABLED) {
            return
        }

        configuredMapIds.clear()
        configuredMapIds.addAll(parseAllowedMaps(Config.INSTANCE.WORLD_BOTS_ALLOWED_MAPS))
        restrictMaps = !configuredMapIds.isEmpty()

        val allowedMaps = getAllowedMaps()
        if (allowedMaps.isEmpty()) {
            log.info("[v1.5.0] World bots disabled: no eligible map.")
            return
        }

        val maxGlobal = Math.max(0, Config.INSTANCE.WORLD_BOTS_MAX_GLOBAL)
        val maxPerMap = Math.max(1, Config.INSTANCE.WORLD_BOTS_MAX_PER_MAP)
        var created = 0
        var attempts = 0

        while (created < maxGlobal && attempts < maxGlobal * 20 + 100) {
            attempts++
            val map = allowedMaps.get(random.nextInt(allowedMaps.size))
            if (countOnMap(map.id) >= maxPerMap) {
                continue
            }

            val cell = map.getRandomFreeCellId()
            if (cell < 0 || map.getCase(cell) == null || !map.getCase(cell)!!.isWalkable(true) || isBotCellOccupied(map.id, cell, Integer.MIN_VALUE)) {
                continue
            }

            val classId = 1 + random.nextInt(12)
            val sex = random.nextInt(2)
            val level = 10 + random.nextInt(191)
            val id = -2000000 - created
            val name = NAMES[created % NAMES.size] + (if (created >= NAMES.size) (created / NAMES.size + 1).toString() else "")

            val bot = WorldBot(
                    id,
                    name,
                    classId,
                    sex,
                    level,
                    random.nextInt(0xFFFFFF),
                    random.nextInt(0xFFFFFF),
                    random.nextInt(0xFFFFFF),
                    map.id,
                    cell
            )

            scheduleNextAction(bot, System.currentTimeMillis())
            bots.put(bot.id, bot)
            broadcastAdd(bot)
            created++
        }

        log.info("[v1.5.0] World bots ready: " + bots.size + " bot(s).")
    }

    @Synchronized
    fun update() {
        if (!Config.INSTANCE.WORLD_BOTS_ENABLED || bots.isEmpty()) {
            return
        }

        val now = System.currentTimeMillis()
        if (now - lastUpdate < 250L) {
            return
        }
        lastUpdate = now

        for (bot in ArrayList(bots.values)) {
            if (bot.moving) {
                if (now >= bot.movementEndsAt) {
                    completeMovement(bot, now)
                }
                continue
            }

            if (now >= bot.nextActionAt) {
                chooseAction(bot, now)
            }
        }
    }

    private fun chooseAction(bot: WorldBot, now: Long) {
        val map = World.world.getMap(bot.mapId) ?: run {
            scheduleNextAction(bot, now)
            return
        }

        val transitions = WorldNavigation.getTransitions(map.id)
        val tryMapChange = !transitions.isEmpty() && random.nextInt(100) < Config.INSTANCE.WORLD_BOTS_INTERMAP_PERCENT

        if (tryMapChange) {
            val shuffled = ArrayList(transitions)
            Collections.shuffle(shuffled, random)

            for (transition in shuffled) {
                if (!isMapAllowed(transition.destinationMap)) {
                    continue
                }
                if (countOnMap(transition.destinationMap) >= Config.INSTANCE.WORLD_BOTS_MAX_PER_MAP) {
                    continue
                }
                if (beginMovement(bot, map, transition.sourceCell, transition.destinationMap, transition.destinationCell, now)) {
                    return
                }
            }
        }

        for (attempt in 0 until 8) {
            val targetCell = map.getRandomFreeCellId()
            if (targetCell == bot.cellId || isBotCellOccupied(map.id, targetCell, bot.id)) {
                continue
            }
            if (beginMovement(bot, map, targetCell, map.id, targetCell, now)) {
                return
            }
        }

        scheduleNextAction(bot, now)
    }

    private fun beginMovement(bot: WorldBot, map: GameMap, targetCell: Int, pendingMap: Short, pendingCell: Int, now: Long): Boolean {
        val pathCells = PathFinding.getShortestPathBetween(map, bot.cellId, targetCell, 0)
        val path = PathFinding.getShortestStringPathBetween(map, bot.cellId, targetCell, 0)

        if (pathCells == null || pathCells.isEmpty() || path == null || path.isEmpty()) {
            return false
        }

        SocketManager.GAME_SEND_GA_PACKET_TO_MAP(map, "0", 1, bot.id.toString(), path)
        bot.moving = true
        bot.pendingMap = pendingMap
        bot.pendingCell = pendingCell
        bot.movementEndsAt = now + Math.max(450L, pathCells.size * 300L)
        return true
    }

    private fun completeMovement(bot: WorldBot, now: Long) {
        val oldMapId = bot.mapId
        val newMapId = bot.pendingMap
        val newCellId = bot.pendingCell

        bot.moving = false
        bot.pendingMap = (-1).toShort()
        bot.pendingCell = -1

        if (newMapId != oldMapId) {
            val oldMap = World.world.getMap(oldMapId)
            if (oldMap != null) {
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(oldMap, bot.id.toLong())
            }

            bot.mapId = newMapId
            bot.cellId = newCellId
            broadcastAdd(bot)
        } else {
            bot.cellId = newCellId
        }

        scheduleNextAction(bot, now)
    }

    private fun scheduleNextAction(bot: WorldBot, now: Long) {
        val minSeconds = Math.max(1, Config.INSTANCE.WORLD_BOTS_MIN_ACTION_SECONDS)
        val maxSeconds = Math.max(minSeconds, Config.INSTANCE.WORLD_BOTS_MAX_ACTION_SECONDS)
        val delay = minSeconds + random.nextInt(maxSeconds - minSeconds + 1)
        bot.nextActionAt = now + delay * 1000L
    }

    @Synchronized
    fun sendBots(player: Player?, map: GameMap?) {
        if (player == null || map == null || player.getFight() != null) {
            return
        }

        val packet = StringBuilder("GM")
        var found = false
        for (bot in bots.values) {
            if (bot.mapId == map.id) {
                packet.append("|+").append(bot.parseToGM())
                found = true
            }
        }

        if (found) {
            SocketManager.send(player, packet.toString())
        }
    }

    private fun broadcastAdd(bot: WorldBot) {
        val map = World.world.getMap(bot.mapId) ?: return
        val packet = "GM|+" + bot.parseToGM()
        for (player in map.players) {
            if (player != null && player.getFight() == null) {
                SocketManager.send(player, packet)
            }
        }
    }

    @Synchronized
    fun getDiagnostics(currentMapId: Short): String {
        val currentMapCount = countOnMap(currentMapId)

        val result = StringBuilder()
        result.append("<b>Bots monde vivant :</b> ")
                .append(bots.size).append(" actif(s), ")
                .append(currentMapCount).append(" en el mapa ").append(currentMapId).append(".")

        if (bots.isEmpty()) {
            return result.toString()
        }

        val ordered = ArrayList(bots.values)
        ordered.sortWith { left, right ->
            val mapCompare = left.mapId.compareTo(right.mapId)
            if (mapCompare != 0) {
                mapCompare
            } else {
                left.cellId.compareTo(right.cellId)
            }
        }

        result.append(" Positions : ")
        var shown = 0
        for (bot in ordered) {
            if (shown >= 25) {
                result.append("...")
                break
            }
            if (shown > 0) {
                result.append(" | ")
            }
            result.append(bot.name)
                    .append("@").append(bot.mapId)
                    .append(":").append(bot.cellId)
            shown++
        }

        return result.toString()
    }

    private fun countOnMap(mapId: Short): Int {
        var count = 0
        for (bot in bots.values) {
            if (bot.mapId == mapId) {
                count++
            }
        }
        return count
    }

    private fun getAllowedMaps(): ArrayList<GameMap> {
        val result = ArrayList<GameMap>()

        for (map in World.world.getMaps()) {
            if (map == null || map.cases == null || map.cases.isEmpty()) {
                continue
            }
            if (restrictMaps && !configuredMapIds.contains(map.id)) {
                continue
            }
            if (!restrictMaps && WorldNavigation.getTransitions(map.id).isEmpty()) {
                continue
            }
            result.add(map)
        }

        return result
    }

    private fun isMapAllowed(mapId: Short): Boolean {
        return !restrictMaps || configuredMapIds.contains(mapId)
    }

    private fun isBotCellOccupied(mapId: Short, cellId: Int, ignoredBotId: Int): Boolean {
        for (other in bots.values) {
            if (other.id != ignoredBotId && other.mapId == mapId && other.cellId == cellId) {
                return true
            }
        }
        return false
    }

    private fun parseAllowedMaps(value: String?): HashSet<Short> {
        val result = HashSet<Short>()
        if (value == null || value.trim().isEmpty() || "*" == value.trim()) {
            return result
        }

        for (item in value.javaSplit(",")) {
            try {
                result.add(java.lang.Short.parseShort(item.trim()))
            } catch (ignored: NumberFormatException) {
            }
        }
        return result
    }

    @Synchronized
    fun shutdown() {
        for (bot in ArrayList(bots.values)) {
            val map = World.world.getMap(bot.mapId)
            if (map != null) {
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, bot.id.toLong())
            }
        }
        bots.clear()
    }

    companion object {
        @JvmField
        val INSTANCE = WorldBotManager()

        private val NAMES = arrayOf(
                "Ariane", "Beryl", "Calyx", "Darian", "Elyne", "Farlan", "Gwen", "Helios",
                "Ilyan", "Joran", "Kaelis", "Liora", "Maeron", "Nelya", "Orlan", "Pyria",
                "Quorin", "Ralya", "Soren", "Tyana", "Ulric", "Velys", "Wylan", "Ysra", "Zeran"
        )
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

