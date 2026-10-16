/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: Action.kt
Descripción: Ejecuta las acciones de gameplay y manipule los puntos tienda vía el abstracción de cuenta activa.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package other

import area.map.GameCase
import area.map.GameMap
import area.map.entity.Animation
import area.map.entity.House
import area.map.entity.Tutorial
import area.map.labyrinth.PigDragon
import client.Player
import client.other.Stalk
import common.ConditionParser
import common.Formulas
import common.SocketManager
import database.Database
import entity.monster.Monster
import entity.monster.Monster.MobGroup
import entity.npc.Npc
import entity.npc.NpcQuestion
import entity.pet.PetEntry
import fight.spells.EffectConstant
import feature.modernclass.ModernClassRegistry
import game.GameClient
import game.GameServer
import game.action.ExchangeAction
import game.world.World
import game.world.World.Couple
import job.Job
import job.JobStat
import kernel.Constant
import `object`.GameObject
import `object`.ObjectTemplate
import `object`.entity.SoulStone
import quest.Quest
import quest.QuestPlayer
import util.TimerWaiter
import util.lang.Lang
import java.util.ArrayList
import java.util.HashMap
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import client.openBank
import client.getMetierByID
import client.learnJob
import client.leaveEnnemyFaction
import client.leaveEnnemyFactionAndPay
import client.modifAlignement
import client.isInPrison
import client.teleport
import client.teleportLaby
import client.verifAndAddZaap
import client.warpToSavePos
import client.addSpellPoint
import client.getSortStatBySortIfHas
import client.learnSpell
import client.removeSpellEffectofObject
import client.unlearnSpell
import client.generateStatsTonique
import client.setFullMorph
import client.setToniqueEquilibrage
import client.unsetFullMorph
import client.addObjet
import client.addObjetSimiler
import client.deleteItem
import client.getItemTemplate
import client.getNbItemTemplate
import client.getObjetByPos
import client.getSimilarItem
import client.hasItemTemplate
import client.hasItemType
import client.removeByTemplateID
import client.removeItem
import client.addXp
import client.setBenediction
import client.setMalediction
import client.setMascotte
import client.setFuneral
import client.addStaticEmote
import client.Divorce
import client.getQuestPersoByQuest
import client.getQuestPersoByQuestId
import client.setAllTitle

private val log = LoggerFactory.getLogger("other.Action")

class Action {

    var id: Int = 0
    var args: String? = null
    var cond: String? = null
    var map: GameMap? = null

    constructor(id: Int, args: String, cond: String, map: GameMap?) {
        this.id = id
        this.args = args
        this.cond = cond
        this.map = map
    }

    companion object {
        @JvmStatic
        fun getDopeul(): Map<Int, Couple<Int, Int>> {
            val changeDopeul = HashMap<Int, Couple<Int, Int>>()
            changeDopeul.put(1549, Couple(167, 460)) // Dopeul iop
            changeDopeul.put(1466, Couple(169, 465)) // Dopeul sadida
            changeDopeul.put(1558, Couple(168, 458)) // Dopeul cra
            changeDopeul.put(1470, Couple(162, 464)) // Dopeul enu
            changeDopeul.put(1469, Couple(164, 468)) // Dopeul xelor
            changeDopeul.put(1546, Couple(161, 461)) // Dopeul osa
            changeDopeul.put(1554, Couple(160, 469)) // Dopeul feca
            changeDopeul.put(6928, Couple(166, 462)) // Dopeul eni
            changeDopeul.put(8490, Couple(2691, 466)) // Dopeul panda
            changeDopeul.put(6926, Couple(163, 467)) // Dopeul sram
            changeDopeul.put(1544, Couple(165, 459)) // Dopeul eca
            changeDopeul.put(6949, Couple(455, 463)) // Dopeul sacri
            return changeDopeul
        }
    }

    fun apply(player: Player?, target: Player?, itemID: Long,
              cellid: Int): Boolean {
        var target = target
        var cellid = cellid
        val args = this.args!!
        val cond = this.cond!!

        if (player == null)
            return true;
        if (player.getFight() != null) {
            SocketManager.GAME_SEND_MESSAGE(player, "<b>Acción imposible,</b> ¡estás en combate!", "000000");
            return true;
        }
        if (!cond.equals("", ignoreCase = true) && !cond.equals("-1", ignoreCase = true) && !ConditionParser.validConditions(player, cond)) {
            if(cond.contains(";")){
                val test = cond.javaSplit(";")
                for (i in 0 until test.size){
                    if(!ConditionParser.validConditions(player, test[i])){
                        SocketManager.GAME_SEND_Im_PACKET(player, "119");
                        return true;
                    }
                }
            }
            else {
                if(!ConditionParser.validConditions(player, cond)){
                    SocketManager.GAME_SEND_Im_PACKET(player, "119");
                    return true;
                }
            }
        }

        val client = player.getGameClient()
        when (id) {
            -22 -> {
                //Remettre prisonnier
                if (player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null) {
                    val skinFollower = player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getTemplate().id
                    val questId = Constant.getQuestByMobSkin(skinFollower)
                    if (questId != -1) {
                        //perso.upgradeQuest(questId);
                        player.setMascotte(1);
                        val itemFollow = Constant.getItemByMobSkin(skinFollower)
                        player.removeByTemplateID(itemFollow, 1);
                    }
                }
            }
            -11 -> {
                //Téléportation mapa salida é la Creación de un personaje (?)
                player.teleport(Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(player.getClasse())), Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(player.getClasse())));
                SocketManager.GAME_SEND_WELCOME(player);
            }
            -10 -> {
                //Alineación ángel si más de demon y vice-versa si no aleatorio
                if (player.get_align().toInt() == 1 || player.get_align().toInt() == 2
                        || player.get_align().toInt() == 3)
                    return true;
                var ange = 0
                var demon = 0
                var total = 0
                for (i in World.world.getPlayers()) {
                    if (i == null)
                        continue;
                    if (i.get_align().toInt() == 1)
                        ange++;
                    if (i.get_align().toInt() == 2)
                        demon++;
                    total++;
                }
                ange = ange / total;
                demon = demon / total;
                if (ange > demon)
                    player.modifAlignement(2);
                else if (demon > ange)
                    player.modifAlignement(1);
                else if (demon == ange)
                    player.modifAlignement(Formulas.getRandomValue(1, 2));
            }
            -9 -> {
                //Poner un título
                player.setAllTitle(args);

            }
            -8 -> {
                //Añadir un zaap
                player.verifAndAddZaap((args).toShort());

            }
            -7 -> {
                //Echange doplon
                Dopeul.getReward(player, (args).toInt());

            }
            -6 -> {
                //Dopeuls
                val mapActuel = player.getCurMap()
                val dopeuls = Action.getDopeul()
                var IDmob: Int? = null
                if (dopeuls.containsKey(mapActuel.getId().toInt())) {
                    IDmob = dopeuls.get(mapActuel.getId().toInt())!!.first
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Error de dople, por favor avísanos en el foro.");
                    return true;
                }

                val LVLmob = Formulas.getLvlDopeuls(player.getLevel())
                if (player.getLevel() < 11) {
                    SocketManager.GAME_SEND_MESSAGE(player, "Hay que ser nivel 11 mínimo para combatir los doples de los templos.");
                    return true;
                }
                val certificat = Constant.getCertificatByDopeuls(IDmob)
                if (certificat == -1)
                    return true;
                if (player.hasItemTemplate(certificat, 1)) {
                    val date = player.getItemTemplate(certificat, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date!!.javaSplit("#")[3]).toLong()
                    if (System.currentTimeMillis() - timeStamp <= 86400000) {
                        SocketManager.GAME_SEND_MESSAGE(player, "Tienes que esperar 24 horas antes de poder combatir este dople.");
                        return true;
                    } else
                        player.removeByTemplateID(certificat, 1);
                }
                var b = true
                if (player.getQuestPerso() != null
                        && !player.getQuestPerso().isEmpty()) {
                    for (entry in player.getQuestPerso().entries) {
                        val qa = entry.value
                        if (qa.quest!!.id == dopeuls.get(mapActuel.getId().toInt())!!.second) {
                            b = false;
                            if (qa.isFinish) {
                                player.delQuestPerso(entry.key);
                                if (qa.removeQuestPlayer()) {
                                    val q = Quest.getQuestById(dopeuls.get(mapActuel.getId().toInt())!!.second)
                                    q!!.applyQuest(player);
                                }
                            }
                        }
                    }
                }
                if (b) {
                    val q = Quest.getQuestById(dopeuls.get(mapActuel.getId().toInt())!!.second)
                    q!!.applyQuest(player);
                }
                val grp = "" + IDmob + "," + LVLmob + "," + LVLmob + ";"
                val MG = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, grp)
                player.getCurMap().startFigthVersusDopeuls(player, MG);
            }
            -5 -> {
                //Aprender un hechizo
                try {
                    val sID = (args).toInt()
                    if (World.world.getSort(sID) == null)
                        return true;
                    player.learnSpell(sID, 1, true, true, true);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }
            }
            -4 -> {
                //Prisión
                when ((args).toShort().toInt()) {
                    1 -> {
                        //Pagar
                        player.leaveEnnemyFactionAndPay(player);
                    }
                    2 -> {
                        //Esperar 10minutes
                        player.leaveEnnemyFaction();
                    }
                }
            }
            -3 -> {
                //Mascotte
                val idMascotte = (args).toInt()
                val Templateid = itemID.toInt()
                if (player.hasItemTemplate(Templateid, 1)) {
                    player.removeByTemplateID(Templateid, 1);
                    player.setMascotte(idMascotte);
                    Database.getStatics().playerData.update(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + itemID);
                    SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player);
                }
            }
            -2 -> {
                //crear gremio
                if (player.isAway())
                    return true;
                if (player.getGuild() != null || player.getGuildMember() != null) {
                    SocketManager.GAME_SEND_gC_PACKET(player, "Ea");
                    return true;
                }
                if (player.hasItemTemplate(1575, 1)) {
                    SocketManager.GAME_SEND_gn_PACKET(player);
                    player.removeByTemplateID(1575, -1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + -1 + "~"
                            + 1575);
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Para poder crear un gremio, hay que poseer una Guildalogema.");
                }

            }
            -1 -> {
                //Abrir banco
                val dialogue = player.getExchangeAction()
                if (dialogue != null && dialogue.type == ExchangeAction.TALKING_WITH
                        && dialogue.value is Int && player.getCurMap() != null) {
                    val banker = player.getCurMap().getNpc(dialogue.value as Int)
                    if (banker != null && banker.template.gfxId == 9048) {
                        // The offered respuesta was validated and consumed by GameClient.
                        // Cierre only this diálogo before entering the native bank flow.
                        player.setExchangeAction(null);
                        if (client != null) {
                            client.clearDialogQuestion();
                            SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        }
                        player.openBank();
                        return false; // Do not envía a late diálogo-cierre after ECK/EL.
                    }
                }

            }
            0 -> {
                //Téléportation
                try {
                    val newMapID = (args.split(",".toRegex(), 2)[0]).toShort()
                    val newCellID = (args.split(",".toRegex(), 2)[1]).toInt()
                    if (!player.isInPrison()) {
                        if (player.getSlaves() != null) {
                            if (player.getSlaves().size > 0) {
                                if ( !GameMap.IsInDj(player.getCurMap()) ){ // Gestionado la doble téléportation en DJ
                                    var test: Boolean = false
                                    test = true;
                                    if (test) {
                                        for (slave in player.PlayerList1) {
                                            // Managed Héroes báculos through its own native acción.
                                            if(slave != null && slave.usesHeroWorldFollowing())continue;
                                            //Si el esclavo es null
                                            if (slave == null) {
                                                continue;
                                            }
                                            //Si el esclavo no es sobria nuestro mapa
                                            if (slave.getCurMap() != player.getCurMap()) {
                                                continue;
                                            }
                                            if (slave.getCurMap().hasEndFightAction(0)) {
                                                continue;
                                            }
                                            //Si el esclavo es en combate
                                            if (slave.getFight() != null) {
                                                continue;
                                            }

                                            //Verification recursives
                                            if (slave.getAccount() != null) {
                                                if (slave.getAccount().gameClient != null) {
                                                    //Se duplique la game acción del maestro para los slaves
                                                    if (!cond.equals("", ignoreCase = true) && !cond.equals("-1", ignoreCase = true) && !ConditionParser.validConditions(slave, cond)) {
                                                        SocketManager.GAME_SEND_Im_PACKET(slave, "119");
                                                    }
                                                    else{
                                                        slave.teleport(newMapID, newCellID);
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        player.teleport(newMapID.toShort(), newCellID);
                    } else {
                        if (player.getCurCell()!!.id == 268) {
                            //player.teleport(newMapID.toShort(), newCellID);
                        }
                    }
                } catch (e: Exception) {
                    // No ok, pero hay demasiado de diálogo de PNJ buqueado para dejar esta error flood.
                    log.error("Error en apply", e);
                    log.info("Se ha intentado teletransportar con los argumentos " + args  + " en el mapa " + map + " id " + id + " y cd " + cond);

                    return true;
                }

            }
            1 -> {
                //Discurso NPC
                if(client == null) return true;
                if (args.equals("DV", ignoreCase = true)) {
                    // Some native answers chain bank opening (-1) and diálogo closing (1/DV).
                    // The bank acción already cerrado the diálogo: never erase its new exchange.
                    if (player.getExchangeAction() != null
                            && player.getExchangeAction().type == ExchangeAction.IN_BANK)
                        return false;
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                    player.setExchangeAction(null);
                } else {
                    var qID = -1
                    try {
                        qID = (args).toInt();
                    } catch (e: NumberFormatException) {
                        log.error("Error en apply", e);
                    }
                    val quest = World.world.getNPCQuestion(qID)
                    if (quest == null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        return true;
                    }
                    try {
                        SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                }

            }
            2 -> {
                //Téléportation
                try {
                    val newMapID = (args.javaSplit(",")[0]).toShort()
                    val newCellID = (args.javaSplit(",")[1]).toInt()
                    val verifMapID = (args.javaSplit(",")[2]).toInt()
                    if (player.getCurMap().getId().toInt() == verifMapID)
                        player.teleport(newMapID.toShort(), newCellID);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    return true;
                }
            }
            3 -> {
                //Equip CAC - Gladiatroll
                try {
                    val position = Constant.ITEM_POS_ARME
                    val quantity = 1
                    val newCacID = (args.javaSplit(",")[0]).toInt()
                    val VerifCertificatID = (args.javaSplit(",")[1]).toInt()
                    if(feature.gladiatrool.GladiaRuntime.choose(player,newCacID))return true;

                    if (player.hasItemTemplate(VerifCertificatID, 1)) {
                        val date = player.getItemTemplate(VerifCertificatID, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                        try {
                            val timeStamp = (date!!).toLong()
                            if (System.currentTimeMillis() - timeStamp <= 60000) {
                                SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 21));
                                return true;
                            } else
                                player.removeByTemplateID(VerifCertificatID, 1);
                        } catch (ignored: Exception) {
                            player.removeByTemplateID(VerifCertificatID, 1);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + VerifCertificatID);
                    }
                    val T = World.world.getObjTemplate(newCacID)
                    if (T == null)
                        return true;

                    player.unsetFullMorph();

                    val exObj = player.getObjetByPos(Constant.ITEM_POS_ARME);//Objeto a el antigua posición
                    if (exObj != null)//Se había d?ja un objeto sobria esta posición se d?s?quipe
                    {
                        val obj2: GameObject? = null
                        val exObjTpl = exObj.getTemplate()
                        if(Constant.isGladiatroolWeapon(exObjTpl.id)) {
                            player.removeByTemplateID(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().id,1);
                        }
                        else {
                            var idSetExObj = exObj.getTemplate().getPanoId()
                            val obj2 = player.getSimilarItem(exObj)
                            if (obj2 != null)//Se el poss?de ya
                            {
                                obj2.setQuantity(obj2.getQuantity()
                                        + exObj.getQuantity());
                                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj2);
                                World.world.removeGameObject(exObj.getGuid());
                                player.removeItem(exObj.getGuid());
                                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, exObj.getGuid());
                            } else
                            //Se  el poss?de no
                            {
                                exObj.setPosition(Constant.ITEM_POS_NO_EQUIPED);
                                player.removeSpellEffectofObject(exObj);
                                SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, exObj);
                            }
                            if (player.getObjetByPos(Constant.ITEM_POS_ARME) == null)
                                SocketManager.GAME_SEND_OT_PACKET(player.getGameClient(), -1);

                            //Si objeto de panoplia
                            if (exObj.getTemplate().getPanoId() > 0)
                                SocketManager.GAME_SEND_OS_PACKET(player, exObj.getTemplate().getPanoId());
                        }
                    }

                    val obj = T.createNewItem(quantity, false,1)!!
                    obj.setPosition(position);
                    //Si vuelve true, se el añade al mundo
                    if (player.addObjet(obj, true))
                        World.world.addGameObject(obj,true);
                    //SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, obj);

                    SocketManager.GAME_SEND_Ow_PACKET(player);
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player);

                    var morphid = 0
                    if (position == Constant.ITEM_POS_ARME) {
                        morphid = obj.getTemplate().id - 12681;
                        player.setFullMorph(morphid, false, false);
                        val fullMorph = World.world.getFullMorph(morphid)


                        if (player.getObjetByPos(Constant.ITEM_POS_TONIQUE_EQUILIBRAGE) != null) {
                            val guid = player.getObjetByPos(Constant.ITEM_POS_TONIQUE_EQUILIBRAGE)!!.getGuid()
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, guid);
                            player.deleteItem(guid);
                        }
                        player.setToniqueEquilibrage(player.generateStatsTonique(fullMorph.toMutableMap()));

                    } else {// Tourmenteur ; on d?morphe
                        if (Constant.isIncarnationWeapon(obj.getTemplate().id))
                            player.unsetFullMorph();
                    }

                    val t2 = World.world.getObjTemplate(VerifCertificatID)
                    val obj2 = t2!!.createNewItem(1, false,1)!!
                    obj2.refreshStatsObjet("325#0#0#"
                            + System.currentTimeMillis());
                    if (player.addObjet(obj2, false)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj2.getTemplate().id);
                        World.world.addGameObject(obj2,true);
                    }
                    player.setPdv(player.getMaxPdv());
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                    Database.getStatics().playerData.update(player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    return true;
                }
            }
            4 -> {
                //Kamas
                try {
                    val count = (args).toInt()
                    val curKamas = player.getKamas()
                    val newKamas = curKamas + count
                    if (newKamas < 0) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "084;1");
                        return true;
                    } else {
                        player.setKamas(newKamas);
                        SocketManager.GAME_SEND_Im_PACKET(player, "046;" + count);
                        if (player.isOnline())
                            SocketManager.GAME_SEND_STATS_PACKET(player);
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            5 -> {
                //objeto
                try {
                    val tID = (args.javaSplit(",")[0]).toInt()
                    val count = (args.javaSplit(",")[1]).toInt()
                    var send = true
                    if (args.javaSplit(",").size > 2)
                        send = args.javaSplit(",")[2].equals("1");

                    //Si se añade
                    if (count > 0) {
                        val T = World.world.getObjTemplate(tID)
                        if (T == null)
                            return true;
                        val O = T.createNewItem(count, false,0)!!
                        //Si vuelve true, se el añade al mundo
                        if (player.addObjet(O, true))
                            World.world.addGameObject(O, true);
                    } else {
                        player.removeByTemplateID(tID, -count);
                    }
                    //Si en línea (normalmente sí)
                    if (player.isOnline())//Se envía el paquete que indica el añadido//retirada de un objeto
                    {
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                        if (send) {
                            if (count >= 0) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                        + count + "~" + tID);
                            } else if (count < 0) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + -count + "~" + tID);
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            6 -> {
                //Aprender un oficio
                try {
                    if(client == null) return true;
                    player.setIsOnDialogAction(1);
                    val mID = (args.javaSplit(",")[0]).toInt()
                    val mapId = (args.javaSplit(",")[1]).toInt()
                    val sucess = (args.javaSplit(",")[2]).toInt()
                    val fail = (args.javaSplit(",")[3]).toInt()
                    if (World.world.getMetier(mID) == null)
                        return true;
                    // Si es un oficio 'basic' :
                    if (mID == 2 || mID == 11 || mID == 13 || mID == 14
                            || mID == 15 || mID == 16 || mID == 17 || mID == 18
                            || mID == 19 || mID == 20 || mID == 24 || mID == 25
                            || mID == 26 || mID == 27 || mID == 28 || mID == 31
                            || mID == 36 || mID == 41 || mID == 56 || mID == 58
                            || mID == 60 || mID == 65) {
                        if (player.getMetierByID(mID) != null)//Oficio déjé aprendido
                        {
                            SocketManager.GAME_SEND_Im_PACKET(player, "111");
                            SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                            player.setExchangeAction(null);
                            player.setIsOnDialogAction(-1);
                            return true;
                        }
                        
                        
                            if (mID == 27) {
                                if (!player.hasItemTemplate(966, 1))
                                    return true;
                                player.removeByTemplateID(966, 1);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + 966 + "~" + 1);
                                player.learnJob(World.world.getMetier(mID)!!);
                            } else {
                                if (player.getCurMap().getId().toInt() != mapId)
                                    return true;
                                player.learnJob(World.world.getMetier(mID)!!);
                                if (sucess == -1 || fail == -1) {
                                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                                    player.setExchangeAction(null);
                                    player.setIsOnDialogAction(-1);
                                } else
                                    SocketManager.GAME_SEND_QUESTION_PACKET(client, "" + sucess + "|4840");
                            }
                        
                    }
                    // Si es una specialisations 'FM' :
                    /*
					 * if(mID == 43 || mID == 44 || mID == 45 || mID == 46 ||
					 * mID == 47 || mID == 48 || mID == 49 || mID == 50 || mID
					 * == 62 || mID == 63 || mID == 64) { //Si necessaire lvl
					 * 65, quitado los oculta si ankalike
					 * if(perso.getMetierByID(17) != null &&
					 * perso.getMetierByID(17).get_lvl() < 65 && mID == 43 ||
					 * perso.getMetierByID(11) != null &&
					 * perso.getMetierByID(11).get_lvl() < 65 && mID == 44 ||
					 * perso.getMetierByID(14) != null &&
					 * perso.getMetierByID(14).get_lvl() < 65 && mID == 45 ||
					 * perso.getMetierByID(20) != null &&
					 * perso.getMetierByID(20).get_lvl() < 65 && mID == 46 ||
					 * perso.getMetierByID(31) != null &&
					 * perso.getMetierByID(31).get_lvl() < 65 && mID == 47 ||
					 * perso.getMetierByID(13) != null &&
					 * perso.getMetierByID(13).get_lvl() < 65 && mID == 48 ||
					 * perso.getMetierByID(19) != null &&
					 * perso.getMetierByID(19).get_lvl() < 65 && mID == 49 ||
					 * perso.getMetierByID(18) != null &&
					 * perso.getMetierByID(18).get_lvl() < 65 && mID == 50 ||
					 * perso.getMetierByID(15) != null &&
					 * perso.getMetierByID(15).get_lvl() < 65 && mID == 62 ||
					 * perso.getMetierByID(16) != null &&
					 * perso.getMetierByID(16).get_lvl() < 65 && mID == 63 ||
					 * perso.getMetierByID(27) != null &&
					 * perso.getMetierByID(27).get_lvl() < 65 && mID == 64) {
					 * //Se cuenta los specialisations déja acquis Si es
					 * supérieur a 2 on ignore if(perso.getMetierByID(mID) !=
					 * null)//Oficio déjé aprendido
					 * SocketManager.GAME_SEND_Im_PACKET(perso, "111");
					 * if(perso.totalJobFM() > 2)//On compte les métiers déja
					 * acquis Si es superior a 2 se ignora
					 * SocketManager.GAME_SEND_Im_PACKET(perso, "19"); else//Si
					 * es < o = é 2 se aprende
					 * perso.learnJob(World.world.getMetier(mID)); }else {
					 * SocketManager.GAME_SEND_Im_PACKET(perso, "12"); } }
					 */
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            7 -> {
                //regreso al punto de guarda
                if (!player.isInPrison())
                    player.warpToSavePos();

            }
            8 -> {
                //Añadir una Stat
                try {
                    val statID = (args.split(",".toRegex(), 2)[0]).toInt()
                    val number = (args.split(",".toRegex(), 2)[1]).toInt()
                    player.getStats().addOneStat(statID, number);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                    // TODO : demasiado raro eso sirve a qué eso encore ?
                    var messID = 0
                    when (statID) {
                        EffectConstant.STATS_ADD_INTE -> {
                            messID = 14;
                        }
                    }
                    if (messID > 0)
                        SocketManager.GAME_SEND_Im_PACKET(player, "0" + messID + ";" + number);

                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    return true;
                }

            }
            9 -> {
                //Aprender un hechizo
                try {
                    val sID = (args.split(",".toRegex(), 2)[0]).toInt()
                    val mapId = (args.split(",".toRegex(), 2)[1]).toInt()
                    if (World.world.getSort(sID) == null)
                        return true;
                    if (player.getCurMap().getId().toInt() != mapId)
                        return true;
                    player.learnSpell(sID, 1, true, true, true);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            10 -> {
                //Pan/poción/carne/pez
                try {
                    val min = (args.split(",".toRegex(), 2)[0]).toInt()
                    var max = (args.split(",".toRegex(), 2)[1]).toInt()
                    if (max == 0)
                        max = min;
                    var valeur = Formulas.getRandomValue(min, max)
                    if (target != null) {
                        if (target.getCurPdv() + valeur > target.getMaxPdv())
                            valeur = target.getMaxPdv() - target.getCurPdv();
                        target.setPdv(target.getCurPdv() + valeur);
                        SocketManager.GAME_SEND_STATS_PACKET(target);
                    } else {
                        if (player.getCurPdv() + valeur > player.getMaxPdv())
                            valeur = player.getMaxPdv() - player.getCurPdv();
                        player.setPdv(player.getCurPdv() + valeur);
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            11 -> {
                //Definir el alineación
                try {
                    val newAlign = (args.split(",".toRegex(), 2)[0]).toByte()
                    val replace = (args.split(",".toRegex(), 2)[1]).toInt() == 1
                    if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE && !replace)
                        return true;
                    player.modifAlignement(newAlign.toInt());
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            12 -> {
                //Spawn de un grupo de monstruo
                try {
                    val delObj = args.javaSplit(",")[0].equals("true")
                    val inArena = args.javaSplit(",")[1].equals("true")

                    if (inArena && SoulStone.isInArenaMap(player.getCurMap().getId().toInt()))
                        return true;

                    val pierrePleine = World.world.getGameObject(itemID) as SoulStone

                    val groupData = pierrePleine.parseGroupData()
                    val condition = "MiS = " + player.getId(); //Condición para que el grupo  sea lanéable que por el personaje que é usar el objeto
                    if( player.getCurMap().getMobGroups().size == 0) {

                        player.sendMessage("la :" + player.getCurMap().getMobGroups().size );
                        player.getCurMap().spawnNewGroup(true, player.getCurCell()!!.id, groupData, condition);
                    }
                    else {
                        val Mobgroups = player.getCurMap().getMobGroups()
                        val it = Mobgroups.entries.iterator()
                        var i: MobGroup? = null
                        while (it.hasNext()) {
                            val pair = it.next()
                            i = pair.value;

                            if (!i.getCondition().equals("")) {
                                if (ConditionParser.validConditions(player, i.getCondition() )) {
                                    //SocketManager.GAME_SEND_Im_PACKET(player, "119");
                                    player.sendMessage("Ya tienes un combate en arena. Por favor termina el abierto antes de plantar otro");
                                    break;
                                }
                                else {

                                   // player.sendMessage("la :" + i.getCondition().toString() );
                                }
                            }
                        }
                        player.getCurMap().spawnNewGroup(true, player.getCurCell()!!.id, groupData, condition);
                    }



                    if (delObj)
                        player.removeItem(itemID, 1, true, true);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            13 -> {
                //Resetea Carac incarnam
                if (player.getLevel() <= 30) {
                    try {
                        player.getStats().addOneStat(125, -player.getStats().getEffect(125));
                        player.getStats().addOneStat(124, -player.getStats().getEffect(124));
                        player.getStats().addOneStat(118, -player.getStats().getEffect(118));
                        player.getStats().addOneStat(123, -player.getStats().getEffect(123));
                        player.getStats().addOneStat(119, -player.getStats().getEffect(119));
                        player.getStats().addOneStat(126, -player.getStats().getEffect(126));
                        player.addCapital((player.getLevel() - 1) * 5 - player.get_capital());
                        player.getStatsParcho().getEffects().clear();
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                        GameServer.a(e.message.toString());
                    }
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Tu nivel es superior a 30. ¡No puedes restaurarte!");
                }

            }
            14 -> {
                //Abrir el interfaz de olvida de hechizo incarnam
                if (player.getLevel() <= 30) {
                    player.setExchangeAction(ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0));
                    SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', player);
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Tu nivel es superior a 30. ¡No puedes restaurarte!");
                }

            }
            15 -> {
                //Téléportation mazmorra
                try {
                    val newMapID = (args.javaSplit(",")[0]).toShort()
                    val newCellID = (args.javaSplit(",")[1]).toInt()
                    val ObjetNeed = (args.javaSplit(",")[2]).toInt()
                    val MapNeed = (args.javaSplit(",")[3]).toInt()
                    if(feature.gladiatrool.GladiaRuntime.enter(player,newMapID,newCellID,ObjetNeed,MapNeed))return true;
                    if (ObjetNeed == 0) {
                        //Téléportation sin objetos
                        player.teleport(newMapID.toShort(), newCellID);
                    } else if (ObjetNeed > 0) {
                        if (MapNeed == 0) {
                            //Téléportation sin mapa
                            player.teleport(newMapID.toShort(), newCellID);
                        } else if (MapNeed > 0) {
                            if (player.hasItemTemplate(ObjetNeed, 1)
                                    && player.getCurMap().getId().toInt() == MapNeed) {
                                //El personaje a el objeto
                                //El personaje es sobria la buena mapa
                                //Se teletransporta, se elimina aprés
                                if (player.getSlaves() != null && player.getCurMap().getId().toInt() != 12277) {
                                    if (player.getSlaves().size > 0) {
                                            var test: Boolean = false
                                            test = true;
                                            if (test) {
                                                for (slave in player.PlayerList1) {
                                            // Managed Héroes báculos through its own native acción.
                                            if(slave != null && slave.usesHeroWorldFollowing())continue;
                                                    //Si el esclavo es null
                                                    if (slave == null) {
                                                        continue;
                                                    }
                                                    //Si el esclavo no es sobria nuestro mapa
                                                    if (slave.getCurMap() != player.getCurMap()) {
                                                        continue;
                                                    }
                                                    if (slave.getCurMap().hasEndFightAction(0)) {
                                                        continue;
                                                    }
                                                    //Si el esclavo es en combate
                                                    if (slave.getFight() != null) {
                                                        continue;
                                                    }

                                                    //Verification recursives
                                                    if (slave.getAccount() != null) {
                                                        if (slave.getAccount().gameClient != null) {
                                                            //Se duplique la game acción del maestro para los slaves
                                                            if (slave.hasItemTemplate(ObjetNeed, 1) ) {
                                                                /*slave.teleport(newMapID, newCellID);
                                                                slave.removeByTemplateID(ObjetNeed, 1);
                                                                SocketManager.GAME_SEND_Ow_PACKET(slave);
                                                                slave.getGameClient().leave(); // Au Cas ou le joueur avait une popup Dialog ouverte*/
                                                            }
                                                            else if(player.hasItemTemplate(ObjetNeed, 2)){
                                                                slave.teleport(newMapID, newCellID);
                                                                player.removeByTemplateID(ObjetNeed, 1);
                                                                SocketManager.GAME_SEND_Ow_PACKET(player);
                                                                SocketManager.GAME_SEND_MESSAGE(player, "Has pagado la llave para " + slave.getName() + ".", "009900");
                                                                slave.getGameClient().leave(); // Al Caso o el jugador tenía una popup Dialog abierta
                                                            }
                                                            else{
                                                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes suficientes llaves necesarias para hacer entrar a " + slave.getName() +".", "009900");
                                                            }
                                                        }
                                                    }
                                                }
                                            }

                                    }
                                }

                                player.teleport(newMapID.toShort(), newCellID);
                                player.removeByTemplateID(ObjetNeed, 1);
                                SocketManager.GAME_SEND_Ow_PACKET(player);

                            } else if (player.getCurMap().getId().toInt() != MapNeed) {
                                //El personaje no es sobria la buena mapa
                                SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                            } else {
                                //El personaje no posséde el objeto
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes la llave necesaria.", "009900");
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            16 -> {
                //Téléportation mazmorra sin pérdida de llave
                try {
                    val newMapID = (args.javaSplit(",")[0]).toShort()
                    val newCellID = (args.javaSplit(",")[1]).toInt()
                    val ObjetNeed = (args.javaSplit(",")[2]).toInt()
                    val MapNeed = (args.javaSplit(",")[3]).toInt()
                    if (ObjetNeed == 0) {
                        //Téléportation sin objetos
                        player.teleport(newMapID.toShort(), newCellID);
                    } else if (ObjetNeed > 0) {
                        if (MapNeed == 0) {
                            //Téléportation sin mapa
                            player.teleport(newMapID.toShort(), newCellID);
                        } else if (MapNeed > 0) {
                            if (player.hasItemTemplate(ObjetNeed, 1)
                                    && player.getCurMap().getId().toInt() == MapNeed) {
                                //El personaje a el objeto
                                //El personaje es sobria la buena mapa
                                //Se teletransporta
                                player.teleport(newMapID.toShort(), newCellID);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                            } else if (player.getCurMap().getId().toInt() != MapNeed) {
                                //El personaje no es sobria la buena mapa
                                SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                            } else {
                                //El personaje no posséde el objeto
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes la llave necesaria.", "009900");
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            17 -> {
                //Xp oficio JobID,XpValue
                try {
                    val JobID = (args.javaSplit(",")[0]).toInt()
                    val XpValue = (args.javaSplit(",")[1]).toInt()
                    if (player.getMetierByID(JobID) != null) {
                        player.getMetierByID(JobID)!!.addXp(player, XpValue.toLong());
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            18 -> {
                //Téléportation en sí
                if (World.world.getHouseManager().alreadyHaveHouse(player))//Si él a una casa
                {
                    val obj2 = World.world.getGameObject(itemID)
                    if (player.hasItemTemplate(obj2!!.getTemplate().id, 1)) {
                        player.removeByTemplateID(obj2.getTemplate().id, 1);
                        val h = World.world.getHouseManager().getHouseByPerso(player)
                        if (h == null)
                            return true;
                        player.teleport(h.houseMapId.toShort(), h.houseCellId);
                    }
                }

            }
            19 -> {
                //Téléportation casa de gremio (ouverture del panel de gremio)
                SocketManager.GAME_SEND_GUILDHOUSE_PACKET(player);

            }
            20 -> {
                //+Puntos de hechizos
                try {
                    val pts = (args).toInt()
                    if (pts < 1)
                        return true;
                    player.addSpellPoint(pts);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            21 -> {
                //+Energie
                try {
                    val energyMin = (args.split(",".toRegex(), 2)[0]).toInt()
                    var energyMax = (args.split(",".toRegex(), 2)[1]).toInt()
                    if (energyMax == 0)
                        energyMax = energyMin;
                    val valeur = Formulas.getRandomValue(energyMin, energyMax)
                    var EnergyTotal = player.getEnergy() + valeur
                    if (EnergyTotal > 10000)
                        EnergyTotal = 10000;
                    player.setEnergy(EnergyTotal);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            22 -> {
                //+Xp
                try {
                    val XpAdd = (args).toInt()
                    if (XpAdd < 1)
                        return true;

                    val TotalXp = player.getExp() + XpAdd
                    player.addXp(TotalXp);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            23 -> {
                //UnlearnJob
                val Job = (args.split(",".toRegex(), 2)[0]).toInt()
                val mapId = (args.split(",".toRegex(), 2)[1]).toInt()
                if (player.getCurMap().getId().toInt() != mapId)
                    return true;
                if (Job < 1)
                    return true;
                val m2 = player.getMetierByID(Job)
                if (m2 == null)
                    return true;
                player.unlearnJob(m2.id);
                SocketManager.GAME_SEND_STATS_PACKET(player);
                Database.getStatics().playerData.update(player);

            }
            24 -> {
                //Morph
                try {
                    val morphID = (args).toInt()
                    if (morphID < 0)
                        return true;
                    player.setGfxId(morphID);
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong());
                    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            25 -> {
                //SimpleUnMorph
                val UnMorphID = ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe())
                player.setGfxId(UnMorphID);
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong());
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player);

            }
            26 -> {
                //Téléportation cercado de gremio (ouverture del panel de gremio)
                SocketManager.GAME_SEND_GUILDENCLO_PACKET(player);

            }
            27 -> {
                //Lanzamiento de combate : startFigthVersusMonstres args : monsterID,monsterLevel| ...
                // id,lvl|id,lvl:mapid
                var ValidMobGroup = ""
                if (player.getFight() != null)
                    return true;
                try {
                    val mapId1 = (args.split(":".toRegex(), 2)[1]).toInt()
                    if (player.getCurMap().getId().toInt() != mapId1)
                        return true;
                    for (MobAndLevel in args.split(":".toRegex(), 2)[0].javaSplit("|")) {
                        var monsterID = -1
                        var monsterLevel = -1
                        val MobOrLevel = MobAndLevel.javaSplit(",")
                        monsterID = (MobOrLevel[0]).toInt();
                        monsterLevel = (MobOrLevel[1]).toInt();

                        if (World.world.getMonstre(monsterID) == null
                                || World.world.getMonstre(monsterID)!!.getGradeByLevel(monsterLevel) == null) {
                            continue;
                        }
                        ValidMobGroup += "" + monsterID + "," + monsterLevel + "," + monsterLevel + ";";
                    }
                    if (ValidMobGroup.isEmpty())
                        return true;
                    val group = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, ValidMobGroup)
                    player.getCurMap().startFightVersusMonstres(player, group); // Si bug startfight, voir "//Respawn de un grupo fijo" dans fight.java
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            28 -> {
                //Desapprendre un hechizo
                try {
                    val sID = (args).toInt()
                    val AncLevel = player.getSortStatBySortIfHas(sID)!!.level
                    if (player.getSortStatBySortIfHas(sID) == null)
                        return true;
                    if (AncLevel <= 1)
                        return true;
                    player.unlearnSpell(player, sID, 1, AncLevel, true, true);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            29 -> {
                //Desapprendre un hechizo con kamas
                val pKamas3 = player.getKamas()
                val payKamas = player.getLevel() * player.getLevel() * 25

                if (pKamas3 >= payKamas) {
                    var pNewKamas3 = pKamas3 - payKamas
                    if (pNewKamas3 < 0)
                        pNewKamas3 = 0;
                    val sID = (args).toInt()
                    val AncLevel = player.getSortStatBySortIfHas(sID)!!.level
                    if (player.getSortStatBySortIfHas(sID) == null)
                        return true;
                    if (AncLevel <= 1)
                        return true;
                    player.unlearnSpell(player, sID, 1, AncLevel, true, true);
                    SocketManager.GAME_SEND_MESSAGE(player, "Tu as perdu "
                            + payKamas + "Kamas.");
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "No tienes suficientes kamas para realizar esta acción.");
                    return true;
                }

            }
            30 -> {
                //Cambio la tamaño de un personaje size
                val size = (args).toInt()
                player.set_size(size);
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong());
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player);

            }
            31 -> {
                // change classe(zobal)
                //SocketManager.GAME_SEND_MESSAGE(player, "Te han jodido. Atentamente, el staff.");
				/*
				 * try { int classe = (args).toInt(); if (classe ==
				 * perso.getClasse()) { SocketManager.GAME_SEND_MESSAGE(perso,
				 * "Ya eres de esta clase."); return true; } int level
				 * = perso.getLevel(); perso.setClasse(classe); Stats baseStats
				 * = perso.getStats(); baseStats.addOneStat(125,
				 * -perso.getStats().getEffect(125)); baseStats.addOneStat(124,
				 * -perso.getStats().getEffect(124)); baseStats.addOneStat(118,
				 * -perso.getStats().getEffect(118)); baseStats.addOneStat(123,
				 * -perso.getStats().getEffect(123)); baseStats.addOneStat(119,
				 * -perso.getStats().getEffect(119)); baseStats.addOneStat(126,
				 * -perso.getStats().getEffect(126)); perso.setCapital(0);
				 * perso.set_spellPts(0);
				 * perso.setSpells(Constant.getStartSorts(classe));
				 * perso.setLevel(1); while (perso.getLevel() < level) {
				 * perso.levelUp(false, false); } int morph = classe * 10 +
				 * perso.getSexe(); perso.setGfxId(morph);
				 * SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP
				 * (perso.getCurMap(), perso.getId());
				 * SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(perso.getCurMap(),
				 * perso); SocketManager.GAME_SEND_STATS_PACKET(perso);
				 * SocketManager.GAME_SEND_ASK(client, perso);
				 * SocketManager.GAME_SEND_SPELL_LIST(perso);
				 * SqlPlayer.updateInfos(perso); } catch (e: Exception) {
				 * e.printStackTrace(); }
				 */
            }
            33 -> {
                // Stat máx a un obj pos
                val posItem = (args).toInt()
                val itemPos = player.getObjetByPos(posItem)
                if (itemPos != null) {
                    itemPos.clearStats();
                    val maxStats = itemPos.generateNewStatsFromTemplate(itemPos.getTemplate().getStrTemplate(), true)
                    itemPos.setStats(maxStats);
                    val idObjPos = itemPos.getGuid()
                    player.removeItem(itemID, 1, true, true);
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, idObjPos);
                    SocketManager.GAME_SEND_OAKO_PACKET(player, itemPos);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "No hay ningún item en la posición elegida.");
                }

            }
            34 -> {
                //Loterie
                val idLot = (args.split(",".toRegex(), 2)[0]).toInt()
                //int mapId1 = (args.split(",".toRegex(), 2)[1]).toInt();
                Loterie.startLoterie(player, idLot);

            }
            35 -> {
                //Resetea Carac condición : Mapa xélor 741 y el obre de recons 10563
                try {
                    if (player.getCurMap().getId().toInt() != 741
                            || !player.hasItemTemplate(10563, 1))
                        return true;
                    player.removeByTemplateID(10563, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10563 + "~" + 1);
                    player.getStats().addOneStat(125, -player.getStats().getEffect(125));
                    player.getStats().addOneStat(124, -player.getStats().getEffect(124));
                    player.getStats().addOneStat(118, -player.getStats().getEffect(118));
                    player.getStats().addOneStat(123, -player.getStats().getEffect(123));
                    player.getStats().addOneStat(119, -player.getStats().getEffect(119));
                    player.getStats().addOneStat(126, -player.getStats().getEffect(126));
                    player.addCapital((player.getLevel() - 1) * 5
                            - player.get_capital());
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            36 -> {
                //Cout de un juego
                try {
                    val price = (args.javaSplit(";")[0]).toInt()
                    var tutorial = (args.javaSplit(";")[1]).toInt()
                    if (tutorial == 30) {
                        val random = Formulas.getRandomValue(1, 200)
                        if (random == 100)
                            tutorial = 31;
                        else
                            Database.getDynamics().npcQuestionData.updateLot();
                    }
                    val tuto = World.world.getTutorial(tutorial)
                    if (tuto == null)
                        return true;
                    if (player == null)
                        return true;
                    if (tuto.getStart() == null) {
                        player.sendMessage("Sin dev");
                        return true;
                    }
                    if (player.getKamas() >= price) {
                        if (price != 0) {
                            player.setKamas(player.getKamas() - price);
                            if (player.isOnline())
                                SocketManager.GAME_SEND_STATS_PACKET(player);
                            SocketManager.GAME_SEND_Im_PACKET(player, "046;"
                                    + price);
                        }
                        try {
                            tuto.getStart()!!.apply(player, player, -1, (-1).toShort().toInt());
                        } catch (e: Exception) {
                            log.error("Error en apply", e);
                        }

                        TimerWaiter.addNext({
                            SocketManager.send(player, "TC" + tuto.id + "|7001010000");
                            player.setExchangeAction(ExchangeAction(ExchangeAction.IN_TUTORIAL, tuto));
                            player.setAway(true);
                        }, 1500, TimeUnit.MILLISECONDS);
                        return true;
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "182");
                } catch (e23: Exception) {
                    log.error("Error en apply", e23);
                }

            }
            37 -> {
                //Loterie pioute
                Loterie.startLoteriePioute(player);

            }
            38 -> {
                //Aprender una émote
                player.addStaticEmote((args).toInt());

            }
            40 -> {
                //Dar una quéte
                val QuestID = (args).toInt()
                var problem = false
                val quest0 = Quest.getQuestById(QuestID)
                if (quest0 == null) {
                    SocketManager.GAME_SEND_MESSAGE(player, "La misión es inencontrable.");
                    problem = true;
                }
                for (qPerso in player.getQuestPerso().values) {
                    if (qPerso.quest!!.id == QuestID) {
                        SocketManager.GAME_SEND_MESSAGE(player, "Ya conoces esta misión.");
                        problem = true;
                        break;
                    }
                }

                if (!problem)
                    quest0!!.applyQuest(player);

            }
            41 -> {
                //Confirm objetivo

            }
            42 -> {
                //Sube siguiente etapa misión o termina

            }
            43 -> {
                //Téléportation de quéte
                val split = args.javaSplit(";")
                val mapid = (split[0].javaSplit(",")[0]).toInt()
                cellid = (split[0].javaSplit(",")[1]).toInt();
                val mapsecu = (split[1]).toInt()
                val questId = (split[2]).toInt()

                if (player.getCurMap().getId().toInt() != mapsecu)
                    return true;
                val questt = player.getQuestPersoByQuestId(questId)
                if (questt == null || !questt.isFinish)
                    return true;
                player.teleport(mapid.toShort(), cellid);
            }
            49 -> {
                // Echange Gladiatroc
                try {
                    val tID = (args.javaSplit(",")[0]).toInt()
                    val count = (args.javaSplit(",")[1]).toInt()
                    val tMoney = (args.javaSplit(",")[2]).toInt()
                    val price = (args.javaSplit(",")[3]).toInt()

                    if (!player.hasItemTemplate(tMoney,price)) {
                        SocketManager.GAME_SEND_BUY_ERROR_PACKET(player.getGameClient());
                        return false;
                    }
                    player.removeByTemplateID(tMoney,price);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + price + "~" + tMoney);

                    var send = true
                    if (args.javaSplit(",").size > 2)
                        send = args.javaSplit(",")[2].equals("1");

                    //Si se añade
                    if (count > 0) {
                        val T = World.world.getObjTemplate(tID)
                        if (T == null)
                            return true;
                        val O = T.createNewItem(count, true,0)!!
                        //Si vuelve true, se el añade al mundo
                        if (player.addObjet(O, true))
                            World.world.addGameObject(O, true);

                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + count + "~" + tID);
                    } else {
                        player.removeByTemplateID(tID, -count);
                    }
                    //Si en línea (normalmente sí)
                    /*if (player.isOnline())//Se envía el paquete que indica el añadido//retirada de un objeto
                    {
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                        if (send) {
                            if (count >= 0) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + count + "~" + tID);
                            } else if (count < 0) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + -count + "~" + tID);
                            }
                        }
                    }*/
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }
            }
            50 -> {
                //Traque
                if (player.get_align().toInt() == 0 || player.get_align().toInt() == 3)
                    return true;

                if (player.get_traque() != null && player.get_traque()!!.getTime() == -2L) {
                    val xp = Formulas.getXpStalk(player.getLevel())
                    player.addXp(xp.toLong());
                    player.set_traque(null);//Se elimina la traque
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_MESSAGE(player, "Acabas de recibir " + xp + " puntos de experiencia.", "000000");
                    return true;
                } else if(player.get_traque() != null) {
                    SocketManager.GAME_SEND_MESSAGE(player, "Thomas Sacre : Vuelve a verme cuando hayas abatido un enemigo.", "000000");
                    return true;
                }

                if (player.get_traque() == null) {
                    val t = Stalk(0, null)
                    player.set_traque(t);
                }
                if (player.get_traque()!!.getTime() < System.currentTimeMillis() - 600000 || player.get_traque()!!.getTime() == 0L) {
                    var tempP: Player? = null
                    val victimes = ArrayList<Player>()
                    for (victime in World.world.getOnlinePlayers()) {
                        if (victime == null || victime == player)
                            continue;
						if (victime.getAccount().currentIp.compareTo(player.getAccount().currentIp) == 0)
                            continue;
                        if(player.restriction!!.aggros.containsKey(victime.getAccount().currentIp))
                            continue;
                        if (victime.get_align().toInt() == player.get_align().toInt() || victime.get_align().toInt() == 0 || victime.get_align().toInt() == 3 || !victime.is_showWings())
                            continue;
                        if (((player.getLevel() + 20) >= victime.getLevel()) && ((player.getLevel() - 20) <= victime.getLevel()))
                            victimes.add(victime);
                    }
                    if (victimes.size == 0) {
                        SocketManager.GAME_SEND_MESSAGE(player, "No hemos encontrado un objetivo a tu altura, vuelve más tarde.", "000000");
                        player.set_traque(null);
                        return true;
                    }
                    if (victimes.size == 1)
                        tempP = victimes.get(0);
                    else
                        tempP = victimes.get(Formulas.getRandomValue(0, victimes.size - 1));
                    SocketManager.GAME_SEND_MESSAGE(player, "Ahora estás cazando : " + tempP.getName(), "000000");
                    player.get_traque()!!.setTraque(tempP);
                    player.get_traque()!!.setTime(System.currentTimeMillis());
                    val obj = player.getItemTemplate(10085)
                    if(obj != null)
                        player.removeItem(obj.getGuid(), player.getNbItemTemplate(10085), true, true);
                    val T = World.world.getObjTemplate(10085)
                    val newObj = T!!.createNewItem(20, false,0)!!
                    newObj.addTxtStat(Constant.STATS_NAME_TRAQUE, tempP.getName());
                    newObj.addTxtStat(Constant.STATS_ALIGNEMENT_TRAQUE, Integer.toHexString(tempP.get_align().toInt()) + "");
                    newObj.addTxtStat(Constant.STATS_GRADE_TRAQUE, Integer.toHexString(tempP.getALvl()) + "");
                    newObj.addTxtStat(Constant.STATS_NIVEAU_TRAQUE, Integer.toHexString(tempP.getLevel()) + "");

                    if (player.addObjet(newObj, true))
                        World.world.addGameObject(newObj, true);
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Acabas de firmar un contrato, ¡debes descansar!", "000000");
                }

            }
            53 -> {
                //Seguir el déplacement para un mapa présice
                if (args == null)
                    return true;
                if (World.world.getMap((args).toShort()) == null)
                    return true;
                val CurMap = World.world.getMap((args).toShort())
                if (player.getFight() == null) {
                    SocketManager.GAME_SEND_FLAG_PACKET(player, CurMap!!);
                }

            }
            60 -> {
                //Combatir un protecteur
                var ValidMobGroup1 = ""
                if (player.getFight() != null)
                    return true;
                try {
                    for (MobAndLevel in args.javaSplit("|")) {
                        var monsterID = -1
                        var lvlMin = -1
                        var lvlMax = -1
                        val MobOrLevel = MobAndLevel.javaSplit(",")
                        monsterID = (MobOrLevel[0]).toInt();
                        lvlMin = (MobOrLevel[1]).toInt();
                        lvlMax = (MobOrLevel[2]).toInt();

                        if (World.world.getMonstre(monsterID) == null
                                || World.world.getMonstre(monsterID)!!.getGradeByLevel(lvlMin) == null
                                || World.world.getMonstre(monsterID)!!.getGradeByLevel(lvlMax) == null) {
                            continue;
                        }
                        ValidMobGroup1 += "" + monsterID + "," + lvlMin + "," + lvlMax + ";";
                    }
                    if (ValidMobGroup1.isEmpty())
                        return true;
                    val group = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, ValidMobGroup1)
                    player.getCurMap().startFightVersusProtectors(player, group);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

			/*
			 * casilla 100://Dar el abilité 'args' é una dragopavo Dragopavo
			 * mount = perso.getMount(); World.world.addDragodinde(new
			 * Dragodinde(mount
			 * .id,mount.get_color(),mount.get_sexe(),mount
			 * .get_amour(),mount
			 * .get_endurance(),mount.get_level(),mount.get_exp
			 * (),mount.get_nom()
			 * ,mount.get_fatigue(),mount.get_energie(),mount.get_reprod
			 * (),mount.
			 * get_maturite(),mount.get_serenite(),mount.getItemsId(),mount
			 * .get_ancetres(),args));
			 * perso.setMount(World.world.getMountById(mount.id));
			 * SocketManager.GAME_SEND_Re_PACKET(perso, "+",
			 * World.world.getMountById(mount.id));
			 * SQLManager.UPDATE_MOUNT_INFOS(mount, false); break;
			 */

            }
            100 -> {
                //Dar el abilité 'args' é una dragopavo
                if (player.hasItemTemplate(361, 100)) {
                    player.removeByTemplateID(361, 100);
                    val newObjAdded = World.world.getObjTemplate(9201)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                }

            }
            102 -> {
                //Marier de personajes
                val map0 = player.getCurMap()
                if(map0.getCase(297)!!.players != null && map0.getCase(282)!!.players != null) {
                    if (map0.getCase(297)!!.players.size == 1 && map0.getCase(282)!!.players.size == 1) {
                        val boy = map0.getCase(282)!!.players.toArray()[0] as Player
                        val girl = map0.getCase(297)!!.players.toArray()[0] as Player
                        boy.setBlockMovement(true);
                        girl.setBlockMovement(true);
                        World.world.priestRequest(boy, girl, player);
                    }
                }

            }
            103 -> {
                //Divorcio
                if (player.getKamas() < 50000) {
                    return true;
                } else {
                    player.setKamas(player.getKamas() - 50000);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    val wife = World.world.getPlayer(player.getWife())
                    wife!!.Divorce();
                    player.Divorce();
                }

            }
            104 -> {
                //Téléportation mina + Animation
                if (player.getCurMap().getId().toInt() != 10257)
                    return true;

                val arrays = ArrayList<Couple<Short, Int>>()
                for (i in args.javaSplit(";")) {
                    arrays.add(Couple((i.javaSplit(",")[0]).toShort(), (i.javaSplit(",")[1]).toInt()));
                }

                val couple = arrays.get(Formulas.random.nextInt(arrays.size))
                SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "6");
                player.teleport(couple.first, couple.second);

            }
            105 -> {
                //Restat carac second poder
                if (!player.hasItemTemplate(10563, 1)) {
                    player.sendMessage("No tienes el orbe reconstituyente.");
                    return true;
                } else {
                    player.removeByTemplateID(10563, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10563 + "~" + 1);
                }

                if (player.getStatsParcho().getEffect(125) != 0
                        || player.getStatsParcho().getEffect(124) != 0
                        || player.getStatsParcho().getEffect(118) != 0
                        || player.getStatsParcho().getEffect(119) != 0
                        || player.getStatsParcho().getEffect(126) != 0
                        || player.getStats().getEffect(123) != 0) {
                    player.getStats().addOneStat(125, -player.getStats().getEffect(125)
                            + player.getStatsParcho().getEffect(125));
                    player.getStats().addOneStat(124, -player.getStats().getEffect(124)
                            + player.getStatsParcho().getEffect(124));
                    player.getStats().addOneStat(118, -player.getStats().getEffect(118)
                            + player.getStatsParcho().getEffect(118));
                    player.getStats().addOneStat(123, -player.getStats().getEffect(123)
                            + player.getStatsParcho().getEffect(123));
                    player.getStats().addOneStat(119, -player.getStats().getEffect(119)
                            + player.getStatsParcho().getEffect(119));
                    player.getStats().addOneStat(126, -player.getStats().getEffect(126)
                            + player.getStatsParcho().getEffect(126));
                    player.addCapital((player.getLevel() - 1) * 5
                            - player.get_capital());
                } else if (player.getStats().getEffect(125) == 101
                        && player.getStats().getEffect(124) == 101
                        && player.getStats().getEffect(118) == 101
                        && player.getStats().getEffect(123) == 101
                        && player.getStats().getEffect(119) == 101
                        && player.getStats().getEffect(126) == 101) {
                    player.getStats().addOneStat(125, -player.getStats().getEffect(125) + 101);
                    player.getStats().addOneStat(124, -player.getStats().getEffect(124) + 101);
                    player.getStats().addOneStat(118, -player.getStats().getEffect(118) + 101);
                    player.getStats().addOneStat(123, -player.getStats().getEffect(123) + 101);
                    player.getStats().addOneStat(119, -player.getStats().getEffect(119) + 101);
                    player.getStats().addOneStat(126, -player.getStats().getEffect(126) + 101);

                    player.getStatsParcho().addOneStat(125, 101);
                    player.getStatsParcho().addOneStat(124, 101);
                    player.getStatsParcho().addOneStat(118, 101);
                    player.getStatsParcho().addOneStat(123, 101);
                    player.getStatsParcho().addOneStat(119, 101);
                    player.getStatsParcho().addOneStat(126, 101);

                    player.addCapital((player.getLevel() - 1) * 5
                            - player.get_capital());
                } else {
                    player.sendMessage("No puedes restaurar tus características con este poder. No tienes parchoteo.");
                    return true;
                }

                SocketManager.GAME_SEND_STATS_PACKET(player);
                player.sendMessage("Acabas de restaurar tus características.");

            }
            106 -> {
                when (args) {
                    "1" -> {
                        //Elimina hechizo
                        if(player.hasItemTemplate(15004, 1)) {
                            player.removeByTemplateID(15004, 1);
                            player.setExchangeAction(ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0));
                            SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', player);
                        }
                    }
                    "2" -> {
                        //Restat without
                        if(player.hasItemTemplate(15006, 1)) {
                            player.removeByTemplateID(15006, 1);
                            player.getStats().addOneStat(125, -player.getStats().getEffect(125));
                            player.getStats().addOneStat(124, -player.getStats().getEffect(124));
                            player.getStats().addOneStat(118, -player.getStats().getEffect(118));
                            player.getStats().addOneStat(123, -player.getStats().getEffect(123));
                            player.getStats().addOneStat(119, -player.getStats().getEffect(119));
                            player.getStats().addOneStat(126, -player.getStats().getEffect(126));
                            player.addCapital((player.getLevel() - 1) * 5 - player.get_capital());
                            player.getStatsParcho().getEffects().clear();
                            SocketManager.GAME_SEND_STATS_PACKET(player);
                        }
                    }
                    "3" -> {
                        //Restat with
                        if(player.hasItemTemplate(15005, 1)) {
                            player.removeByTemplateID(15005, 1);
                            if (player.getStatsParcho().getEffect(125) != 0 || player.getStatsParcho().getEffect(124) != 0 || player.getStatsParcho().getEffect(118) != 0
                                    || player.getStatsParcho().getEffect(119) != 0 || player.getStatsParcho().getEffect(126) != 0 || player.getStatsParcho().getEffect(123) != 0) {
                                player.getStats().addOneStat(125, -player.getStats().getEffect(125) + player.getStatsParcho().getEffect(125));
                                player.getStats().addOneStat(124, -player.getStats().getEffect(124) + player.getStatsParcho().getEffect(124));
                                player.getStats().addOneStat(118, -player.getStats().getEffect(118) + player.getStatsParcho().getEffect(118));
                                player.getStats().addOneStat(123, -player.getStats().getEffect(123) + player.getStatsParcho().getEffect(123));
                                player.getStats().addOneStat(119, -player.getStats().getEffect(119) + player.getStatsParcho().getEffect(119));
                                player.getStats().addOneStat(126, -player.getStats().getEffect(126) + player.getStatsParcho().getEffect(126));
                                player.addCapital((player.getLevel() - 1) * 5 - player.get_capital());
                                SocketManager.GAME_SEND_STATS_PACKET(player);
                            } else if (player.getStats().getEffect(125) == 101 && player.getStats().getEffect(124) == 101 && player.getStats().getEffect(118) == 101
                                    && player.getStats().getEffect(123) == 101 && player.getStats().getEffect(119) == 101 && player.getStats().getEffect(126) == 101) {
                                player.getStats().addOneStat(125, -player.getStats().getEffect(125) + 101);
                                player.getStats().addOneStat(124, -player.getStats().getEffect(124) + 101);
                                player.getStats().addOneStat(118, -player.getStats().getEffect(118) + 101);
                                player.getStats().addOneStat(123, -player.getStats().getEffect(123) + 101);
                                player.getStats().addOneStat(119, -player.getStats().getEffect(119) + 101);
                                player.getStats().addOneStat(126, -player.getStats().getEffect(126) + 101);
                                player.getStatsParcho().getEffects().clear();
                                player.getStatsParcho().addOneStat(125, 101);
                                player.getStatsParcho().addOneStat(124, 101);
                                player.getStatsParcho().addOneStat(118, 101);
                                player.getStatsParcho().addOneStat(123, 101);
                                player.getStatsParcho().addOneStat(119, 101);
                                player.getStatsParcho().addOneStat(126, 101);
                                player.addCapital((player.getLevel() - 1) * 5 - player.get_capital());
                                SocketManager.GAME_SEND_STATS_PACKET(player);
                            } else {
                                player.removeByTemplateID(15000, 500);
                                player.getStats().addOneStat(125, -player.getStats().getEffect(125));
                                player.getStats().addOneStat(124, -player.getStats().getEffect(124));
                                player.getStats().addOneStat(118, -player.getStats().getEffect(118));
                                player.getStats().addOneStat(123, -player.getStats().getEffect(123));
                                player.getStats().addOneStat(119, -player.getStats().getEffect(119));
                                player.getStats().addOneStat(126, -player.getStats().getEffect(126));
                                player.addCapital((player.getLevel() - 1) * 5 - player.get_capital());
                                player.getStatsParcho().getEffects().clear();
                                SocketManager.GAME_SEND_STATS_PACKET(player);
                            }
                        }
                    }
                }

            }
            116 -> {
                //EPO dar de la nourriture é su mascota
                val EPO = World.world.getGameObject(itemID)
                if (EPO == null)
                    return true;
                val pets = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                if (pets == null)
                    return true;
                val MyPets = World.world.getPetsEntry(pets.getGuid())
                if (MyPets == null)
                    return true;
                if (EPO.getTemplate().getConditions().contains("" + pets.getTemplate().id))
                    MyPets.giveEpo(player);

            }
            170 -> {
                // Dar título
                try {
                    val title1 = (args).toInt().toByte().toInt()
                    target = World.world.getPlayerByName(player.getName());
                    target!!.set_title(title1);
                    SocketManager.GAME_SEND_MESSAGE(player, "Ahora tienes un nuevo título.");
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                    Database.getStatics().playerData.update(player);
                    if (target.getFight() == null)
                        SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            171 -> {
                // Alineación con condición
                val type2 = (args.javaSplit(",")[0]).toInt()
                val mapId2 = (args.javaSplit(",")[1]).toInt()
                if (player.get_align().toInt() > 0)
                    return true;
                if (type2 == 1 && player.getCurMap().getId().toInt() == mapId2) {
                    if (player.hasItemTemplate(42, 10)) {
                        player.removeByTemplateID(42, 10);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 42 + "~" + 10);
                        player.modifAlignement(1);
                    }
                }
                if (type2 == 2 && player.getCurMap().getId().toInt() == mapId2) {
                    if (player.hasItemTemplate(95, 10)) {
                        player.removeByTemplateID(95, 10);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 95 + "~" + 10);
                        player.modifAlignement(2);
                    }
                }

            }
            172 -> {
                //Manitas con condición
                val mapId4 = (args).toInt()
                if (player.getCurMap().getId().toInt() != mapId4)
                    return true;
                
                if (player.hasItemTemplate(459, 20)
                        && player.hasItemTemplate(7657, 15)) {
                    player.removeByTemplateID(459, 20);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 459 + "~"
                            + 20);
                    player.removeByTemplateID(7657, 15);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 7657 + "~" + 15);
                    player.learnJob(World.world.getMetier(65)!!);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    return true;
                }

            }
            200 -> {
                //Animation + Condición viaje Isla Minotor
                val pKamas2 = player.getKamas()
                if (pKamas2 >= 100 && player.getCurMap().getId().toInt() == 9520) {
                    var pNewKamas2 = pKamas2 - 100
                    if (pNewKamas2 < 0)
                        pNewKamas2 = 0;
                    player.setKamas(pNewKamas2);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "046;" + 100);
                    SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "2");
                    player.teleport(9541.toShort(), 407);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "182");
                }

            }
            219 -> {
                //Salida mazmorra wabbit
                if (player.getCurMap().getId().toInt() != 1780)
                    return true;
                val type11 = (args).toInt()
                if (type11 == 1) {
                    val newObjAdded = World.world.getObjTemplate(970)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 970);
                    player.teleport(844.toShort(), 212);
                } else if (type11 == 2) {
                    val newObjAdded = World.world.getObjTemplate(969)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 969);
                    player.teleport(844.toShort(), 212);
                } else if (type11 == 3) {
                    val newObjAdded = World.world.getObjTemplate(971)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 971);
                    player.teleport(844.toShort(), 212);
                }

            }
            220 -> {
                // IDitem,cantidad para IDitem's,cantidad para teleport
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val add0 = args.javaSplit(";")[1]
                    val add1 = args.javaSplit(";")[4]
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val newObj1 = (add0.javaSplit(",")[0]).toInt()
                    val newQua1 = (add0.javaSplit(",")[1]).toInt()
                    val newObj2 = (add1.javaSplit(",")[0]).toInt()
                    val newQua2 = (add1.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj0, qua0)) {
                        player.removeByTemplateID(obj0, qua0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + newQua1 + "~" + newObj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + newQua2 + "~" + newObj2);
                        val newObjAdded = World.world.getObjTemplate(newObj1)!!.createNewItem(newQua1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        val newObjAdded1 = World.world.getObjTemplate(newObj2)!!.createNewItem(newQua2, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded1, true, -1)) {
                            World.world.addGameObject(newObjAdded1, true);
                            player.addObjet(newObjAdded1);
                        }
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
                return true;

            }
            221 -> {
                // IDitem,cantidad para IDitem's,cantidad para teleport
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val remove1 = args.javaSplit(";")[1]
                    val add = args.javaSplit(";")[4]
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val obj1 = (remove1.javaSplit(",")[0]).toInt()
                    val qua1 = (remove1.javaSplit(",")[1]).toInt()
                    val newObj1 = (add.javaSplit(",")[0]).toInt()
                    val newQua1 = (add.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj0, qua0)
                            && player.hasItemTemplate(obj1, qua1)) {
                        player.removeByTemplateID(obj0, qua0);
                        player.removeByTemplateID(obj1, qua1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua1 + "~" + obj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + newQua1 + "~" + newObj1);
                        val newObjAdded = World.world.getObjTemplate(newObj1)!!.createNewItem(newQua1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
                return true;

            }
            222 -> {
                // IDitem,cantidad para IDitem's,cantidad para teleport
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val remove1 = args.javaSplit(";")[1]
                    val remove2 = args.javaSplit(";")[2]
                    val remove3 = args.javaSplit(";")[3]
                    val add = args.javaSplit(";")[4]
                    val verifMapId = (args.javaSplit(";")[5]).toInt()
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val obj1 = (remove1.javaSplit(",")[0]).toInt()
                    val qua1 = (remove1.javaSplit(",")[1]).toInt()
                    val obj2 = (remove2.javaSplit(",")[0]).toInt()
                    val qua2 = (remove2.javaSplit(",")[1]).toInt()
                    val obj3 = (remove3.javaSplit(",")[0]).toInt()
                    val qua3 = (remove3.javaSplit(",")[1]).toInt()
                    val mapID = (add.javaSplit(",")[0]).toInt()
                    val cellID = (add.javaSplit(",")[1]).toInt()

                    if (player.hasItemTemplate(obj0, qua0)
                            && player.hasItemTemplate(obj1, qua1)
                            && player.hasItemTemplate(obj2, qua2)
                            && player.hasItemTemplate(obj3, qua3)) {
                        player.removeByTemplateID(obj0, qua0);
                        player.removeByTemplateID(obj1, qua1);
                        player.removeByTemplateID(obj2, qua2);
                        player.removeByTemplateID(obj3, qua3);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua1 + "~" + obj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua2 + "~" + obj2);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua3 + "~" + obj3);
                        if (player.getFight() != null
                                || player.getCurMap().getId().toInt() != verifMapId)
                            return true;
                        player.teleport(mapID.toShort(), cellID);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
                return true;

            }
            223 -> {
                // IDitem,cantidad para IDitem's,cantidad
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val remove1 = args.javaSplit(";")[1]
                    val remove2 = args.javaSplit(";")[2]
                    val remove3 = args.javaSplit(";")[3]
                    val remove4 = args.javaSplit(";")[4]
                    val add = args.javaSplit(";")[5]
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val obj1 = (remove1.javaSplit(",")[0]).toInt()
                    val qua1 = (remove1.javaSplit(",")[1]).toInt()
                    val obj2 = (remove2.javaSplit(",")[0]).toInt()
                    val qua2 = (remove2.javaSplit(",")[1]).toInt()
                    val obj3 = (remove3.javaSplit(",")[0]).toInt()
                    val qua3 = (remove3.javaSplit(",")[1]).toInt()
                    val obj4 = (remove4.javaSplit(",")[0]).toInt()
                    val qua4 = (remove4.javaSplit(",")[1]).toInt()
                    val newItem = (add.javaSplit(",")[0]).toInt()
                    val quaNewItem = (add.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj0, qua0)
                            && player.hasItemTemplate(obj1, qua1)
                            && player.hasItemTemplate(obj2, qua2)
                            && player.hasItemTemplate(obj3, qua3)
                            && player.hasItemTemplate(obj4, qua4)) {
                        player.removeByTemplateID(obj0, qua0);
                        player.removeByTemplateID(obj1, qua1);
                        player.removeByTemplateID(obj2, qua2);
                        player.removeByTemplateID(obj3, qua3);
                        player.removeByTemplateID(obj4, qua4);
                        val newObjAdded = World.world.getObjTemplate(newItem)!!.createNewItem(quaNewItem, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua1 + "~" + obj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua2 + "~" + obj2);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua3 + "~" + obj3);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua4 + "~" + obj4);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + quaNewItem + "~" + newItem);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
                return true;

            }
            224 -> {
                // IDitem,cantidad para IDitem's,cantidad
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val remove1 = args.javaSplit(";")[1]
                    val remove2 = args.javaSplit(";")[2]
                    val remove3 = args.javaSplit(";")[3]
                    val add = args.javaSplit(";")[4]
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val obj1 = (remove1.javaSplit(",")[0]).toInt()
                    val qua1 = (remove1.javaSplit(",")[1]).toInt()
                    val obj2 = (remove2.javaSplit(",")[0]).toInt()
                    val qua2 = (remove2.javaSplit(",")[1]).toInt()
                    val obj3 = (remove3.javaSplit(",")[0]).toInt()
                    val qua3 = (remove3.javaSplit(",")[1]).toInt()
                    val newItem = (add.javaSplit(",")[0]).toInt()
                    val quaNewItem = (add.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj0, qua0)
                            && player.hasItemTemplate(obj1, qua1)
                            && player.hasItemTemplate(obj2, qua2)
                            && player.hasItemTemplate(obj3, qua3)) {
                        player.removeByTemplateID(obj0, qua0);
                        player.removeByTemplateID(obj1, qua1);
                        player.removeByTemplateID(obj2, qua2);
                        player.removeByTemplateID(obj3, qua3);
                        val newObjAdded = World.world.getObjTemplate(newItem)!!.createNewItem(quaNewItem, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua1 + "~" + obj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua2 + "~" + obj2);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua3 + "~" + obj3);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + quaNewItem + "~" + newItem);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
                return true;

            }
            225 -> {
                // IDitem,cantidad para IDitem's,cantidad
                try {
                    val remove0 = args.javaSplit(";")[0]
                    val remove1 = args.javaSplit(";")[1]
                    val remove2 = args.javaSplit(";")[2]
                    val add = args.javaSplit(";")[3]
                    val obj0 = (remove0.javaSplit(",")[0]).toInt()
                    val qua0 = (remove0.javaSplit(",")[1]).toInt()
                    val obj1 = (remove1.javaSplit(",")[0]).toInt()
                    val qua1 = (remove1.javaSplit(",")[1]).toInt()
                    val obj2 = (remove2.javaSplit(",")[0]).toInt()
                    val qua2 = (remove2.javaSplit(",")[1]).toInt()
                    val newItem = (add.javaSplit(",")[0]).toInt()
                    val quaNewItem = (add.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj0, qua0)
                            && player.hasItemTemplate(obj1, qua1)
                            && player.hasItemTemplate(obj2, qua2)) {
                        player.removeByTemplateID(obj0, qua0);
                        player.removeByTemplateID(obj1, qua1);
                        player.removeByTemplateID(obj2, qua2);
                        val newObjAdded = World.world.getObjTemplate(newItem)!!.createNewItem(quaNewItem, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua0 + "~" + obj0);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua1 + "~" + obj1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua2 + "~" + obj2);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + quaNewItem + "~" + newItem);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            226 -> {
                //Animation + Condición viaje Isla Moon
                if (player.hasItemTemplate(1089, 1) && player.hasEquiped(1021)
                        && player.hasEquiped(1019)
                        && player.getCurMap().getId().toInt() == 1014) {
                    player.removeByTemplateID(1019, 1);
                    player.removeByTemplateID(1021, 1);
                    player.removeByTemplateID(1089, 1);
                    val newObj1 = World.world.getObjTemplate(1020)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObj1, true, -1)) {
                        World.world.addGameObject(newObj1, true);
                        player.addObjet(newObj1);
                    }
                    val newObj2 = World.world.getObjTemplate(1022)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObj2, true, -1)) {
                        World.world.addGameObject(newObj2, true);
                        player.addObjet(newObj2);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1089);
                    SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "1");
                    player.teleport(437.toShort(), 411);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    return true;
                }

            }
            227 -> {
                //Animation + Condición viaje Isla Wabbit
                val pKamas = player.getKamas()
                if (pKamas >= 500 && player.getCurMap().getId().toInt() == 167) {
                    var pNewKamas = pKamas - 500
                    if (pNewKamas < 0)
                        pNewKamas = 0;
                    player.setKamas(pNewKamas);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "046;" + 500);
                    SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "2");
                    player.teleport(833.toShort(), 141);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "182");
                }

            }
            228 -> {
                //Hacer animation Fuera de Combate
                try {
                    val AnimationId = (args).toInt()
                    val animation = World.world.getAnimation(AnimationId)
                    if (player.getFight() != null)
                        return true;
                    player.changeOrientation(1);
                    SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "0", 228, "" + player.getId() + ";" + cellid + "," + animation!!.prepareToGA(), "");
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            229 -> {
                //Animation de incarnam é astrub
                val map = Constant.getClassStatueMap(player.getClasse())
                val cell = Constant.getClassStatueCell(player.getClasse())
                SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "7");
                player.teleport(map, cell);
                player.set_savePos("" + map + "," + cell);
                SocketManager.GAME_SEND_Im_PACKET(player, "06");

            }
            230 -> {
                //Punto Tienda
                try {
                    val pts = (args).toInt()
                    if (!player.getAccount().hasBoutiqueAccount()) {
                        player.sendMessage("Ninguna cuenta de tienda compatible está disponible.");
                        return true;
                    }
                    val points = player.getAccount().getBoutiquePoints()
                    var ptsTotal = points    + pts
                    if (ptsTotal < 0)
                        ptsTotal = 0;
                    if (ptsTotal > 50000)
                        ptsTotal = 50000;
                    player.getAccount().setBoutiquePoints(ptsTotal);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_MESSAGE(player, "Acabas de adquirir "
                            + pts + " Punto(s). Así que tienes "
                            + ptsTotal + "Punto(s).");
                    return true;
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            231 -> {
                // IDitem,cantidad para IDitem's,cantidad
                try {
                    val remove = args.javaSplit(";")[0]
                    val add = args.javaSplit(";")[1]
                    val obj = (remove.javaSplit(",")[0]).toInt()
                    val qua = (remove.javaSplit(",")[1]).toInt()
                    val newItem = (add.javaSplit(",")[0]).toInt()
                    val quaNewItem = (add.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(obj, qua)) {
                        player.removeByTemplateID(obj, qua);
                        val newObjAdded = World.world.getObjTemplate(newItem)!!.createNewItem(quaNewItem, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + qua + "~" + obj);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                + quaNewItem + "~" + newItem);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            232 -> {
                //startFigthVersusMonstres args : monsterID,monsterLevel| ...
                if (player.getFight() != null)
                    return true;
                var ValidMobGroup2 = ""
                val pMap = player.getCurMap().getId().toInt().toInt()
                if (pMap == 10131 || pMap == 10132 || pMap == 10133
                        || pMap == 10134 || pMap == 10135 || pMap == 10136
                        || pMap == 10137 || pMap == 10138) {
                    try {
                        for (MobAndLevel in args.javaSplit("|")) {
                            var monsterID = -1
                            var monsterLevel = -1
                            val MobOrLevel = MobAndLevel.javaSplit(",")
                            monsterID = (MobOrLevel[0]).toInt();
                            monsterLevel = (MobOrLevel[1]).toInt();

                            if (World.world.getMonstre(monsterID) == null
                                    || World.world.getMonstre(monsterID)!!.getGradeByLevel(monsterLevel) == null) {
                                continue;
                            }
                            ValidMobGroup2 += "" + monsterID + "," + monsterLevel + "," + monsterLevel + ";";
                        }
                        if (ValidMobGroup2.isEmpty())
                            return true;
                        val group = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, ValidMobGroup2)
                        player.getCurMap().startFightVersusMonstres(player, group);// Si bug startfight, voir "//Respawn de un grupo fijo" dans fight.java
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                        GameServer.a(e.message.toString());
                    }
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "No puedes luchar aquí. ¡Ve a la arena!");
                }

            }
            233 -> {
                //Piedra de ame en aréne
                try {
                    val tID = (args.javaSplit(",")[0]).toInt()
                    val count = (args.javaSplit(",")[1]).toInt()
                    var send = true
                    if (args.javaSplit(",").size > 2)
                        send = args.javaSplit(",")[2].equals("1");
                    val pMap2 = player.getCurMap().getId().toInt()
                    if (pMap2 == 10131 || pMap2 == 10132 || pMap2 == 10133
                            || pMap2 == 10134 || pMap2 == 10135
                            || pMap2 == 10136 || pMap2 == 10137
                            || pMap2 == 10138) {
                        //Si se añade
                        if (count > 0) {
                            val T = World.world.getObjTemplate(tID)
                            if (T == null)
                                return true;
                            val O = T.createNewItem(count, false,0)!!
                            //Si vuelve true, se el añade al mundo
                            if (player.addObjet(O, true))
                                World.world.addGameObject(O, true);
                        } else {
                            player.removeByTemplateID(tID, -count);
                        }
                        //Si en línea (normalmente sí)
                        if (player.isOnline())//Se envía el paquete que indica el añadido//retirada de un objeto
                        {
                            SocketManager.GAME_SEND_Ow_PACKET(player);
                            if (send) {
                                if (count >= 0) {
                                    SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                            + count + "~" + tID);
                                } else if (count < 0) {
                                    SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                            + -count + "~" + tID);
                                }
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            234 -> {
                //Añadido de un objeto en función de el mapa
                val IdObj = (args.javaSplit(";")[0]).toInt()
                val MapId = (args.javaSplit(";")[1]).toInt()
                if (player.getCurMap().getId().toInt() != MapId)
                    return true;
                if (!player.hasItemTemplate(IdObj, 1)) {
                    val newObjAdded = World.world.getObjTemplate(IdObj)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "Ya tienes el objeto.");
                }

            }
            235 -> {
                // IDitem,cantidad para IDitem's,cantidad
                if (player.getCurMap().getId().toInt() == 713) {
                    if (player.hasItemTemplate(757, 1)
                            && player.hasItemTemplate(368, 1)
                            && player.hasItemTemplate(369, 1)
                            && !player.hasItemTemplate(960, 1)) {
                        player.removeByTemplateID(757, 1);
                        player.removeByTemplateID(368, 1);
                        player.removeByTemplateID(369, 1);

                        val newObjAdded = World.world.getObjTemplate(960)!!.createNewItem(1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                            World.world.addGameObject(newObjAdded, true);
                            player.addObjet(newObjAdded);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 757);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 368);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 369);
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + 960);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                    }
                }

            }
            300 -> {
                //Hechizo arakne
                if (player.getCurMap().getId().toInt() == 1559 && player.hasItemTemplate(973, 1)) {
                    player.removeByTemplateID(973, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 973);
                    player.learnSpell(370, 1, true, true, true);
                }

			/*
			 * case 92://bonbon try { if(perso.getCandyId() != 0)
			 * SocketManager.send(perso, "OR1"); int t =
			 * World.world.getGameObject(itemID).getTemplate().id;
			 * perso.removeByTemplateID(t, 1); perso.setCandy(t);
			 * SocketManager.GAME_SEND_STATS_PACKET(perso); }catch (e: Exception)
			 * {} break;
			 */

            }
            239 -> {
                //Abrir el interfaz de olvida de hechizo
                player.setExchangeAction(ExchangeAction(ExchangeAction.FORGETTING_SPELL, 0));
                SocketManager.GAME_SEND_FORGETSPELL_INTERFACE('+', player);

            }
            241 -> {
                if (player.getKamas() >= 10
                        && player.getCurMap().getId().toInt() == 6863) {
                    if (player.hasItemTemplate(6653, 1)) {
                        val date = player.getItemTemplate(6653, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                        val timeStamp = (date!!.javaSplit("#")[3]).toLong()
                        if (System.currentTimeMillis() - timeStamp <= 86400000) {
                            SocketManager.GAME_SEND_MESSAGE(player, "Tu ticket es bueno.");
                            return true;
                        } else {
                            SocketManager.GAME_SEND_MESSAGE(player, "Tu ticket está caducado, tienes que comprar otro.");
                            player.removeByTemplateID(6653, 1);
                        }
                    }
                    var rK = player.getKamas() - 10
                    if (rK < 0)
                        rK = 0;
                    player.setKamas(rK);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    val OT = World.world.getObjTemplate(6653)
                    val obj = OT!!.createNewItem(1, false,0)!!
                    if (player.addObjet(obj, true))//Si el jugador no tenía de objeto similar
                        World.world.addGameObject(obj, true);
                    obj.refreshStatsObjet("325#0#0#"
                            + System.currentTimeMillis());
                    Database.getStatics().playerData.update(player);
                    SocketManager.GAME_SEND_Ow_PACKET(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 6653);
                }
            }
            242 -> {
                //Bendición.
                val IdObj2 = (args).toInt()
                if (player.getFight() != null) {
                }
                player.setBenediction(IdObj2);

            }
            243 -> {
                //Maldición.
                val IdObj3 = (args).toInt()
                if (player.getFight() != null) {
                }
                player.setMalediction(IdObj3);

            /** Isla Moon **/
            }
            450 -> {
                //Ortimus
                if (player.getCurMap().getId().toInt() == 1844
                        && player.getKamas() >= 5000
                        && player.hasItemTemplate(363, 5)) {
                    player.removeByTemplateID(363, 5);
                    var rK = player.getKamas() - 5000
                    if (rK < 0)
                        rK = 0;
                    player.setKamas(rK);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    val newObjAdded = World.world.getObjTemplate(998)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 998);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 5 + "~"
                            + 363);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            451 -> {
                //Empleado de el agence Turista
                if (player.getKamas() >= 200
                        && player.getCurMap().getId().toInt() == 436) {
                    var rK = player.getKamas() - 200
                    if (rK < 0)
                        rK = 0;
                    player.setKamas(rK);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    val newObjAdded = World.world.getObjTemplate(1004)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 1004);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            452 -> {
                //Kib Roche
                if (player.hasItemTemplate(1000, 6)
                        && player.hasItemTemplate(1003, 1)
                        && player.hasItemTemplate(1018, 10)
                        && player.hasItemTemplate(998, 1)
                        && player.hasItemTemplate(1002, 1)
                        && player.hasItemTemplate(999, 1)
                        && player.hasItemTemplate(1004, 4)
                        && player.hasItemTemplate(1001, 2)
                        && player.getCurMap().getId().toInt() == 437) {
                    player.removeByTemplateID(1000, 6);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 6 + "~"
                            + 1000);
                    player.removeByTemplateID(1003, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1003);
                    player.removeByTemplateID(1018, 10);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10 + "~"
                            + 1018);
                    player.removeByTemplateID(998, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 998);
                    player.removeByTemplateID(1002, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1002);
                    player.removeByTemplateID(999, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 99);
                    player.removeByTemplateID(1004, 4);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 4 + "~"
                            + 1004);
                    player.removeByTemplateID(1001, 2);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 2 + "~"
                            + 1001);
                    val newObjAdded = World.world.getObjTemplate(6716)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 6716);
                    player.teleport(1701.toShort(), 247);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            453 -> {
                //Kanniboul cuisininer : funcional con los 4 carapaces
                if (player.hasItemTemplate(1010, 1)
                        && player.hasItemTemplate(1011, 1)
                        && player.hasItemTemplate(1012, 1)
                        && player.hasItemTemplate(1013, 1)
                        && player.getCurMap().getId().toInt() == 1714) {
                    player.removeByTemplateID(1010, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1010);
                    player.removeByTemplateID(1011, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1011);
                    player.removeByTemplateID(1012, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1012);
                    player.removeByTemplateID(1013, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1013);
                    player.teleport(1766.toShort(), 332);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            454 -> {
                //máscara kanniboul : funcional
                if (player.hasEquiped(1088) && player.getCurMap().getId().toInt() == 1764) {
                    player.teleport(1765.toShort(), 226);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            455 -> {
                //Issé Heau : peinture negra : funcional
                if (player.hasItemTemplate(1006, 1)
                        && player.hasItemTemplate(1007, 1)
                        && player.hasItemTemplate(1008, 1)
                        && player.hasItemTemplate(1009, 1)
                        && player.getCurMap().getId().toInt() == 1838) {
                    player.removeByTemplateID(1006, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1006);
                    player.removeByTemplateID(1007, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1007);
                    player.removeByTemplateID(1008, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1008);
                    player.removeByTemplateID(1009, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1009);
                    val newObjAdded = World.world.getObjTemplate(1086)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 1086);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            456 -> {
                //Obtention del máscara kanniboul : funcional
                if (player.hasItemTemplate(1014, 1)
                        && player.hasItemTemplate(1015, 1)
                        && player.hasItemTemplate(1016, 1)
                        && player.hasItemTemplate(1017, 1)
                        && player.hasItemTemplate(1086, 1)
                        && player.getCurMap().getId().toInt() == 425) {
                    player.removeByTemplateID(1014, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1014);
                    player.removeByTemplateID(1015, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1015);
                    player.removeByTemplateID(1016, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1016);
                    player.removeByTemplateID(1017, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1017);
                    player.removeByTemplateID(1086, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 1086);
                    val newObjAdded = World.world.getObjTemplate(1088)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true);
                        player.addObjet(newObjAdded);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 1088);

                    val quest = World.world.getNPCQuestion(577)
                    if (quest == null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(player.getGameClient());
                        player.setExchangeAction(null);
                        return true;
                    }
                    try {
                        SocketManager.GAME_SEND_QUESTION_PACKET(player.getGameClient(), quest.parse(player));
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "14|43");
                }

            }
            457 -> {
                //Venta ticket éle moon
                if (player.getKamas() >= 1000
                        && player.getCurMap().getId().toInt() == 1014) {
                    player.setKamas(player.getKamas() - 1000);
                    val newObjAdded11 = World.world.getObjTemplate(1089)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                        World.world.addGameObject(newObjAdded11, true);
                        player.addObjet(newObjAdded11);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 1089);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                }
            /** Fin Isla Moon **/

            /** Mazmorra Condición **/
            }
            500 -> {
                // Mazmorra Bouftou : Recompensa.
                if (player.getCurMap().getId().toInt() != 2084)
                    return true;
                player.teleport(1856.toShort(), 226);
                val newObjAdded = World.world.getObjTemplate(1728)!!.createNewItem(1, false,0)!!
                if (!player.addObjetSimiler(newObjAdded, true, -1)) {
                    World.world.addGameObject(newObjAdded, true);
                    player.addObjet(newObjAdded);
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                        + 1728);

            }
            501 -> {
                // Mazmorra Bwork : Recompensa.
                if (player.getCurMap().getId().toInt() != 9767)
                    return true;
                player.teleport(9470.toShort(), 198);
                val newObjAdded1 = World.world.getObjTemplate(8000)!!.createNewItem(1, false,0)!!
                if (!player.addObjetSimiler(newObjAdded1, true, -1)) {
                    World.world.addGameObject(newObjAdded1, true);
                    player.addObjet(newObjAdded1);
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                        + 8000);

            }
            502 -> {
                //Entré Mazmorra Cawotte
                if (player.hasEquiped(969) && player.hasEquiped(970)
                        && player.hasEquiped(971)
                        && player.getCurMap().getId().toInt() == 1781) {
                    player.teleport(1783.toShort(), 114);
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(player, "114;");
                }

            }
            503 -> {
                //Salida Mazmorra Cawotte
                if (player.getCurMap().getId().toInt() != 1795)
                    return true;
                if (player.hasItemTemplate(969, 1)
                        && player.hasItemTemplate(970, 1)
                        && player.hasItemTemplate(971, 1)) {
                    player.removeByTemplateID(969, 1);
                    player.removeByTemplateID(970, 1);
                    player.removeByTemplateID(971, 1);
                    val newObjAdded11 = World.world.getObjTemplate(972)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                        World.world.addGameObject(newObjAdded11, true);
                        player.addObjet(newObjAdded11);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 972);
                    player.teleport(1781.toShort(), 227);
                }

            }
            504 -> {
                //Salida Mazmorra Koulosse
                if (player.getCurMap().getId().toInt() == 9717) {
                    var type111 = 0
                    try {
                        type111 = (args).toInt();
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                    if (type111 == 1) {
                        val newObjAdded11 = World.world.getObjTemplate(7890)!!.createNewItem(1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                            World.world.addGameObject(newObjAdded11, true);
                            player.addObjet(newObjAdded11);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + 7890);
                    }
                    if (type111 == 2) {
                        val newObjAdded11 = World.world.getObjTemplate(7889)!!.createNewItem(1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                            World.world.addGameObject(newObjAdded11, true);
                            player.addObjet(newObjAdded11);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + 7889);
                    }
                    if (type111 == 3) {
                        val newObjAdded11 = World.world.getObjTemplate(7888)!!.createNewItem(1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                            World.world.addGameObject(newObjAdded11, true);
                            player.addObjet(newObjAdded11);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + 7888);
                    }
                    if (type111 == 4) {
                        val newObjAdded11 = World.world.getObjTemplate(7887)!!.createNewItem(1, false,0)!!
                        if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                            World.world.addGameObject(newObjAdded11, true);
                            player.addObjet(newObjAdded11);
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + 7887);
                    }
                    player.teleport(8905.toShort(), 431);
                }

            }
            505 -> {
                //Learn hechizo Apprivoisement
                if (player.getCurMap().getId().toInt() == 9717) {
                    if (player.hasItemTemplate(7904, 50)
                            && player.hasItemTemplate(7903, 50)) {
                        player.removeByTemplateID(7904, 50);
                        player.removeByTemplateID(7903, 50);
                        player.learnSpell(414, 1, true, true, true);
                    }
                }

            }
            506 -> {
                //Entré Mazmorra Koulosse
                if (player.getCurMap().getId().toInt() == 8905
                        && player.getCurCell()!!.id == 213) {
                    if (player.hasItemTemplate(7908, 1)) {
                        player.removeByTemplateID(7908, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7908);
                        player.teleport(8950.toShort(), 408);
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "No tienes la llave necesaria.");
                    }
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "No estás delante del PNJ.");
                }

            }
            507 -> {
                //Mazmorra Helada
                var type3 = 0
                if (player.getCurMap().getId().toInt() == 6823) {
                    try {
                        type3 = (args).toInt();
                        if (type3 < 6) {
                            if (player.hasItemTemplate(2433, 15)
                                    && player.hasItemTemplate(2432, 15)
                                    && player.hasItemTemplate(2431, 15)
                                    && player.hasItemTemplate(2430, 15)) {
                                type3 = 6;
                            } else if (player.hasItemTemplate(2433, 10)
                                    && player.hasItemTemplate(2432, 10)
                                    && player.hasItemTemplate(2431, 10)
                                    && player.hasItemTemplate(2430, 10)) {
                                type3 = 5;
                            }
                        }
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                    when (type3) {
                        1 -> {
                            //Hierbabuena -> 2433
                            if (player.hasItemTemplate(2433, 10)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6834.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos de Menta.");
                            }
                        }
                        2 -> {
                            //Fraise -> 2432
                            if (player.hasItemTemplate(2432, 10)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6833.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos de Fresa.");
                            }
                        }
                        3 -> {
                            //Citron -> 2431
                            if (player.hasItemTemplate(2431, 10)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6832.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos de Limón.");
                            }
                        }
                        4 -> {
                            //Azul -> 2430
                            if (player.hasItemTemplate(2430, 10)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6831.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos de Azul.");
                            }
                        }
                        5 -> {
                            //Helada x10 => 2433,2432,2431,2430
                            if (player.hasItemTemplate(2433, 10)
                                    && player.hasItemTemplate(2432, 10)
                                    && player.hasItemTemplate(2431, 10)
                                    && player.hasItemTemplate(2430, 10)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6835.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos para combatir 2 gelatinas reales.");
                            }
                        }
                        6 -> {
                            //Hierbabuena -> 2433
                            if (player.hasItemTemplate(2433, 15)
                                    && player.hasItemTemplate(2432, 15)
                                    && player.hasItemTemplate(2431, 15)
                                    && player.hasItemTemplate(2430, 15)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2433) + "~"
                                        + 2433);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2432) + "~"
                                        + 2432);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2431) + "~"
                                        + 2431);
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                        + player.getNbItemTemplate(2430) + "~"
                                        + 2430);
                                player.removeByTemplateID(2430, player.getNbItemTemplate(2430));
                                player.removeByTemplateID(2431, player.getNbItemTemplate(2431));
                                player.removeByTemplateID(2432, player.getNbItemTemplate(2432));
                                player.removeByTemplateID(2433, player.getNbItemTemplate(2433));
                                player.teleport(6836.toShort(), 422);
                            } else {
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes el número correcto de charcos para combatir 4 gelatinas reales.");
                            }
                        }
                    }
                }

            }
            508 -> {
                //Mazmorra Kitsoune : Recompensa
                if (player.getCurMap().getId().toInt() == 8317) {
                    player.teleport(8236.toShort(), 370);
                    val newObjAdded11 = World.world.getObjTemplate(7415)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                        World.world.addGameObject(newObjAdded11, true);
                        player.addObjet(newObjAdded11);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 7415);
                }

            }
            509 -> {
                //Mazmorra Bworker : Recompensa
                player.teleport(4786.toShort(), 300);
                val newObjAdded11 = World.world.getObjTemplate(6885)!!.createNewItem(1, false,0)!!
                if (!player.addObjetSimiler(newObjAdded11, true, -1)) {
                    World.world.addGameObject(newObjAdded11, true);
                    player.addObjet(newObjAdded11);
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                        + 6885);
                val newObjAdded12 = World.world.getObjTemplate(8388)!!.createNewItem(1, false,0)!!
                if (!player.addObjetSimiler(newObjAdded12, true, -1)) {
                    World.world.addGameObject(newObjAdded12, true);
                    player.addObjet(newObjAdded12);
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                        + 8388);

            }
            510 -> {
                //Ficha Bwroker Vs Paquete
                if (player.getCurMap().getId().toInt() == 3373
                        && player.hasItemTemplate(6885, 1)) {
                    player.removeByTemplateID(6885, 1);
                    val newObjAdded121 = World.world.getObjTemplate(6887)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded121, true, -1)) {
                        World.world.addGameObject(newObjAdded121, true);
                        player.addObjet(newObjAdded121);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 6885);
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 6887);
                }

            }
            511 -> {
                //Regalo Bworker
                val cadeau = Loterie.getCadeauBworker()
                val newObjAdded121 = World.world.getObjTemplate(cadeau)!!.createNewItem(1, false,0)!!
                if (!player.addObjetSimiler(newObjAdded121, true, -1)) {
                    World.world.addGameObject(newObjAdded121, true);
                    player.addObjet(newObjAdded121);
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                        + cadeau);

            }
            512 -> {
                //Rata Blanco : Recompensa
                if (player.getCurMap().getId().toInt() == 10213) {
                    player.teleport(6536.toShort(), 273);
                    val newObjAdded111 = World.world.getObjTemplate(8476)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded111, true, -1)) {
                        World.world.addGameObject(newObjAdded111, true);
                        player.addObjet(newObjAdded111);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 8476);
                }

            }
            513 -> {
                //Rata negro : Recompensa
                if (player.getCurMap().getId().toInt() == 10199) {
                    player.teleport(6738.toShort(), 213);
                    val newObjAdded111 = World.world.getObjTemplate(8477)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded111, true, -1)) {
                        World.world.addGameObject(newObjAdded111, true);
                        player.addObjet(newObjAdded111);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 8477);
                }

            }
            514 -> {
                //Splinter Celda : Entré
                if (player.getCurMap().getId().toInt() == 9638
                        && player.hasItemTemplate(8476, 1)
                        && player.hasItemTemplate(8477, 1)) {
                    player.teleport(10141.toShort(), 448);
                    player.removeByTemplateID(8476, 1);
                    player.removeByTemplateID(8477, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 8476);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 8477);
                }

            }
            515 -> {
                //Recompensa Pandikaze
                if (player.getCurMap().getId().toInt() == 8497) {
                    player.teleport(8167.toShort(), 252);
                    val newObjAdded111 = World.world.getObjTemplate(7414)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded111, true, -1)) {
                        World.world.addGameObject(newObjAdded111, true);
                        player.addObjet(newObjAdded111);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 7414);
                }

            }
            516 -> {
                //Chenil compra poudre eniripsa
                if (player.getCurMap().getId().toInt() == 1140
                        && player.getKamas() >= 1000) {
                    val newObjAdded111 = World.world.getObjTemplate(2239)!!.createNewItem(1, false,0)!!
                    if (!player.addObjetSimiler(newObjAdded111, true, -1)) {
                        World.world.addGameObject(newObjAdded111, true);
                        player.addObjet(newObjAdded111);
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~"
                            + 2239);
                }

            }
            517 -> {
                //Entrada mazmorra mascota 9052,268 - O: 7 - Transformation mazmorra abra
                val mapId = (args.javaSplit(";")[0].javaSplit(",")[0]).toInt();
                val cellId = (args.javaSplit(";")[0].javaSplit(",")[1]).toInt()
                val mapSecu = (args.javaSplit(";")[1]).toInt()
                val id = (args.javaSplit(";")[2]).toInt()
                if (player.getCurMap().getId().toInt() != mapSecu)
                    return true;
                if (player.getCurMap().getId().toInt() == 9052) {
                    if (player.getCurCell()!!.id != 268
                            || player.get_orientation() != 7)
                        return true;
                    if (!player.hasItemType(90)) {
                        SocketManager.GAME_SEND_MESSAGE(player, "No tienes fantasma de mascota.");
                        return true;
                    }
                }
                player.teleport(mapId.toShort(), cellId);
                player.setFullMorph(id, false, false);

            }
            518 -> {
                //Démorph + TP : Mazmorra abra, mascota
                val mapId = (args.javaSplit(";")[0].javaSplit(",")[0]).toInt();
                val cellId = (args.javaSplit(";")[0].javaSplit(",")[1]).toInt();
                val mapSecu = (args.javaSplit(";")[1]).toInt();
                if (player.getCurMap().getId().toInt() != mapSecu)
                    return true;
                player.unsetFullMorph();
                player.teleport(mapId.toShort(), cellId);

            }
            519 -> {
                //Mazmorra Gruta Hesque, Arche, Rasboul, Tynril
                val mapId = (args.javaSplit(";")[0].javaSplit(",")[0]).toInt();
                val cellId = (args.javaSplit(";")[0].javaSplit(",")[1]).toInt();
                val mapSecu = (args.javaSplit(";")[1]).toInt();
                if (player.getCurMap().getId().toInt() != mapSecu)
                    return true;
                var obj1 = World.world.getObjTemplate((args.javaSplit(";")[2]).toInt())!!.createNewItem(1, false,0)
                if (obj1 != null)
                    if (player.addObjet(obj1, true))
                        World.world.addGameObject(obj1, true);
                player.send("Im021;1~" + args.javaSplit(";")[2]);
                obj1 = World.world.getObjTemplate((args.javaSplit(";")[3]).toInt())!!.createNewItem(1, false,0);
                if (obj1 != null)
                    if (player.addObjet(obj1, true))
                        World.world.addGameObject(obj1, true);
                player.send("Im021;1~" + args.javaSplit(";")[3]);
                player.teleport(mapId.toShort(), cellId);

            }
            520 -> {
                //Dj pandikaze
                if (player.getCurMap().getId().toInt() != 8497)
                    return true;

                val obj1 = World.world.getObjTemplate(7414)!!.createNewItem(1, false,0);
                if (player.addObjet(obj1!!, true))
                    World.world.addGameObject(obj1, true);
                player.send("Im021;1~7414");
                if (!player.getEmotes().contains(15)) {
                    val obj1 = World.world.getObjTemplate(7413)!!.createNewItem(1, false,0);
                    if (player.addObjet(obj1!!, true))
                        World.world.addGameObject(obj1, true);
                    player.send("Im021;1~7413");
                }

                player.teleport(8167.toShort(), 252);

            }
            521 -> {
                //Echange llave skeunk
                if (player.getCurMap().getId().toInt() != 9248)
                    return true;

                if (player.hasItemTemplate(7887, 1) && player.hasItemTemplate(7888, 1) && player.hasItemTemplate(7889, 1) && player.hasItemTemplate(7890, 1)) {
                    player.removeByTemplateID(7887, 1);
                    player.removeByTemplateID(7888, 1);
                    player.removeByTemplateID(7889, 1);
                    player.removeByTemplateID(7890, 1);
                    player.send("Im022;1~7887");
                    player.send("Im022;1~7888");
                    player.send("Im022;1~7889");
                    player.send("Im022;1~7890");

                    val obj1 = World.world.getObjTemplate(8073)!!.createNewItem(1, false,0);
                    if (player.addObjet(obj1!!, true))
                        World.world.addGameObject(obj1, true);
                    player.send("Im021;1~8073");
                } else {
                    player.send("Im119|45");
                }

            }
            522 -> {
                //Péki péki
                if (player.getCurMap().getId().toInt() != 8349)
                    return true;

                val obj1 = World.world.getObjTemplate(6978)!!.createNewItem(1, false,0);
                if (player.addObjet(obj1!!, true))
                    World.world.addGameObject(obj1, true);
                player.send("Im021;1~6978");
                player.teleport(8467.toShort(), 227);

            }
            523 -> {
                //Cawotte vs hechizo
                if (player.getCurMap().getId().toInt() != 1779)
                    return true;
                if(client == null) return true;

                if (player.hasItemTemplate(361, 100)) {
                    player.removeByTemplateID(361, 100);
                    player.send("Im022;100~361");
                    player.learnSpell(367, 1, true, true, true);

                    val quest = World.world.getNPCQuestion(473)
                    if (quest == null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        return true;
                    }
                    SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                    return false;
                } else {
                    player.send("Im14");
                }

            }
            524 -> {
                //Respuesta Maestro corbac
                if(client == null) return true;
                val qID = Monster.MobGroup.MAITRE_CORBAC.check()
                val quest = World.world.getNPCQuestion(qID)
                if (quest == null) {
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                    player.setExchangeAction(null);
                    return true;
                }
                SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                return false;

            }
            525 -> {
                //EndFight Acción Maestro Corbac
                val group = player.hasMobGroup()

                val split = args.javaSplit(";");

                for (mb in group.mobs.values) {
                    when (mb.template.id) {
                        289 -> {
                            player.teleport(9604.toShort(), 403);
                            return true;
                        }
                        819 -> {
                            player.teleport((split[0].javaSplit(",")[0]).toShort(), (split[0].javaSplit(",")[1]).toInt());
                            return true;
                        }
                        820 -> {
                            player.teleport((split[1].javaSplit(",")[0]).toShort(), (split[1].javaSplit(",")[1]).toInt());
                            return true;
                        }
                    }
                }

            }
            526 -> {
                //Fin mazmorra maestro corbac
                if (player.getCurMap().getId().toInt() != 9604)
                    return true;

                val obj1 = World.world.getObjTemplate(7703)!!.createNewItem(1, false,0);
                if (player.addObjet(obj1!!, true))
                    World.world.addGameObject(obj1, true);
                player.send("Im021;1~7703");
                player.teleport(2985.toShort(), 279);

            }
            527 -> {
                //Mazmorra arenado fin
                if (player.getCurMap().getId().toInt() != 10165)
                    return true;

                player.addStaticEmote(19);
                player.teleport(10155.toShort(), 210);
            }
            528 -> {
                // Gladiatroll : Recompensa.
                if(feature.gladiatrool.GladiaRuntime.enabled()) {
                    feature.gladiatrool.GladiaRuntime.exit(player,false);return true;
                }
                val nbjeton = (args).toInt()
                if (!Constant.isInGladiatorDonjon(player.getCurMap().getId().toInt()) && player.getCurMap().getId().toInt() != 15080)
                    return true;
                player.unsetFullMorph();
                player.teleport(3451.toShort(), 267);
                player.setPdv(player.getMaxPdv());
                if(nbjeton>0){
                    val Jetons = World.world.getObjTemplate(16000)!!.createNewItem(nbjeton, false,0)!!
                    if (player.addObjet(Jetons, true))
                        World.world.addGameObject(Jetons, true);

                    SocketManager.GAME_SEND_Im_PACKET(player, "021;"+ nbjeton + "~" + 16000);
                }

                if(nbjeton==1250){
                    val medals = World.world.getObjTemplate(16001)!!.createNewItem(1, false,0)!!
                    if (player.addObjet(medals, true))
                        World.world.addGameObject(medals, true);

                    SocketManager.GAME_SEND_Im_PACKET(player, "021;"+ 1 + "~" + 16001);
                }
            }
            964 -> {
                //Firmar el registre
                if(client == null) return true;
                if (player.getCurMap().getId().toInt() != 10255)
                    return true;
                if (player.get_align().toInt() != 1 && player.get_align().toInt() != 2)
                    return true;
                if (player.hasItemTemplate(9487, 1)) {
                    val date = player.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date!!).toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) // 14 días
                    {
                        return true;
                    } else {
                        player.removeByTemplateID(9487, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9487);
                    }
                }

                if (player.hasItemTemplate(9811, 1)) // Formulaire de neutralité
                {
                    player.removeByTemplateID(9811, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9811);
                    player.modifAlignement(0);
                } else if (player.hasItemTemplate(9812, 1)) // Formulaire de désertion
                {
                    if (player.hasItemTemplate(9488, 1)) {
                        player.removeByTemplateID(9488, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9488);
                        player.modifAlignement(1);
                    } else if (player.hasItemTemplate(9489, 1)) {
                        player.removeByTemplateID(9489, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9489);
                        player.modifAlignement(2);
                    }
                    player.removeByTemplateID(9812, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9812);
                }

                val t2 = World.world.getObjTemplate(9487)
                val obj2 = t2!!.createNewItem(1, false,0)!!
                obj2.refreshStatsObjet("325#0#0#"
                        + System.currentTimeMillis());
                if (player.addObjet(obj2, false)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj2.getTemplate().id);
                    World.world.addGameObject(obj2, true);
                }

                val quest = World.world.getNPCQuestion((args).toInt());
                if (quest == null) {
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                    player.setExchangeAction(null);
                    return true;
                }
                try {
                    SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                    return false;
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            965 -> {
                //Firmar el document oficial
                if(client == null) return true;
                if (player.getCurMap().getId().toInt() != 10255)
                    return true;
                if (player.get_align().toInt() != 1 && player.get_align().toInt() != 2)
                    return true;
                if (player.hasItemTemplate(9487, 1)) {
                    val date = player.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date!!).toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) // 14 días
                    {
                        return true;
                    }
                }

                val next = false
                if (player.hasItemTemplate(9811, 1)) // Formulaire de neutralité
                {
                    val next = true;
                } else if (player.hasItemTemplate(9812, 1)) // Formulaire de désertion
                {
                    var idTemp = -1
                    if (player.get_align().toInt() == 2) // Brak, así que pasar bont
                        idTemp = 9488;
                    else
                        idTemp = 9489;

                    val t = World.world.getObjTemplate(idTemp)
                    val obj = t!!.createNewItem(1, false,0)!!
                    obj.refreshStatsObjet("325#0#0#"
                            + System.currentTimeMillis());
                    if (player.addObjet(obj, false)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj.getTemplate().id);
                        World.world.addGameObject(obj, true);
                    }
                    val next = true;
                }

                if (next) {
                    val quest = World.world.getNPCQuestion((args).toInt());
                    if (quest == null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        return true;
                    }
                    try {
                        SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                        return false;
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                }

            }
            963 -> {
                //Formulaire de désertion
                if(client == null) return true;
                if (player.getCurMap().getId().toInt() != 10255)
                    return true;
                if (player.get_align().toInt() != 1 && player.get_align().toInt() != 2)
                    return true;
                if (player.hasItemTemplate(9487, 1)) {
                    val date = player.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date!!).toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) // 14 días
                    {
                        return true;
                    }
                }

                val t2 = World.world.getObjTemplate(9812);
                val obj2 = t2!!.createNewItem(1, false,0);
                obj2!!.refreshStatsObjet("325#0#0#"
                        + System.currentTimeMillis());
                if (player.addObjet(obj2, false)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj2.getTemplate().id);
                    World.world.addGameObject(obj2, true);
                }

                val quest = World.world.getNPCQuestion((args).toInt());
                if (quest == null) {
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                    player.setExchangeAction(null);
                    return true;
                }
                try {
                    SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                    return false;
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            966 -> {
                //Formulaire de neutralité
                if(client == null) return true;
                if (player.getCurMap().getId().toInt() != 10255)
                    return true;
                if (player.get_align().toInt() != 1 && player.get_align().toInt() != 2)
                    return true;
                if (player.hasItemTemplate(9487, 1)) {
                    val date = player.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    val timeStamp = (date!!).toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) // 14 días
                    {
                        return true;
                    }
                }

                var kamas = 256000
                if (player.getALvl() <= 10)
                    kamas = 500;
                else if (player.getALvl() <= 20)
                    kamas = 1000;
                else if (player.getALvl() <= 30)
                    kamas = 2000;
                else if (player.getALvl() <= 40)
                    kamas = 4000;
                else if (player.getALvl() <= 50)
                    kamas = 8000;
                else if (player.getALvl() <= 60)
                    kamas = 16000;
                else if (player.getALvl() <= 70)
                    kamas = 32000;
                else if (player.getALvl() <= 80)
                    kamas = 64000;
                else if (player.getALvl() <= 90)
                    kamas = 128000;
                else if (player.getALvl() <= 100)
                    kamas = 256000;

                if (player.getKamas() < kamas) {
                    SocketManager.GAME_SEND_MESSAGE_SERVER(player, "10|" + kamas);
                    return true;
                } else {
                    player.setKamas(player.getKamas() - kamas);
                    SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "046;" + kamas);

                    if (player.hasItemTemplate(9811, 1)) {
                        player.removeByTemplateID(9811, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 9811);
                    }

                    val t = World.world.getObjTemplate(9811)
                    val obj = t!!.createNewItem(1, false,0)!!
                    obj.refreshStatsObjet("325#0#0#"
                            + System.currentTimeMillis());
                    if (player.addObjet(obj, false)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj.getTemplate().id);
                        World.world.addGameObject(obj, true);
                    }

                    val quest = World.world.getNPCQuestion((args).toInt());
                    if (quest == null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        return true;
                    }
                    try {
                        SocketManager.GAME_SEND_QUESTION_PACKET(client, quest.parse(player));
                        return false;
                    } catch (e: Exception) {
                        log.error("Error en apply", e);
                    }
                }

            }
            967 -> {
                //Aprender manitas
                if(client == null) return true;
                if (player.getCurMap().getId().toInt() != 8736 && player.getCurMap().getId().toInt() != 8737) return true;

                val job = World.world.getMetier(65)
                if (job == null) return true;

                if (player.getMetierByID(job.id) != null) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "111");
                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                    player.setExchangeAction(null);
                    player.setIsOnDialogAction(-1);
                    return true;
                }

                

                
                    if (player.hasItemTemplate(459, 20) && player.hasItemTemplate(7657, 15)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 20 + "~" + 459);
                        player.removeByTemplateID(459, 20);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 15 + "~" + 7657);
                        player.removeByTemplateID(7657, 15);
                        player.learnJob(job);
                        SocketManager.GAME_SEND_QUESTION_PACKET(client, "3153|4840");
                        return false;
                    } else {
                        SocketManager.GAME_SEND_QUESTION_PACKET(client, "3151|4840");
                        return false;
                    }
                
            }
            968 -> {
                //Fin de mazmorra toror & tot
                if (player.getCurMap().getId().toInt() == 9877
                        || player.getCurMap().getId().toInt() == 9881) {
                    player.teleport(9538.toShort(), 186);
                }

            }
            969 -> {
                //Transformation mazmorra abra & CM
                if (player.getCurMap().getId().toInt() == 8715) // Abra
                {
                    player.teleport(8716.toShort(), 366);
                    player.setFullMorph(11, false, false);
                } else if (player.getCurMap().getId().toInt() == 9120) // CM
                {
                    player.teleport(9121.toShort(), 69);
                    player.setFullMorph(11, false, false);
                }

            }
            970 -> {
                //Démorph + TP : Mazmorra abra & CM
                if (player.getCurMap().getId().toInt() == 8719) // Abra
                {
                    player.unsetFullMorph();
                    player.teleport(10154.toShort(), 335);
                } else if (player.getCurMap().getId().toInt() == 9123) // CM
                {
                    player.unsetFullMorph();
                    player.teleport(9125.toShort(), 71);
                }

            }
            971 -> {
                //Entrada del mazmorra dragoeufs
                if (player.getCurMap().getId().toInt() == 9788) {
                    val key0 = player.hasItemTemplate(8342, 1) && player.hasItemTemplate(8343, 1)
                    var key1 = false
                    var key2 = false
                    if (key0 || player.hasItemTemplate(10207, 1)) {

                        if(player.hasItemTemplate(10207, 1)) {
                            val stats = player.getItemTemplate(10207)!!.getTxtStat().get(Constant.STATS_NAME_DJ)
                            for (key in stats!!.javaSplit(",")) {
                                val id = (key).toInt(16);
                                if (id == 8342) key1 = true;
                                if (id == 8343) key2 = true;
                            }

                            if(key1 && key2){
                                val replace1 = Integer.toHexString(8342)
                                val replace2 = Integer.toHexString(8343)
                                var newStats = ""
                                for (i in stats.javaSplit(",")) {
                                    if (!i.equals(replace1) || !i.equals(replace2))
                                        newStats += if (newStats.isEmpty()) i else "," + i
                                }
                                player.getItemTemplate(10207)!!.getTxtStat().remove(Constant.STATS_NAME_DJ);
                                player.getItemTemplate(10207)!!.getTxtStat().put(Constant.STATS_NAME_DJ, newStats);
                                SocketManager.GAME_SEND_UPDATE_ITEM(player, player.getItemTemplate(10207)!!);
                            }
                        }
                        if(key0 && (!key1 || !key2)) {
                            player.removeByTemplateID(8342, 1);
                            player.removeByTemplateID(8343, 1);
                        }
                        if(key0 || (key1 && key2)) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 8342);
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 8343);
                            player.teleport(10098.toShort(), 407);
                            return true;
                        }
                    }
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "119");

            }
            972 -> {
                //Salir del mazmorra skeunk con el trousseau
                if (player.getCurMap().getId().toInt() != 8978)
                    return true;
                if (!player.hasItemTemplate(7935, 1))
                    return true;
                if (!player.hasItemTemplate(7936, 1))
                    return true;
                if (!player.hasItemTemplate(7937, 1))
                    return true;
                if (!player.hasItemTemplate(7938, 1))
                    return true;

                var key0 = false
                if(player.hasItemTemplate(10207, 1)) {
                    val stats = player.getItemTemplate(10207)!!.getTxtStat().get(Constant.STATS_NAME_DJ)
                    for (key in stats!!.javaSplit(",")) {
                        if ((key).toInt(16) == 8073) key0 = true;
                    }

                    if(key0){
                        val replace = Integer.toHexString(8073)
                        var newStats = ""
                        for (i in stats.javaSplit(",")) {
                            if (!i.equals(replace))
                                newStats += if (newStats.isEmpty()) i else "," + i
                        }
                        player.getItemTemplate(10207)!!.getTxtStat().remove(Constant.STATS_NAME_DJ);
                        player.getItemTemplate(10207)!!.getTxtStat().put(Constant.STATS_NAME_DJ, newStats);
                        SocketManager.GAME_SEND_UPDATE_ITEM(player, player.getItemTemplate(10207)!!);
                    }
                } else return true;

                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7935);
                player.removeByTemplateID(7935, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7936);
                player.removeByTemplateID(7936, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7937);
                player.removeByTemplateID(7937, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7938);
                player.removeByTemplateID(7938, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 8073);

                val obj = World.world.getObjTemplate(8072)!!.createNewItem(1, false,0)!!

                if (player.addObjet(obj, false)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj.getTemplate().id);
                    World.world.addGameObject(obj, true);
                }

                player.teleport(9503.toShort(), 357);

            }
            973 -> {
                //Salir del mazmorra skeunk con la llave
                if (player.getCurMap().getId().toInt() != 8978)
                    return true;
                if (!player.hasItemTemplate(7935, 1))
                    return true;
                if (!player.hasItemTemplate(7936, 1))
                    return true;
                if (!player.hasItemTemplate(7937, 1))
                    return true;
                if (!player.hasItemTemplate(7938, 1))
                    return true;
                if (!player.hasItemTemplate(8073, 1))
                    return true;

                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7935);
                player.removeByTemplateID(7935, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7936);
                player.removeByTemplateID(7936, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7937);
                player.removeByTemplateID(7937, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 7938);
                player.removeByTemplateID(7938, 1);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 8073);
                player.removeByTemplateID(8073, 1);

                val dofus = World.world.getObjTemplate(8072)
                val obj = dofus!!.createNewItem(1, false,0)!!
                if (player.addObjet(obj, false)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj.getTemplate().id);
                    World.world.addGameObject(obj, true);
                }

                player.teleport(9503.toShort(), 357);

            }
            974 -> {
                //Hechizo boomerang perfide
                if (player.getCurMap().getId().toInt() != 8978)
                    return true;
                if (!player.hasItemTemplate(8075, 10))
                    return true;
                if (!player.hasItemTemplate(8076, 10))
                    return true;
                if (!player.hasItemTemplate(8077, 10))
                    return true;
                if (!player.hasItemTemplate(8064, 10))
                    return true;
                if (player.hasSpell(364))
                    return true;

                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10 + "~"
                        + 8075);
                player.removeByTemplateID(8075, 10);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10 + "~"
                        + 8076);
                player.removeByTemplateID(8076, 10);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10 + "~"
                        + 8077);
                player.removeByTemplateID(8077, 10);
                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 10 + "~"
                        + 8064);
                player.removeByTemplateID(8064, 10);

                player.learnSpell(364, 1, true, true, true);

            }
            975 -> {
                //Entrada sala skeunk
                if (player.getCurMap().getId().toInt() != 8973)
                    return true;
                if (!player.hasItemTemplate(7935, 1) || !player.hasItemTemplate(7936, 1) || !player.hasItemTemplate(7937, 1) || !player.hasItemTemplate(7938, 1))
                    return true;

                player.teleport(8977.toShort(), 448);
            }
            976 -> {
                //Téléportation en Minotoror
                try {
                    if (player.getCurMap().getId().toInt() != 9557)
                        return true;
                    if (!player.hasItemTemplate(8305, 1))
                        return true;
                    if (!player.hasItemTemplate(8306, 1))
                        return true;
                    if (!player.hasItemTemplate(7924, 1))
                        return true;

                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 8305);
                    player.removeByTemplateID(8305, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 8306);
                    player.removeByTemplateID(8306, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~"
                            + 7924);
                    player.removeByTemplateID(7924, 1);

                    player.teleport(9880.toShort(), 399);
                } catch (e: Exception) {
                    return true;
                }

            }
            977 -> {
                //Téléportation en sala de losas Toror
                try {
                    when (player.getCurMap().getId().toInt()) {
                        9553, 9554, 9555, 9556, 9557, 9558, 9559, 9560, 9561, 9562, 9563, 9564, 9565, 9566, 9567, 9568, 9569, 9570, 9571, 9572, 9573, 9574, 9575, 9576, 9577 -> {
                            player.teleport(9876.toShort(), 287);
                        }
                    }
                } catch (e: Exception) {
                    return true;
                }

            }
            978 -> {
                //Téléportation en sala de losas DC
                try {
                    when (player.getCurMap().getId().toInt()) {
                        9372, 9384, 9380, 9381, 9382, 9383, 9393, 9374, 9394, 9390, 9391, 9392, 9373, 9389, 9385, 9386, 9387, 9388, 9371, 9375, 9376, 9377, 9378, 9379 -> {
                            player.teleport(9396.toShort(), 387);
                        }
                    }
                } catch (e: Exception) {
                    return true;
                }
            }
            979 -> {
                //Téléportation labyrinth DC
                try {
                    val newMapID = (args.split(",".toRegex(), 2)[0]).toShort()
                    val newMap = World.world.getMap(newMapID)
                    val newCellID = (args.split(",".toRegex(), 2)[1]).toInt()
                    val curCase = player.getCurCell()
                    val curMap = player.getCurMap()
                    val idCurCase = curCase!!.id
                    if (idCurCase < 52 || idCurCase > 412) // Se sube o se baja
                    {
                        player.teleportLaby(newMapID, newCellID);
                        TimerWaiter.addNext({
                            PigDragon.close(curMap, curCase);
                            PigDragon.close(newMap, PigDragon.getDownCell(newMap));
                            PigDragon.close(newMap, PigDragon.getUpCell(newMap));
                            PigDragon.open(newMap, PigDragon.getRightCell(newMap));
                            PigDragon.open(newMap, PigDragon.getLeftCell(newMap));
                        }, 1000, TimeUnit.MILLISECONDS);
                    } else if (idCurCase == 262 || idCurCase == 320 || idCurCase == 144 || idCurCase == 216 || idCurCase == 231 || idCurCase == 274) // A izquierda o a derecha
                    {
                        player.teleportLaby(newMapID, newCellID);

                        TimerWaiter.addNext({
                            PigDragon.close(curMap, curCase);
                            PigDragon.close(newMap, PigDragon.getLeftCell(newMap));
                            PigDragon.close(newMap, PigDragon.getRightCell(newMap));
                            PigDragon.open(newMap, PigDragon.getUpCell(newMap));
                            PigDragon.open(newMap, PigDragon.getDownCell(newMap));
                        }, 1000, TimeUnit.MILLISECONDS);
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "Esta puerta no es funcional. Reporta el mapa y la puerta en el foro.");
                        return true;
                    }
                } catch (e: Exception) {
                    return true;
                }

            }
            980 -> {
                // téléportation con mapsecu, y dos itemssecu eliminados : mazmorra dc
                try {
                    val mapId = (args.javaSplit(",")[0]).toInt();
                    val cellId = (args.javaSplit(",")[1]).toInt();
                    val item = (args.javaSplit(",")[2]).toInt()
                    val item2 = (args.javaSplit(",")[3]).toInt()
                    val mapSecu = (args.javaSplit(",")[4]).toInt();

                    if (player.getCurMap().getId().toInt() != mapSecu)
                        return true;
                    if (!player.hasItemTemplate(item, 1) && !player.hasItemTemplate(item2, 1))
                        return true;

                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item);
                    player.removeByTemplateID(item, 1);
                    SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item2);
                    player.removeByTemplateID(item2, 1);
                    player.teleport(mapId.toShort(), cellId);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            981 -> {
                // téléportation con mapsecu y itemsecu : mazmorra dc
                try {
                    val mapId = (args.javaSplit(",")[0]).toInt();
                    val cellId = (args.javaSplit(",")[1]).toInt();
                    val item = (args.javaSplit(",")[2]).toInt()
                    val mapSecu = (args.javaSplit(",")[3]).toInt();

                    if (player.getCurMap().getId().toInt() != mapSecu)
                        return true;

                    if (!player.hasItemTemplate(item, 1))
                        return true;

                    player.teleport(mapId.toShort(), cellId);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            982 -> {
                // Muerte
                try {
                    player.setFuneral();
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            983 -> {
                try {
                    val q = Quest.getQuestById(193)
                    if (q == null)
                        return true;
                    val curMap = player.getCurMap()
                    if (curMap.getId().toInt() != 10332)
                        return true;
                    if (player.getQuestPersoByQuest(q) == null)
                        q.applyQuest(player);
                    else if (q.getCurrentQuestStep(player.getQuestPersoByQuest(q)!!)!!.id != 793)
                        return true;

                    val petitChef = World.world.getMonstre(984)
                    if (petitChef == null)
                        return true;
                    val mg = petitChef.getGradeByLevel(10)
                    if (mg == null)
                        return true;
                    val _mg = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, "" + petitChef.id + "," + mg.level + "," + mg.level + ";")
                    player.getCurMap().startFightVersusMonstres(player, _mg);// Si bug startfight, voir "//Respawn de un grupo fijo" dans fight.java
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            984 -> {
                try {
                    val xp = (args.javaSplit(",")[0]).toInt()
                    val mapCurId = (args.javaSplit(",")[1]).toInt()
                    val idQuest = (args.javaSplit(",")[2]).toInt()

                    if (player.getCurMap().getId().toInt() != mapCurId)
                        return true;

                    val qp = player.getQuestPersoByQuestId(idQuest)
                    if (qp == null)
                        return true;
                    if (qp.isFinish)
                        return true;

                    player.addXp(xp.toLong());
                    SocketManager.GAME_SEND_Im_PACKET(player, "08;" + xp);
                    qp.isFinish = true;
                    SocketManager.GAME_SEND_Im_PACKET(player, "055;" + idQuest);
                    SocketManager.GAME_SEND_Im_PACKET(player, "056;" + idQuest);
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            985 -> {
                if(client == null) return true;
                try {
                    val item = (args.javaSplit(",")[0]).toInt()
                    val item2 = (args.javaSplit(",")[1]).toInt()
                    val mapCurId = (args.javaSplit(",")[2]).toInt()
                    val metierId = (args.javaSplit(",")[3]).toInt()

                    if (player.getCurMap().getId().toInt() != mapCurId)
                        return true;
                    val metierArgs = World.world.getMetier(metierId)
                    if (metierArgs == null)
                        return true;

                    if (player.getMetierByID(metierId) != null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        player.setIsOnDialogAction(-1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true; // Si se a déjé el oficio
                    }

                    val t = World.world.getObjTemplate(item2)
                    if (t == null)
                        return true;

                    if (player.hasItemTemplate(item, 1)) {

                        

                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item);
                        player.removeByTemplateID(item, 1);
                        val obj = t.createNewItem(1, false,0);
                        obj!!.refreshStatsObjet("325#0#0#"
                                + System.currentTimeMillis());
                        if (player.addObjet(obj, false)) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "021;" + 1 + "~" + obj.getTemplate().id);
                            World.world.addGameObject(obj, true);
                        }

                        player.learnJob(World.world.getMetier(metierId)!!);
                        Database.getStatics().playerData.update(player);
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            986 -> {
                if(client == null) return true;
                try {
                    val mapCurId = (args.javaSplit(",")[0]).toInt()
                    val item = (args.javaSplit(",")[1]).toInt()
                    val item2 = (args.javaSplit(",")[2]).toInt()
                    val metierId = (args.javaSplit(",")[3]).toInt()

                    if (player.getCurMap().getId().toInt() != mapCurId)
                        return true;
                    val metierArgs = World.world.getMetier(metierId)
                    if (metierArgs == null)
                        return true;

                    if (player.getMetierByID(metierId) != null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        player.setIsOnDialogAction(-1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true; // Si se a déjé el oficio
                    }

                    if (player.hasItemTemplate(item, 1)) {
                        player.removeByTemplateID(item, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item);
                        val t = World.world.getObjTemplate(item2)
                        if (t != null) {
                            val obj = t.createNewItem(1, false,0);
                            obj!!.refreshStatsObjet("325#0#0#"
                                    + System.currentTimeMillis());
                            if (player.addObjet(obj, false)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                        + 1 + "~" + obj.getTemplate().id);
                                World.world.addGameObject(obj, true);
                                Database.getStatics().playerData.update(player);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                                return false;
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            987 -> {
                if(client == null) return true;
                try {
                    val item = (args.javaSplit(",")[0]).toInt()
                    val item2 = (args.javaSplit(",")[1]).toInt()
                    val item3 = (args.javaSplit(",")[2]).toInt()
                    val mapCurId = (args.javaSplit(",")[3]).toInt()
                    val metierId = (args.javaSplit(",")[4]).toInt()

                    if (player.getCurMap().getId().toInt() != mapCurId)
                        return true;
                    val metierArgs = World.world.getMetier(metierId)
                    if (metierArgs == null)
                        return true;

                    if (player.getMetierByID(metierId) != null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        player.setIsOnDialogAction(-1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true; // Si se a déjé el oficio
                    }

                    if (player.hasItemTemplate(item, 1)
                            && player.hasItemTemplate(item2, 1)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item);
                        player.removeByTemplateID(item, 1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item2);
                        player.removeByTemplateID(item2, 1);

                        val t = World.world.getObjTemplate(item3)
                        if (t != null) {
                            val obj = t.createNewItem(1, false,0);
                            if (player.addObjet(obj!!, false)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                        + 1 + "~" + obj.getTemplate().id);
                                World.world.addGameObject(obj, true);
                                Database.getStatics().playerData.update(player);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                                return false;
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            988 -> {
                // convertirse pécheur
                if(client == null) return true;
                try {
                    if (player.hasItemTemplate(2107, 1)) {
                        val timeStamp = (player.getItemTemplate(2107, 1)!!.getTxtStat().get(Constant.STATS_DATE))!!.toLong()
                        val success = (System.currentTimeMillis()
                                - timeStamp <= 2 * 60 * 1000);
                        val qQuest = World.world.getNPCQuestion(if (success) 1171 else 1172)

                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 2107);
                        player.removeByTemplateID(2107, 1);

                        if (qQuest == null) {
                            SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                            player.setExchangeAction(null);
                            return true;
                        }

                        if (success) {
                            val metierArgs = World.world.getMetier(36)
                            if (metierArgs == null)
                                return true; // Si el oficio no existe
                            if (player.getMetierByID(36) != null) {
                                SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                                player.setExchangeAction(null);
                                player.setIsOnDialogAction(-1);
                                SocketManager.GAME_SEND_Im_PACKET(player, "111");
                                return true; // Si se a déjé el oficio
                            }

                            

                            player.learnJob(World.world.getMetier(36)!!);
                            Database.getStatics().playerData.update(player);
                            SocketManager.GAME_SEND_Ow_PACKET(player);
                        }

                        SocketManager.GAME_SEND_QUESTION_PACKET(client, qQuest.parse(player));
                        return false;
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            989 -> {
                if(client == null) return true;
                try {
                    val mapCurId = (args.javaSplit(",")[0]).toInt()
                    val item = (args.javaSplit(",")[1]).toInt()
                    val item2 = (args.javaSplit(",")[2]).toInt()
                    val metierId = (args.javaSplit(",")[3]).toInt()

                    if (player.getCurMap().getId().toInt() != mapCurId)
                        return true;
                    val metierArgs = World.world.getMetier(metierId)
                    if (metierArgs == null)
                        return true;

                    if (player.getMetierByID(metierId) != null) {
                        SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                        player.setExchangeAction(null);
                        player.setIsOnDialogAction(-1);
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true; // Si se a déjé el oficio
                    }

                    if (player.hasItemTemplate(item, 1)) {
                        val t = World.world.getObjTemplate(item2)
                        if (t != null) {
                            val obj = t.createNewItem(1, false,0);
                            if (player.addObjet(obj!!, false)) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                        + 1 + "~" + obj.getTemplate().id);
                                World.world.addGameObject(obj, true);
                                Database.getStatics().playerData.update(player);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                                return false;
                            }
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            990 -> {
                if(client == null) return true;
                try {
                    if (player.getCurMap().getId().toInt() == 7388) {
                        if (player.hasItemTemplate(2039, 1)
                                && player.hasItemTemplate(2041, 1)) {
                            val timeStamp = (player.getItemTemplate(2039, 1)!!.getTxtStat().get(Constant.STATS_DATE))!!.toLong()
                            val success = (System.currentTimeMillis()
                                    - timeStamp <= 2 * 60 * 1000);
                            val qQuest = World.world.getNPCQuestion(if (success) 2364 else 1175)

                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 2039);
                            player.removeByTemplateID(2039, 1);
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + 2041);
                            player.removeByTemplateID(2041, 1);

                            if (qQuest == null) {
                                SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                                player.setExchangeAction(null);
                                return true;
                            }

                            if (success) {
                                val metierArgs = World.world.getMetier(41)
                                if (metierArgs == null)
                                    return true; // Si el oficio no existe
                                if (player.getMetierByID(41) != null) {
                                    SocketManager.GAME_SEND_END_DIALOG_PACKET(client);
                                    player.setExchangeAction(null);
                                    player.setIsOnDialogAction(-1);
                                    SocketManager.GAME_SEND_Im_PACKET(player, "111");
                                    return true; // Si se a déjé el oficio
                                }

                                

                                player.learnJob(World.world.getMetier(41)!!);
                                Database.getStatics().playerData.update(player);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                            }

                            SocketManager.GAME_SEND_QUESTION_PACKET(client, qQuest.parse(player));
                            return false;
                        } else {
                            player.send("Im14");
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            991 -> {
                // Posséder un objeto, lanzar un combate contre un monstruo
                try {
                    val mapCurId = (args.javaSplit(",")[0]).toInt()
                    val item = (args.javaSplit(",")[1]).toInt()
                    val monstre = (args.javaSplit(",")[2]).toInt()
                    val grade = (args.javaSplit(",")[3]).toInt()
                    if (player.getCurMap().getId().toInt() == mapCurId) {
                        if (player.hasItemTemplate(item, 1)) {
                            val groupe = "" + monstre + "," + grade + "," + grade + ";";
                            val Mgroupe = MobGroup(player.getCurMap().nextObjectId, player.getCurCell()!!.id, groupe)
                            player.getCurMap().startFightVersusMonstres(player, Mgroupe); // Si bug startfight, voir "//Respawn de un grupo fijo" dans fight.java
                        }
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            992 -> {
                // Elimina dos objetos & apprends un oficio
                if(client == null) return true;
                try {
                    val item1 = (args.javaSplit(",")[0]).toInt()
                    val item2 = (args.javaSplit(",")[1]).toInt()
                    val mapCurId = (args.javaSplit(",")[2]).toInt()
                    val mId = (args.javaSplit(",")[3]).toInt()
                    if (player.getCurMap().getId().toInt() == mapCurId) {
                        if (player.hasItemTemplate(item1, 1)) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item1);
                            player.removeByTemplateID(item1, 1);
                        }
                        if (player.hasItemTemplate(item2, 1)) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item2);
                            player.removeByTemplateID(item2, 1);
                        }

                        val metierArgs = World.world.getMetier(mId)
                        if (metierArgs == null)
                            return true;
                        if (player.getMetierByID(mId) != null) {
                            SocketManager.GAME_SEND_Im_PACKET(player, "111");
                            return true;
                        }

                        

                        player.learnJob(World.world.getMetier(mId)!!);
                        Database.getStatics().playerData.update(player);
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                        return true;
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            993 -> {
                // Elimina dos objetos
                try {
                    val item1 = (args.javaSplit(",")[0]).toInt()
                    val item2 = (args.javaSplit(",")[1]).toInt()
                    if (player.hasItemTemplate(item1, 1)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item1);
                        player.removeByTemplateID(item1, 1);
                    }
                    if (player.hasItemTemplate(item2, 1)) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + item2);
                        player.removeByTemplateID(item2, 1);
                    }
                    Database.getStatics().playerData.update(player);
                    SocketManager.GAME_SEND_Ow_PACKET(player);
                    return true;
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }

            }
            994 -> {
                // dado un objeto si se  el no ha déjé
                try {
                    val mapID = (args.javaSplit(",")[0]).toInt()
                    val item = (args.javaSplit(",")[1]).toInt()
                    val metierId = (args.javaSplit(",")[2]).toInt()
                    val metierArgs = World.world.getMetier(metierId)

                    if (metierArgs == null)
                        return true;
                    if (player.getMetierByID(metierId) != null) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true;
                    }

                    val curMapP = player.getCurMap()
                    if (curMapP.getId().toInt() == mapID) {
                        if (!player.hasItemTemplate(item, 1)) {
                            if (player.getMetierByID(41) != null) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "182");
                                return true;
                            }
                            val t = World.world.getObjTemplate(item)
                            if (t != null) {
                                val obj = t.createNewItem(1, false,0);
                                obj!!.refreshStatsObjet("325#0#0#"
                                        + System.currentTimeMillis());
                                if (player.addObjet(obj, false)) {
                                    SocketManager.GAME_SEND_Im_PACKET(player, "021;"
                                            + 1 + "~"
                                            + obj.getTemplate().id);
                                    World.world.addGameObject(obj, true);
                                    Database.getStatics().playerData.update(player);
                                    SocketManager.GAME_SEND_Ow_PACKET(player);
                                    return true;
                                }
                            }
                        }
                    }
                    return false;
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                }
            }
            995 -> {
                // téléportation pasaje hacia brakmar
                val curMap2 = player.getCurMap()
                if (!player.isInPrison()) {
                    if (curMap2.getId().toInt() == 11866) {
                        SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "6");
                        player.teleport(11862.toShort(), 253);
                    } else if (curMap2.getId().toInt() == 11862) {
                        SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "6");
                        player.teleport(11866.toShort(), 344);
                    } else {
                        SocketManager.GAME_SEND_Im_PACKET(player, "182");
                        return true;
                    }
                }

            }
            996 -> {
                // téléportation mina chariot + Animation
                val curMap = player.getCurMap()
                val mapSecure = ArrayList<Int>()
                for (i in args.javaSplit(",")) {
                    mapSecure.add((i).toInt());
                }

                if (!mapSecure.contains(curMap.getId().toInt())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "182");
                    return true;
                }

                val pKamas4 = player.getKamas()
                if (pKamas4 < 50) {
                    player.teleport(11862.toShort(), 253);
                    return true;
                }

                if (!player.isInPrison()) {
                    SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "2", "" + player.getId(), "6");
                    var pNewKamas4 = pKamas4 - 50
                    if (pNewKamas4 < 0)
                        pNewKamas4 = 0;
                    player.setKamas(pNewKamas4);
                    if (player.isOnline())
                        SocketManager.GAME_SEND_STATS_PACKET(player);
                    SocketManager.GAME_SEND_Im_PACKET(player, "046;" + 50);
                    player.teleport(10256.toShort(), 211);
                }

            }
            997 -> {
                // Aprender un oficio de forjamagia
                try {
                    val metierID = (args.javaSplit(",")[0]).toInt()
                    val mapIdargs = (args.javaSplit(",")[1]).toInt()
                    val metierArgs = World.world.getMetier(metierID)

                    if (metierArgs == null)
                        return true; // Si el oficio no existe
                    if (player.getMetierByID(metierID) != null) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "111");
                        return true; // Si se a déjé el oficio
                    }

                    val curMapPerso = player.getCurMap()
                    if (curMapPerso.getId().toInt() != mapIdargs)
                        return true; // Mapa secure

                    if (metierArgs.isMaging()) // Si es del FM
                    {
                        player.learnJob(metierArgs);
                    }
                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }

            }
            998 -> {
                //Mazmorra abraknyde sala de casillas
                if (player.getCurMap().getId().toInt() == 10154
                        && player.getCurCell()!!.id == 142) {
                    player.teleport(8721.toShort(), 395);
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "No estás delante del PNJ.");
                }

            /** Fin Mazmorra **/
            }
            999 -> {
                player.teleport(this.map!!, (args).toInt());

            }
            1000 -> {
                val mapId = (args.javaSplit(",")[0]).toShort();
                val cell = (args.javaSplit(",")[1]).toInt();
                player.teleport(mapId, cell);
                player.set_savePos(""+mapId+","+cell);
                SocketManager.GAME_SEND_Im_PACKET(player, "06");

            }
            1001 -> {
                val mapId = (args.javaSplit(",")[0]).toShort();
                val cell = (args.javaSplit(",")[1]).toInt();
                player.teleport(mapId, cell);
            }
            1002 -> {
                SocketManager.send(player, "XM");
            }
            1003 -> {
                //Téléportation fuera de dj
                try {
                    var newMapID = 0
                    var newCellID = 0
                    var ObjetNeed = 0
                    var MapNeed = 0

                    when (player.getCurMap().getId().toInt()) {
                        11969 -> {
                            newMapID = 11975;
                            newCellID = 396;
                            ObjetNeed = -1;
                            MapNeed = 11969;
                        }
                        11970 -> {
                            newMapID = 11976;
                            newCellID = 450;
                            ObjetNeed = -1 ;
                            MapNeed = 11970;
                        }
                            //System.out.println("Estamos aquí " + player.getCurMap().getId());
                        else -> {
                            return true;
                        }
                    }

                    if (player.getCurMap().getId().toInt() == MapNeed) {
                        //El personaje a el objeto
                        //El personaje es sobria la buena mapa
                        //Se teletransporta, se elimina aprés
                        player.teleport(newMapID.toShort(), newCellID);
                        player.removeByTemplateID(ObjetNeed, 1);
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                    } else {
                        //El personaje no es sobria la buena mapa
                        SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                    }

                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            1004 -> {
                //Téléportation fuera de dj
                try {
                    var newMapID = 0
                    var newCellID = 0
                    var ObjetNeed = 0
                    var MapNeed = 0

                    when (player.getCurMap().getId().toInt()) {
                        11969 -> {
                             newMapID = 4919;
                             newCellID = 336;
                             ObjetNeed = -1;
                             MapNeed = 11969;
                        }
                        11970 -> {
                             newMapID = 4383;
                             newCellID = 368;
                             ObjetNeed = -1 ;
                             MapNeed = 11970;
                        }
                            //System.out.println("Estamos aquí " + player.getCurMap().getId());
                        else -> {
                          return true;
                        }
                    }

                   if (player.getCurMap().getId().toInt() == MapNeed) {
                                //El personaje a el objeto
                                //El personaje es sobria la buena mapa
                                //Se teletransporta, se elimina aprés
                                player.teleport(newMapID.toShort(), newCellID);
                                player.removeByTemplateID(ObjetNeed, 1);
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                   } else {
                                //El personaje no es sobria la buena mapa
                                SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                   }

                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            1005 -> {
                //Téléportation mazmorra con obj
                try {
                    var newMapID = 0
                    var newCellID = 0
                    var ObjetNeed = 0
                    var MapNeed = 0

                    when (player.getCurMap().getId().toInt()) {
                        11969 -> {
                            newMapID = 11975;
                            newCellID = 396;
                            ObjetNeed = 11540;
                            MapNeed = 11969;
                        }
                        11970 -> {
                            newMapID = 11976;
                            newCellID = 450;
                            ObjetNeed = 11541;
                            MapNeed = 11970;
                        }
                            //System.out.println("Estamos aquí " + player.getCurMap().getId());
                        else -> {
                            return true;
                        }
                    }

                        if (MapNeed == 0) {
                            //Téléportation sin mapa
                            player.teleport(newMapID.toShort(), newCellID);
                        } else if (MapNeed > 0) {
                            if (player.hasItemTemplate(ObjetNeed, 1)
                                    && player.getCurMap().getId().toInt() == MapNeed) {
                                //El personaje a el objeto
                                //El personaje es sobria la buena mapa
                                //Se teletransporta, se elimina aprés
                                player.teleport(newMapID.toShort(), newCellID);
                                player.removeByTemplateID(ObjetNeed, 1);
                                SocketManager.GAME_SEND_MESSAGE(player, "Antes de entrar, consumes la poción y sientes como un calor envolviendo tu cuerpo. Los efectos de la sala ya no te afectan.", "009900");
                                SocketManager.GAME_SEND_MESSAGE(player, "Tu as perdu 1 " +World.world.getObjectsTemplates().get(ObjetNeed)!!.getName() +" .", "009900");
                                SocketManager.GAME_SEND_Ow_PACKET(player);
                            } else if (player.getCurMap().getId().toInt() != MapNeed) {

                                //El personaje no es sobria la buena mapa
                                SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                            } else {
                                //El personaje no posséde el objeto
                                SocketManager.GAME_SEND_MESSAGE(player, "No tienes la " +World.world.getObjectsTemplates().get(ObjetNeed)!!.getName() + " necesario.", "009900");
                            }
                        }

                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            1006 -> {
                //Hotomani
                try {
                    val newMapID = 12010
                    val newCellID = 50
                    val MapNeed = 12007
                    val cout = (args).toInt()

                      if ( player.getKamas() >= cout  && player.hasItemTemplate(30001, 1) && player.hasItemTemplate(30001, 1) && player.getCurMap().getId().toInt() == MapNeed) {
                            //El personaje a el objeto
                            //El personaje es sobria la buena mapa
                            //Se teletransporta, se elimina aprés

                            player.teleport(newMapID.toShort(), newCellID);
                            SocketManager.GAME_SEND_MESSAGE(player, "'¡Ya sé que es caro! Pero si consigues acabar con los monstruos, quizá recuperes una parte' te dice el asistente antes de desaparecer por las escaleras.", "009900");

                            val actualkamas = player.getKamas()
                            player.setKamas(actualkamas-cout);

                            SocketManager.GAME_SEND_MESSAGE(player, "Tu as perdu " +cout +" kamas para poder entrar en la guarida .", "009900");
                            SocketManager.GAME_SEND_Ow_PACKET(player);
                        } else if (player.getCurMap().getId().toInt() != MapNeed) {
                            //El personaje no es sobria la buena mapa
                            SocketManager.GAME_SEND_MESSAGE(player, "No estás en el mapa correcto de la mazmorra para ser teletransportado.", "009900");
                        } else if(player.getKamas() < cout) {
                            //El personaje no posséde los kamas
                            SocketManager.GAME_SEND_MESSAGE(player, "No tienes el dinero necesario ("+cout+" kamas) para enfrentar a los monstruos legendarios.", "009900");
                        } else {
                          //El personaje no posséde el objeto
                          SocketManager.GAME_SEND_MESSAGE(player, "No tienes el objeto " +World.world.getObjectsTemplates().get(30001)!!.getName() + " necesario para demostrar tus habilidades.", "009900");
                        }


                } catch (e: Exception) {
                    log.error("Error en apply", e);
                    GameServer.a(e.message.toString());
                }
            }
            else -> {
            }
        }
        return true;    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

