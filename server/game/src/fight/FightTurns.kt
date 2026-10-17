package fight

import client.Player
import client.disconnectInFight
import client.getTotalStats
import common.PathFinding
import common.SocketManager
import feature.frigost.FrigostRuntime
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.ModernInvocationControl
import feature.modernclass.combat.PortalModernRuntimeCatalog
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.SteamerTurretManager
import fight.ia.IAHandler
import fight.spells.EffectConstant
import fight.traps.Glyph
import fight.turn.Turn
import java.util.*
import java.util.concurrent.TimeUnit
import kernel.Constant
import kernel.GameplayOptions
import kernel.Logging
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import util.TimerWaiter

private val log = LoggerFactory.getLogger("fight.Fight")

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.initControlInvoc() {
    val invocation = getFighterByOrdreJeu()
    if (!invocation!!.isControllable() || invocation.getInvocator() == null){
        return
    }

    val invocator = invocation.getInvocator()!!.getPlayer()
    if (invocator == null) {
        return
    }

    val master = invocator.getSlaveLeader()
    var controller: Player? = if (master != null && isInFight(master)) master else invocator
    val mandatory = ModernInvocationControl.isMandatory(invocation)
    if (mandatory) controller = ModernInvocationControl.controllerFor(this, invocation)
    if (controller == null || (!mandatory && !isInFight(controller))) {
        return
    }

    // El cliente Retro debe recibir el mismo juego de paquetes que el pipeline OneWindow
    // a fin de bascula réellement la barra de hechizos y las acciones sobria el invocación.
    if (controller.getCurrentCompagnon() != null) {
        controller.deleteCurrentCompagnon()
    }
    controller.setCurrentCompagnon(invocation)
    SocketManager.send(controller, "SC")
    SocketManager.SEND_AB_LEADER_OPTI(invocation.getPlayer()!!, controller)
    // The old GM helper targets the cuenta-less proxy and silently drops the paquete.
    // Register the modern sprite se the real connection before HE/Aa cambios identity.
    if (mandatory) SocketManager.send(controller, this.map!!.getFighterGMPacket(invocation))
    SocketManager.ENVIAR_AI_CAMBIAR_ID(controller, invocation.getId())
    SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(invocation.getPlayer()!!, controller)
    if (!mandatory) SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, invocation)
    SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(invocation.getPlayer()!!, controller)
    SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(invocation, controller)
    // Aa designa explícitamente el entité jugada por el cliente 1.43.7.
    // Sin este paquete, la lista de hechizos del Roublabot es recibida pero el cliente
    // sigue pilotar el Roublard y ya pasar el turno de el invocación.
    SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, invocation.getPlayer()!!)
    // Réémettre la lista después del cambio de identité evita que el cliente
    // conserva el provider de hechizos del propietario.
    SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(invocation, controller)
    SocketManager.GAME_SEND_XC_PACKET(invocation, controller)
}

fun Fight.startTurn() {
    //println("Estamos en startTurn")
    try {
        if(turnTotal > Constant.FIGHT_MAXIMAL_TURN) {
            log.info("El combate ha sido terminado en el turno 666")
            this.endFight(false)
        }

        //if (verifyStillInFight()) {
            verifIfTeamAllDead()
        //}

        if (getState() >= Constant.FIGHT_STATE_FINISHED)
            return

        if (this.getCurPlayer() != -1){
            ResetControl(this.getOrderPlaying().get(this.getCurPlayer()))
        }

        setCurPlayer(getCurPlayer() + 1)
        setCurAction("")
        if (getCurPlayer() >= this.getOrderPlayingSize())
            setCurPlayer(0)
        val current = this.getFighterByOrdreJeu()

        // Upstream 1.8.102 (Fight.java:2086-2087).
        if (current != null)
            monsterTurnTrace.nextActor(getId(), current.getId(), current.getMob() != null,
                    GameplayOptions.isMonsterTurnTraceEnabled())

        for (torebuf in this.getFighters(3)) {
            if (torebuf.toRebuff) {
                torebuf.rebuff()
                torebuf.toRebuff = false
            }
        }

        if (current == this.getOrderPlaying().get(0) && !current.isControllable()) {
            turnTotal++
        }

        // Gestión de glifos
        if(!current!!.isDead()) {
            val glyphs: ArrayList<Glyph> = ArrayList(this.getAllGlyphs()) // Copia del tabla
            for (glyph in glyphs) {
                if (glyph.caster.getId() == current.getId()) {
                    if (glyph.decrementDuration() == 0) {
                        getAllGlyphs().remove(glyph)
                        glyph.disappear()
                        continue
                    }
                }

                if (ArrayUtils.contains(glyph.cellsZone?.toTypedArray(), current.getCell()))
                    glyph.onTrapped(current)
            }
        }

        if(!current.isDead()) {
            setCurFighterPa(current.getPa())
            setCurFighterPm(current.getPm())
            setCurFighterUsedPa()
            setCurFighterUsedPm()
            current.setCurRemovedPa(0)
            current.setCurRemovedPm(0)
            RoublardBombManager.INSTANCE.onTurnStart(this, current)
            SteamerTurretManager.INSTANCE.onTurnStart(this, current)
            PortalModernRuntimeCatalog.onTurnStart(this, current)
            EliotropeRuntimeCatalog.onTurnStart(this, current)
            feature.modernclass.combat.HuppermagePortalRuntime.onTurnStart(this,current)
            FrigostRuntime.INSTANCE.onTurnStart(this, current)
            feature.gladiatrool.GladiaFightRules.turnStart(this,current)
        }

        if(!current.isDead())
            current.applyBeginningTurnBuff(this)
        if (current.hasLeft() || current.isDead() && !(current.isInvocation()) ) {
            this.endTurn(false, current)
            return
        }

        if (current.isDead()) {
            endTurn(false, current)
            return
        }

        if (getState() == Constant.FIGHT_STATE_FINISHED)
            return

        if (current.getPdv() <= 0) {
            onFighterDie(current, getInit0())
            return
        }

        // resetea de Máx de Chatis
        current.chatiValue.clear()
        if (current.hasBuff(Constant.EFFECT_PASS_TURN)) {
            endTurn(false, current)
            return
        }

        // SI .pass
        if (current.getPlayer() != null) {
            if (current.getPlayer()!!.passturn) {
                endTurn(false, current)
                return
            }
        }

        if (current.getPlayer() != null && !(current.hasLeft() || current.isDead() || current.getPlayer()!!.passturn || current.hasBuff(Constant.EFFECT_PASS_TURN) )) {
            if (current.isInvocation()) {// Control de invocación
                initControlInvoc()
            }
            else if (current.getPlayer()!!.getSlaveLeader() != null) {  //OneWindow
                initOneWindow()
            }
        }

        current.refreshLaunchedSort()
        feature.frigost.quests.QuestCompanionSupport.turnStart(current)
        // La duree es relue a cada nuevo turno. Una modificación de
        // gameplay.combat.turnSeconds s'applique donc sans recharger Constant.
        val turnDuration = GameplayOptions.getTurnDurationMillis()
        SocketManager.GAME_SEND_GAMETURNSTART_PACKET_TO_FIGHT(this, 7, current.getId(), turnDuration, turnTotal)
        current.setCanPlay(true)
        // El temporizador servidor usa exactement la mismo duree que aquella annoncee al cliente.
        this.turn = Turn(this, current, turnDuration)
        if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() || getType() == Constant.FIGHT_TYPE_DOPEUL && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector())
            for (challenge in this.getAllChallenges().values)
                if (challenge != null)
                    challenge.onPlayerStartTurn(current)
        if (current.isDeconnected()) {
            current.setTurnRemaining()
            if (current.getTurnRemaining() <= 0) {
                if (current.getPlayer() != null) {
                    leftFight(current.getPlayer(), null)
                    current.getPlayer()!!.disconnectInFight()
                } else {
                    onFighterDie(current, current)
                    current.setLeft(true)
                }
            } else {
                SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "0162;" + current.getPacketsName().toString() + "~" + current.getTurnRemaining())
                this.endTurn(false, current)
                return
            }
        }

        if (SteamerTurretManager.INSTANCE.isTurret(current) && !current.isControllable()) {
            feature.modernclass.combat.SteamerTurretSpellGrade.runAutonomousTurn(this,current)
            this.endTurn(false,current)
            return
        }
        if (current.getPlayer() == null || current.getDouble() != null || current.getCollector() != null)
            IAHandler.select(this, current)
    }
    catch (e: Exception){
        log.error("Error en startTurn", e)
        log.info("Error con el turno : " +  e.message)
        val current = this.getFighterByOrdreJeu()
        this.endTurn(false, current!!)
    }
}

fun Fight.endTurn(onAction: Boolean, f: Fighter) {
    return synchronized(this) {
        try {
            val current = this.getFighterByOrdreJeu()
            if (current != null) {
                if (f == current) {
                    monsterTurnTrace.endRequested()
                    this.endTurn(onAction)
                }
                else{
                   // this.endTurn(false,current!!)
                }
            }
        }
        catch (e: Exception){
            log.error("Error en endTurn", e)
            log.info("Error con el turno")
            val current = this.getFighterByOrdreJeu()
            this.endTurn(onAction)
        }

    }
}

fun Fight.endTurn(onAction: Boolean) {
    return synchronized(this) {
        val current = this.getFighterByOrdreJeu()
        try {
            if (getState() >= Constant.FIGHT_STATE_FINISHED)
                return
            if (this.turn != null)
                this.turn!!.stop()
            if(current == null){
                startTurn()
                return
            }

            if (current.hasLeft() || current.isDead()) {
                startTurn()
                return
            }

            if (!this.getCurAction().equals("")) {
                this.boucle++
                if(this.boucle > 4){
                    this.setCurAction("")
                    if(current.getPlayer() != null){
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, (current.getId()).toString() + "", (current.getId()).toString() + ",-0")
                        if (Logging.USE_LOG) {
                            Logging.getInstance().write("Error", "Action de " + current.getPlayer()!!.getName().toString() + " desbloqueado " + this.getMap().getId())
                        }
                    }
                    boucle = 0
                }

                TimerWaiter.addNext({ this.endTurn(onAction, current) }, 200, TimeUnit.MILLISECONDS)
                return
            }

            if(current.getState(EffectConstant.ETAT_PORTEUR) == 0)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, (current.getId()).toString() + "", (current.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GAMETURNSTOP_PACKET_TO_FIGHT(this, 7, current.getId())
            current.setCanPlay(false)
            setCurAction("")
            if(onAction)
                TimerWaiter.addNext({ this.newTurn(current) }, 2100, TimeUnit.MILLISECONDS)
            else
                this.newTurn(current)
        } catch (e: NullPointerException) {
            log.error("Error en endTurn", e)
            if (Logging.USE_LOG) {
                Logging.getInstance().write("Error", "endTurn error " + e.message + " " + e.localizedMessage)
            }
            this.endTurn(false)
        }

    }
}

fun Fight.resetRoublabotControl(invocation: Fighter) {
    if (ModernInvocationControl.isMandatory(invocation)) {
        resetMandatoryInvocationControl(invocation)
        return
    }
    if (invocation == null || invocation.getInvocator() == null) return
    val owner = invocation.getInvocator()
    val ownerPlayer = owner!!.getPlayer()
    if (ownerPlayer == null || ownerPlayer.getFight() == null) return
    val master = ownerPlayer.getSlaveLeader()
    val controller = if (master != null && isInFight(master)) master else ownerPlayer
    val controllerFighter = if (master != null && isInFight(master)) getFighterByPerso(master) else getFighterByPerso(ownerPlayer)
    if (controllerFighter == null || !isInFight(controller)) return
    ResetOneWindow(controllerFighter, controller, false)
    // ResetOneWindow restaura ya el personaje actif y la lista de hechizos.
    // El paquete Aa final fuerza el cliente 1.43.7 a reconstruire la barra de hechizos
    // después de la disparition de una invocación contrôlable efímero.
    SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, controller)
    // La lista jugador directe es renvoyée después Aa a fin de reconstruire la barra
    // de hechizos aunque el cliente tenía conservado el provider de el invocación.
    SocketManager.GAME_SEND_SL_LISTE_SORTS(controller)
    SocketManager.GAME_SEND_SL_LISTE(controllerFighter)
}

/** Release only the actual controlled entity; another summon's death must not steal its UI. */
fun Fight.resetMandatoryInvocationControl(invocation: Fighter) {
    val controller = ModernInvocationControl.controllerFor(this, invocation)
    if (controller == null || controller.getCurrentCompagnon() != invocation) return
    val controllerFighter = getFighterByPerso(controller)
    if (controllerFighter == null) return
    ResetOneWindow(controllerFighter, controller, false)
    restoreControllableInvocationOwner(controller, controllerFighter)
}

fun Fight.removeRoublabotAfterTurn(robot: Fighter, owner: Fighter) {
    if (robot == null || robot.isDead()) return
    val orderIndex = this.getOrderPlaying().indexOf(robot)
    val wasCurrent = orderIndex >= 0 && orderIndex == this.getCurPlayer()
    // El Roublabot es quitado después de la clôture normal de su turno a fin de evitar una récursion endTurn/onFighterDie.
    robot.setCanPlay(false)
    robot.setPdv(0)
    this.onFighterDie(robot,if (owner == null) robot else owner)
    if (orderIndex >= 0 && orderIndex < this.getOrderPlaying().size && this.getOrderPlaying().get(orderIndex).getId() == robot.getId()) {
        this.getOrderPlaying().removeAt(orderIndex)
    } else {
        this.getOrderPlaying().remove(robot)
    }
    this.getTeam0().remove(robot.getId())
    this.getTeam1().remove(robot.getId())
    if (owner != null && owner.getPlayer() != null && robot.getPlayer() != null) {
        owner.getPlayer()!!.getAllCompagnons().remove(robot.getPlayer())
    }

    // Después eliminación del combatiente corriente, el índice es replacé justo antes el próximo combatiente real.
    if (wasCurrent) {
        this.setCurPlayer(orderIndex - 1)
    } else if (orderIndex >= 0 && this.getCurPlayer() > orderIndex) {
        this.setCurPlayer(this.getCurPlayer() - 1)
    }

    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, (robot.getId()).toString() + "", this.getGTL())
}

private fun Fight.ResetControl(current: Fighter) {
    if (ModernInvocationControl.isMandatory(current)) {
        resetMandatoryInvocationControl(current)
        return
    }
    if (current != null ) {
        var MasterFighter: Fighter? = null
        if (current.getPlayer() != null) {
            val ToEndTrun = current.getPlayer()
            // Si el aquel que juega actualmente es una invo
            if (current.isInvocation()) {
                // Se recupera su invocateur
                val Invocateur = current.getInvocator()!!.getPlayer()
                // Si el invocateur es lui mismo controllé por un maestro
                if (Invocateur!!.getSlaveLeader() != null) {
                    if ((current.isControllable() || Invocateur.getSlaveLeader()!!.controleinvo || Invocateur.controleinvo) && Invocateur.getSlaveLeader()!!.getFight() != null) {
                        //RAF porque por el control
                        MasterFighter = this.getFighterByPerso(Invocateur.getSlaveLeader()!!)
                        if(MasterFighter!= null) {
                            ResetOneWindow(MasterFighter, Invocateur.getSlaveLeader()!!, false)
                            restoreControllableInvocationOwner(Invocateur.getSlaveLeader(), MasterFighter)
                        }
                    }
                } else {
                    // Si no Se procède a el envía de stats de el invocateur
                    if ((current.isControllable() || Invocateur.controleinvo) && Invocateur.getFight() != null) {
                        //RAF porque por el control
                        MasterFighter = this.getFighterByPerso(Invocateur)
                        if(MasterFighter!= null) {
                            ResetOneWindow(MasterFighter, Invocateur, false)
                            restoreControllableInvocationOwner(Invocateur, MasterFighter)
                        }
                    }
                }

            } else {
                // Se resetea un jugador controllé por un maestro
                if (ToEndTrun!!.getSlaveLeader() != null) {
                    if (ToEndTrun.getSlaveLeader()!!.oneWindows && ToEndTrun.getSlaveLeader()!!.getFight() != null) {
                        //RAF porque por el control
                        MasterFighter = this.getFighterByPerso(ToEndTrun.getSlaveLeader()!!)
                        if(MasterFighter!= null) {
                            ResetOneWindow(MasterFighter, ToEndTrun.getSlaveLeader()!!, false)
                            restoreControllableInvocationOwner(ToEndTrun.getSlaveLeader(), MasterFighter)
                        }
                    }
                }
            }
        }
    }
}

/**
 * Restaura explícitamente el identité local y la barra de hechizos después del turno
 * de una invocación contrôlable persistante (Grimace, Roquet, compañero).
 */
private fun Fight.restoreControllableInvocationOwner(controller: Player?, controllerFighter: Fighter?) {
    if (controller == null || controllerFighter == null) return
    SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, controller)
    SocketManager.GAME_SEND_SL_LISTE_SORTS(controller)
    SocketManager.GAME_SEND_SL_LISTE(controllerFighter)
}

private fun Fight.newTurn(current: Fighter?) {
    var current = current
    // Si envenenado (Crear una función applyEndTurnbuff si de otros efectos existen)
    if(current == null){
        current = getFighterByOrdreJeu()
    }

    if (current != null) {
        RoublardBombManager.INSTANCE.onTurnEnd(this, current)
        EliotropeRuntimeCatalog.onTurnEnd(this,current)
        feature.modernclass.combat.HuppermagePortalRuntime.onTurnEnd(this,current)
        FrigostRuntime.INSTANCE.onTurnEnd(this, current)
    }

    try {

        // Entonces sí pero no a gestionado en una función a parte (Veneno PA a la fin del turno)
        // Faudrait hacer una lista de EndTurnBuff mismo si je no sé si y'en a de otro
        for (SE in current!!.getBuffsByEffectID(131)) {
            SE.applyEffect_EndingTurnBuff(this,current)
        }

        // De mismo los Glyph deberé ser gestionado en una función (además los glyph no es al inicio de turno ? ah salvo la blyphe de mierda de blops)
        val glyphs: ArrayList<Glyph> = ArrayList() // Copia del tabla
        glyphs.addAll(getAllGlyphs())
        for (g in glyphs) {
            if (getState() >= Constant.FIGHT_STATE_FINISHED)
                return
            // Si en el glifo
            if(current == null)
                break
            val dist = PathFinding.getDistanceBetween(getMap(), current.getCell()!!.getId(), g.cell.getId())
            if (dist <= g.size && g.spell == 476)// 476 a efecto al final de turno, entonces el jugador es en el glifo
                g.onTrapped(current)
        }

        if(current != null) {
            /*if (current.getPdv() <= 0)
                onFighterDie(current, getInit0());*/

            if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() && current.getTeam() == 0 || getType() == Constant.FIGHT_TYPE_DOPEUL && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() && current.getTeam() == 0) {
                for (c in getAllChallenges().entries) {
                    if (c.value == null)
                        continue
                    c.value.onPlayerEndTurn(current)
                }
            }
            setCurFighterUsedPa()
            setCurFighterUsedPm()
            setCurFighterPa(current.getTotalStats().getEffect(EffectConstant.STATS_ADD_PA))
            setCurFighterPm(current.getTotalStats().getEffect(EffectConstant.STATS_ADD_PM))
            current.refreshEndTurnBuff()
            SteamerTurretManager.INSTANCE.onTurnEnd(this,current)
            if (current.getPlayer() != null) {
                if (current.getPlayer()!!.isOnline()) {
                    SocketManager.GAME_SEND_STATS_PACKET(current.getPlayer()!!)
                }
            }
            SocketManager.GAME_SEND_GTR_PACKET_TO_FIGHT(this, 7, current.getId())
        }
        SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
        //SocketManager.GAME_SEND_GTU_PACKET_TO_FIGHT(this,7)
        //SocketManager.GAME_SEND_GTR_PACKET_TO_FIGHT(this, 7, current.getId())
        // Las invocaciones temporaires contrôlables su quitadas solo después de la clôture red de su turno.
        RoublardBombManager.INSTANCE.onTurnFinalized(this, current)
        // Temporizador de una segundo é la fin del turno
        this.startTurn()
    }
    catch (e: Exception) {
        log.error("Error en newTurn", e)
        log.info("{}", e.message)
        if (Logging.USE_LOG)
            Logging.getInstance().write("Error", "newTurn error " + e.message + " " + e.localizedMessage)
        this.startTurn()
    }

}

fun Fight.playerPass(player: Player) {
    val fighter = getFighterByPerso(player)
    if (fighter != null)
        if (fighter.canPlay() && this.getCurAction().isEmpty())
            this.endTurn(false, fighter)
}

fun Fight.getFighterByOrdreJeu(): Fighter? {
    if (this.orderPlaying == null)
        return null
    if (this.curPlayer >= this.orderPlaying!!.size)
        this.curPlayer = this.orderPlaying!!.size - 1
    if (this.curPlayer < 0)
        this.curPlayer = 0
    val orderPlaying = this.orderPlaying!!
    if (orderPlaying.size <= 0)
        return null
    var current: Fighter? = null
    try {
        current = orderPlaying.get(this.curPlayer)
    } catch (e: Exception) {
        log.error("Error en getFighterByOrdreJeu", e)
        if (Logging.USE_LOG)
            Logging.getInstance().write("Error", "getFighterByOrdreJeu error" + e.message + " " + e.localizedMessage)
    }
    return current
}

fun Fight.getOrderPlayingSize(): Int {
    if (this.orderPlaying == null)
        return 0
    val orderPlaying = this.orderPlaying!!
    if (orderPlaying.size <= 0)
        return 0
    return orderPlaying.size
}
