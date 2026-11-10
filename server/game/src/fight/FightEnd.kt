package fight

import area.map.labyrinth.Minotoror
import client.Player
import client.die
import client.getObjetByPos
import client.hasItemTemplate
import client.refreshLife
import client.refreshMapAfterFight
import client.removeByTemplateID
import client.removeItem
import client.setFuneral
import client.setMascotte
import client.teleport
import client.teleportFaction
import client.teleportLaby
import client.unsetFullMorph
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import entity.Collector
import entity.monster.boss.Bandit
import feature.frigost.FrigostRuntime
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.HuppermageRuntimeCatalog
import feature.modernclass.combat.PortalMechanicStateManager
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.SteamerTurretManager
import feature.modernclass.combat.ZobalRuntimeCatalog
import fight.Fight.Companion.FightStateAddFlag
import fight.traps.Trap
import game.world.World
import java.util.*
import java.util.concurrent.TimeUnit
import kernel.Config
import kernel.Constant
import kernel.GameplayOptions
import kernel.Logging
import org.slf4j.LoggerFactory
import other.Action
import util.TimerWaiter

private val log = LoggerFactory.getLogger("fight.Fight")

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.leftFight(playerCaster: Player?, playerTarget: Player?) {
    if (playerCaster == null)
        return

    val caster = this.getFighterByPerso(playerCaster)
    val target = (if (playerTarget != null) this.getFighterByPerso(playerTarget) else null)
    val gladiatroolParticipants: MutableList<Player> = ArrayList()
    if(getType()==Constant.FIGHT_TYPE_GLADIATROOL&&feature.gladiatrool.GladiaRuntime.ready())
        for (f in getTeam0().values)if(f.getPlayer()!=null&&!f.isInvocation())gladiatroolParticipants.add(f.getPlayer()!!)
    if (caster != null) {

        when (getType()) {
            Constant.FIGHT_TYPE_CHALLENGE, Constant.FIGHT_TYPE_AGRESSION, Constant.FIGHT_TYPE_PVM, Constant.FIGHT_TYPE_PVT, Constant.FIGHT_TYPE_CONQUETE, Constant.FIGHT_TYPE_DOPEUL, Constant.FIGHT_TYPE_GLADIATROOL -> {
                if (this.getState() >= Constant.FIGHT_STATE_ACTIVE) {
                    if(!this.beginField && target == null) return
                    if(  !(caster.getPlayer()!!.PlayerList1.isEmpty()) && caster.getPlayer()!!.oneWindows ) {
                        ResetOneWindow(caster,playerCaster,true)
                    }

                    if(  caster.getPlayer()!!.controleinvo ) {
                        ResetOneWindow(caster,playerCaster,true)
                    }

                    this.onFighterDie(caster, caster)
                    caster.setLeft(true)
                    if (this.getFighterByOrdreJeu() != null && this.getFighterByOrdreJeu()!!.getId() == caster.getId())
                        endTurn(false, caster)
                    val player = caster.getPlayer()
                    //initOneWindow(false)
                    player!!.setDuelId(-1)
                    player.setReady(false)
                    player.fight = null
                    player.setAway(false)
                    this.verifIfTeamAllDead()
                    if(!this.finish) {
                        this.onPlayerLoose(caster)
                        SocketManager.GAME_SEND_GV_PACKET(caster.getPlayer()!!)
                    }
                } else if (getState() == Constant.FIGHT_STATE_PLACE) {
                    var isValid = false
                    if (target != null) {
                        if (getInit0() != null && getInit0().getPlayer() != null && caster.getPlayer()!!.getId() == getInit0().getPlayer()!!.getId())
                            isValid = true
                        if (getInit1() != null && getInit1().getPlayer() != null && caster.getPlayer()!!.getId() == getInit1().getPlayer()!!.getId())
                            isValid = true
                    }

                    if (isValid) {// Aquel que hace la acción a lanzar el combate y leave un otro personaje
                        if ((target!!.getTeam() == caster.getTeam()) && (target.getId() != caster.getId())) {
                            SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, target.getPlayer()!!.getId(), getTeamId(target.getId()))
                            if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE || getType() == Constant.FIGHT_TYPE_DOPEUL)
                                SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, target.getPlayer()!!.getId(), getOtherTeamId(target.getId()))
                            val player = target.getPlayer()
                            player!!.setDuelId(-1)
                            player.setReady(false)
                            player.fight = null
                            player.setAway(false)
                            if (player.isOnline())
                                SocketManager.GAME_SEND_GV_PACKET(player)
                            // Se el elimina de la equipo
                            if (this.getTeam0().containsKey(target.getId())) {
                                target.getCell()!!.removeFighter(target)
                                this.getTeam0().remove(target.getId())
                            } else if (this.getTeam1().containsKey(target.getId())) {
                                target.getCell()!!.removeFighter(target)
                                this.getTeam1().remove(target.getId())
                            }

                            for (player1 in this.getMapOld().getPlayers())
                                FightStateAddFlag(getMapOld(), player1)
                        }
                    } else if (target == null) {// Él leave de su lleno gré así que (target = null)
                        var isValid2 = false
                        if (this.getInit0() != null && this.getInit0().getPlayer() != null && caster.getPlayer()!!.getId() == this.getInit0().getPlayer()!!.getId())
                            isValid2 = true
                        if (this.getInit1() != null && this.getInit1().getPlayer() != null && caster.getPlayer()!!.getId() == this.getInit1().getPlayer()!!.getId())
                            isValid2 = true
                        if (isValid2) {// Sea él a lanzar el combate => anulación del combate
                            for (fighter in this.getFighters(caster.getTeam2())) {
                                val player = fighter.getPlayer()
                                player!!.setDuelId(-1)
                                player.setReady(false)
                                player.fight = null
                                player.setAway(false)
                                fighter.setLeft(true)
                                if (caster.getPlayer()!!.getId() != fighter.getPlayer()!!.getId()) {// Aquel que a join el pelea vuelve en el mapa
                                    if (player.isOnline())
                                        SocketManager.GAME_SEND_GV_PACKET(player)
                                } else {// Aquel que a hace el pelea muere + pérdida honor
                                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                        val looseEnergy = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
                                        var totalEnergy = player.getEnergy() - looseEnergy
                                        if (totalEnergy < 0) totalEnergy = 0
                                        player.setEnergy(totalEnergy)
                                        player.setMascotte(0)
                                        if (player.isOnline())
                                            SocketManager.GAME_SEND_Im_PACKET(player, "034;" + looseEnergy)
                                        if (caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null) {
                                            val obj = caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                                            if (obj != null) {
                                                val pets = World.world.getPetsEntry(obj.getGuid())
                                                if (pets != null)
                                                    pets.looseFight(caster.getPlayer()!!)
                                            }
                                        }

                                        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                            var honor = player.get_honor() - 500
                                            if (honor < 0) honor = 0
                                            player.set_honor(honor)
                                            if (player.isOnline())
                                                SocketManager.GAME_SEND_Im_PACKET(player, "076;" + honor)
                                        }

                                        val energy = totalEnergy
                                        if (energy == 0) {
                                            if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                                for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                    if (enemy.getPlayer() != null) {
                                                        if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                            player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                            break
                                                        }
                                                    }
                                                }
                                                player.setFuneral()
                                            } else {
                                                player.setFuneral()
                                            }
                                        } else {
                                            if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                                for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                    if (enemy.getPlayer() != null) {
                                                        if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                            player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                            break
                                                        }
                                                    }
                                                }
                                            } else {
                                                if (player.isOnline()) {
                                                    val split = java.util.regex.Pattern.compile(",").split(player.getSavePosition())
                                                    player.teleport((split[0]).toShort(), (split[1]).toInt())
                                                } else {
                                                    player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                                }
                                            }
                                            player.setPdv(1)
                                        }
                                    }

                                    if (player.isOnline())
                                        SocketManager.GAME_SEND_GV_PACKET(player)
                                }
                            }

                            if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                for (f in this.getFighters(caster.getOtherTeam())) {
                                    if (f.getPlayer() == null)
                                        continue
                                    val player = f.getPlayer()
                                    player!!.setDuelId(-1)
                                    player.setReady(false)
                                    player.fight = null
                                    player.setAway(false)
                                    if (player.isOnline())
                                        SocketManager.GAME_SEND_GV_PACKET(player)
                                }
                            }

                            this.setState(4) // Nosotros asegura de no e arrancar el combate
                            // Combate puntuado: irse en la colocación es abandonar (sprint 44).
                            this.ranked?.let { feature.league.ghost.GhostFights.cancelled(this, playerCaster) }
                            World.world.getMap(this.getMap().getId())!!.removeFight(this.getId())
                            SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(World.world.getMap(this.getMap().getId())!!)
                            SocketManager.GAME_SEND_GAME_REMFLAG_PACKET_TO_MAP(this.getMapOld(), this.getInit0().getId())
                            if (getType() == Constant.FIGHT_TYPE_PVT) {
                                // El atacante se va en la colocación: el recaudador sobrevive (gAS), como al ganar.
                                this.getCollector()!!.inFight = 0
                                this.getCollector()!!.inFightId = -1
                                this.getCollector()!!.clearDefenseFight()
                                World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null && player.isOnline() }.forEach { player -> 
                                    SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                                    SocketManager.GAME_SEND_PERCO_INFOS_PACKET(player, this.getCollector()!!, "S") }
                                World.world.getMap(this.getCollector()!!.map)!!.getPlayers().stream().filter { player -> player != null }
                                        .forEach { player -> SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(player.getGameClient(), player.getCurMap()) }
                            }
                            setMap(null)
                            this.orderPlaying = null
                        } else {// Sea él a rejoin el combate => Left de lui único
                            SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, caster.getPlayer()!!.getId(), getTeamId(caster.getId()))
                            if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE)
                                SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, caster.getPlayer()!!.getId(), getOtherTeamId(caster.getId()))
                            val player = caster.getPlayer()
                            player!!.setDuelId(-1)
                            player.setReady(false)
                            player.fight = null
                            player.setAway(false)
                            caster.setLeft(true)
                            caster.hasLeft()
                            if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE || getType() == Constant.FIGHT_TYPE_DOPEUL) {
                                val loosEnergy = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
                                var totalEnergy = player.getEnergy() - loosEnergy
                                if (totalEnergy < 0) totalEnergy = 0
                                player.setEnergy(totalEnergy)
                                player.setMascotte(0)
                                if (player.isOnline())
                                    SocketManager.GAME_SEND_Im_PACKET(player, "034;" + loosEnergy)
                                if (caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null) {
                                    val obj = caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                                    if (obj != null) {
                                        val pets = World.world.getPetsEntry(obj.getGuid())
                                        if (pets != null)
                                            pets.looseFight(caster.getPlayer()!!)
                                    }
                                }

                                if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                    var honor = player.get_honor() - 500
                                    if (honor < 0)
                                        honor = 0
                                    player.set_honor(honor)
                                    if (player.isOnline())
                                        SocketManager.GAME_SEND_Im_PACKET(player, "076;" + honor)
                                }

                                val energy = totalEnergy
                                if (energy == 0) {
                                    if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                        for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                            if (enemy.getPlayer() != null) {
                                                if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                    player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                    break
                                                }
                                            }
                                        }
                                        player.setFuneral()
                                    } else {
                                        player.setFuneral()
                                    }
                                } else {
                                    if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                        for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                            if (enemy.getPlayer() != null) {
                                                if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                    player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                    break
                                                }
                                            }
                                        }
                                    } else {
                                        if (getType() != Constant.FIGHT_TYPE_PVT)
                                            player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                        else if (!player.getCurMap().hasEndFightAction(0))
                                            player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                    }
                                    player.setPdv(1)
                                }
                            }

                            if (player.isOnline())
                                SocketManager.GAME_SEND_GV_PACKET(player)
                            // Se el elimina de la equipo
                            if (this.getTeam0().containsKey(caster.getId())) {
                                caster.getCell()!!.removeFighter(caster)
                                this.getTeam0().remove(caster.getId())
                            } else if (getTeam1().containsKey(caster.getId())) {
                                caster.getCell()!!.removeFighter(caster)
                                this.getTeam1().remove(caster.getId())
                            }
                            for (player1 in this.getMapOld().getPlayers())
                                FightStateAddFlag(getMapOld(), player1)
                        }
                    }
                }
            }
        }
        if (target == null) {
            if (!caster.getPlayer()!!.isGladiaRun() && caster.getPlayer()!!.getMorphMode())
                if (caster.getPlayer()!!.donjon)
                    caster.getPlayer()!!.unsetFullMorph()
            if (this.getTeam0().containsKey(caster.getId())) {
                caster.getCell()!!.removeFighter(caster)
                this.getTeam0().remove(caster.getId())
            } else if (getTeam1().containsKey(caster.getId())) {
                caster.getCell()!!.removeFighter(caster)
                this.getTeam1().remove(caster.getId())
            }
        }
        if (target != null) {
            if (this.getTeam0().containsKey(target.getId())) {
                target.getCell()!!.removeFighter(target)
                this.getTeam0().remove(target.getId())
            } else if (getTeam1().containsKey(target.getId())) {
                target.getCell()!!.removeFighter(target)
                this.getTeam1().remove(target.getId())
            }
        }
    } else {
        SocketManager.GAME_SEND_GV_PACKET(playerCaster)
        this.getViewer().remove(playerCaster.getId())
        playerCaster.fight = null
        playerCaster.setAway(false)
    }
    for (participant in gladiatroolParticipants)if(participant.getFight()!=this)feature.gladiatrool.GladiaRuntime.playerLeft(participant)
}

fun Fight.endFight(b: Boolean) {

    if (this.launchTime > 1)
        return
    if (b) {
        for (caster in getTeam1().values) {
            try {
                if (caster == null)
                    continue
                caster.setIsDead(true)
            } catch (e: Exception) {
                log.error("Error en endFight", e)
                if (Logging.USE_LOG)
                    Logging.getInstance().write("Error", "EndFight error" + e.message)
            }
        }
        verifIfTeamAllDead()
    } else {
        for (caster in getTeam0().values) {
            try {
                if (caster == null)
                    continue
                caster.setIsDead(true)
            } catch (e: Exception) {
                log.error("Error en endFight", e)
                if (Logging.USE_LOG)
                    Logging.getInstance().write("Error", "EndFight error" + e.message)
            }
        }
        verifIfTeamAllDead()
    }
}

private fun Fight.verifyStillInFight(): Boolean {
    for (f in getTeam0().values) {
        if (f.isCollector())
            return false
        if (f.isInvocation() || f.isDead() || f.getPlayer() == null || f.getMob() != null || f.getDouble() != null || f.hasLeft())
            continue
        if (f.getPlayer() != null && f.getPlayer()!!.getFight() != null && f.getPlayer()!!.getFight().getId() == this.getId()) // Si él ya no es en este combate
            return false
    }
    for (f in getTeam1().values) {
        if (f.isCollector())
            return false
        if (f.isInvocation() || f.isDead() || f.getPlayer() == null || f.getMob() != null || f.getDouble() != null || f.hasLeft())
            continue
        if (f.getPlayer() != null && f.getPlayer()!!.getFight() != null && f.getPlayer()!!.getFight().getId() == this.getId()) // Si él ya no es en este combate
            return false
    }
    return true
}

fun Fight.verifIfTeamIsDead(): Boolean {
    var finish = true
    for (entry in getTeam1().entries) {
        if (entry.value.isInvocation())
            continue
        if (!entry.value.isDead()) {
            finish = false
            break
        }
    }
    return finish
}

fun Fight.verifIfTeamAllDead() {
    if (getState() >= Constant.FIGHT_STATE_FINISHED)
        return

    var team0 = true
    var team1 = true

    for (fighter in getTeam0().values) {
        if (fighter.isInvocation())
            continue
        if (!fighter.isDead()) {
            team0 = false
            break
        }
    }

    for (fighter in getTeam1().values) {
        if (fighter.isInvocation())
            continue
        if (!fighter.isDead()) {
            team1 = false
            break
        }
    }

    if ((team0 || team1 || verifyStillInFight()) && !finish) {
        this.finish = true
        val copyTeam0: MutableMap<Int, Fighter> = HashMap()
        val copyTeam1: MutableMap<Int, Fighter> = HashMap()
        for (entry in this.getTeam0().entries) {
            if (entry.value.getMob() != null)
                if (entry.value.getMob()!!.template.getId() == 375)
                    Bandit.getBandits()!!.setPop(false)
            if(!entry.value.isControllable() && !entry.value.isMultiman())
                copyTeam0.put(entry.key, entry.value)
        }

        for (entry in this.getTeam1().entries) {
            if (entry.value.getMob() != null)
                if (entry.value.getMob()!!.template.getId() == 375)
                    Bandit.getBandits()!!.setPop(false)
            if(!entry.value.isControllable() && !entry.value.isMultiman())
                copyTeam1.put(entry.key, entry.value)
        }

        val winners = team0
        val fighters: ArrayList<Fighter> = ArrayList()
        fighters.addAll(copyTeam0.values)
        fighters.addAll(copyTeam1.values)
        if(this.turn != null) {
            this.turn!!.stop()
        }
        this.turn = null
        try {
            var challenges = ""
            if (((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_GLADIATROOL) && getAllChallenges().size > 0) || (getType() == Constant.FIGHT_TYPE_DOPEUL && getAllChallenges().size > 0)) {
                for (challenge in getAllChallenges().values) {
                    if (challenge != null) {
                        challenge.fightEnd()
                        challenges += (if (challenges.isEmpty()) challenge.getPacketEndFight() else "," + challenge.getPacketEndFight())
                    }
                }
            }

            this.setState(Constant.FIGHT_STATE_FINISHED)
            feature.gladiatrool.GladiaRuntime.finished(this,!winners)
            RoublardBombManager.INSTANCE.cleanup(this)
            ZobalRuntimeCatalog.cleanupFight(this)
            SteamerTurretManager.INSTANCE.cleanup(this)
            EliotropeRuntimeCatalog.cleanupFight(this)
            HuppermageRuntimeCatalog.cleanupFight(this)
            PortalMechanicStateManager.INSTANCE.cleanupFight(this)
            feature.modernclass.combat.ForgelancePortalRuntime.cleanup(this)
            FrigostRuntime.INSTANCE.cleanup(this)
            val winTeam: ArrayList<Fighter> = ArrayList()
            val looseTeam: ArrayList<Fighter> = ArrayList()
            if (winners) {
                looseTeam.addAll(copyTeam0.values)
                winTeam.addAll(copyTeam1.values)
            } else {
                winTeam.addAll(copyTeam0.values)
                looseTeam.addAll(copyTeam1.values)
            }

            if ( (Constant.FIGHT_TYPE_PVM == this.getType() || (Constant.FIGHT_TYPE_GLADIATROOL == this.getType() && !feature.gladiatrool.GladiaRuntime.enabled())) && this.getMapOld().hasEndFightAction(this.getType()) ) {

                for (fighter in winTeam) {
                    val player = fighter.getPlayer()
                    if (player == null)
                        continue
                    if(player.isMultiman())
                    {
                        continue
                    }
                    player.fight = null
                    if (fighter.isDeconnected()) {
                        player.setNeededEndFight(this.getType(), this.getMobGroup())
                        player.getCurMap().applyEndFightAction(player)
                        player.setNeededEndFight(-1, null)
                    } else {
                        player.setNeededEndFight(this.getType(), this.getMobGroup())
                    }

                }

            }

            if(Constant.FIGHT_TYPE_PVM == this.getType()){
                var isPlayerWin = false
                for (fighter in winTeam) {
                    val player = fighter.getPlayer()
                    if (player == null)
                        continue
                    if (player.isMultiman()) {
                        continue
                    }

                    isPlayerWin = true
                }

                if (isPlayerWin) {

                }
            }

            for (fighter in fighters) {
                val player = fighter.getPlayer()
                if (player == null)
                    continue
                if (player.getFight() != null)
                    player.fight = null
                player.refreshLife(false)
                if(player.getCurrentCompagnon() != null)
                {
                    player.deleteCurrentCompagnon()
                    SocketManager.ENVIAR_AI_CAMBIAR_ID(player, player.getId())
                }
                SocketManager.send(player, "SC")
                SocketManager.ENVIAR_AB_PERSONAJE_A_LIDER(player, player)
                //SocketManager.GAME_SEND_ASK(player.getGameClient(), player)
                SocketManager.GAME_SEND_STATS_PACKET(player)
                SocketManager.ENVIAR_AI_CAMBIAR_ID(player, player.getId())
                SocketManager.GAME_SEND_SL_LISTE_SORTS(player)
                SocketManager.GAME_SEND_Aa_TURN_LIDER(player, player)
                SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(player, player)
                if (!player.getCurCell()!!.isWalkable(false))
                    player.setCurCell(player.getCurMap().getCase(player.getCurMap().getRandomFreeCellId()))
                    //player.teleport(player.getCurMap(), player.getCurMap().getRandomFreeCellId())
                if (player.getAccount().isBanned())
                    player.getGameClient().kick()
                if (fighter.isDeconnected())
                    player.getAccount().disconnect(player)
                if(player.getMorphMode())
                    SocketManager.GAME_SEND_SPELL_LIST(player)
            }

            val achievementWinningTeam = if (winners) 2 else 1
            val packet = this.getGE(achievementWinningTeam)
            feature.achievements.AchievementRuntime.victory(this, achievementWinningTeam)
            feature.frigost.quests.FrigostQuestRuntime.victory(this,achievementWinningTeam)
            feature.gladiatrool.GladiaRuntime.huntVictory(this,achievementWinningTeam)
            for (fighter in fighters) {
                val player = fighter.getPlayer()
                if (player != null) {
                    player.fight = null
                    feature.frigost.quests.FrigostQuestRuntime.afterFight(player)
                    feature.gladiatrool.GladiaRuntime.afterHuntFight(player)
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getMap(), fighter.getId().toLong())
                    Database.getStatics().playerData.update(player)
                }

            }

            this.setCurPlayer(-1)
            when (this.getType()) {
                Constant.FIGHT_TYPE_CHALLENGE, Constant.FIGHT_TYPE_AGRESSION, Constant.FIGHT_TYPE_CONQUETE -> {
                    for (fighter in copyTeam1.values) {
                        val player = fighter.getPlayer()
                        if (player != null) {
                            player.setDuelId(-1)
                            player.setReady(false)
                        }
                    }
                }
            }

            for (fighter in this.getTeam0().values) {
                val player = fighter.getPlayer()
                if (player != null && !player.isMultiman()) {
                    player.setDuelId(-1)
                    player.setReady(false)
                }
            }

            for (fighter in this.getFighters(3))
                fighter.getFightBuff().clear()
            this.getMapOld().removeFight(this.getId())
            SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(World.world.getMap(this.getMap().getId())!!)
            val str = (if (this.getPrism() != null) this.getPrism()!!.map.toString() + "|" + this.getPrism()!!.getX() + "|" + this.getPrism()!!.getY() else "")
            this.setMap(null)
            this.orderPlaying = null
            /** WINNER **/
            for (fighter in winTeam) {
                /** Recaudador **/
                if (fighter.getCollector() != null) {
                    World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null }.filter { z -> z.isOnline() }.forEach { player -> 
                        SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                        SocketManager.GAME_SEND_PERCO_INFOS_PACKET(player, fighter.getCollector()!!, "S") }
                    fighter.getCollector()!!.inFight = 0
                    fighter.getCollector()!!.inFightId = -1
                    fighter.getCollector()!!.clearDefenseFight()
                    this.getMapOld().getPlayers().stream().filter { player -> player != null }
                            .forEach { player -> SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(player.getGameClient(), player.getCurMap()) }
                }
                /** Prism **/
                if (fighter.getPrism() != null) {
                    World.world.getOnlinePlayers().stream().filter { player -> player != null }.filter { player -> player.get_align().toInt() == getPrism()!!.alignement }
                            .forEach { player -> SocketManager.SEND_CS_SURVIVRE_MESSAGE_PRISME(player, str) }
                    fighter.getPrism()!!.inFight = -1
                    fighter.getPrism()!!.fightId = -1
                    this.getMapOld().getPlayers().stream().filter { player -> player != null }
                            .forEach { player -> SocketManager.SEND_GM_PRISME_TO_MAP(player.getGameClient(), player.getCurMap()) }
                }

                if (fighter.isInvocation())
                    continue
                if (fighter.hasLeft())
                    continue
                if(fighter.isMultiman())
                    continue
                this.onPlayerWin(fighter, looseTeam)
            }
            /** FIN WINNER **/

            /** LOOSER **/
            for (fighter in looseTeam) {
                if (fighter.getCollector() != null) {
                    World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null }.filter { z -> z.isOnline() }.forEach { player -> 
                        SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                        SocketManager.GAME_SEND_PERCO_INFOS_PACKET(player, fighter.getCollector()!!, "D") }
                    this.getMapOld().RemoveNpc(fighter.getCollector()!!.id)
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getMapOld(), fighter.getCollector()!!.id.toLong())
                    fighter.getCollector()!!.reloadTimer()
                    this.getCollector()!!.delCollector(fighter.getCollector()!!.id)
                    Database.getDynamics().collectorData.delete(fighter.getCollector()!!.id)
                }

                if (fighter.getPrism() != null) {
                    val subarea = this.getMapOld().getSubArea()
                    for (player in World.world.getOnlinePlayers()) {
                        if (player == null)
                            continue
                        if (player.get_align().toInt() == 0) {
                            SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea!!.id.toString() + "|-1|1")
                            continue
                        }

                        if (player.get_align().toInt() == getPrism()!!.alignement)
                            SocketManager.SEND_CD_MORT_MESSAGE_PRISME(player, str)
                        SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea!!.id.toString() + "|-1|0")
                        if (getPrism()!!.conquestArea != -1) {
                            SocketManager.GAME_SEND_aM_ALIGN_PACKET_TO_AREA(player, subarea.area!!.id.toString() + "|-1")
                            subarea.area.prismId = 0
                            subarea.area.setAlignement(0)
                        }
                        SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea.id.toString() + "|0|1")
                    }
                    val id = fighter.getPrism()!!.id
                    subarea!!.prismId = 0
                    subarea.setAlignement(0)
                    this.getMapOld().RemoveNpc(id)
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getMapOld(), id.toLong())
                    World.world.removePrisme(id)
                    Database.getDynamics().prismData.delete(id)
                }

                if (fighter.getMob() != null)
                    continue
                if (fighter.isInvocation())
                    continue
                this.onPlayerLoose(fighter)
            }
            /** FIN LOOSER **/

            for (player in this.getViewer().values) {
                player.refreshMapAfterFight()
                player.setSpec(false)
                player.send(packet)
                if (player.getAccount().isBanned())
                    player.getGameClient().kick()
            }

            for (fighter in fighters) {
                val player = fighter.getPlayer()
                if (player != null) {
                    if (this.isBegin()) {
                        if (!player.isMultiman()) {
                            if (player.getCurMap().getId().toInt() == 8357 && player.hasItemTemplate(7373, 1) && player.hasItemTemplate(7374, 1) && player.hasItemTemplate(7375, 1) && player.hasItemTemplate(7376, 1) && player.hasItemTemplate(7377, 1) && player.hasItemTemplate(7378, 1)) {
                                player.removeByTemplateID(7373, 1)
                                player.removeByTemplateID(7374, 1)
                                player.removeByTemplateID(7375, 1)
                                player.removeByTemplateID(7376, 1)
                                player.removeByTemplateID(7377, 1)
                                player.removeByTemplateID(7378, 1)
                            }
                            player.send(packet)
                            feature.gladiatrool.GladiaRuntime.afterFight(player)
                        }
                    }
                }
            }
        } catch (e: Exception) {
            log.error("Error en verifIfTeamAllDead", e)
            for (fighter in fighters) {
                val player = fighter.getPlayer()
                if (player != null) {
                    player.setDuelId(-1)
                    player.setReady(false)
                    player.fight = null
                    SocketManager.GAME_SEND_GV_PACKET(player)
                }
            }
        } finally {
            // Combate puntuado (sprint 44): resultado a la liga una sola vez, también si algo falló.
            if (this.ranked != null)
                feature.league.ghost.GhostFights.finished(this, team0, team1)
        }

    }

}

fun Fight.onPlayerWin(fighter: Fighter, looseTeam: ArrayList<Fighter>) {
    val player = fighter.getPlayer()
    if (player == null)
        return
    if(player.isGladiaRun()){player.afterFight=true;player.setPdv(Math.max(1,fighter.getPdv()));return;}

    player.afterFight = true
    if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
        val bonbon = player.getObjetByPos(Constant.ITEM_POS_BONBON)
        if (bonbon != null) {
            if (bonbon.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = bonbon.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(bonbon.getGuid(), 1, true, true)
                } else {
                    bonbon.getStats().getEffects().remove(Constant.STATS_TURN)
                    bonbon.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, bonbon)
                }
            }
        }
        val benediction = player.getObjetByPos(Constant.ITEM_POS_BENEDICTION)
        if (benediction != null) {
            if (benediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = benediction.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(benediction.getGuid(), 1, true, true)
                } else {
                    benediction.getStats().getEffects().remove(Constant.STATS_TURN)
                    benediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, benediction)
                }
            }
        }
        val malediction = player.getObjetByPos(Constant.ITEM_POS_MALEDICTION)
        if (malediction != null) {
            if (malediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = malediction.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(malediction.getGuid(), 1, true, true)
                } else {
                    malediction.getStats().getEffects().remove(Constant.STATS_TURN)
                    malediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, malediction)
                }
            }
        }
        val weapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
        if (weapon != null) {
            if (weapon.getTxtStat().containsKey(Constant.STATS_RESIST)) {
                val statNew = Integer.parseInt(weapon.getTxtStat().get(Constant.STATS_RESIST), 16) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(weapon.getGuid(), 1, true, true)
                } else {
                    weapon.getTxtStat().remove(Constant.STATS_RESIST) // se quita los stats "32c"
                    weapon.addTxtStat(Constant.STATS_RESIST, java.lang.Integer.toHexString(statNew)) // se añadido los bonnes stats
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, weapon)
                }
            }
        }
    }

    if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
        if (fighter.getPdv() <= 0)
            player.setPdv(1)
        else
            player.setPdv(fighter.getPdv())
        if (fighter.getLevelUp() || (GameplayOptions.isFullHealAfterPvm() && this.getType() == Constant.FIGHT_TYPE_PVM)) player.fullPDV()
    }

    if (this.getType() == 2)
        if (this.getPrism() != null)
            SocketManager.SEND_CP_INFO_DEFENSEURS_PRISME(player, this.getDefenders())
    if (this.getType() == Constant.FIGHT_TYPE_PVT)
        if (player.getGuildMember() != null)
            if (this.getCollector()!!.guildId == player.getGuildMember()!!.guild.id)
                player.teleportOldMap()
    if (this.getType() == Constant.FIGHT_TYPE_PVM) {
        val obj = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
        if (obj != null) {
            val souls: MutableMap<Int, Int> = HashMap()
            for (f in looseTeam) {
                if (f.getMob() == null)
                    continue
                val id = f.getMob()!!.template.getId()
                if (!souls.isEmpty() && souls.containsKey(id))
                    souls.put(id, souls.get(id)!! + 1)
                else
                    souls.put(id, 1)
            }
            if (!souls.isEmpty()) {
                val pet = World.world.getPetsEntry(obj.getGuid())
                if (pet != null) {
                    pet.eatSouls(player, souls)
                }
            }
        }
    }
}

fun Fight.onPlayerLoose(fighter: Fighter) {
    val player = fighter.getPlayer()
    if (player == null)
        return
    if(player.isGladiaRun())return
    if (player.getMorphMode() && player.donjon)
        player.unsetFullMorph()
    if(this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
        val bonbon = player.getObjetByPos(Constant.ITEM_POS_BONBON)
        if (bonbon != null) {
            if (bonbon.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = bonbon.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(bonbon.getGuid(), 1, true, true)
                } else {
                    bonbon.getStats().getEffects().remove(Constant.STATS_TURN)
                    bonbon.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, bonbon)
                }
            }
        }
        val benediction = player.getObjetByPos(Constant.ITEM_POS_BENEDICTION)
        if (benediction != null) {
            if (benediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = benediction.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(benediction.getGuid(), 1, true, true)
                } else {
                    benediction.getStats().getEffects().remove(Constant.STATS_TURN)
                    benediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, benediction)
                }
            }
        }
        val malediction = player.getObjetByPos(Constant.ITEM_POS_MALEDICTION)
        if (malediction != null) {
            if (malediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                val statNew = malediction.getStats().get(Constant.STATS_TURN) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(malediction.getGuid(), 1, true, true)
                } else {
                    malediction.getStats().getEffects().remove(Constant.STATS_TURN)
                    malediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, malediction)
                }
            }
        }

        val arme = player.getObjetByPos(Constant.ITEM_POS_ARME)
        if (arme != null) {
            if (arme.getTxtStat().containsKey(Constant.STATS_RESIST)) {
                val statNew = Integer.parseInt(arme.getTxtStat().get(Constant.STATS_RESIST), 16) - 1
                if (statNew <= 0) {
                    SocketManager.send(player, "Im160")
                    player.removeItem(arme.getGuid(), 1, true, true)
                } else {
                    arme.getTxtStat().remove(Constant.STATS_RESIST) // se quita los stats "32c"
                    arme.addTxtStat(Constant.STATS_RESIST, java.lang.Integer.toHexString(statNew)) // se añadido los bonnes stats
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, arme)
                }
            }
        }

        if (player.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null && this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
            val obj = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
            if (obj != null) {
                val pets = World.world.getPetsEntry(obj.getGuid())
                if (pets != null)
                    pets.looseFight(player)
            }
        }
    }
    if (player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null)
        player.setMascotte(0)
    if (this.getType() == 2)
        if (this.getPrism() != null)
            SocketManager.SEND_CP_INFO_DEFENSEURS_PRISME(player, this.getDefenders())
    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
        var honor = player.get_honor() - 500
        if (honor < 0) honor = 0
        player.set_honor(honor)
    }

    if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
        val loose = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
        val energy = player.getEnergy() - loose
        player.setEnergy((if (energy < 0) 0 else energy))
        if (player.isOnline())
            SocketManager.GAME_SEND_Im_PACKET(player, "034;" + loose)
        if(Config.INSTANCE.HEROIC) {
            if(fighter.killedBy != null)
                player.die(fighter.killedBy!!.first, fighter.killedBy!!.second)
        } else {
            if (energy <= 0) {
                if (this.getType() == Constant.FIGHT_TYPE_AGRESSION && fighter.getTraqued()) {
                    if (getTeam1().containsValue(fighter))
                        player.teleportFaction(this.getAlignementOfTraquer(this.getTeam0().values, player))
                    else
                        player.teleportFaction(this.getAlignementOfTraquer(this.getTeam1().values, player))
                    player.setEnergy(1)
                } else {
                    player.setFuneral()
                }
            } else {
                if (this.getType() == Constant.FIGHT_TYPE_AGRESSION && fighter.getTraqued()) {
                    if (getTeam1().containsValue(fighter))
                        player.teleportFaction(this.getAlignementOfTraquer(this.getTeam0().values, player))
                    else
                        player.teleportFaction(this.getAlignementOfTraquer(this.getTeam1().values, player))
                } else {
                    if (player.getCurMap() != null && player.getCurMap().getSubArea() != null && (player.getCurMap().getSubArea()!!.id == 319 || player.getCurMap().getSubArea()!!.id == 210)) {
                        player.setNeededEndFightAction(Action(1001, "9558,224", "", null))
                        player.teleportLaby((9558).toShort(), 224)
                        TimerWaiter.addNext( {
                            Minotoror.sendPacketMap(player) // Retarde el paquete si no las puertas su cerrados. El paquete de GameInformation debe hacer chier este pédé
                            player.setPdv(1)
                        }, 3500, TimeUnit.MILLISECONDS)
                    } else {
                        player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                        player.setPdv(1)
                    }
                }
            }
        }
    }
}

fun Fight.getAlignementOfTraquer(fighters: MutableCollection<Fighter>, player: Player): Int {
    for (fighter in fighters)
        if (fighter.getPlayer() != null)
            if (fighter.getPlayer()!!.get_traque()!!.getTraque() == player)
                return (fighter.getPlayer()!!.get_align().toInt()).toInt()
    return 0
}

fun Fight.onGK(player: Player) {
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return
    if (getCurAction().equals("") || current.getId() != player.getId() || getState() != Constant.FIGHT_STATE_ACTIVE)
        return

    SocketManager.GAME_SEND_GAMEACTION_TO_FIGHT(this, 7, this.getCurAction())
    SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 2, current.getId())
    if(!this.getCurAction().equals("casting")) {
        val fighter = getFighterByPerso(player)
        val currentCell = fighter!!.getCell()!!.getId()
        val trapstoInvoke: ArrayList<Trap> = ArrayList()
        val trapsRepuToInvoke: ArrayList<Trap> = ArrayList()
        for (trap in ArrayList(this.getAllTraps())) {
            if (PathFinding.getDistanceBetween(this.getMap(), trap.cell.getId(), currentCell) <= trap.size.toInt()) {
                if (trap.spellID == 73) {
                    trapsRepuToInvoke.add(trap)
                } else {
                    trapstoInvoke.add(trap)
                }
            }
        }
        for (traptoUse in trapstoInvoke) {
                traptoUse.onTraped(fighter)
            if (this.getState() == Constant.FIGHT_STATE_FINISHED)
                break
        }
        for (traptoUse in trapsRepuToInvoke) {
            traptoUse.onTraped(fighter)
            if(this.getState() == Constant.FIGHT_STATE_FINISHED)
                break
        }
    }

    this.setWalkingPacket("")
    this.setCurAction("")
}

fun Fight.LvlMoyenJoueurs(team: ArrayList<Fighter>): Int {
    var levelMoyen =0
    for (fighter in team) {
        levelMoyen = levelMoyen + fighter.getLvl()
    }
    levelMoyen = Math.round((levelMoyen / team.size).toFloat())
    return levelMoyen
}

fun Fight.LvlMaxJoueurs(team: ArrayList<Fighter>): Int {
    var maxLvl =1
    for (fighter in team) {
        if (fighter.getLvl() > maxLvl)
            maxLvl = fighter.getLvl()
    }

    return maxLvl
}
