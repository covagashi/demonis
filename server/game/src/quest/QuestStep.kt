package quest

import entity.npc.NpcTemplate
import game.world.World

import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("quest.QuestStep")

class QuestStep(val id: Int, type: Int, val objectif: Int, items: String, npc: Int, monsters: String,
                val condition: String?, val validationType: Int) {

    val type: Short = type.toShort()
    private var quest: Quest? = null
    private val itemNecessary = HashMap<Int, Int>()//ItemId,Qua
    val npc: NpcTemplate? = World.world.getNPCTemplate(npc)
    var monsterId: Int = 0
        private set
    var qua: Short = 0

    init {
        try {
            if (!items.equals("", ignoreCase = true)) {
                val split = items.javaSplit(";")

                if (split.isNotEmpty()) {
                    for (data in split) {
                        val loc1 = data.javaSplit(",")
                        this.itemNecessary[Integer.parseInt(loc1[0])] = Integer.parseInt(loc1[1])
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }

        try {
            if (monsters.contains(",") && monsters != "0") {
                val loc0 = monsters.javaSplit(",")
                this.monsterId = Integer.parseInt(loc0[0])
                this.qua = java.lang.Short.parseShort(loc0[1]) // De quétes con el truc vacío ! ><
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }

        val questObjectif = QuestObjectif.getQuestObjectifById(this.objectif)
        if (questObjectif != null) {
            questObjectif.addQuestStep(this)
        }
    }

    fun getQuestData(): Quest? {
        return quest
    }

    fun setQuestData(aQuest: Quest) {
        quest = aQuest
    }

    fun getItemNecessaryList(): Map<Int, Int> {
        return itemNecessary
    }

    companion object {
        //region Static función
        private val questStepList = HashMap<Int, QuestStep>()

        @JvmStatic
        fun getQuestStepList(): MutableMap<Int, QuestStep> {
            return questStepList
        }

        @JvmStatic
        fun getQuestStepById(id: Int): QuestStep? {
            return questStepList[id]
        }

        @JvmStatic
        fun addQuestStep(step: QuestStep) {
            questStepList[step.id] = step
        }
        //endregion
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

