package fight

import client.Player
import common.SocketManager
import feature.modernclass.combat.RoublardBombManager
import fight.spells.EffectConstant
import java.util.*
import kernel.Constant

// Trasladado de `Fight` en el sprint S05c: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Fight.playerDisconnect(player: Player, verif: Boolean): Boolean {
    // True si entra en modo desconexión en combate, false si no
    if(this.getState() == Constant.FIGHT_STATE_INIT || this.getState() == Constant.FIGHT_STATE_PLACE) {
        player.setReady(true)
        player.getFight().verifIfAllReady()
        SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(this, 3, player.getId(), true)
        return true
    }

    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return false
    val f = getFighterByPerso(player)
    if (f == null)
        return false
    if(player.start != null) {
        this.endFight(true)
        return true
    }

    if (getState() == Constant.FIGHT_STATE_INIT || getState() == Constant.FIGHT_STATE_FINISHED) {
        if (!verif)
            leftFight(player, null)
        return false
    }
    if (f.getNbrDisconnection() >= 5) {
        if (!verif) {
            leftFight(player, null)
            for (e in this.getFighters(7)) {
                if (e.getPlayer() == null || !e.getPlayer()!!.isOnline())
                    continue
                SocketManager.GAME_SEND_MESSAGE(e.getPlayer()!!, f.getPacketsName().toString() + " se ha desconectado más de 5 veces en el mismo combate, hemos decidido hacerle abandonar.", "A00000")
            }
        }
        return false
    }
    if (!verif) {
        if (!isBegin()) {
            player.setReady(true)
            player.getFight().verifIfAllReady()
            SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(player.getFight(), 3, player.getId(), true)
        }
    }
    if (!verif) {
        if (!player.getFight().getFighterByPerso(player)!!.isDeconnected())
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "1182;" + f.getPacketsName().toString() + "~20")
        f.Disconnect()
    }
    if (current.getId() == f.getId())
        endTurn(false, current)
    return true
}

fun Fight.playerReconnect(player: Player): Boolean {
    val current = this.getFighterByOrdreJeu()
    if (current == null)
        return false
    val f = getFighterByPerso(player)
    if (f == null)
        return false
    if (getState() == Constant.FIGHT_STATE_INIT)
        return false
    f.Reconnect()
    if (getState() == Constant.FIGHT_STATE_FINISHED)
        return false
    // Si combate en patios se envíos de im
    val all: ArrayList<Fighter> = ArrayList()
    all.addAll(this.getTeam0().values)
    all.addAll(this.getTeam1().values)
    all.stream().filter { fighter -> fighter != null && fighter.isHide() }.forEach { f1 -> SocketManager.GAME_SEND_GA_PACKET(this, player, 150, f1.getId().toString() + "", f1.getId().toString() + ",4") }
    SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "1184;" + f.getPacketsName())
    if (getState() == Constant.FIGHT_STATE_ACTIVE)
        SocketManager.GAME_SEND_GJK_PACKET(player, getState(), 0, 0, 0, 0, getType()) // Join Fight => getState(), pas d'anulation...
    else {
        if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
            SocketManager.GAME_SEND_GJK_PACKET(player, 2, 1, 1, 0, 0, getType())
        else
            SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
    }

    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, getMap(), (if (f.getTeam() == 0) getInit0() else getInit1()).getId(), f) // Indication de la equipo
    SocketManager.GAME_SEND_STATS_PACKET(player)
    SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
    // Las celdas de muro su un estado servidor persistant : ellas su retransmises al jugador después de la reconstruction de combatientes.
    RoublardBombManager.INSTANCE.syncWallVisualsToPlayer(this, player)
    if (getState() == Constant.FIGHT_STATE_PLACE) {
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt1())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
    } else {
        SocketManager.GAME_SEND_GS_PACKET(player) // Inicio del juego
        SocketManager.GAME_SEND_GTL_PACKET(player, this) // Lista de turnos
        SocketManager.GAME_SEND_GAMETURNSTART_PACKET(player, current.getId(), (System.currentTimeMillis() - launchTime).toInt())
        if (this.getType() == Constant.FIGHT_TYPE_PVM || this.getType() == Constant.FIGHT_TYPE_DOPEUL && this.getAllChallenges().size > 0) {
            this.getAllChallenges().values.stream().filter { challenge -> challenge != null && !challenge.loose() }
                    .forEach { challenge -> 
                        SocketManager.GAME_SEND_CHALLENGE_PERSO(player, challenge.parseToPacket())
                        if(!challenge.loose())
                            challenge.challengeSpecLoose(player) }
        }
        for (f1 in getFighters(3)) {
            f1.sendState(player)
            f1.rebuff()
        }
    }

    if(current.getPlayer() != null && !(current.hasLeft() || current.isDead() || current.getPlayer()!!.passturn ) ) {
        if(current.isInvocation()) {
            // Control de invocación
            initControlInvoc()
        }
        if (current.getPlayer()!!.getSlaveLeader() != null ) {
            //OneWindow
            initOneWindow()
        }
    }

    return true
}
