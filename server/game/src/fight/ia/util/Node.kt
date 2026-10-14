package fight.ia.util

class Node(cellId: Int, parent: Node?) {

    var countG = 0
    var countF = 0
    var heristic = 0
    var cellId: Int = 0
    var parent: Node? = null
    var child: Node? = null

    init {
        this.cellId = cellId
        this.parent = parent
    }
}
