package hdv

import game.world.World

import java.util.ArrayList
import java.util.HashMap

class HdvTemplate(var templateId: Int, toAdd: HdvEntry) {

    val lines: MutableMap<Int, HdvLine> = HashMap()

    init {
        addEntry(toAdd)
    }

    fun getLine(lineId: Int): HdvLine? {
        return lines[lineId]
    }

    fun addEntry(toAdd: HdvEntry) {
        for (line in this.lines.values)
            //Bucle en todas los líneas para intentar encontrar de objetos de mémes stats
            if (line.addEntry(toAdd))//Si una línea el acepta, arréte la método.
                return
        val lineId = World.world.getNextLineHdvId()
        this.lines[lineId] = HdvLine(lineId, toAdd)
    }

    fun delEntry(toDel: HdvEntry): Boolean {
        val toReturn = this.lines[toDel.lineId]!!.delEntry(toDel)
        if (this.lines[toDel.lineId]!!.isEmpty)//Si la línea es convertida vacío
            this.lines.remove(toDel.lineId)
        return toReturn
    }

    fun getAllEntry(): ArrayList<HdvEntry> {
        val toReturn = ArrayList<HdvEntry>()
        for (line in this.lines.values)
            toReturn.addAll(line.getAllEntry())
        return toReturn
    }

    fun isEmpty(): Boolean {
        return this.lines.size == 0
    }

    fun parseToEHl(): String {
        var toReturn = this.templateId.toString() + "|"
        var isFirst = true
        for (line in this.lines.values) {
            if (!isFirst)
                toReturn += "|"
            toReturn += line.parseToEHl()
            isFirst = false
        }
        return toReturn
    }

}
