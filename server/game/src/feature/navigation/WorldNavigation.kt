package feature.navigation

import area.map.GameCase
import area.map.GameMap
import common.PathFinding
import game.world.World
import java.util.ArrayDeque
import java.util.ArrayList
import java.util.Collections
import java.util.Comparator
import java.util.HashMap
import java.util.HashSet
import java.util.Locale
import java.util.PriorityQueue
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.navigation.WorldNavigation")

object WorldNavigation {

    private val transitionsByMap = HashMap<Short, MutableList<Transition>>()

    @Volatile
    private var initialized = false

    @Synchronized
    fun initialize() {
        transitionsByMap.clear()

        for (map in World.world.getMaps()) {
            if (map == null || map.getCases() == null) {
                continue
            }

            for (gameCase in map.getCases()) {
                if (gameCase == null || gameCase.getOnCellStop() == null) {
                    continue
                }

                for (action in gameCase.getOnCellStop()!!) {
                    val transition = parseTransition(map, gameCase, action)
                    if (transition != null) {
                        transitionsByMap.getOrPut(map.getId()) { ArrayList() }.add(transition)
                    }
                }
            }
        }

        for (transitions in transitionsByMap.values) {
            transitions.sortWith(Comparator.comparingInt { it: Transition -> it.sourceCell })
        }

        initialized = true
        log.info("[v1.5.0] Navigation graph ready: " + getTransitionCount() + " transitions.")
    }

    private fun parseTransition(map: GameMap, gameCase: GameCase, action: other.Action?): Transition? {
        if (action == null || action.id != 0) {
            return null
        }

        val condition = action.cond
        if (condition != null && !condition.trim().isEmpty() && "-1" != condition.trim()) {
            return null
        }

        val args = action.args ?: return null

        val split = args.split(",", limit = 2)
        if (split.size != 2) {
            return null
        }

        try {
            val destinationMap = java.lang.Short.parseShort(split[0].trim())
            val destinationCell = Integer.parseInt(split[1].trim())

            val targetMap = World.world.getMap(destinationMap)
            if (targetMap == null || targetMap.getCase(destinationCell) == null) {
                return null
            }

            return Transition(
                map.getId(),
                gameCase.getId(),
                destinationMap,
                destinationCell,
                gameCase.getCoordX().toInt(),
                gameCase.getCoordY().toInt()
            )
        } catch (ignored: NumberFormatException) {
            return null
        }
    }

    fun getTransitions(mapId: Short): List<Transition> {
        ensureInitialized()
        val transitions = transitionsByMap.get(mapId)
        return if (transitions == null) Collections.emptyList() else Collections.unmodifiableList(transitions)
    }

    // Upstream 1.14.8 (WorldNavigation.java:118).
    /** Sortie unique et inconditionnelle relue ; ne vaut pas autorisation de déplacement. */
    fun previewTransition(map: GameMap?, cellId: Int): Transition? {
        if (map == null) return null
        val cell = map.getCase(cellId) ?: return null
        val actions = cell.getOnCellStop()
        // Native ordinary cells have a null list, not an initialized empty list.
        if (actions == null || actions.size != 1) return null
        return parseTransition(map, cell, actions[0])
    }

    fun findRoute(sourceMap: Short, sourceCell: Int, destinationMap: Short, maxMapChanges: Int): List<Transition> {
        return findRouteToAny(
            sourceMap,
            sourceCell,
            Collections.singleton(destinationMap),
            maxMapChanges,
            DEFAULT_ROUTE_SEARCH_TIMEOUT_MS
        )
    }

    /**
     * Recherche una ruta segura hacia cualquier mapa objetivo con A*.
     *
     * El cálculo queda strictement acotado en duración, en estados y en pruebas de pathfinding.
     * Los padres su memorizados por separado a fin de evitar de recopier todo el trayecto
     * para cada vecino explorado, lo que penalizaba fuertemente los longues distancias.
     */
    fun findRouteToAny(
        sourceMap: Short,
        sourceCell: Int,
        destinationMaps: Collection<Short>?,
        maxMapChanges: Int,
        maxDurationMs: Long
    ): List<Transition> {
        ensureInitialized()

        if (destinationMaps == null || destinationMaps.isEmpty()) {
            return Collections.emptyList()
        }

        val targets = HashSet<Short>()
        for (destination in destinationMaps) {
            if (destination != null && destination != sourceMap) {
                targets.add(destination)
            }
        }
        if (targets.isEmpty()) {
            return Collections.emptyList()
        }

        val safeLimit = Math.max(1, Math.min(maxMapChanges, 2000))
        val maxVisitedStates = Math.min(12000, Math.max(1500, safeLimit * 40))
        val maxReachabilityChecks = Math.min(50000, Math.max(5000, safeLimit * 160))
        val safeDurationMs = Math.max(100L, Math.min(maxDurationMs, 10000L))
        val deadlineNanos = System.nanoTime() + safeDurationMs * 1_000_000L

        val open = PriorityQueue(
            Comparator.comparingInt { s: RouteState -> s.score }
                .thenComparingInt { s: RouteState -> s.cost }
        )
        val bestCosts = HashMap<String, Int>()
        val previous = HashMap<String, RouteLink>()
        val reachabilityCache = HashMap<String, Set<Int>>()
        val expandedComponents = HashMap<String, Int>()
        val heuristicCache = HashMap<Short, Int>()

        val start = RouteState(
            sourceMap,
            sourceCell,
            0,
            heuristic(sourceMap, targets, heuristicCache)
        )
        open.add(start)
        bestCosts.put(start.key(), 0)

        var reachabilityChecks = 0

        while (!open.isEmpty() && bestCosts.size <= maxVisitedStates) {
            if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadlineNanos) {
                return Collections.emptyList()
            }

            val state = open.poll()
            val bestKnownCost = bestCosts.get(state.key())
            if (bestKnownCost == null || state.cost != bestKnownCost) {
                continue
            }

            if (targets.contains(state.mapId)) {
                return rebuildRoute(start.key(), state.key(), previous)
            }
            if (state.cost >= safeLimit) {
                continue
            }

            val currentMap = World.world.getMap(state.mapId)
            val origin = currentMap?.getCase(state.cellId)
            if (currentMap == null || origin == null) {
                continue
            }

            // Upstream 1.14.8 (WorldNavigation.java:221): el ejecutor local ya usa AutopilotPath y
            // no el pathfinding voraz de antes. Se inunda una vez por componente conexa y
            // consulta; todas las llegadas a esa componente ven las mismas salidas reales.
            val localKey = state.mapId.toString() + ":" + state.cellId
            val ordinaryOrigin = origin.isWalkable(true, true, -1) && origin.getFirstFighter() == null
            var reachableCells = reachabilityCache[localKey]
            if (reachableCells == null) {
                val flooded = AutopilotPath.reachableCells(currentMap, state.cellId)
                reachabilityCache[localKey] = flooded
                if (ordinaryOrigin) {
                    for (cell in flooded) reachabilityCache[state.mapId.toString() + ":" + cell] = flooded
                }
                reachableCells = flooded
            }
            if (reachableCells.isEmpty()) continue
            val component = state.mapId.toString() + ":" +
                if (ordinaryOrigin) Collections.min(reachableCells).toString() else "blocked:" + state.cellId
            val expandedCost = expandedComponents[component]
            if (expandedCost != null && expandedCost <= state.cost) continue
            expandedComponents[component] = state.cost

            for (transition in getTransitions(state.mapId)) {
                if (Thread.currentThread().isInterrupted() || System.nanoTime() >= deadlineNanos) {
                    return Collections.emptyList()
                }
                if (++reachabilityChecks > maxReachabilityChecks) {
                    return Collections.emptyList()
                }

                if (!reachableCells.contains(transition.sourceCell)) {
                    continue
                }

                val nextCost = state.cost + 1
                val next = RouteState(
                    transition.destinationMap,
                    transition.destinationCell,
                    nextCost,
                    nextCost + heuristic(transition.destinationMap, targets, heuristicCache)
                )

                val previousCost = bestCosts.get(next.key())
                if (previousCost != null && previousCost <= nextCost) {
                    continue
                }

                bestCosts.put(next.key(), nextCost)
                previous.put(next.key(), RouteLink(state.key(), transition))
                open.add(next)
            }
        }

        return Collections.emptyList()
    }

    private fun heuristic(mapId: Short, targets: Set<Short>, cache: MutableMap<Short, Int>): Int {
        val cached = cache.get(mapId)
        if (cached != null) {
            return cached
        }

        val source = World.world.getMap(mapId)
        if (source == null) {
            cache.put(mapId, 0)
            return 0
        }

        var best = Int.MAX_VALUE
        for (targetId in targets) {
            val target = World.world.getMap(targetId) ?: continue
            val distance = Math.abs(source.getX() - target.getX()) + Math.abs(source.getY() - target.getY())
            best = Math.min(best, distance)
        }

        val result = if (best == Int.MAX_VALUE) 0 else best
        cache.put(mapId, result)
        return result
    }

    private fun rebuildRoute(startKey: String, destinationKey: String, previous: Map<String, RouteLink>): List<Transition> {
        val route = ArrayList<Transition>()
        var currentKey: String? = destinationKey

        while (startKey != currentKey) {
            val link = previous.get(currentKey) ?: return Collections.emptyList()
            route.add(link.transition)
            currentKey = link.previousKey
        }

        Collections.reverse(route)
        return route
    }

    private fun isReachable(map: GameMap, startCell: Int, destinationCell: Int): Boolean {
        if (startCell == destinationCell) {
            return true
        }

        val path = PathFinding.getShortestPathBetween(map, startCell, destinationCell, 0)
        return path != null
            && !path.isEmpty()
            && path[path.size - 1] != null
            && path[path.size - 1].getId() == destinationCell
    }

    fun findBestEdgeTransition(map: GameMap?, currentCellId: Int, requestedDirection: String?): Transition? {
        ensureInitialized()

        if (map == null || requestedDirection == null) {
            return null
        }

        val direction = Direction.fromText(requestedDirection) ?: return null

        val transitions = getTransitions(map.getId())
        if (transitions.isEmpty()) {
            return null
        }

        val bounds = getEdgeBounds(map) ?: return null

        val candidates = ArrayList<ScoredTransition>()
        for (transition in transitions) {
            if (!isOnRequestedEdge(transition, direction, bounds)) {
                continue
            }

            val path = PathFinding.getShortestPathBetween(map, currentCellId, transition.sourceCell, 0)
            if (currentCellId == transition.sourceCell) {
                candidates.add(ScoredTransition(transition, 0))
            } else if (path != null
                && !path.isEmpty()
                && path[path.size - 1] != null
                && path[path.size - 1].getId() == transition.sourceCell) {
                candidates.add(ScoredTransition(transition, path.size))
            }
        }

        candidates.sortWith(Comparator.comparingInt { it: ScoredTransition -> it.distance })
        return if (candidates.isEmpty()) null else candidates[0].transition
    }

    /**
     * Expose al cliente las salidas de borde réellement utilisables desde la
     * composante accesible del jugador. La clasificación es strictement la
     * mismo que aquella de findBestEdgeTransition : los marcas visuales y el clic
     * sobria los bordes  pueden así que no anunciar dos realidades diferentes.
     */
    fun getReachableEdgeExits(map: GameMap?, currentCellId: Int): List<EdgeExit> {
        ensureInitialized()

        if (map == null || map.getCase(currentCellId) == null) {
            return Collections.emptyList()
        }

        val bounds = getEdgeBounds(map) ?: return Collections.emptyList()

        val result = ArrayList<EdgeExit>()
        val seen = HashSet<String>()

        for (transition in getTransitions(map.getId())) {
            if (!isReachable(map, currentCellId, transition.sourceCell)) {
                continue
            }

            for (direction in Direction.values()) {
                if (!isOnRequestedEdge(transition, direction, bounds)) {
                    continue
                }

                val key = direction.clientName + ':' + transition.sourceCell
                if (seen.add(key)) {
                    result.add(EdgeExit(direction.clientName, transition.sourceCell))
                }
            }
        }

        result.sortWith(Comparator.comparing({ it: EdgeExit -> it.direction }).thenComparingInt { it: EdgeExit -> it.sourceCell })
        return Collections.unmodifiableList(result)
    }

    private fun getEdgeBounds(map: GameMap): EdgeBounds? {
        var minHorizontal = Int.MAX_VALUE
        var maxHorizontal = Int.MIN_VALUE
        var minVertical = Int.MAX_VALUE
        var maxVertical = Int.MIN_VALUE
        var found = false

        for (gameCase in map.getCases()) {
            if (gameCase == null) {
                continue
            }

            val horizontal = getVisualHorizontal(gameCase.getCoordX().toInt(), gameCase.getCoordY().toInt())
            val vertical = getVisualVertical(gameCase.getCoordX().toInt(), gameCase.getCoordY().toInt())

            minHorizontal = Math.min(minHorizontal, horizontal)
            maxHorizontal = Math.max(maxHorizontal, horizontal)
            minVertical = Math.min(minVertical, vertical)
            maxVertical = Math.max(maxVertical, vertical)
            found = true
        }

        if (!found) {
            return null
        }

        return EdgeBounds(minHorizontal, maxHorizontal, minVertical, maxVertical)
    }

    private fun isOnRequestedEdge(transition: Transition, direction: Direction, bounds: EdgeBounds): Boolean {
        val worldDirection = getAdjacentWorldDirection(transition)
        if (worldDirection != null) {
            return worldDirection == direction
        }

        val horizontal = getVisualHorizontal(transition.x, transition.y)
        val vertical = getVisualVertical(transition.x, transition.y)

        // Un mapa Dofus es isométrico :
        // - l'axe visuel gauche/droite correspond a X-Y ;
        // - el axe visuel alto/bajo corresponde a X+Y.
        // Una tolerancia de dos unidades cubre las celdas de salida ligeramente en retirada del borde gráfico.
        val tolerance = 2

        return when (direction) {
            Direction.LEFT -> horizontal <= bounds.minHorizontal + tolerance
            Direction.RIGHT -> horizontal >= bounds.maxHorizontal - tolerance
            Direction.TOP -> vertical <= bounds.minVertical + tolerance
            Direction.BOTTOM -> vertical >= bounds.maxVertical - tolerance
        }
    }

    private fun getAdjacentWorldDirection(transition: Transition): Direction? {
        val sourceMap = World.world.getMap(transition.sourceMap)
        val destinationMap = World.world.getMap(transition.destinationMap)

        if (sourceMap == null || destinationMap == null) {
            return null
        }

        val deltaX = destinationMap.getX() - sourceMap.getX()
        val deltaY = destinationMap.getY() - sourceMap.getY()

        // Una salida de borde clásico relaciona dos coordenadas mundo cardinales adyacentes.
        // Los teletransportaciones, puertas y cambios de zona más alejados quedan procesados por la geometría de celda.
        if (Math.abs(deltaX) + Math.abs(deltaY) != 1) {
            return null
        }

        if (deltaX < 0) return Direction.LEFT
        if (deltaX > 0) return Direction.RIGHT
        if (deltaY < 0) return Direction.TOP
        if (deltaY > 0) return Direction.BOTTOM
        return null
    }

    private fun getVisualHorizontal(x: Int, y: Int): Int = x - y

    private fun getVisualVertical(x: Int, y: Int): Int = x + y

    fun describeMap(map: GameMap?, currentCellId: Int): String {
        ensureInitialized()

        if (map == null) {
            return "<b>Navegación :</b> mapa actual inválida."
        }

        val transitions = getTransitions(map.getId())
        if (transitions.isEmpty()) {
            return "<b>Navigation :</b> map " + map.getId() + " : ningún trigger de transición ActionID 0 cargado."
        }

        val bounds = getEdgeBounds(map)
        val result = StringBuilder()
        result.append("<b>Navigation map ").append(map.getId()).append(" :</b> ")
            .append(transitions.size).append(" transition(s). ")

        var shown = 0
        for (transition in transitions) {
            if (shown >= 12) {
                result.append("...")
                break
            }

            if (shown > 0) {
                result.append(" | ")
            }

            val reachable = isReachable(map, currentCellId, transition.sourceCell)
            result.append("cell ").append(transition.sourceCell)
                .append(" -> ").append(transition.destinationMap)
                .append(":").append(transition.destinationCell)
                .append(" [").append(getEdgeLabels(transition, bounds)).append("]")
                .append(if (reachable) " OK" else " inaccessible")
            shown++
        }

        return result.toString()
    }

    private fun getEdgeLabels(transition: Transition, bounds: EdgeBounds?): String {
        if (bounds == null) {
            return "?"
        }

        val labels = ArrayList<String>()
        if (isOnRequestedEdge(transition, Direction.LEFT, bounds)) labels.add("gauche")
        if (isOnRequestedEdge(transition, Direction.RIGHT, bounds)) labels.add("droite")
        if (isOnRequestedEdge(transition, Direction.TOP, bounds)) labels.add("haut")
        if (isOnRequestedEdge(transition, Direction.BOTTOM, bounds)) labels.add("bas")

        val worldDirection = getAdjacentWorldDirection(transition)
        if (worldDirection != null) {
            val worldLabel: String = when (worldDirection) {
                Direction.LEFT -> "gauche"
                Direction.RIGHT -> "droite"
                Direction.TOP -> "haut"
                Direction.BOTTOM -> "bas"
            }

            if (!labels.contains(worldLabel)) {
                labels.add(worldLabel)
            }
        }

        return if (labels.isEmpty()) "interieur" else labels.joinToString(",")
    }

    fun getTransitionCount(): Int {
        var count = 0
        for (value in transitionsByMap.values) {
            count += value.size
        }
        return count
    }

    private fun ensureInitialized() {
        if (!initialized) {
            initialize()
        }
    }

    class Transition(
        @get:JvmName("sourceMapProp") val sourceMap: Short,
        @get:JvmName("sourceCellProp") val sourceCell: Int,
        @get:JvmName("destinationMapProp") val destinationMap: Short,
        @get:JvmName("destinationCellProp") val destinationCell: Int,
        @get:JvmName("xProp") val x: Int,
        @get:JvmName("yProp") val y: Int
    ) {
        fun getSourceMap(): Short = sourceMap
        fun getSourceCell(): Int = sourceCell
        fun getDestinationMap(): Short = destinationMap
        fun getDestinationCell(): Int = destinationCell
        fun getX(): Int = x
        fun getY(): Int = y

        override fun toString(): String = "$sourceMap:$sourceCell -> $destinationMap:$destinationCell"
    }

    class EdgeExit constructor(@get:JvmName("directionProp") val direction: String, @get:JvmName("sourceCellProp") val sourceCell: Int) {
        fun getDirection(): String = direction
        fun getSourceCell(): Int = sourceCell
    }

    private enum class Direction(val clientName: String) {
        LEFT("gauche"),
        RIGHT("droite"),
        TOP("haut"),
        BOTTOM("bas");

        companion object {
            fun fromText(value: String): Direction? {
                val normalized = value.trim().lowercase(Locale.ROOT)
                if ("left" == normalized || "gauche" == normalized || "west" == normalized || "ouest" == normalized) {
                    return LEFT
                }
                if ("right" == normalized || "droite" == normalized || "east" == normalized || "est" == normalized) {
                    return RIGHT
                }
                if ("top" == normalized || "haut" == normalized || "north" == normalized || "nord" == normalized) {
                    return TOP
                }
                if ("bottom" == normalized || "bas" == normalized || "south" == normalized || "sud" == normalized) {
                    return BOTTOM
                }
                return null
            }
        }
    }

    private class EdgeBounds(val minHorizontal: Int, val maxHorizontal: Int, val minVertical: Int, val maxVertical: Int)

    private class RouteState(val mapId: Short, val cellId: Int, val cost: Int, val score: Int) {
        fun key(): String = "$mapId:$cellId"
    }

    private class RouteLink(val previousKey: String, val transition: Transition)

    private class ScoredTransition(val transition: Transition, val distance: Int)

    private const val DEFAULT_ROUTE_SEARCH_TIMEOUT_MS = 2500L
}
