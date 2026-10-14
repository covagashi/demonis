package area.map.entity

import area.map.GameMap
import common.Formulas
import entity.mount.Mount
import game.world.World
import guild.Guild

import java.util.ArrayList
import java.util.HashMap
import java.util.concurrent.CopyOnWriteArrayList

class MountPark(var map: GameMap, cellid: Int, var size: Int, val priceBase: Int, var placeOfSpawn: Int, var door: Int, cellOfObject: String, var maxObject: Int) {

    var owner: Int = 0
    var guild: Guild? = null
    var cell: Int = cellid
    var price: Int = 0
    var cellOfObject: ArrayList<Int> = ArrayList()
    var cellAndObject: MutableMap<Int, Int> = HashMap()
    var objDurab: MutableMap<Int, MutableMap<Int, Int>> = HashMap()
    @get:JvmName("getObject")
    val breedingObject: MutableMap<Int, MutableMap<Int, Int>> = HashMap()
    val raising = CopyOnWriteArrayList<Int>()
    val etable = ArrayList<Mount>()

    init {
        if (cellOfObject.isNotEmpty()) {
            for (cases in cellOfObject.javaSplit(";")) {
                val cellId = Integer.parseInt(cases)
                if (cellId > 0)
                    this.cellOfObject.add(cellId)
            }
        }
    }

    fun setData(owner: Int, guild: Int, price: Int, etable: String, objects: String, objDurab: String, raising: String) {
        this.owner = owner
        this.guild = World.world.getGuild(guild)
        this.price = price
        if (objects.isNotEmpty()) {
            for (`object` in objects.javaSplit("|")) {
                val infos = `object`.javaSplit(";")
                val cellId = Integer.parseInt(infos[0])
                val objectId = Integer.parseInt(infos[1])
                val proprietor = Integer.parseInt(infos[2])
                val other = HashMap<Int, Int>()
                other[objectId] = proprietor
                this.cellAndObject[cellId] = objectId
                this.breedingObject[cellId] = other
            }
        }
        //carga de la lista de dragopavo en el étable
        for (i in etable.javaSplit(";")) {
            try {
                val DD = World.world.getMountById(Integer.parseInt(i))
                if (!World.world.checkIfDDAlreadySomeWhereElse(Integer.parseInt(i))) {
                    if (DD != null)
                        this.etable.add(DD)
                }
            } catch (e: Exception) {
            }
        }
        if (objDurab.isNotEmpty()) {
            for (`object` in objDurab.javaSplit("|")) {
                val infos = `object`.javaSplit(";")
                val cellId = Integer.parseInt(infos[0])
                val durability = Integer.parseInt(infos[1])
                val durabilityMax = Integer.parseInt(infos[2])
                val inDurab = HashMap<Int, Int>()
                inDurab[durability] = durabilityMax
                this.objDurab[cellId] = inDurab
            }
        }
        if (raising.isNotEmpty())
            for (dd in raising.javaSplit(";")) {
                try {
                    if (!World.world.checkIfDDAlreadySomeWhereElse(Integer.parseInt(dd))) {
                        this.raising.add(Integer.parseInt(dd))
                        val mount = World.world.getMountById(Integer.parseInt(dd))
                        if (mount != null) {
                            mount.mapId = this.map.id
                            mount.cellId = mount.cellId
                        }
                    }
                } catch (ignored: Exception) {
                }
            }
        if (this.map != null)
            this.map.mountPark = this
    }

    fun setInfos(map: GameMap, cellid: Int, size: Int, placeOfSpawn: Int, door: Int, cellOfObject: String, maxObject: Int) {
        this.map = map
        this.cell = cellid
        this.size = size
        this.placeOfSpawn = placeOfSpawn
        this.door = door
        this.maxObject = maxObject

        if (cellOfObject.isNotEmpty()) {
            for (cases in cellOfObject.javaSplit(";")) {
                val cellId = Integer.parseInt(cases)
                if (cellId > 0)
                    this.cellOfObject.add(cellId)
            }
        }
    }

    val mountcell: Int
        get() = placeOfSpawn

    fun setMountCell(id: Int) {
        this.placeOfSpawn = id
    }

    fun setCellObject(array: ArrayList<Int>) {
        this.cellOfObject = array.clone() as ArrayList<Int>
    }

    fun hasEtableFull(id: Int): Boolean {
        if (this.owner == -1) {
            var i = 0
            for (mount in this.etable)
                if (mount.owner == id)
                    i++
            return i >= 100
        } else {
            return this.etable.size >= 100
        }
    }

    fun hasEnclosFull(id: Int): Boolean {
        if (this.owner == -1) {
            var i = 0
            for (mountId in this.raising)
                if (mountId == id)
                    i++
            return i >= this.size
        } else {
            return this.raising.size >= this.size
        }
    }

    fun addCellObject(cell: Int) {
        if (this.cellOfObject.contains(cell))
            return
        if (cell <= 0)
            return
        this.cellOfObject.add(cell)
    }

    fun parseStringCellObject(): String {
        var cell = ""
        var first = true
        for (i in this.cellOfObject) {
            if (first)
                cell += i
            else
                cell += ";$i"
            first = false
        }
        return cell
    }

    fun addObject(cell: Int, `object`: Int, owner: Int, durability: Int, durabilityMax: Int) {
        if (this.breedingObject.containsKey(cell)) {
            this.breedingObject.remove(cell)
            this.cellAndObject.remove(cell)
        }
        val other = HashMap<Int, Int>()
        other[`object`] = owner

        val inDurab = HashMap<Int, Int>()
        inDurab[durability] = durabilityMax

        this.cellAndObject[cell] = `object`
        this.breedingObject[cell] = other
        this.objDurab[cell] = inDurab
    }

    fun delObject(cell: Int): Boolean {
        if (!this.breedingObject.containsKey(cell) && !this.objDurab.containsKey(cell))
            return false
        this.objDurab.remove(cell)
        this.breedingObject.remove(cell)
        this.cellAndObject.remove(cell)
        return true
    }

    fun addRaising(id: Int) {
        this.raising.add(id)
    }

    fun delRaising(id: Int) {
        if (this.raising.contains(id))
            this.raising.removeAt(this.raising.indexOf(id))
    }

    fun getListOfRaising(): CopyOnWriteArrayList<Int> {
        return this.raising
    }

    @Synchronized
    fun startMoveMounts() {
        if (this.raising.size > 0) {
            val directions = charArrayOf('b', 'd', 'f', 'h')
            for (id in this.raising) {
                val mount = World.world.getMountById(id)
                mount?.moveMountsAuto(directions[Formulas.getRandomValue(0, 3)], 3, false)
            }
        }
    }

    val stringObject: String
        get() {
        var str = ""
        var first = false

        if (this.breedingObject.size == 0)
            return str

        for (entry in this.breedingObject.entries) {
            if (first) str += "|"
            str += entry.key

            for (entry2 in entry.value.entries)
                str += ";" + entry2.key + ";" + entry2.value
            first = true
        }
        return str
    }

    val stringObjDurab: String
        get() {
        var str = ""
        var first = false

        if (this.objDurab.size == 0)
            return str

        for (entry in this.objDurab.entries) {
            if (first)
                str += "|"
            str += entry.key
            for (entry2 in entry.value.entries) {
                str += ";" + entry2.key + ";" + entry2.value
            }
            first = true
        }
        return str
    }

    fun parseRaisingToString(): String {
        var str = ""
        var first = true

        if (this.raising.size == 0)
            return ""

        for (id in this.raising) {
            if (!first) str += ";"
            str += id
            first = false
        }
        return str
    }

    fun parseEtableToString(): String {
        var str = ""
        for (mount in this.etable) {
            if (!str.equals("", ignoreCase = true))
                str += ";"
            str += mount.id
        }
        return str
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

