package quest

import other.Action

import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("quest.QuestObjectif")

/**
 * Creado por Locos el 23/01/2017.
 */
class QuestObjectif(val id: Int, val xp: Int, val kamas: Int, objects: String, actions: String?) {

    private val objects = HashMap<Int, Int>()
    val actions = ArrayList<Action>()
    private val questSteps = ArrayList<QuestStep>()

    init {
        try {
            if (!objects.equals("", ignoreCase = true)) {
                val split = objects.javaSplit(";")
                if (split.isNotEmpty()) {
                    for (loc1 in split) {
                        if (!loc1.equals("", ignoreCase = true)) {
                            if (loc1.contains(",")) {
                                val loc2 = loc1.javaSplit(",")
                                this.objects[Integer.parseInt(loc2[0])] = Integer.parseInt(loc2[1])
                            } else {
                                this.objects[Integer.parseInt(loc1)] = 1
                            }
                        }
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }

        try {
            if (actions != null && !actions.equals("", ignoreCase = true)) {
                val split = actions.javaSplit(";")
                if (split.isNotEmpty()) {
                    for (loc1 in split) {
                        val loc2 = loc1.javaSplit("|")
                        this.actions.add(Action(Integer.parseInt(loc2[0]), loc2[1], "-1", null))
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }
    }

    fun getObjects(): Map<Int, Int> {
        return objects
    }

    fun getSizeUnique(): Int {
        var cpt = 0
        val id = ArrayList<Int>()
        for (step in this.questSteps) {
            if (!id.contains(step.id)) {
                id.add(step.id)
                cpt++
            }
        }
        return cpt
    }

    fun addQuestStep(step: QuestStep) {
        if (!this.questSteps.contains(step)) {
            this.questSteps.add(step)
        }
    }

    companion object {
        //region Static método
        private val questObjectifList = HashMap<Int, QuestObjectif>()

        @JvmStatic
        fun getQuestObjectifList(): MutableMap<Int, QuestObjectif> {
            return questObjectifList
        }

        @JvmStatic
        fun getQuestObjectifById(id: Int): QuestObjectif? {
            return questObjectifList[id]
        }

        @JvmStatic
        fun addQuestObjectif(questObjectif: QuestObjectif) {
            questObjectifList[questObjectif.id] = questObjectif
        }
        //endregion
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

