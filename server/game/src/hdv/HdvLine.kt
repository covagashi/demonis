/*
Versión: 1.5.1
Author: Demonis contributor
Script/File: HdvLine.java
Descripción: Construye los líneas HDV y garantiza un identificador de template válido en el paquete EHl.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/
package hdv

import `object`.entity.SoulStone
import java.util.ArrayList
import java.util.Collections
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("hdv.HdvLine")

class HdvLine(val lineId: Int, toAdd: HdvEntry) {

    val templateId: Int = toAdd.gameObject!!.template.id
    val entries = ArrayList<ArrayList<HdvEntry>>(3)    //La premiére ArrayList es un tabla de 3 (0=1 1=10 2=100 de cantidad)
    val strStats: String = entryStats(toAdd)
    private val rarity: Int = toAdd.gameObject!!.rarity
    // Upstream 1.8.102 (HdvLine.java:21, 27).
    private val runeShieldState: String = toAdd.gameObject?.getRuneShieldState() ?: ""

    init {
        for (i in 0 until 3)
            //Bucle 3 vez para añadir 3 Lista vacío en la SuperList
            this.entries.add(ArrayList())
        addEntry(toAdd)
    }

    fun haveSameStats(toAdd: HdvEntry): Boolean {
        return runeShieldState == toAdd.gameObject?.getRuneShieldState() && this.strStats.equals(entryStats(toAdd), ignoreCase = true)
                && toAdd.gameObject!!.template.type != 85 && this.getRarity() == toAdd.gameObject.rarity //Récupére los stats de el objeto y compara con aquellos de la línea
    }

    fun sort(index: Byte) {
        Collections.sort(this.entries[index.toInt()])
    }

    fun addEntry(toAdd: HdvEntry): Boolean {
        if (!haveSameStats(toAdd) && !isEmpty)
            return false

        toAdd.lineId = this.lineId
        val index = (toAdd.getAmount(false) - 1).toByte()
        this.entries[index.toInt()].add(toAdd)
        this.sort(index)
        return true//Anonce que el objeto é sido aceptado
    }

    fun delEntry(toDel: HdvEntry): Boolean {
        val index = (toDel.getAmount(false) - 1).toByte()
        val toReturn = this.entries[index.toInt()].remove(toDel)
        this.sort(index)
        return toReturn
    }

    fun doYouHave(amount: Int, price: Int): HdvEntry? {
        val index = amount - 1
        for (i in 0 until this.entries[index].size)
            if (this.entries[index][i].price == price)
                return this.entries[index][i]
        return null
    }

    fun getFirsts(): IntArray {
        val toReturn = IntArray(3)
        for (i in 0 until this.entries.size) {
            try {
                toReturn[i] = this.entries[i][0].price//Récupére el primero objeto de cada lista
            } catch (e: IndexOutOfBoundsException) {
                // ok
                toReturn[i] = 0
            }
        }
        return toReturn
    }

    fun getAll(): ArrayList<HdvEntry> {
        val totalSize = this.entries[0].size + this.entries[1].size + this.entries[2].size//Additionne el número de objeto de cada cantidad
        val toReturn = ArrayList<HdvEntry>(totalSize)

        for (qte in 0 until this.entries.size)
            //Boucler en las cantidad
            toReturn.addAll(this.entries[qte])
        return toReturn
    }

    fun getAllEntry(): ArrayList<HdvEntry> {
        val toReturn = ArrayList<HdvEntry>()
        for (list in this.entries)
            toReturn.addAll(list)
        return toReturn
    }

    val isEmpty: Boolean
        get() {
            if (this.entries.isEmpty())
                return true
            for (i in 0 until this.entries.size) {
                try {
                    if (this.entries[i].isEmpty())
                        continue
                    if (this.entries[i][0] != null)//Verifica si existe un objeto en cada una de 3 cantidad
                        return false
                } catch (e: IndexOutOfBoundsException) {
                    log.error("Error en getAllEntry", e)
                }
            }
            return true
        }

    fun parseToEHl(): String {
        val toReturn = StringBuilder()
        val price = getFirsts()
        // El último campo EHl es el identificador del template usado por el cliente.
        // Una rareté 0/1 produirait un objeto fantasma con nivel/pods/recettes invalides.
        toReturn.append(this.lineId).append(";").append(this.wireStats()).append(";").append(if (price[0] == 0) "" else price[0]).append(";").append(if (price[1] == 0) "" else price[1]).append(";").append(if (price[2] == 0) "" else price[2]).append(";").append(this.templateId)

        return toReturn.toString()
    }

    private fun getRarity(): Int {
        return rarity
    }

    private fun wireStats(): String {
        val t = game.world.World.world.getObjTemplate(templateId)
        return if (t != null && !feature.runeshield.RuneShieldSystem.isRuneShield(t) && feature.rarity.ItemRarity.TYPES.contains(t.type))
            strStats + (if (strStats.isEmpty()) "" else ",") + "f186#" + Integer.toHexString(100 + feature.rarity.ItemRarity.tier(rarity)) + "#0#0#0d0+0"
        else
            strStats
    }


    fun parseToEHm(): String {
        val toReturn = StringBuilder()

        val prix = getFirsts()
        toReturn.append(this.lineId).append("|").append(this.templateId).append("|").append(this.wireStats()).append("|").append(if (prix[0] == 0) "" else prix[0]).append("|").append(if (prix[1] == 0) "" else prix[1]).append("|").append(if (prix[2] == 0) "" else prix[2]).append("|").append(this.templateId)

        return toReturn.toString()
    }

    companion object {
        /** Captures keep their ordered creatures/grados outside ordinary objeto stats. */
        private fun entryStats(entry: HdvEntry): String {
            val item = entry.gameObject
            return if (item is SoulStone)
                item.parseToSave() ?: ""
            else
                item!!.parseStatsStringSansUserObvi()
        }
    }
}
