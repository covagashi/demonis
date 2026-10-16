package hdv

import client.Player
import database.Database
import game.world.World
import game.world.World.Couple

import java.text.DecimalFormat
import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("hdv.Hdv")

class Hdv(val hdvId: Int, val taxe: Float, sellTime: Short, val maxAccountItem: Short,
          val lvlMax: Short, private val strCategory: String) {

    private val sellTime: Short = sellTime

    val categorys: MutableMap<Int, HdvCategory> = HashMap()
    private val path = HashMap<Int, Couple<Int, Int>>() //<LigneID,<CategID,TemplateID>>

    private val pattern = DecimalFormat("0.0")

    init {
        var categId: Int
        for (strCategID in strCategory.javaSplit(",")) {
            categId = Integer.parseInt(strCategID)
            this.categorys[categId] = HdvCategory(categId)
        }
    }

    fun getSellTime(): Short {
        return sellTime
    }

    fun getStrCategory(): String {
        // Keep distinto tipo Ids, elimina only repeated Ids in legacy HDV configuración.
        val ids = java.util.LinkedHashSet<String>()
        for (id in strCategory.javaSplit(",")) ids.add(id.trim())
        return ids.joinToString(",")
    }

    fun haveCategory(categ: Int): Boolean {
        return categorys.containsKey(categ)
    }

    fun getLine(lineId: Int): HdvLine? {
        if (this.path[lineId] == null)
            return null

        val categoryId = this.path[lineId]!!.first
        val templateId = this.path[lineId]!!.second

        val category = this.categorys[categoryId] ?: return null

        val template = category.getTemplate(templateId) ?: return null

        return template.getLine(lineId)
    }

    @Synchronized
    fun addEntry(toAdd: HdvEntry, load: Boolean) {

        toAdd.hdvId = this.hdvId

        if (toAdd.gameObject == null) {
            log.info("Object null, ignore adding into HDV")
            return
        }

        val categoryId = toAdd.gameObject.template.type
        val templateId = toAdd.gameObject.template.id
        if (this.categorys[categoryId] == null)
            return
        this.categorys[categoryId]!!.addEntry(toAdd)
        this.path[toAdd.lineId] = Couple(categoryId, templateId)
        if (!load) {
            Database.getDynamics().hdvObjectData.add(toAdd)
        }
        World.world.addHdvItem(toAdd.owner, this.hdvId, toAdd)
    }

    @Synchronized
    fun delEntry(toDel: HdvEntry?): Boolean {
        if (toDel == null || toDel.gameObject == null || toDel.gameObject.template == null)
            return false

        val categoryId = toDel.gameObject.template.type
        val templateId = toDel.gameObject.template.id

        val category = this.categorys[categoryId] ?: return false

        val template = category.getTemplate(templateId) ?: return false

        val line = template.getLine(toDel.lineId) ?: return false

        val removed = line.delEntry(toDel)
        if (!removed)
            return false

        if (line.isEmpty) {
            template.lines.remove(line.lineId)
            this.path.remove(line.lineId)
        }

        if (template.isEmpty())
            category.delTemplate(templateId)

        try {
            World.world.removeHdvItem(toDel.owner, toDel.hdvId, toDel)
        } catch (ignored: RuntimeException) {
            // Una lista vendeur ausente nunca debe impedir el retirada real de el ofrece.
        }

        return true
    }

    fun getAllEntry(): ArrayList<HdvEntry> {
        val toReturn = ArrayList<HdvEntry>()
        for (curCat in this.categorys.values)
            toReturn.addAll(curCat.getAllEntry())
        return toReturn
    }

    @Synchronized
    fun buyItem(ligneID: Int, amount: Byte, price: Int, newOwner: Player?): Boolean {
        if (newOwner == null || amount < 1 || amount > 3 || price <= 0) return false
        val line = getLine(ligneID)
        val entry = line?.doYouHave(amount.toInt(), price)
        if (entry == null || entry.buy) return false
        return feature.hdv.HdvSaleRuntime.buy(this, entry, newOwner)
    }

    fun parseToEHl(templateID: Int): String {
        try {
            val OT = World.world.getObjTemplate(templateID)
            val Hdv = this.categorys[OT!!.type]
            val HdvT = Hdv!!.getTemplate(templateID)
            if (HdvT == null) // Él a podido ser comprado antes y eliminado de el HDV. getTemplate se convierte null.
                return ""
            return HdvT.parseToEHl()
        } catch (e: Exception) {
            log.error("Error en parseToEHl", e)
        }
        return ""
    }

    fun parseTemplate(categID: Int): String {
        if (feature.hdv.AutoHdvRules.fullSoul(categID)) {
            val monsters = java.util.TreeSet<Int>()
            val category = categorys[categID]
            if (category != null) for (entry in category.getAllEntry()) try {
                monsters.addAll(soulListingMonsters(categID, entry.gameObject!!.parseToSave() ?: ""))
            } catch (ignored: IllegalArgumentException) {
            }
            return monsters.joinToString(";")
        }
        var categ = ""
        try {
            categ = this.categorys[categID]!!.parseTemplate()
        } catch (ignored: Exception) {
            log.info("Error when check categorie $categID on HDV ${this.hdvId}")
            log.error("Error en parseTemplate", ignored)
        }
        return categ
    }

    fun parseSouls(categoryId: Int, monsterId: Int): String {
        val packet = StringBuilder("$monsterId|")
        val category = categorys[categoryId]
        if (category == null || !feature.hdv.AutoHdvRules.fullSoul(categoryId)) return packet.toString()
        var first = true
        for (template in category.templates.values) for (line in template.lines.values) try {
            if (soulListingMonsters(categoryId, line.strStats).contains(monsterId)) {
                if (!first) packet.append('|')
                packet.append(line.parseToEHl())
                first = false
            }
        } catch (ignored: IllegalArgumentException) {
        }
        return packet.toString()
    }

    fun parseTemplateByIdObject(categID: Int): String {
        var categ = ""
        val catego = World.world.getObjTemplate(categID)!!.type
        try {
            categ = this.categorys[catego]!!.parseTemplate()
        } catch (ignored: Exception) {
        }
        return categ
    }

    fun parseTaxe(): String {
        return pattern.format(this.taxe).replace(",", ".")
    }

    companion object {
        /** Native lleno-soul listas contain monstruo Ids, not objeto template Ids. */
        @JvmStatic
        fun soulListingMonsters(categoryId: Int, stats: String): MutableSet<Int> {
            val ids = feature.frigost.quests.QuestSouls.contents(stats).keys
            if (categoryId == 124) {
                // Keep capture order: one listing under the first guardian, all contents unchanged.
                for (id in ids) if (kernel.Constant.BOSS_ID.any { boss -> boss == id })
                    return java.util.Collections.singleton(id)
                return java.util.Collections.emptySet<Int>()
            }
            return java.util.TreeSet<Int>(ids)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

