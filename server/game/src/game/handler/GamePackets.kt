package game.handler

import area.map.entity.InteractiveDoor
import area.map.entity.InteractiveObject
import client.Player
import common.PathFinding
import common.SocketManager
import feature.navigation.AutopilotManager
import fight.Fight
import fight.Fighter
import game.GameClient
import game.GameClient.Companion.ENTITY_REQUEST_THROTTLE_MS
import game.action.GameAction
import game.world.World
import java.util.*
import java.util.concurrent.atomic.AtomicReference
import job.JobConstant
import kernel.Config
import kernel.Constant
import kernel.Logging
import kernel.Main
import org.slf4j.LoggerFactory
import quest.Quest
import client.finishActionOnCell
import client.getMetierBySkill
import client.refreshCraftSecure
import client.startActionOnCell
import client.toggleWings
import client.isInAreaNotSubscribe
import client.openPrismeMenu
import client.teleport
import client.getSortStatBySortIfHas
import client.getMaxPod
import client.getObjetByPos
import client.getPodUsed
import client.sendGameCreate
import client.castEndFightAction
import client.setGhost
import client.getQuestPersoByQuest
import fight.exchangePlace
import fight.exchangePlace2
import fight.joinAsSpectator
import fight.joinFight
import fight.joinPrismFight
import fight.moveControlledPreparation
import fight.showCaseToTeam
import fight.verifIfAllReady
import fight.getFighterByOrdreJeu
import fight.playerPass
import fight.cast
import fight.onFighterDeplace
import fight.tryCaC
import fight.tryCastSpell
import fight.leftFight
import fight.onGK
import fight.playerReconnect

private val log = LoggerFactory.getLogger("game.handler.GamePackets")

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class GamePackets(private val client: GameClient) {
    private val actions: MutableMap<Int, GameAction> get() = client.actions
    private var depla: Long get() = client.depla; set(v) { client.depla = v }
    private val interruptedAutopilotMovementActions: MutableSet<Int> get() = client.interruptedAutopilotMovementActions
    private var lastEntityRequestMapId: Int = Int.MIN_VALUE
    private var lastEntityRequestTime: Long = 0L
    private var logger: org.slf4j.Logger? get() = client.logger; set(v) { client.logger = v }
    private var nextActionSequence: Int = 0
    private var player: Player? get() = client.player; set(v) { client.player = v }
    private var readyDup: Long get() = client.readyDup; set(v) { client.readyDup = v }
    private var walk: Boolean get() = client.walk; set(v) { client.walk = v }

    /** Fin Pelea Paquete **/
    /**
     * Game Paquete *
     */
    fun parseGamePacket(packet: String) {
        var sub = packet[1]
        if (sub == 'І') sub = 'I'
        when (sub) {
            'A' -> {
                if (this.player != null)
                    sendActions(packet)
            }
            'C' -> {
                // Upstream 1.8.102 (GameClient.java:6379-6382).
                val creating = this.player
                if (creating != null && !client.soulStoneClient) {
                    creating.sendMessage("Hay que actualizar el cliente Demonis: se requiere la casilla de Piedra de alma. Vuelve a conectarte con el cliente entregado.")
                    return
                }
                if (this.player != null)
                    this.player!!.sendGameCreate()
            }
            'd' -> {
                showMonsterTarget(packet)
            }
            'D' -> {
                SocketManager.GAME_SEND_MAPDATA_COMPLETE((this.player)!!)
            }
            'f' -> {
                setFlag(packet)
            }
            'F' -> {
                this.player!!.setGhost()
            }
            'G' -> {
                when (packet[2])
                {
                    'K' -> {

                    }
                }
            }
            'I' -> run {
                // Una acción de fin de combate puede disparar un GI interno que aplica
                // una téléportation. Este GI interno no debe consommer el throttle :
                // el cliente enverra luego su verdadero GI después recepción del GDM de la
                // nueva mapa, a fin de obtenir los entités y informaciones complementarios.
                if (this.player != null && this.player!!.needEndFight() != -1) {
                    getExtraInformations()
                    AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
                    return@run
                }

                val now = System.currentTimeMillis()
                val currentMapId = if (this.player != null && this.player!!.getCurMap() != null) this.player!!.getCurMap().getId().toInt() else Int.MIN_VALUE
                if (currentMapId == lastEntityRequestMapId && now - lastEntityRequestTime < ENTITY_REQUEST_THROTTLE_MS) {
                    AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
                    return@run
                }
                lastEntityRequestTime = now
                lastEntityRequestMapId = currentMapId
                getExtraInformations()
                AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
            }
            'K' -> {
                actionAck(packet)
            }
            'P' -> {
                this.player!!.toggleWings(packet[2])
            }
            'p' -> {
                setPlayerPosition(packet)
            }
            'Q' -> {
                leaveFight(packet)
            }
            'R' -> {
                readyFight(packet)
            }
            'm' -> {
                echangePlayerPosition(packet)
            }
            't' -> {
                val player = this.player!!
                if (player.getFight() != null) {
                    val compagnon = getControlledInvocationForCurrentTurn()
                    if (compagnon != null) {
                        player.getFight().playerPass(compagnon.getPlayer()!!)
                    } else {
                        player.getFight().playerPass(player)
                    }
                }
            }
        }
    }

    private fun echangePlayerPosition(packet: String) {
        var packet = packet
        val player = this.player ?: return
        if (player.getFight() == null)
            return
        try {

            packet = packet.substring(2)
            //String[] parts = java.util.regex.Pattern.compile(";").split(packet)
            //int cellcible = (parts[0]).toInt()
            val placement = java.util.regex.Pattern.compile(";").split(packet,  -1)
            if (placement.size == 1) {
                player.getFight().exchangePlace2(player, (placement[0]).toInt())
            } else if (placement.size == 2) {
                player.getFight().moveControlledPreparation(player,
                        (placement[0]).toInt(), (placement[1]).toInt())
            }
        } catch (e: NumberFormatException) {
            log.error("Error en echangePlayerPosition", e)
        }
    }

    @Synchronized
        private fun sendActions(packet: String) {
        var actionID: Int = 0
        try {
            actionID = (packet.substring(2, 5)).toInt()
        } catch (e: NumberFormatException) {
            log.error("Error en sendActions", e)
            return
        }

        // Una pide de déplacement provenant del jugador es prioritaire sobria el Autopilot.
        // El anulación intervient antes de los verrous genéricos a fin que un clic manual
        // interrompe siempre la ruta, aunque el déplacement es luego rechazado para
        // una otro razón por el motor de juego.
        if (actionID == 1 && AutopilotManager.isActive(this.player)) {
            AutopilotManager.cancel(this.player, false)
        }

        if (actionID == 1) client.cancelHarvest()
        if (this.player!!.getDoAction()) {
            SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
            return
        }

        val nextGameActionID = getNextGameActionId()
        val GA = GameAction(nextGameActionID, actionID, packet)
        when (actionID) {
            1 -> {
                var oldCase = this.player!!.getCurCell()
                this.gameParseDeplacementPacket(GA)
                /*final Party party = this.player.getParty()
                if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                    TimerWaiter.addNext({ party.getPlayers().stream() }
                            .filter({ follower1 -> party.isWithTheMaster(follower1, false) })
                            .forEach { follower -> 
                                if(follower.getCurCell().getId() != oldCase.getId())
                                    follower.teleport(follower.getCurMap().getId(), oldCase.getId())
                                follower.getGameClient().gamePackets.sendActions(packet) }, 10, TimeUnit.MILLISECONDS)
                }*/

            }
            34 -> {
                gameCheckSign(packet)
                // GameClient.java:6548: el case 34 no tiene break y cae en 300 (Sort).
                // Con GA34<misión> no hay ';', así que gameTryCastSpell sale sin hacer nada;
                // se conserva la llamada igualmente.
                gameTryCastSpell(packet)
            }
            300 -> {
                gameTryCastSpell(packet)
            }
            303 -> {
                gameTryCac(packet)
            }
            500 -> {
                gameAction(GA)
                this.player!!.setGameAction(GA)
            }
            507 -> {
                houseAction(packet)
            }
            512 -> {
                val player = this.player!!
                if (player.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE)
                    return
                player.openPrismeMenu()
            }
            618 -> {
                val player = this.player!!
                player.setisOK((packet.substring(5, 6)).toInt())
                SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(player.getCurMap(), "", player.getId(), player.getName(), "Oui")
                val boy = player.getCurMap().getCase(282)!!.getPlayers()[0]
                val girl = player.getCurMap().getCase(297)!!.getPlayers()[0]

                if (girl.getisOK() > 0 && boy.getisOK() > 0)
                    World.world.wedding(girl, boy, 1)
                else
                    World.world.priestRequest(boy, girl,if (this.player == boy) girl else boy)
            }
            619 -> {
                val player = this.player!!
                player.setisOK(0)
                SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(player.getCurMap(), "", player.getId(), player.getName(), "Non")
                val boy = player.getCurMap().getCase(282)!!.getPlayers()[0]
                val girl = player.getCurMap().getCase(297)!!.getPlayers()[0]
                World.world.wedding(girl, boy, 0)
            }
            900 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAskDuel(packet)
            }
            901 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAcceptDuel(packet)
            }
            902 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameCancelDuel(packet)
            }
            903 -> {
                gameJoinFight(packet)
            }
            906 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAggro(packet)
            }
            909 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                val calcul = System.currentTimeMillis() - Config.INSTANCE.startTime
                /*if(calcul < 600000) {
                    this.player.sendMessage("Debes esperar aún " + ((600000 - calcul) / 60000) + " minute(s).")
                    return
                }*/
                gameCollector(packet)
            }
            912 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                val calcul = System.currentTimeMillis() - Config.INSTANCE.startTime
                if(calcul < 600000) {
                    this.player!!.sendMessage("Debes esperar aún " + ((600000 - calcul) / 60000) + " minute(s).")
                    return
                }
                gamePrism(packet)
            }
        }
    }

    /**
     * Enruta los clics hacia la invocación o el personaje OneWindows autorizado,
     * uniquement durante su limpia turno. Una
     * referencia CurrentCompagnon caducada nunca debe desplazar el propietario
     * ni vaciar su barra de hechizos al turno siguiente.
     */
    fun getControlledInvocationForCurrentTurn(): Fighter? {
        if (this.player == null || this.player!!.getFight() == null) return null
        val player = this.player!!
        val fight = player.getFight()
        val companion = player.getCurrentCompagnon()
        val current = fight.getFighterByOrdreJeu()
        if (companion == null || companion != current || companion.getPlayer() == null || companion.hasLeft() || companion.isDead() || !companion.canPlay()) {
            return null
        }
        // El control de invocaciones queda independiente del modo OneWindows.
        if (companion.isInvocation()) return if (companion.isControllable()) companion else null
        val follower = companion.getPlayer()
        val master = fight.getFighterByPerso(player)
        if (!player.oneWindows || follower == this.player || follower!!.getSlaveLeader() != this.player || !player.PlayerList1.contains(follower) || follower.getFight() != fight || master == null || master.hasLeft() || master.getTeam() != companion.getTeam() || fight.getFighterByPerso(follower)!! != companion) return null
        return companion
    }

    fun getNextGameActionId(): Int {
        // Never reuse a completed/cancelled ID: delayed GKK/GKE must not affect a new harvest.
        while (actions.containsKey(nextActionSequence)) {
            nextActionSequence++
        }
        return nextActionSequence++
    }

    private fun gameParseDeplacementPacket(GA: GameAction) {
        var path = GA.packet!!.substring(5)
        if (AutopilotManager.isActive(this.player)) {
            AutopilotManager.cancel(this.player, false)
        }

        val player = this.player!!
        if (player.getFight() == null) {
            if (player.getBlockMovement()) {
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }
            if (player.isDead().toInt() == 1) {
                SocketManager.GAME_SEND_BN(player)
                client.removeAction(GA)
                return
            }
            if (player.getDoAction()) {
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }
            if (player.getMount() != null && (!player.isGhost())){
                if (!player.getMorphMode() && (player.getPodUsed() > player.getMaxPod() || player.getMount()!!.getActualPods() > player.getMount()!!.getMaxPods())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "112")
                    SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                    client.removeAction(GA)
                    return
                }
            }
            if (player.getPodUsed() > player.getMaxPod() && !player.isGhost() && !player.getMorphMode()) {
                SocketManager.GAME_SEND_Im_PACKET(player, "112")
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }
            //(Si)!!.toInt() d?placement inutile
            var targetCell = player.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path.substring(path.length - 2)))
            if (player.getCurMap().getId().toInt() == 6824 && player.start != null && targetCell!!.getId() == 325 && !player.start!!.leave) {
                player.start!!.leave = true
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }

            if(targetCell == null){
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }

            if (!targetCell.isWalkable(false)) {
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }

            val pathRef: AtomicReference<String> = AtomicReference(path)
            var result = 0
            if (player.getCurrentCompagnon() != null) {
                result = PathFinding.isValidPath(player.getCurMap(), player.getCurrentCompagnon()!!.getCell()!!.getId(), pathRef, null, player.getCurrentCompagnon()!!.getPlayer(), targetCell.getId())
            } else {
                result = PathFinding.isValidPath(player.getCurMap(), player.getCurCell()!!.getId(), pathRef, null, this.player, targetCell.getId())
            }
            if (result <= -9999) {
                result += 10000
                GA.tp = true
            }
            if (result == 0) {
                if (client.tryStartPendingManualMonsterFight()) {
                    SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                    client.removeAction(GA)
                    return
                }
                if (targetCell.getObject() != null) {
                    logger!!.debug("Objeto Interactivo {} en la celda {} al final del movimiento",
                            (targetCell.getObject()!!.id), targetCell.getId())
                    InteractiveObject.getActionIO(player, targetCell, targetCell.getObject()!!.id)
                    InteractiveObject.getSignIO(player, targetCell.getId(), targetCell.getObject()!!.id)
                    SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                    client.removeAction(GA)
                    return
                }
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                return
            }
            if (result != -1000 && result < 0)
                result = -result
            //Se tiene en cuenta el nuevo ruta
            path = pathRef.get()
            //Si el ruta es inválido
            if (result == -1000)
                path = World.world.getCryptManager().getHashedValueByInt(player.get_orientation()) + World.world.getCryptManager().cellID_To_Code(player.getCurCell()!!.getId())
            //On (sauvegarde).toInt() le path dans la variable
            GA.args = path
            this.depla = System.currentTimeMillis()
            if (player.walkFast) {
                player.getCurCell()!!.removePlayer(player)
                SocketManager.GAME_SEND_BN(client)
                //Se toma la casilla cibl?e
                val nextCell = player.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path.substring(path.length - 2)))
                targetCell = player.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(GA.packet!!.substring(GA.packet!!.length - 2)))
                //On d?finie la case et on ajthise le this.playernnage sur la case
                player.setCurCell(nextCell)
                player.set_orientation(World.world.getCryptManager().getIntByHashedValue(path[path.length - 3]))
                player.getCurCell()!!.addPlayer(player)
                if (!player.isGhost())
                    player.setAway(false)
                player.getCurMap().onPlayerArriveOnCell(player, player.getCurCell()!!.getId())
                val manualFightStarted = player.getFight() == null && client.tryStartPendingManualMonsterFight()
                if (!manualFightStarted)
                    client.clearPendingManualMonsterFightTarget()
                if (!manualFightStarted && player.getFight() == null && targetCell!!.getObject() != null) {
                    logger!!.debug("Objeto Interactivo {} en la celda {} tras la acción",
                            (targetCell.getObject()!!.id),(player.getCurMap().getId()).toString()+";"+targetCell.id)
                    InteractiveObject.getActionIO(player, targetCell, targetCell.getObject()!!.id)
                    InteractiveObject.getSignIO(player, targetCell.getId(), targetCell.getObject()!!.id)
                }
                SocketManager.GAME_SEND_GA_PACKET(client, "", "0", "", "")
                client.removeAction(GA)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (player.getId()).toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player)
                return
            } else {
                if(player.getCurrentCompagnon() != null) {
                    SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "" + GA.id, 1,(player.getCurrentCompagnon()!!.getPlayer()!!.getId()).toString()+ "", "a" + World.world.getCryptManager().cellID_To_Code(player.getCurrentCompagnon()!!.getCell()!!.getId()) + path)
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "" + GA.id, 1,(player.getId()).toString()+ "", "a" + World.world.getCryptManager().cellID_To_Code(player.getCurCell()!!.getId()) + path)
                }
            }

            client.addAction(GA)
            player.setSitted(false)
            player.setAway(true)
        } else {

            val controlled = getControlledInvocationForCurrentTurn()
            if(controlled != null) {
                if (controlled.getPlayer() != null) {
                    GA.args = path
                    player.getFight().cast(controlled, { this.player!!.getFight().onFighterDeplace(controlled, GA) })
                }
            }
            else{
                val fighter = player.getFight().getFighterByPerso(player)
                if (fighter != null) {
                    GA.args = path
                    player.getFight().cast(player.getFight().getFighterByPerso(player)!!, { this.player!!.getFight().onFighterDeplace(fighter, GA) })
                }
            }
        }
    }

    private fun gameCheckSign(packet: String) {
        val quest = Quest.getQuestById((packet.substring(5)).toInt())
        if (quest == null) return
        val player = this.player!!
        val questPlayer = player.getQuestPersoByQuest(quest)
        if (questPlayer == null)
            quest.applyQuest(player) // Si no ha la qu?te
        else
            SocketManager.GAME_SEND_MESSAGE(player, "Ya has aprendido la misión.")
    }

    private fun gameTryCastSpell(packet: String) {
        try {
            val split = java.util.regex.Pattern.compile(";").split(packet)
            if(packet.contains("undefined") || split == null || split.size != 2)
                return

            val id = (split[0]!!.substring(5)).toInt()
            val cellId = (split[1]).toInt()
            val player = this.player!!
            val fight = player.getFight()
            val controlled = getControlledInvocationForCurrentTurn()
            if(controlled == null) {
                if (fight != null) {
                    val SS = player.getSortStatBySortIfHas(id)
                    if (SS != null){
                        player.getFight().cast(player.getFight().getFighterByPerso(player)!!, { this.player!!.getFight().tryCastSpell(this.player!!.getFight().getFighterByPerso(this.player!!)!!, SS, cellId) })
                    }
                    else{
                        player.getFight().cast(player.getFight().getFighterByPerso(player)!!, { this.player!!.getFight().tryCastSpell(this.player!!.getFight().getFighterByPerso(this.player!!)!!, SS!!, cellId) })
                        SocketManager.GAME_SEND_GA_PACKET(player.getGameClient(), "", "0", "", "")
                        player.sendMessage("No tienes el hechizo necesario")
                    }
                }
            }
            else {
                val player = controlled.getPlayer()
                if (fight != null) {
                    val SS = player!!.getSortStatBySortIfHas(id)
                    if (SS != null) {
                        if (!player.getFight().getCurAction().isEmpty()) {
                            client.getDate()
                            player.getFight().setCurAction("")
                        }
                        this.player!!.getFight().cast(controlled, { this.player!!.getFight().tryCastSpell(controlled, SS, cellId) })
                    }
                    else{
                        SocketManager.GAME_SEND_GA_PACKET(this.player!!.getGameClient(), "", "0", "", "")
                        this.player!!.sendMessage("No tienes el hechizo necesario (invo)")
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error en gameTryCastSpell", e)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "onTrySpell error" + e.message + "|" + packet)
        }
    }

    private fun gameTryCac(packet: String) {
        try {
            if(packet.contains("undefined")) return
            val cell = (packet.substring(5)).toInt()
            val player = this.player!!
            val fight = player.getFight()
            if (fight == null || !fight.getCurAction().isEmpty()) return
            val controlled = getControlledInvocationForCurrentTurn()
            val caster = if (controlled != null) controlled else fight.getFighterByPerso(player)
            // Sin compañero autorizado, nunca e emprunter el personaje cuyo es el turno.
            if (caster == null || caster != fight.getFighterByOrdreJeu() || !caster.canPlay() || caster.isDead() || caster.hasLeft()) return
            fight.cast(caster, { fight.tryCaC(caster.getPlayer()!!, cell) })
        } catch (e: Exception) {
            log.error("Error en gameTryCac", e)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "onTryCac error" + e.message + "|" + packet)
        }
    }

    @Synchronized
        fun gameAction(GA: GameAction) {
        val packet = GA.packet!!.substring(5)
        var cellID = -1
        var actionID = -1
        try {
            cellID = java.util.regex.Pattern.compile(";").split(packet)[0].toInt()
            actionID = java.util.regex.Pattern.compile(";").split(packet)[1].toInt()
        } catch (e: Exception) {
            log.error("Error en gameAction", e)
        }

        if (walk) {
            actions.put(-1, GA)
            return
        }

        //Si paquete inválido, o celda introuvable
        if (cellID == -1 || actionID == -1 || this.player == null || this.player!!.getCurMap() == null || this.player!!.getCurMap().getCase(cellID) == null)
            return

        GA.args =(cellID).toString()+ ";" + actionID
        val player = this.player!!
        player.getGameClient().addAction(GA)
        if (player.isDead().toInt() == 0)
            player.startActionOnCell(GA)
    }

    private fun houseAction(packet: String) {
        val actionID = (packet.substring(5)).toInt()
        val player = this.player ?: return
        val h = player.getInHouse()
        if (h == null)
            return
        when (((actionID).toInt())){
            81 -> {
                h.lock(player)
            }
            97 -> {
                h.buyIt(player)
            }
            98, 108 -> {
                h.sellIt(player)
            }
        }
    }

    private fun gameAskDuel(packet: String) {
        val player = this.player ?: return
        if (player.getCurMap().getPlaces().equals("|", ignoreCase = true)) {
            SocketManager.GAME_SEND_DUEL_Y_AWAY(client, player.getId())
            return
        }
        if(player.getCurMap().mapNoDefie())
        {
            return
        }
        try {
            if (player.cantDefie())
                return
            val guid = (packet.substring(5)).toInt()
            if (player.isAway() || player.getFight() != null || player.isDead().toInt() == 1) {
                SocketManager.GAME_SEND_DUEL_Y_AWAY(client, player.getId())
                return
            }
            val Target = World.world.getPlayer(guid)
            if (Target == null)
                return
            if (player.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                return
            }
            if (Target.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                return
            }

            if (Target.isAway() || Target.getFight() != null || Target.getCurMap().getId() != player.getCurMap().getId() || Target.isDead().toInt() == 1 || Target.getExchangeAction() != null || player.getExchangeAction() != null) {
                SocketManager.GAME_SEND_DUEL_E_AWAY(client, this.player!!.getId())
                return
            }
            player.setDuelId(guid)
            player.setAway(true)
            World.world.getPlayer(guid)!!.setDuelId(player.getId())
            World.world.getPlayer(guid)!!.setAway(true)
            SocketManager.GAME_SEND_MAP_NEW_DUEL_TO_MAP(player.getCurMap(), player.getId(), guid)
        } catch (e: NumberFormatException) {
            log.error("Error en gameAskDuel", e)
        }
    }

    private fun gameAcceptDuel(packet: String) {
        if (this.player!!.cantDefie())
            return
        var guid = -1
        try {
            guid = (packet.substring(5)).toInt()
        } catch (e: NumberFormatException) {
            log.error("Error en gameAcceptDuel", e)
            return
        }
        if (this.player!!.getDuelId() != guid || this.player!!.getDuelId() == -1 || this.player!!.isDead().toInt() == 1)
            return
        SocketManager.GAME_SEND_MAP_START_DUEL_TO_MAP(this.player!!.getCurMap(), this.player!!.getDuelId(), this.player!!.getId())
        val fight = this.player!!.getCurMap().newFight(World.world.getPlayer(this.player!!.getDuelId())!!, this.player!!, Constant.FIGHT_TYPE_CHALLENGE)
        val player = World.world.getPlayer(this.player!!.getDuelId())
        this.player!!.setFight(fight)
        this.player!!.setAway(false)
        player!!.setFight(fight)
        player.setAway(false)
    }

    private fun gameCancelDuel(packet: String) {
        try {
            if (this.player!!.getDuelId() == -1)
                return
            SocketManager.GAME_SEND_CANCEL_DUEL_TO_MAP(this.player!!.getCurMap(), this.player!!.getDuelId(), this.player!!.getId())
            val player = World.world.getPlayer(this.player!!.getDuelId())
            player!!.setAway(false)
            player.setDuelId(-1)
            this.player!!.setAway(false)
            this.player!!.setDuelId(-1)
        } catch (e: NumberFormatException) {
            log.error("Error en gameCancelDuel", e)
        }
    }

    private fun gameJoinFight(packet: String) {
        val player = this.player!!
        if (player.getFight() != null)
            return
        if (player.isDead().toInt() == 1)
            return

        val infos = java.util.regex.Pattern.compile(";").split(packet.substring(5))
        if (infos!!.size == 1) {
            try {
                val F = player.getCurMap().getFight((infos[0]).toInt())
                if (F != null)
                    F.joinAsSpectator(player)
            } catch (e: Exception) {
                log.error("Error en gameJoinFight", e)
            }
        } else {
            try {
                val guid = (infos[1]).toInt()
                if (this.player!!.isAway()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(client, 'o', guid)
                    return
                }
                val player = World.world.getPlayer(guid)
                var fight: Fight? = null

                if (player == null) {
                    val prism = World.world.getPrisme(guid)
                    if(prism != null)
                        fight = prism.fight
                } else {
                    fight = player.getFight()
                }
                if (fight == null)
                    return
                if (fight.getState() > 2) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "191")
                    return
                }
                if (this.player!!.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                    return
                }

                if(fight.getPrism() != null)
                    fight.joinPrismFight(this.player!!, if (fight.getTeam0().containsKey(guid)) 0 else 1)
                else {
                    fight.joinFight(this.player!!, guid)
                    if (this.player!!.getSlaves() != null) {
                        if (this.player!!.getSlaves().size > 0) {

                            var ok = false
                            ok = true
                            if (ok) {
                                for (slave in this.player!!.PlayerList1) {
                                    //Si el esclavo es null
                                    if (slave == null) {
                                        continue
                                    }
                                    //Si el esclavo no es sobria nuestro mapa
                                    if (slave.getCurMap() != this.player!!.getCurMap()) {
                                        continue
                                    }
                                    //Si el esclavo es en combate
                                    if (slave.getFight() != null) {
                                        continue
                                    }

                                    //Verification recursives
                                    if (slave.getAccount() != null) {
                                        if (slave.getAccount().gameClient != null) {
                                            //Se duplique la game acción del maestro para los slaves
                                            // slave.getAccount().getGameClient().gamePackets.gameParseDeplacementPacket(GA)
                                            try{
                                                fight.joinFight(slave,guid)
                                            }
                                            catch (e: Exception){
                                                log.error("Error en gameJoinFight", e)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                log.error("Error en gameJoinFight", e)
            }
        }
    }

    private fun gameAggro(packet: String) {
        try {
            val player = this.player ?: return
            if (this.player == null)
                return
            if (player.getFight() != null)
                return
            if (player.isGhost())
                return
            if (player.isDead().toInt() == 1)
                return
            if (player.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
                return
            }
            // Sprint 40: el PvP queda en el Kolizeum; prismas (`gamePrism`) y percepteurs (`gameCollector`) no pasan por aquí.
            if (!Config.INSTANCE.PLAYER_AGGRESSION_ENABLED) {
                player.sendMessage(feature.aggression.Aggression.REFUSED_MESSAGE)
                return
            }
            if (player.getCurMap().mapNoAgression()) {
                player.sendMessage("No puedes agredir en este mapa.")
                return
            }
            if (player.cantAgro())
                return
            val id = ((packet.substring(5)).toInt()).toInt()
            val target = World.world.getPlayer(id)
            if (target == null || !target.isOnline() || target.getFight() != null || target.getCurMap().getId() != player.getCurMap().getId() || target.get_align() == player.get_align() || player.getCurMap().getPlaces().equals("|", ignoreCase = true) || !target.canAggro() || target.isDead().toInt() == 1)
                return
            if(target.getAccount().currentIp.equals(client.getAccount().currentIp) && client.getPlayer().getGroupe() == null ) {
                player.sendMessage("No puedes agredir a tu propio personaje.")
                return
            }
            if (player.restriction!!.aggros.containsKey(target.getAccount().currentIp) && client.getPlayer().getGroupe() == null ){
                if ((System.currentTimeMillis() - (this.player!!.restriction!!.aggros.get(target.getAccount().currentIp))!!) < 1000 * 60 * 60) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Tienes que esperar aún " + (60 - (((System.currentTimeMillis() - (this.player!!.restriction!!.aggros.get(target.getAccount().currentIp))!!) / 60) / 1000)) + " minute(s).")
                    return
                } else {
                    this.player!!.restriction!!.aggros.remove(target.getAccount().currentIp)
                }
            }

            if(client.getPlayer().getGroupe() == null) {
                player.restriction!!.aggros.put(target.getAccount().currentIp, System.currentTimeMillis())
            }

            if (target.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(target.getGameClient(), 'S')
                return
            }
            if (target.get_align().toInt() == 0) {
                player.setDeshonor(player.getDeshonor() + 1)
                SocketManager.GAME_SEND_Im_PACKET(player, "084;1")
            }
            player.toggleWings('+')
            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "", 906,(player.getId()).toString()+ "",(id).toString()+ "")
            player.getCurMap().newFight(player, target, Constant.FIGHT_TYPE_AGRESSION)
        } catch (e: Exception) {
            log.error("Error en gameAggro", e)
        }
    }

    private fun gameCollector(packet: String) {
        try {
            val player = this.player ?: return
            if (this.player == null)
                return
            if (player.getFight() != null)
                return
            if (player.getExchangeAction() != null || player.isDead().toInt() == 1 || player.isAway())
                return

            val id = (packet.substring(5)).toInt()
            val target = World.world.getCollector(id)
            if (target == null || target.inFight > 0)
                return
            if (player.getCurMap().getId() != target.map)
                return
            if (target.inExchange) {
                SocketManager.GAME_SEND_Im_PACKET(player, "1180")
                return
            }

            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(player.getCurMap(), "", 909,(player.getId()).toString()+ "",(id).toString()+ "")
            player.getCurMap().startFightVersusPercepteur(player, target)
        } catch (e: Exception) {
            log.error("Error en gameCollector", e)
        }
    }

    private fun gamePrism(packet: String) {
        try {
            val player = this.player ?: return
            if (player.isGhost())
                return
            if (player.getFight() != null)
                return
            if (player.getExchangeAction() != null)
                return
            if ((player.get_align()).toInt() == 0)
                return
            if (player.isDead().toInt() == 1)
                return
            val id = (packet.substring(5)).toInt()
            val Prisme = World.world.getPrisme(id)
            if ((Prisme!!.inFight == 0 || Prisme.inFight == -2))
                return
            SocketManager.SEND_GA_ACTION_TO_Map(player.getCurMap(), "", 909,(player.getId()).toString()+ "",(id).toString()+ "")
            player.getCurMap().startFightVersusPrisme(player, Prisme)
        } catch (e: Exception) {
            log.error("Error en gamePrism", e)
        }
    }

    private fun showMonsterTarget(packet: String) {
        var chalID = 0
        chalID = java.util.regex.Pattern.compile("i").split(packet)[1].toInt()
        if (chalID != 0 && this.player!!.getFight() != null) {
            val player = this.player!!
            val fight = player.getFight()
            if (fight.getAllChallenges().containsKey(chalID))
                fight.getAllChallenges().get(chalID)!!.showCibleToPerso(player)
        }
    }

    private fun setFlag(packet: String) {
        val player = this.player ?: return
        if (this.player == null)
            return
        if (player.getFight() == null)
            return
        var cellID = -1
        try {
            cellID = (packet.substring(2)).toInt()
        } catch (e: Exception) {
            log.error("Error en setFlag", e)
        }
        if (cellID == -1)
            return
        player.getFight().showCaseToTeam(player.getId(), cellID)
    }

    fun getExtraInformations() {
        try {
            if (this.player != null && this.player!!.needEndFight() != -1) {
                val player = this.player!!
                if (player.castEndFightAction())
                    player.getCurMap().applyEndFightAction(player)
                player.setNeededEndFight(-1, null)
            } else {
                sendExtraInformations()
            }
        } catch (e: Exception) {
            log.error("Error en getExtraInformations", e)
        }
    }

    private fun sendExtraInformations() {
        try {
            val player = this.player ?: return
            if(this.player == null) return
            if (player.getFight() != null && !player.getFight().isFinish()) {
                //Only Recaudador
                SocketManager.GAME_SEND_MAP_GMS_PACKETS(player.getFight().getMap(), player)
                SocketManager.GAME_SEND_GDK_PACKET(client)
                if (player.getFight().playerReconnect(player))
                    return
            }

            //Casas
            World.world.getHouseManager().load(player, (player.getCurMap().getId()).toInt())
            //Objetos en el mapa
            SocketManager.GAME_SEND_MAP_GMS_PACKETS(player.getCurMap(), player)
            SocketManager.GAME_SEND_MAP_MOBS_GMS_PACKETS(player.getGameClient(), player.getCurMap())
            SocketManager.GAME_SEND_MAP_NPCS_GMS_PACKETS(client, player.getCurMap())
            SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(client, player.getCurMap())
            SocketManager.GAME_SEND_MAP_OBJECTS_GDS_PACKETS(client, player.getCurMap())
            SocketManager.GAME_SEND_GDK_PACKET(client)
            SocketManager.GAME_SEND_MAP_FIGHT_COUNT(client, player.getCurMap())
            SocketManager.SEND_GM_PRISME_TO_MAP(client, player.getCurMap())
            SocketManager.GAME_SEND_MERCHANT_LIST(player, player.getCurMap().getId())
            //Las bandera de combates
            Fight.FightStateAddFlag(player.getCurMap(), player)
            //Cercado
            SocketManager.GAME_SEND_Rp_PACKET(player, player.getCurMap().getMountPark())
            //objeto en el cercado
            SocketManager.GAME_SEND_GDO_OBJECT_TO_MAP(client, player.getCurMap())
            SocketManager.GAME_SEND_GM_MOUNT(client, player.getCurMap(), true)
            //objetos al suelo
            player.getCurMap().sendFloorItems(player)
            //Lleva int?ractif
            InteractiveDoor.show(player)
            //Prisma
            //World.world.showPrismes(this.player)
            player.refreshCraftSecure(false)
            player.afterFight = false
            //Capabilities
            SocketManager.send(player, "GDD" + player.getCurMap().getCapabilitiesCompiled())
        } catch (e: Exception) {
            log.error("Error en sendExtraInformations", e)
        }
    }

    @Synchronized
        private fun actionAck(packet: String) {
        var id = -1
        val infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(3))
        try {
            id = (infos[0]).toInt()
        } catch (e: Exception) {
            log.error("Error en actionAck", e)
            return
        }
        if (id == -1)
            return

        val isOk = packet[2] == 'K'
        val GA = actions.get(id)
        if (GA == null) {
            this.interruptedAutopilotMovementActions.remove(id)
            return
        }

        val interruptedAutopilotMovement =
                GA.actionId == 1 && this.interruptedAutopilotMovementActions.remove(id)
        when (GA.actionId) {
            1 -> {
                if (isOk) {
                    val player = this.player!!
                    if (player.getFight() == null) {
                        assert(player.getCurCell() != null)
                        player.getCurCell()!!.removePlayer(player)
                        SocketManager.GAME_SEND_BN(client)
                        val path = GA.args
                        //Se toma la casilla cibl?e

                        val nextCell = player.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path!!.substring(path.length - 2)))
                        val targetCell = player.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(GA.packet!!.substring(GA.packet!!.length - 2)))
                        //FIXME: Anti trampa engine speedhack

                        //Se d?acabada la casilla y se añade el personaje sobria la casilla
                        player.setCurCell(nextCell)
                        player.set_orientation(World.world.getCryptManager().getIntByHashedValue(path[path.length - 3]))
                        player.getCurCell()!!.addPlayer(player)
                        if (!player.isGhost())
                            player.setAway(false)
                        if (!interruptedAutopilotMovement) {
                            player.getCurMap().onPlayerArriveOnCell(player, player.getCurCell()!!.getId())
                            val manualFightStarted = player.getFight() == null && client.tryStartPendingManualMonsterFight()
                            if (!manualFightStarted)
                                client.clearPendingManualMonsterFightTarget()
                            if (!manualFightStarted && player.getFight() == null && targetCell!!.getObject() != null) {

                                logger!!.debug("Objeto Interactivo {} en la celda {} tras la acción",
                                        (targetCell.getObject()!!.id),(player.getCurMap().getId()).toString()+";"+targetCell.id)
                                InteractiveObject.getActionIO(player, targetCell, targetCell.getObject()!!.id)
                                InteractiveObject.getSignIO(player, targetCell.getId(), targetCell.getObject()!!.id)
                            }
                        }

                        if (GA.tp) {
                            GA.tp = false
                            player.teleport((9864).toShort(), 265)
                            return
                        }
                    } else {
                        val controlled = getControlledInvocationForCurrentTurn()
                        if(controlled != null) {
                            player.getFight().onGK(controlled.getPlayer()!!)
                            if (!controlled.isInvocation()) client.removeAction(GA)
                        }
                        else{
                            player.getFight().onGK(player)
                        }
                        return
                    }
                } else {
                    /*final Party party = this.player.getParty()
                    if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                        TimerWaiter.addNext({ party.getPlayers().stream() }
                                .filter({ follower1 -> party.isWithTheMaster(follower1, false) })
                                .forEach { follower -> follower.getGameClient().gamePackets.actionAck(packet) }, 10, TimeUnit.MILLISECONDS)
                    }*/
                    //Si el jugador se para sobria una casilla
                    var newCellID = -1
                    try {
                        newCellID = (infos[1]).toInt()
                    } catch (e: Exception) {
                        log.error("Error en actionAck", e)
                        return
                    }
                    if (newCellID == -1)
                        return

                    val path = GA.args
                    val player = this.player!!
                    player.getCurCell()!!.removePlayer(player)
                    player.setCurCell(player.getCurMap().getCase(newCellID))
                    player.set_orientation(World.world.getCryptManager().getIntByHashedValue(path!![path.length - 3]))
                    player.getCurCell()!!.addPlayer(player)
                    SocketManager.GAME_SEND_BN(client)
                    if (GA.tp) {
                        GA.tp = false
                        player.teleport((9864).toShort(), 265)
                        return
                    }
                }

                AutopilotManager.onNativeMovementAck(this.player, GA.id, isOk)
            }
            500 -> run {
                val player = this.player!!
                val harvest = player.getCurJobAction()
                if (harvest != null && harvest.finishHarvest(player, GA, isOk)) {
                    player.setGameAction(null)
                    return@run
                }
                player.finishActionOnCell(GA)
                player.setGameAction(null)
            }
        }
        client.removeAction(GA)
    }

    private fun setPlayerPosition(packet: String) {
        val player = this.player ?: return
        if (player.getFight() == null)
            return
        try {
            val cell = (packet.substring(2)).toInt()
            player.getFight().exchangePlace(player, cell)
        } catch (e: NumberFormatException) {
            log.error("Error en setPlayerPosition", e)
        }
    }

    private fun leaveFight(packet: String) {
        var id = -1
        if (!packet.substring(2).isEmpty()) {
            try {
                id = (packet.substring(2)).toInt()
            } catch (e: Exception) {
                log.error("Error en leaveFight", e)
            }
        }

        val player = this.player!!
        val fight = player.getFight()
        if (fight == null)
            return

        if (id > 0) {
            val target = World.world.getPlayer(id)
            //No se sucio un jugador que : es null, no combate, no es de ?a equipo.
            if (target == null || target.getFight() == null)
                return
            if(target.getFight().getTeamId(target.getId()) != player.getFight().getTeamId(player.getId()))
                return

            if ((fight.getInit0() != null && target == fight.getInit0().getPlayer()) || (fight.getInit1() != null && target == fight.getInit1().getPlayer()) || target == this.player)
                return

            /*if(fight.getFighterByOrdreJeu() != fight.getFighterByPerso(this.player) ){ A REFAIRE SI LE MAITRE BUG ENCORE EN SORTIE DE COMBAT LORS ABANDON
                if(this.player.PlayerList1.isEmpty()){
                    if(this.player.controleinvo){
                        this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si tienes el control de invocación activado ")
                    }
                    else{
                        fight.leftFight(this.player, target)
                        SocketManager.send(target, "FC")
                    }
                }
                else{
                     if(this.player.oneWindows){
                         this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si eres el maestro con el OneWindows activado")
                     }
                     else{
                         if(this.player.controleinvo){
                             this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si tienes el control de invocación activado ")
                         }
                         else{
                             fight.leftFight(this.player, target)
                             SocketManager.send(target, "FC")
                         }
                     }
                }
            }
            else{
                fight.leftFight(this.player, target)
                SocketManager.send(target, "FC")
            }*/
            fight.leftFight(player, target)
            SocketManager.send(target, "FC")
        } else {
            fight.leftFight(player, null)
        }
    }

    private fun readyFight(packet: String) {
        val player = this.player ?: return
        if (player.getFight() == null)
            return
        if (player.getFight().getState() != Constant.FIGHT_STATE_PLACE)
            return

        this.readyDup = System.currentTimeMillis()
        player.setReady(packet.substring(2).equals("1", ignoreCase = true))
        if ( player.getSlaves() != null) {
            if ( player.getSlaves().size > 0) {

                var ok = false
                ok = true
                if (ok) {
                    for (slave in player.PlayerList1) {
                        //Si el esclavo es null
                        if (slave == null) {
                            continue
                        }
                        //Si el esclavo no es sobria nuestro mapa
                        if (slave.getCurMap() !=  player.getCurMap()) {
                            continue
                        }

                        //Verification recursives
                        if (slave.getAccount() != null) {
                            if (slave.getAccount().gameClient != null) {
                                //Se dupliqueF la game acción del maestro para los slaves
                                // slave.getAccount().getGameClient().gamePackets.gameParseDeplacementPacket(GA)
                                try{
                                    slave.setReady(packet.substring(2).equals("1", ignoreCase = true))
                                    //SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(slave.getFight(), 3, slave.getId(), packet.substring(2).equals("1", ignoreCase = true))
                                }
                                catch (e: Exception){
                                    log.error("Error en readyFight", e)
                                    log.info("{}", e.message)
                                }
                            }
                        }
                    }
                }
            }
        }
        player.getFight().verifIfAllReady()
        SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(player.getFight(), 3, player.getId(), packet.substring(2).equals("1", ignoreCase = true))
    }

    fun distPecheur(): Boolean {
        try {
            val packet = actions.get(-1)!!.packet!!.substring(5)
            val player = this.player!!
            val SM = player.getMetierBySkill(java.util.regex.Pattern.compile(";").split(packet)[1].toInt())
            if (SM == null)
                return false
            if (SM.template == null)
                return false
            if (SM.template.id != 36)
                return false
            val dis = PathFinding.getDistanceBetween(player.getCurMap(), java.util.regex.Pattern.compile(";").split(packet)[0].toInt(), player.getCurCell()!!.getId())
            val dist = JobConstant.getDistCanne(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())
            if (dis <= dist)
                return true
        } catch (e: Exception) {
            log.error("Error en distPecheur", e)
        }
        return false
    }
}
