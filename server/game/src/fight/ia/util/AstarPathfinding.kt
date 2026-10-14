package fight.ia.util

import area.map.GameCase
import area.map.GameMap
import common.PathFinding
import fight.Fight

import java.util.ArrayList
import java.util.HashMap
import java.util.LinkedHashMap

class AstarPathfinding(var map: GameMap?, var fight: Fight?, var cellStart: Int, var cellEnd: Int) {

    private val openList = HashMap<Int, Node>()
    private val closeList = LinkedHashMap<Int, Node>()

    fun getShortestPath(value: Int): ArrayList<GameCase>? {
        val map = map ?: return null
        val fight = fight ?: return null
        val nodeStart = Node(cellStart, null)
        openList[cellStart] = nodeStart
        while (openList.isNotEmpty() && !closeList.containsKey(cellEnd)) {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val nodeCurrent = bestNode() ?: break
            if (nodeCurrent.cellId == cellEnd
                    && !PathFinding.cellArroundCaseIDisOccuped(fight, nodeCurrent.cellId))
                return getPath()
            addListClose(nodeCurrent)
            for (loc0 in 0 until 4) {
                val cell = PathFinding.getCaseIDFromDirrection(nodeCurrent.cellId, dirs[loc0], map)
                val node = Node(cell, nodeCurrent)
                if (map.getCase(cell) == null)
                    continue
                if (!map.getCase(cell)!!.isWalkable(true, true, -1)
                        && cell != cellEnd)
                    continue
                if (PathFinding.haveFighterOnThisCell(cell, fight)
                        && cell != cellEnd)
                    continue
                if (closeList.containsKey(cell))
                    continue
                if (openList.containsKey(cell)) {
                    if (openList[cell]!!.countG > getCostG(node)) {
                        nodeCurrent.child = openList[cell]
                        openList[cell]!!.parent = nodeCurrent
                        openList[cell]!!.countG = getCostG(node)
                        openList[cell]!!.heristic = PathFinding.getDistanceBetween(map, cell, cellEnd) * 10
                        openList[cell]!!.countF = (openList[cell]!!.countG
                                + openList[cell]!!.heristic)
                    }
                } else {
                    if (value == 0)
                        if (PathFinding.casesAreInSameLine(map, cell, cellEnd, dirs[loc0], 70))
                            node.countF = (node.countG + node.heristic) - 10
                    openList[cell] = node
                    nodeCurrent.child = node
                    node.parent = nodeCurrent
                    node.countG = getCostG(node)
                    node.heristic = PathFinding.getDistanceBetween(map, cell, cellEnd) * 10
                    node.countF = node.countG + node.heristic
                }
            }
        }
        return getPath()
    }

    private fun getPath(): ArrayList<GameCase>? {
        val map = map ?: return null
        var current = getLastNode(closeList) ?: return null
        val path = ArrayList<GameCase>()
        val path0 = HashMap<Int, GameCase>()
        var index = closeList.size
        while (current.cellId != cellStart) {
            path0[index] = map.getCase(current.cellId)!!
            current = current.parent!!
            index--
        }
        index = -1
        while (path.size != path0.size) {
            index++
            val c = path0[index] ?: continue
            path.add(c)
        }
        return path
    }

    private fun getLastNode(list: MutableMap<Int, Node>): Node? {
        var node: Node? = null
        for (entry in list.entries) {
            node = entry.value
        }
        return node
    }

    private fun bestNode(): Node? {
        var bestCountF = 150000
        var bestNode: Node? = null
        for (node in openList.values) {
            if (node.countF < bestCountF) {
                bestCountF = node.countF
                bestNode = node
            }
        }
        return bestNode
    }

    private fun addListClose(node: Node) {
        if (openList.containsKey(node.cellId))
            openList.remove(node.cellId)
        if (!closeList.containsKey(node.cellId))
            closeList[node.cellId] = node
    }

    private fun getCostG(node0: Node): Int {
        var node: Node? = node0
        var costG = 0
        while (node!!.cellId == cellStart) {
            node = node!!.parent
            costG += 10
        }
        return costG
    }
}
