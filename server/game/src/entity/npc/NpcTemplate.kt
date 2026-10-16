package entity.npc

import game.world.World
import game.world.World.Couple
import kernel.Constant
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import quest.Quest

import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("entity.npc.NpcTemplate")

class NpcTemplate {
    var id: Int = 0
    private var bonus: Int = 0
    var gfxId: Int = 0
    var scaleX: Int = 0
    var scaleY: Int = 0
    var sex: Int = 0
    var color1: Int = 0
    var color2: Int = 0
    var color3: Int = 0
    var accessories: String? = null
        private set
    var extraClip: Int = 0
    var customArtWork: Int = 0
    var path: String? = null
    var quest: Quest? = null
    var informations: Byte = 0

    private val initQuestions = HashMap<Int, Int>()
    private val sales = ArrayList<ObjectTemplate>()
    private var exchanges: MutableList<Couple<ArrayList<Couple<Long, Int>>, ArrayList<Couple<Long, Int>>>>? = null

    constructor(id: Int, bonus: Int, gfxId: Int, scaleX: Int, scaleY: Int, sex: Int, color1: Int, color2: Int, color3: Int, accessories: String, extraClip: Int, customArtWork: Int, questions: String,
                sales: String, quest: String, exchanges: String, path: String, informations: Byte) {
        this.id = id
        this.bonus = bonus
        this.gfxId = gfxId
        this.scaleX = scaleX
        this.scaleY = scaleY
        this.sex = sex
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
        this.accessories = accessories
        this.extraClip = extraClip
        this.customArtWork = customArtWork
        this.path = path
        this.informations = informations

        if (!quest.equals(""))
            this.quest = Quest.getQuestById(Integer.parseInt(quest))

        if (questions.javaSplit("|").size > 1) {
            for (question in questions.javaSplit("|")) {
                try {
                    initQuestions[Integer.parseInt(question.javaSplit(",")[0])] = Integer.parseInt(question.javaSplit(",")[1])
                } catch (e: Exception) {
                    log.error("Error", e)
                    World.world.logger.error("#1# Error en una question id del PNJ id : $id")
                }
            }
        } else {
            if (questions.equals("")) this.initQuestions[-1] = -1
            else this.initQuestions[-1] = Integer.parseInt(questions)
        }

        if (sales != "") {
            var money = -1
            var ObjetList = ""
            if (sales.contains(";")) {
                val temp = sales.javaSplit(";")
                ObjetList = temp[0]
                money = Integer.parseInt(temp[1])
            } else {
                ObjetList = sales
            }

            for (obj in ObjetList.javaSplit(",")) {
                try {
                    val template = World.world.getObjTemplate(Integer.parseInt(obj))
                    if (template != null) {
                        this.sales.add(template)
                        template.money = money
                    }
                } catch (e: NumberFormatException) {
                    log.error("Error", e)
                    World.world.logger.error("#2# Error en un item en venta del PNJ id : $id")
                }
            }
        }

        if (exchanges != "") {
            try {
                this.exchanges = ArrayList()
                for (data in exchanges.javaSplit("~")) {
                    val gives = ArrayList<Couple<Long, Int>>()
                    val gets = ArrayList<Couple<Long, Int>>()

                    var split = data.javaSplit("|")
                    val give = split[1]
                    val get = split[0]

                    for (obj in give.javaSplit(",")) {
                        split = obj.javaSplit(":")
                        gives.add(Couple(java.lang.Long.parseLong(split[0]), Integer.parseInt(split[1])))
                    }

                    for (obj in get.javaSplit(",")) {
                        split = obj.javaSplit(":")
                        gets.add(Couple(java.lang.Long.parseLong(split[0]), Integer.parseInt(split[1])))
                    }
                    this.exchanges!!.add(Couple(gets, gives))
                }
            } catch (e: Exception) {
                log.error("Error", e)
                World.world.logger.error("#3# Error en los exchanges del PNJ id : $id")
            }
        }
    }

    fun setInfos(id: Int, bonusValue: Int, gfxID: Int, scaleX: Int, scaleY: Int, sex: Int, color1: Int, color2: Int, color3: Int, access: String, extraClip: Int, customArtWork: Int, questions: String, ventes: String, quests: String, exchanges: String, path: String, informations: Byte) {
        this.id = id
        this.bonus = bonusValue
        this.gfxId = gfxID
        this.scaleX = scaleX
        this.scaleY = scaleY
        this.sex = sex
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
        this.accessories = access
        this.extraClip = extraClip
        this.customArtWork = customArtWork
        this.path = path
        this.sales.clear()
        this.informations = informations
        this.initQuestions.clear()

        if (quests.equals("")) this.quest = null
        else this.quest = Quest.getQuestById(Integer.parseInt(quests))

        if (questions.javaSplit("|").size > 1) {
            for (question in questions.javaSplit("|")) {
                try {
                    this.initQuestions[Integer.parseInt(question.javaSplit(",")[0])] = Integer.parseInt(question.javaSplit(",")[1])
                } catch (e: Exception) {
                    log.error("Error en setInfos", e)
                    World.world.logger.error("#2# Error en una question id del PNJ id : " + this.id)
                }
            }
        } else {
            if (questions.equals("")) this.initQuestions[-1] = -1
            else this.initQuestions[-1] = Integer.parseInt(questions)
        }

        if (ventes != "") {
            for (obj in ventes.javaSplit(",")) {
                try {
                    val template = World.world.getObjTemplate(Integer.parseInt(obj))
                    if (template != null)
                        this.sales.add(template)
                } catch (e: NumberFormatException) {
                    log.error("Error en setInfos", e)
                    World.world.logger.error("#2# Error en un item en venta del PNJ id : $id")
                }
            }
        }

        if (exchanges != "") {
            try {
                this.exchanges = ArrayList()
                for (data in exchanges.javaSplit("~")) {
                    var split = data.javaSplit("|")
                    val give = split[1]
                    val get = split[0]
                    val gives = ArrayList<Couple<Long, Int>>()
                    val gets = ArrayList<Couple<Long, Int>>()

                    for (obj in give.javaSplit(",")) {
                        split = obj.javaSplit(":")
                        gives.add(Couple(java.lang.Long.parseLong(split[0]), Integer.parseInt(split[1])))
                    }

                    for (obj in get.javaSplit(",")) {
                        split = obj.javaSplit(":")
                        gets.add(Couple(java.lang.Long.parseLong(split[0]), Integer.parseInt(split[1])))
                    }
                    this.exchanges!!.add(Couple(gets, gives))
                }
            } catch (e: Exception) {
                log.error("Error en setInfos", e)
                World.world.logger.error("#3# Error en los exchanges del PNJ id : $id")
            }
        }
    }

    fun getInitQuestionId(id: Int): Int {
        val question = this.initQuestions[id]
        if (question != null)
            return question

        val defaultQuestion = this.initQuestions[-1]
        return defaultQuestion ?: -1
    }

    fun UsespecificMoney(): Int {

        val test = false
        val MoneyItem = -1

        if (this.sales.isEmpty()) return MoneyItem
        for (obj in this.sales) {
            if (obj.money != MoneyItem) {
                return obj.money
            }
        }
        return MoneyItem
    }

    fun getItemVendorList(): String {
        val items = StringBuilder()
        if (this.sales.isEmpty()) return ""
        for (obj in this.sales)
            items.append(obj.parseItemTemplateStats()).append("|")
        return items.toString()
    }

    fun getAllItem(): ArrayList<ObjectTemplate> {
        return sales
    }

    fun addItemVendor(template: ObjectTemplate): Boolean {
        if (this.sales.contains(template))
            return false
        this.sales.add(template)
        return true
    }

    fun removeItemVendor(id: Int): Boolean {
        this.sales.removeIf { template -> template.id == id }
        return true
    }

    fun haveItem(id: Int): Boolean {
        for (template in sales)
            if (template.id == id)
                return true
        return false
    }

    fun checkGetTypeObjects(objects: ArrayList<Couple<Long, Int>>): Couple<Long, Int>? {
        val fragment = Couple<Long, Int>(8378L, 1)
        for (entry2 in objects) {
            val type = World.world.getGameObject(entry2.first)!!.template.type
            if (!(ArrayUtils.contains(Constant.FILTER_EQUIPEMENT, type))) {
            } else {
                return fragment
            }
        }
        return null
    }

    fun checkGetObjects(objects: ArrayList<Couple<Long, Int>>): ArrayList<Couple<Long, Int>>? {
        if (this.exchanges == null) return null
        var ok: Boolean
        var multiple = 0
        var newMultiple = 0

        for (entry0 in this.exchanges!!) {
            ok = true
            for (entry1 in entry0.first) {
                var ok1 = false

                for (entry2 in objects) {
                    if (entry1.first == World.world.getGameObject(entry2.first)!!.template.id.toLong() && entry2.second % entry1.second == 0) {
                        ok1 = true
                        newMultiple = entry2.second / entry1.second


                        if (multiple == 0 || newMultiple == multiple) {
                            multiple = newMultiple
                        } else {
                            ok1 = false
                        }
                    }
                }

                if (!ok1) {
                    ok = false
                    break
                }
            }

            val fMultiple = multiple

            if (ok && objects.size == entry0.first.size) {
                if (fMultiple != 1) {
                    return entry0.second.mapTo(ArrayList()) { give -> Couple(give.first, give.second * fMultiple) }
                } else {
                    return entry0.second
                }
            }
        }
        return null
    }

    fun ModifyNPC(sex: Byte, sizeX: Short, sizeY: Short, gfxId: Int, color1: Int, color2: Int, color3: Int) {
        this.sex = sex.toInt()
        this.scaleX = sizeX.toInt()
        this.scaleY = sizeY.toInt()
        this.gfxId = gfxId
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
    }

    fun setAccesories(weapon: Int, coiffe: Int, cape: Int, pet: Int, bouclier: Int) {
        accessories = (Integer.toHexString(weapon) + "," + Integer.toHexString(coiffe) + "," + Integer.toHexString(cape)
                + "," + Integer.toHexString(pet) + "," + Integer.toHexString(bouclier))
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

