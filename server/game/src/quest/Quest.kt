package quest

import client.Player
import common.SocketManager
import database.Database
import entity.npc.NpcTemplate
import game.action.ExchangeAction
import game.world.World
import game.world.World.Couple
import kernel.Config
import kernel.Constant
import `object`.GameObject
import `object`.ObjectTemplate
import other.Action

import java.util.ArrayList
import java.util.HashMap
import org.slf4j.LoggerFactory
import client.addObjet
import client.getObjetByPos
import client.hasItemTemplate
import client.removeByTemplateID
import client.addXp
import client.setMascotte
import client.getQuestPersoByQuest

private val log = LoggerFactory.getLogger("quest.Quest")

class Quest(val id: Int, steps: String, objectifs: String, npc: Int, action: String, args: String, val isDelete: Boolean, condition: String) {

    val questSteps = ArrayList<QuestStep>()
    private val questObjectifList = ArrayList<QuestObjectif>()
    var npcTemplate: NpcTemplate? = null
    private val actions = ArrayList<Action>()
    private var condition: Couple<Int, Int>? = null

    init {
        try {
            if (!steps.equals("")) {
                val split = steps.javaSplit(";")

                if (split.isNotEmpty()) {
                    for (qEtape in split) {
                        val q_Etape = QuestStep.getQuestStepById(Integer.parseInt(qEtape))
                        q_Etape!!.setQuestData(this)
                        questSteps.add(q_Etape)
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }
        try {
            if (!objectifs.equals("")) {
                val split = objectifs.javaSplit(";")

                if (split.isNotEmpty()) {
                    for (qObjectif in split) {
                        questObjectifList.add(QuestObjectif.getQuestObjectifById(Integer.parseInt(qObjectif))!!)
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
        }
        if (!condition.equals("")) {
            try {
                val split = condition.javaSplit(":")
                if (split.isNotEmpty()) {
                    this.condition = Couple(Integer.parseInt(split[0]), Integer.parseInt(split[1]))
                }
            } catch (e: Exception) {
                log.error("Error", e)
            }
        }
        this.npcTemplate = World.world.getNPCTemplate(npc)
        try {
            if (!action.equals("") && !args.equals("")) {
                val arguments = args.javaSplit(";")
                var nbr = 0
                for (loc0 in action.javaSplit(",")) {
                    val actionId = Integer.parseInt(loc0)
                    val arg = arguments[nbr]
                    actions.add(Action(actionId, arg, (-1).toString() + "", null))
                    nbr++
                }
            }
        } catch (e: Exception) {
            log.error("Error", e)
            World.world.logger.error("Error con la acción y los args de la misión " + this.id + ".")
        }
    }

    private fun haveRespectCondition(questPlayer: QuestPlayer, questStep: QuestStep): Boolean {
        when (questStep.condition) {
            "1" -> {
                var loc2 = true
                for (step in this.questSteps) {
                    if (step != null && step.id != questStep.id && !questPlayer.isQuestStepIsValidate(step)) {
                        loc2 = false
                    }
                }
                return loc2
            }

            "0" -> return true
        }
        return false
    }

    fun getGmQuestDataPacket(player: Player): String {
        val questPlayer = player.getQuestPersoByQuest(this)!!
        var loc1 = (getObjectifCurrent(questPlayer))
        // Completed misiones still need a real catálogo paso for the native
        // diario. Un vacío campo becomes paso 0 and displays "undefined".
        if (loc1 <= 0 && !questObjectifList.isEmpty()) {
            loc1 = questObjectifList[questObjectifList.size - 1].id
        }
        val loc2 = (getObjectifPrevious(questPlayer))
        val loc3 = (getNextObjectif(QuestObjectif.getQuestObjectifById(getObjectifCurrent(questPlayer))))
        val str = StringBuilder()
        str.append(id).append("|")
        str.append(if (loc1 > 0) loc1 else "")
        str.append("|")

        val strPrev = StringBuilder()
        var loc4 = true
        // Hay una exeption en el código aquí para la segundo etapa de papotage
        for (qEtape in questSteps) {
            if (qEtape.objectif != loc1)
                continue
            if (!haveRespectCondition(questPlayer, qEtape))
                continue
            if (!loc4)
                strPrev.append(";")
            strPrev.append(qEtape.id)
            strPrev.append(",")
            strPrev.append(if (questPlayer.isQuestStepIsValidate(qEtape)) 1 else 0)
            loc4 = false
        }
        str.append(strPrev)
        str.append("|")
        str.append(if (loc2 > 0) loc2 else "").append("|")
        str.append(if (loc3 > 0) loc3 else "")
        // Native 1.43 expects dialogueId;parameters, including the empty case.
        str.append("|")
        if (npcTemplate != null) str.append(npcTemplate!!.getInitQuestionId(player.curMap!!.id.toInt()))
        str.append(";")
        return str.toString()
    }

    fun getCurrentQuestStep(questPlayer: QuestPlayer): QuestStep? {
        for (step in questSteps) {
            if (!questPlayer.isQuestStepIsValidate(step)) {
                return step
            }
        }
        return null
    }

    private fun getObjectifCurrent(questPlayer: QuestPlayer): Int {
        for (step in questSteps) {
            if (!questPlayer.isQuestStepIsValidate(step)) {
                return step.objectif
            }
        }
        return 0
    }

    private fun getObjectifPrevious(questPlayer: QuestPlayer): Int {
        if (questObjectifList.size == 1)
            return 0
        else {
            var previous = 0
            for (qObjectif in questObjectifList) {
                if (qObjectif.id == getObjectifCurrent(questPlayer)) return previous
                else previous = qObjectif.id
            }
        }
        return 0
    }

    private fun getNextObjectif(questObjectif: QuestObjectif?): Int {
        if (questObjectif == null)
            return 0
        for (objectif in questObjectifList) {
            if (objectif.id == questObjectif.id) {
                val index = questObjectifList.indexOf(objectif)
                if (questObjectifList.size <= index + 1)
                    return 0
                return questObjectifList[index + 1].id
            }
        }
        return 0
    }

    fun applyQuest(player: Player) {
        if (player.getQuestPersoByQuest(this) != null) return
        if (feature.frigost.quests.FrigostQuestRuntime.managed(this.id)) {
            player.sendMessage("Dirígete al PNJ de esta misión de Frigost.")
            return
        }

        if (this.condition != null) {
            val condition = this.condition!!
            when (condition.first) {
                1 -> if (player.level < condition.second) {
                    SocketManager.GAME_SEND_MESSAGE(player, "Tu nivel es insuficiente para aprender la misión.")
                    return
                }
            }
        }

        val questPlayer = QuestPlayer(Database.getStatics().questPlayerData.getNextId(), id, false, player.id, "")
        player.addQuestPerso(questPlayer)
        SocketManager.GAME_SEND_Im_PACKET(player, "054;" + this.id)
        Database.getStatics().questPlayerData.add(questPlayer)
        SocketManager.GAME_SEND_MAP_NPCS_GMS_PACKETS(player.gameClient, player.curMap!!)

        if (!this.actions.isEmpty()) {
            for (aAction in this.actions) {
                aAction.apply(player, player, -1, -1)
            }
        }

        Database.getStatics().playerData.update(player)
    }

    fun updateQuestData(player: Player, validation: Boolean, type: Int) {
        if (feature.frigost.quests.FrigostQuestRuntime.managed(this.id)) return

        val questPlayer = player.getQuestPersoByQuest(this)
        if (questPlayer == null || questPlayer.isFinish) return
        for (questStep in this.questSteps) {
            if (questStep.validationType != type || questPlayer.isQuestStepIsValidate(questStep)) //Se a déjé validado la questEtape se pasada
                continue
            if (questStep.objectif != getObjectifCurrent(questPlayer) || !haveRespectCondition(questPlayer, questStep))
                continue

            var refresh = false

            if (validation)
                refresh = true
            when (questStep.type.toInt()) {
                3 -> if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player
                        .exchangeAction!!.value) as Int).template.id == questStep.npc!!.id) {
                    // All prerequisites must hold before consuming any of the required stacks.
                    if (questStep.getItemNecessaryList().isEmpty() || questStep.getItemNecessaryList().entries
                            .any { e -> e.value <= 0 || !player.hasItemTemplate(e.key, e.value) }) break
                    for (entry in questStep.getItemNecessaryList().entries) {
                        if (player.hasItemTemplate(entry.key, entry.value)) { //Él a el objeto y la cantidad
                            player.removeByTemplateID(entry.key, entry.value) //Se elimina así que
                            refresh = true
                        }
                    }
                }

                0, 1, 9 -> if (questStep.condition.equals("1", ignoreCase = true)) { //Validar los questEtape antes
                    if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exchangeAction!!.value) as Int).template.id == questStep.npc!!.id) {
                        if (haveRespectCondition(questPlayer, questStep)) {
                            refresh = true
                        }
                    }
                } else {
                    if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exchangeAction!!.value) as Int).template.id == questStep.npc!!.id)
                        refresh = true
                }

                6 -> for (entry in questPlayer.monsterKill.entries)
                    if (entry.key == questStep.monsterId && entry.value >= questStep.qua)
                        refresh = true

                10 -> if (player.exchangeAction != null && player.exchangeAction!!.type == ExchangeAction.TALKING_WITH && player.curMap!!.getNpc((player.exchangeAction!!.value) as Int).template.id == questStep.npc!!.id) {
                    val follower = player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
                    if (follower != null) {
                        val itemNecessaryList = questStep.getItemNecessaryList()
                        for (entry2 in itemNecessaryList.entries) {
                            if (entry2.key == follower.template.id) {
                                refresh = true
                                player.setMascotte(0)
                            }
                        }
                    }
                }
            }

            if (refresh) {
                val ansObjectif = QuestObjectif.getQuestObjectifById(getObjectifCurrent(questPlayer))
                questPlayer.setQuestStepValidate(questStep)
                SocketManager.GAME_SEND_Im_PACKET(player, "055;$id")
                if (haveFinish(questPlayer, ansObjectif)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "056;$id")
                    applyButinOfQuest(player, ansObjectif!!)
                    questPlayer.isFinish = true
                } else {
                    if (getNextObjectif(ansObjectif) != 0) {
                        if (questPlayer.overQuestStep(ansObjectif!!))
                            applyButinOfQuest(player, ansObjectif)
                    }
                }
                Database.getStatics().playerData.update(player)
            }
        }
    }

    private fun haveFinish(questPlayer: QuestPlayer, questObjectif: QuestObjectif?): Boolean {
        return questPlayer.overQuestStep(questObjectif!!) && getNextObjectif(questObjectif) == 0
    }

    private fun applyButinOfQuest(player: Player, questObjectif: QuestObjectif) {
        var xp: Int
        var kamas: Int

        if ((questObjectif.xp.also { xp = it }) > 0) { //Xp a dar
            player.addXp((xp * Config.INSTANCE.RATE_XP.toInt()).toLong())
            SocketManager.GAME_SEND_Im_PACKET(player, "08;" + (xp * Config.INSTANCE.RATE_XP.toInt()))
            SocketManager.GAME_SEND_STATS_PACKET(player)
        }

        if (questObjectif.getObjects().isNotEmpty()) { //Objeto a dar
            for (entry in questObjectif.getObjects().entries) {
                val template = World.world.getObjTemplate(entry.key)
                val quantity = entry.value
                val `object` = template!!.createNewItem(quantity, false, 0)

                if (player.addObjet(`object`!!, true)) {
                    World.world.addGameObject(`object`, true)
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + quantity + "~" + template.id)
            }
        }

        if ((questObjectif.kamas.also { kamas = it }) > 0) { //Kams a dar
            player.kamas = player.kamas + kamas.toLong()
            SocketManager.GAME_SEND_Im_PACKET(player, "045;$kamas")
            SocketManager.GAME_SEND_STATS_PACKET(player)
        }

        if (getNextObjectif(questObjectif) != questObjectif.id) { //Se pasada al nuevo objetivo se aplica las acciones
            for (action in questObjectif.actions) {
                action.apply(player, null, 0, 0)
            }
        }
    }

    companion object {
        //region Static método
        private val questList = HashMap<Int, Quest>()

        @JvmStatic
        fun getQuestList(): MutableMap<Int, Quest> {
            return questList
        }

        @JvmStatic
        fun getQuestById(id: Int): Quest? {
            return questList[id]
        }

        @JvmStatic
        fun addQuest(quest: Quest) {
            questList[quest.id] = quest
        }
        //endregion
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

