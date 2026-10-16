package game.handler

import client.Player
import common.SocketManager
import entity.npc.NpcDialogueProtocol
import game.GameClient
import game.action.ExchangeAction
import game.world.World
import java.util.*
import java.util.concurrent.TimeUnit
import kernel.Constant
import org.slf4j.LoggerFactory
import other.Action
import other.Dopeul
import quest.Quest
import util.TimerWaiter
import client.isInAreaNotSubscribe
import client.teleport
import client.getItemTemplate
import client.hasItemTemplate
import client.getQuestPersoByQuest

private val log = LoggerFactory.getLogger("game.handler.DialogPackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class DialogPackets(private val client: GameClient) {
    private var action: Long get() = client.action; set(v) { client.action = v }
    private var currentDialogQuestionId: Int get() = client.currentDialogQuestionId; set(v) { client.currentDialogQuestionId = v }
    private val date: Any? get() = client.date
    private var heroQuestClient: Boolean get() = client.heroQuestClient; set(v) { client.heroQuestClient = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }

    /** Fin Gato Paquete **/
    /**
     * Dialog Paquete *
     */
    fun parseDialogPacket(packet: String) {
        //final Party party = this.player.getParty()
        val player = this.player ?: return
        val playerAccount = player.getSlaves()
        if (!heroQuestClient && playerAccount != null) {
            if (!playerAccount.isEmpty()) {
                for (slave in playerAccount) {
                            //Si el esclavo es null
                            if (slave == null) {
                                continue
                            }
                            //Si el esclavo no es sobria nuestro mapa
                            if (slave.getCurMap() != player.getCurMap()) {
                                continue
                            }
                            if (slave.getCurMap().hasEndFightAction(0)) {
                                continue
                            }
                            //Si el esclavo es en combate
                            if (slave.getFight() != null) {
                                continue
                            }

                            //Verification recursives
                            if (slave.getAccount() != null) {
                                if (slave.getGameClient() != null) {
                                    //Se duplique la game acción del maestro para los slaves
                                    TimerWaiter.addNext({ slave.getGameClient().dialogPackets.parseDialogPacket(packet) }, 20, TimeUnit.MILLISECONDS)
                                }
                            }
                }
            }
        }

        when (packet[1]) {
            'C' -> {
                feature.heroes.HeroQuestSync.perform(player,packet,{ create(packet) })
            }
            'R' -> {
                feature.heroes.HeroQuestSync.perform(player,packet,{ response(packet) })
            }
            'V' -> {
                client.leave()
            }
        }



        /*if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {

            TimerWaiter.addNext({ party.getPlayers().stream().filter }({ follower1 -> party.isWithTheMaster(follower1, false) })
                    .forEach { follower -> follower.getGameClient().dialogPackets.parseDialogPacket(packet) }, 20, TimeUnit.MILLISECONDS)
        }*/
    }

    fun create(packet: String) {
        try {
            val player = this.player!!
            if (player.isInAreaNotSubscribe() || player.getExchangeAction() != null) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                return
            }

            val id = java.util.regex.Pattern.compile((0x0A).toChar() + "").split(packet.substring(2))[0].toInt()
            val collector = World.world.getCollector(id)
            if (collector != null && collector.map == player.getCurMap().getId()) {
                SocketManager.GAME_SEND_DCK_PACKET(client, id)
                SocketManager.GAME_SEND_QUESTION_PACKET(client, World.world.getGuild(collector.guildId).parseQuestionTaxCollector())
                return
            }

            val npc = player.getCurMap().getNpc(id)
            if (npc == null) return
            SocketManager.GAME_SEND_DCK_PACKET(client, id)
            val questionId = npc.template.getInitQuestionId(player.getCurMap().getId().toInt())
            var question = World.world.getNPCQuestion(questionId)
            if (question == null) {
                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                return
            }

            if (npc.template.id == 870) {
                val quest = Quest.getQuestById(185)
                if (quest != null) {
                    val questPlayer = player.getQuestPersoByQuest(quest)
                    if (questPlayer != null) {
                        if (questPlayer.isFinish) {
                            SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                            return
                        }
                    }
                }
            } else if (npc.template.id == 891) {
                val quest = Quest.getQuestById(200)
                if (quest != null)
                    if (player.getQuestPersoByQuest(quest) == null)
                        quest.applyQuest(player)
            } else if (npc.template.id == 925 && player.getCurMap().getId() == (9402).toShort()) {
                val quest = Quest.getQuestById(231)
                if (quest != null) {
                    val questPlayer = player.getQuestPersoByQuest(quest)
                    if (questPlayer != null) {
                        if (questPlayer.isFinish) {
                            question = World.world.getNPCQuestion(4127)
                            if (question == null) {
                                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                                return
                            }
                        }
                    }
                }
            } else if (npc.template.id == 577 && player.getCurMap().getId() == (7596).toShort()) {
                if (player.hasItemTemplate(2106, 1))
                    question = World.world.getNPCQuestion(2407)
            } else if (npc.template.id == 1041 && player.getCurMap().getId() == (10255).toShort() && questionId == 5516) {
                if (player.get_align().toInt() == 1) {// bontarien
                    if (player.getSexe() == 0)
                        question = World.world.getNPCQuestion(5519)
                    else
                        question = World.world.getNPCQuestion(5520)
                } else if (player.get_align().toInt() == 2) {// brakmarien
                    if (player.getSexe() == 0)
                        question = World.world.getNPCQuestion(5517)
                    else
                        question = World.world.getNPCQuestion(5518)
                } else { // Neutro o mercenaire
                    question = World.world.getNPCQuestion(5516)
                }
            }

            val exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TALKING_WITH, id)
            player.setExchangeAction(exchangeAction)
            SocketManager.GAME_SEND_QUESTION_PACKET(client, question!!.parse(player))
            for (questPlayer in ArrayList(player.getQuestPerso().values)) {
                var loc1 = false
                for (questStep in questPlayer.quest!!.questSteps)
                    if (questStep.npc != null && questStep.npc.id == player.getCurMap().getNpc(exchangeAction.value).template.id)
                        loc1 = true
                val quest = questPlayer.quest
                if (quest == null || questPlayer.isFinish) continue
                val npcTemplate = quest.npcTemplate
                if (npcTemplate == null && !loc1) continue
                quest.updateQuestData(player, false, 0)
            }
        } catch (e: Exception) {
            log.error("Error en create", e)
            this.player!!.setExchangeAction(null)
            SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
        }
    }

    fun response(packet: String) {
        try {
            val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2),  -1)
            if (infos.size != 2)
                return

            val player = this.player!!
            val checkExchangeAction = player.getExchangeAction()
            if (checkExchangeAction == null || checkExchangeAction.type != ExchangeAction.TALKING_WITH) return
            val exchangeAction = (player.getExchangeAction() as ExchangeAction<Int>)
            if (player.getCurMap().getNpc((exchangeAction.value).toInt()) == null) {
                player.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                return
            }

            val questionId = (infos[0]).toInt()
            val answerId = (infos[1]).toInt()
            val question = World.world.getNPCQuestion(questionId)
            if (question == null || questionId != this.currentDialogQuestionId) {
                player.setIsOnDialogAction(-1)
                player.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                return
            }

            val renderedQuestion = question.parse(player)
            if (NpcDialogueProtocol.getQuestionId(renderedQuestion) != questionId || !NpcDialogueProtocol.hasResponse(renderedQuestion, answerId)) {
                player.setIsOnDialogAction(-1)
                player.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                return
            }

            // La respuesta corriente es consommée antes sus acciones a fin de neutralizar un doble clic.
            client.clearDialogQuestion()
            if(feature.gladiatrool.GladiaRuntime.response(this.player,questionId,answerId))return
            if(feature.frigost.quests.FrigostQuestRuntime.response(player,questionId,answerId))return
            val answer = World.world.getNpcAnswer(answerId)
            if (feature.gladiatrool.GladiaRuntime.legacyKarnageResponse(this.player, answer)) return
            if (answer == null) {
                player.setIsOnDialogAction(-1)
                player.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                return
            }

            try {
                if (!player.getQuestPerso().isEmpty()) {
                    for (QP in player.getQuestPerso().values) {
                        if (QP.isFinish || QP.quest == null || QP.quest.npcTemplate == null)
                            continue
                        val QEs = QP.quest.questSteps
                        for (qe in QEs) {
                            if (qe == null)
                                continue
                            if (QP.isQuestStepIsValidate(qe))
                                continue
                            val npc = qe.npc
                            val curNpc = player.getCurMap().getNpc((exchangeAction.value).toInt()).template
                            if (npc == null || curNpc == null)
                                continue
                            if (npc.id == curNpc.id)
                                QP.quest.updateQuestData(player, false, answerId)
                        }
                    }
                }
            } catch (e: Exception) {
                log.error("Error en response", e)
            }

            if (answerId == 6604 || answerId == 6605) {
                var stats = ""
                var statsReplace = ""
                if (player.hasItemTemplate(10207, 1))
                    stats = player.getItemTemplate(10207)!!.getTxtStat().get(Constant.STATS_NAME_DJ)!!
                try {
                    for (answer0 in java.util.regex.Pattern.compile(";").split(question.anwsers)) {
                        for (action in World.world.getNpcAnswer((answer0).toInt())!!.actions) {
                            if ((action.id == 15 || action.id == 16) && player.hasItemTemplate(10207, 1)) {
                                for (i in java.util.regex.Pattern.compile(",").split(stats)) {
                                    val map = player.getCurMap()
                                    if (map != null) {
                                        val npc = map.getNpc((exchangeAction.value).toInt())
                                        if (npc != null && npc.template != null && Dopeul.parseConditionTrousseau(i.replace(" ", ""), npc.template.id, (map.getId()).toInt())) {
                                            player.teleport(java.util.regex.Pattern.compile(",").split(action.args)[0].toShort(), java.util.regex.Pattern.compile(",").split(action.args)[1].toInt())
                                            statsReplace = i
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en response", e)
                }

                if (answerId == 6605 && !statsReplace.isEmpty()) {
                    var newStats = ""
                    for (i in java.util.regex.Pattern.compile(",").split(stats))
                        if (!i!!.equals(statsReplace))
                            newStats += if (newStats.isEmpty()) i else "," + i
                    player.getItemTemplate(10207)!!.getTxtStat().remove(Constant.STATS_NAME_DJ)
                    player.getItemTemplate(10207)!!.getTxtStat().put(Constant.STATS_NAME_DJ, newStats)
                }
                SocketManager.GAME_SEND_UPDATE_ITEM(player, (player.getItemTemplate(10207))!!)
            } else if (answerId == 4628) {
                if (player.hasItemTemplate(9487, 1)) {
                    val date = player.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date)!!.toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) {
                        Action(1, "5522", "", World.world.getMap((10255).toShort())).apply(player, null, -1, -1)
                        return
                    }
                }
                Action(1, "5521", "", World.world.getMap((10255).toShort())).apply(player, null, -1, -1)
                return
            }

            val leave = answer.apply(player)
            if (!answer.isAnotherDialog()) {
                if (player.getIsOnDialogAction() == 1) {
                    player.setIsOnDialogAction(-1)
                } else {
                    if (leave) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
                        if(player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.TALKING_WITH)
                            player.setExchangeAction(null)
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error en response", e)
            val player = this.player!!
            player.setIsOnDialogAction(-1)
            player.setExchangeAction(null)
            SocketManager.GAME_SEND_END_DIALOG_PACKET(client)
        }
    }
}
