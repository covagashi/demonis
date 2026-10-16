package quest

import client.Player
import database.Database
import game.world.World

import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("quest.QuestPlayer")

/**
 * Creado por Locos el 23/01/2017.
 */
class QuestPlayer(val id: Int, quest: Int, finish: Boolean, player: Int, steps: String) {

    val quest: Quest? = Quest.getQuestById(quest)
    var isFinish: Boolean = finish
        set(finish) {
            field = finish
            if (this.quest != null && this.quest.isDelete) {
                if (this.player != null && this.player.questPerso != null && this.player.questPerso.containsKey(this.id)) {
                    this.player.delQuestPerso(this.id)
                    this.removeQuestPlayer()
                }
            } else if (this.quest == null) {
                if (this.player!!.questPerso.containsKey(this.id)) {
                    this.player.delQuestPerso(this.id)
                    this.removeQuestPlayer()
                }
            }
            if (finish)
                feature.achievements.AchievementRuntime.quest(this)
        }
    val player: Player? = World.world.getPlayer(player)
    private val stepsValidate = HashMap<Int, QuestStep>()
    val monsterKill = HashMap<Int, Short>()

    init {
        try {
            val split = steps.javaSplit(";")
            if (split.isNotEmpty()) {
                for (data in split) {
                    if (!data.equals("", ignoreCase = true)) {
                        val step = QuestStep.getQuestStepById(Integer.parseInt(data))
                        this.stepsValidate[step!!.id] = step
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }
    }

    fun isQuestStepIsValidate(step: QuestStep): Boolean {
        return stepsValidate.containsKey(step.id)
    }

    fun setQuestStepValidate(step: QuestStep) {
        if (!stepsValidate.containsKey(step.id))
            stepsValidate[step.id] = step
    }

    fun getQuestStepString(): String {
        val str = StringBuilder()
        var nb = 0
        for (step in this.stepsValidate.values) {
            nb++
            str.append(step.id)
            if (nb < this.stepsValidate.size)
                str.append(";")
        }
        return str.toString()
    }

    fun overQuestStep(qObjectif: QuestObjectif): Boolean {
        var nbrQuest = 0
        for (step in this.stepsValidate.values) {
            if (step.objectif == qObjectif.id)
                nbrQuest++
        }
        return qObjectif.getSizeUnique() == nbrQuest
    }

    fun removeQuestPlayer(): Boolean {
        return Database.getStatics().questPlayerData.delete(this.id)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

