package feature.navigation

import area.map.GameCase
import area.map.GameMap
import common.CryptManager
import common.PathFinding
import java.util.ArrayDeque
import java.util.Collections
import java.util.LinkedList
import java.util.PriorityQueue

/**
 * Upstream 1.14.8 (AutopilotPath.java:7): trayecto local fuera de combate del Autopilot, por
 * coste geométrico y luego por número de giros. Usa las direcciones nativas y ningún atajo de
 * transición. Una dirección par cruza dos ejes de la rejilla, así que sus dos lados deben estar
 * libres.
 */
object AutopilotPath {

    interface Grid {
        fun next(cell: Int, direction: Int): Int
        fun open(cell: Int): Boolean
    }

    private class Step(val cell: Int, val dir: Int, val cost: Int, val turns: Int, val parent: Step?)

    private const val MAX_VISITED = 18000

    private fun cornerBlocked(grid: Grid, cell: Int, d: Int): Boolean =
        (d and 1) == 0 && (!grid.open(grid.next(cell, (d + 7) % 8)) || !grid.open(grid.next(cell, (d + 1) % 8)))

    @JvmStatic
    fun find(grid: Grid, start: Int, destination: Int): List<Int> {
        if (start == destination || !grid.open(destination)) return Collections.emptyList()
        val order = compareBy<Step>({ it.cost }, { it.turns }, { it.cell }, { it.dir })
        val queue = PriorityQueue(order)
        val best = HashMap<Long, Step>()
        val initial = Step(start, 8, 0, 0, null)
        queue.add(initial)
        best[start.toLong() * 9 + 8] = initial
        var visited = 0
        while (queue.isNotEmpty() && visited++ < MAX_VISITED) {
            val step = queue.remove()
            if (best[step.cell.toLong() * 9 + step.dir] !== step) continue
            if (step.cell == destination) {
                val result = LinkedList<Int>()
                var p: Step? = step
                while (p?.parent != null) {
                    result.addFirst(p.cell)
                    p = p.parent
                }
                return result
            }
            for (d in 0 until 8) {
                val next = grid.next(step.cell, d)
                if (next < 0 || !grid.open(next) || cornerBlocked(grid, step.cell, d)) continue
                val cost = step.cost + if ((d and 1) == 0) 14 else 10
                val turns = step.turns + if (step.dir != 8 && step.dir != d) 1 else 0
                val key = next.toLong() * 9 + d
                val old = best[key]
                if (old == null || cost < old.cost || cost == old.cost && turns < old.turns) {
                    val candidate = Step(next, d, cost, turns, step)
                    best[key] = candidate
                    queue.add(candidate)
                }
            }
        }
        return Collections.emptyList()
    }

    @JvmStatic
    fun grid(map: GameMap): Grid = object : Grid {
        override fun open(cell: Int): Boolean {
            val c = map.getCase(cell)
            return c != null && c.isWalkable(true, true, -1) && c.getFirstFighter() == null
        }

        override fun next(cell: Int, direction: Int): Int {
            val n = PathFinding.GetCaseIDFromDirrection(cell, 'a' + direction, map, false)
            if (map.getCase(n) == null) return -1
            val dx = Math.abs(PathFinding.getCellXCoord(map, n) - PathFinding.getCellXCoord(map, cell))
            val dy = Math.abs(PathFinding.getCellYCoord(map, n) - PathFinding.getCellYCoord(map, cell))
            return if (dx <= 1 && dy <= 1) n else -1
        }
    }

    /** Inundación local de la consulta, con las mismas celdas y esquinas que el ejecutor. */
    @JvmStatic
    fun reachableCells(map: GameMap?, start: Int): Set<Int> {
        if (map == null || map.getCase(start) == null) return Collections.emptySet()
        return reachableCells(grid(map), start)
    }

    @JvmStatic
    fun reachableCells(grid: Grid, start: Int): Set<Int> {
        val visited = HashSet<Int>()
        val queue = ArrayDeque<Int>()
        visited.add(start)
        queue.add(start)
        while (queue.isNotEmpty()) {
            val cell = queue.removeFirst()
            for (d in 0 until 8) {
                val next = grid.next(cell, d)
                if (next < 0 || visited.contains(next) || !grid.open(next) || cornerBlocked(grid, cell, d)) continue
                visited.add(next)
                queue.addLast(next)
            }
        }
        return visited
    }

    @JvmStatic
    fun cells(map: GameMap, start: Int, destination: Int): List<GameCase> =
        find(grid(map), start, destination).mapNotNull { map.getCase(it) }

    @JvmStatic
    fun encode(map: GameMap, start: Int, cells: List<GameCase>): String? {
        if (cells.isEmpty()) return null
        val b = StringBuilder("a").append(CryptManager.cellID_To_Code2(start))
        var direction = 0.toChar()
        var current = start
        for (c in cells) {
            val d = ('a'..'h').firstOrNull { PathFinding.GetCaseIDFromDirrection(current, it, map, false) == c.id }
                ?: return null
            if (d != direction) {
                if (direction != 0.toChar()) b.append(CryptManager.cellID_To_Code2(current))
                b.append(d)
                direction = d
            }
            current = c.id
        }
        return b.append(CryptManager.cellID_To_Code2(current)).toString()
    }
}
