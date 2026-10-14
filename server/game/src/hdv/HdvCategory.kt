package hdv

import java.util.ArrayList
import java.util.HashMap

class HdvCategory(categoryId: Int) {

    var categoryId: Int = categoryId
    val templates: MutableMap<Int, HdvTemplate> = HashMap()    //En el formato <templateID,Template>

    fun getTemplate(templateId: Int): HdvTemplate? {
        return this.templates[templateId]
    }

    fun addTemplate(templateId: Int, toAdd: HdvEntry) {
        this.templates[templateId] = HdvTemplate(templateId, toAdd)
    }

    fun delTemplate(templateId: Int) {
        this.templates.remove(templateId)
    }

    fun addEntry(toAdd: HdvEntry) {
        val templateId = toAdd.gameObject!!.template.id
        if (this.templates[templateId] == null)
            addTemplate(templateId, toAdd)
        else
            this.templates[templateId]!!.addEntry(toAdd)
    }

    fun delEntry(toDel: HdvEntry): Boolean {
        var toReturn = false
        this.templates[toDel.gameObject!!.template.id]!!.delEntry(toDel)
        toReturn = this.templates[toDel.gameObject!!.template.id]!!.isEmpty()
        if (toReturn)
            delTemplate(toDel.gameObject!!.template.id)
        return toReturn
    }

    fun getAllEntry(): ArrayList<HdvEntry> {
        val toReturn = ArrayList<HdvEntry>()
        for (template in this.templates.values)
            toReturn.addAll(template.getAllEntry())
        return toReturn
    }

    fun parseTemplate(): String {
        val strTemplate = StringBuilder()
        for (templateId in this.templates.keys) {
            if (strTemplate.toString().isNotEmpty()) {
                strTemplate.append(";")
            }
            strTemplate.append(templateId)
        }
        return strTemplate.toString()
    }
}
