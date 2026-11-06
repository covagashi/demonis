package client

import common.SocketManager
import database.Database
import game.world.World
import java.util.*
import kernel.Config
import kernel.Constant
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

// Trasladado de `Player` en el sprint S05b: extensiones con el cuerpo original (ver `tools/audit/s05b`).

fun Player.getGrade(): Int {
    if (_align.toInt() == Constant.ALIGNEMENT_NEUTRE)
        return 0
    if (_honor >= 17500)
        return 10
    for (n in 1..10)
        if (_honor < World.world.getExpLevel(n)!!.pvp)
            return n - 1
    return 0
}

/**
 * Sprint 45: grado que se pinta en las alas. Con la liga es el de la división de la temporada
 * (Bronce sin combates); el resto del juego (prisión, conquista, condiciones `PP`) sigue usando
 * [getGrade], que sale del honor congelado desde el sprint 40.
 */
fun Player.getWingGrade(): Int {
    if (_align.toInt() == Constant.ALIGNEMENT_NEUTRE)
        return 0
    if (Config.INSTANCE.LEAGUE_ENABLED)
        feature.league.LeagueHooks.wings?.let { return it.wingGrade(this) }
    return getGrade()
}

fun Player.modifAlignement(i: Int) {
    _honor = 0
    _deshonor = 0
    _align = (i).toByte()
    _aLvl = 1
    SocketManager.GAME_SEND_ZC_PACKET(this, i)
    SocketManager.GAME_SEND_STATS_PACKET(this)
    if (getGuild() != null)
        Database.getDynamics().guildMemberData.update(this)
}

fun Player.toggleWings(c: Char) {
    if (_align.toInt() == Constant.ALIGNEMENT_NEUTRE)
        return
    // Sprint 40: sin agresiones bajar las alas no cuesta honor y el rango queda congelado.
    val hloose = feature.aggression.Aggression.wingsHonorLoss(Config.INSTANCE.PLAYER_AGGRESSION_ENABLED, _honor)
    when (c) {
        '*' -> {
            SocketManager.GAME_SEND_GIP_PACKET(this, hloose)
            return
            }
        '+' -> {
            setShowWings(true)
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
            Database.getStatics().playerData.update(this)
            }
        '-' -> {
            setShowWings(false)
            _honor -= hloose
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
            Database.getStatics().playerData.update(this)
        }
    }
    SocketManager.GAME_SEND_STATS_PACKET(this)
}

fun Player.addHonor(winH: Int) {
    if (_align.toInt() == 0)
        return
    val curGrade = getGrade()
    _honor += winH
    if (_honor > 18000) _honor = 18000
    SocketManager.GAME_SEND_Im_PACKET(this, "080;" + winH)
    //Cambio de grado
    if (getGrade() != curGrade) {
        SocketManager.GAME_SEND_Im_PACKET(this, "082;" + getGrade())
    }
}

fun Player.remHonor(losePH: Int) {
    if (_align.toInt() == 0)
        return
    val curGrade = getGrade()
    _honor -= losePH
    SocketManager.GAME_SEND_Im_PACKET(this, "081;" + losePH)
    //Cambio de grado
    if (getGrade() != curGrade) {
        SocketManager.GAME_SEND_Im_PACKET(this, "083;" + getGrade())
    }
}

fun Player.leaveEnnemyFaction() {
    if (!isInEnnemyFaction)
        return //no en prisión no se hace la commande
    val pGrade = this.getGrade()
    val compar = System.currentTimeMillis()
            - (enteredOnEnnemyFaction + 60000 * pGrade)
    when ((pGrade).toInt()) {
        1 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 1 minuto de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        2 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 2 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        3 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 3 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        4 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 4 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        5 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 5 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        6 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 6 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        7 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 7 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        8 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 8 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        9 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 9 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
        10 -> {
            if (compar >= 0) {
                leaveFaction()
                this.sendMessage("Acabas de ser liberado de prisión tras 10 minutos de espera.")
            } else {
                var restant = -compar
                if (restant <= 1000)
                    restant = 1000
                this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
            }
        }
    }
    Database.getStatics().playerData.update(this)
}

fun Player.leaveEnnemyFactionAndPay(perso: Player) {
    if (!isInEnnemyFaction)
        return //no en prisión no se hace la commande
    val pGrade = perso.getGrade()
    val curKamas = perso.getKamas()
    when ((pGrade).toInt()) {
        1 -> {
            if (curKamas < 1000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 1000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        2 -> {
            if (curKamas < 2000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 2000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        3 -> {
            if (curKamas < 3000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 3000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        4 -> {
            if (curKamas < 4000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 4000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        5 -> {
            if (curKamas < 5000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 5000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        6 -> {
            if (curKamas < 7000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 7000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        7 -> {
            if (curKamas < 9000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 9000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        8 -> {
            if (curKamas < 12000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 12000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        9 -> {
            if (curKamas < 16000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 16000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
        10 -> {
            if (curKamas < 25000) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
            } else {
                val countKamas = 25000
                var newKamas = curKamas - countKamas
                if (newKamas < 0)
                    newKamas = 0
                perso.setKamas(newKamas)
                leaveFaction()
                SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
            }
        }
    }
    Database.getStatics().playerData.update(this)
    SocketManager.GAME_SEND_STATS_PACKET(perso)
}

fun Player.leaveFaction() {
    try {
        isInEnnemyFaction = false
        enteredOnEnnemyFaction = 0
        warpToSavePos()
    } catch (e: Exception) {
        log.error("Error en leaveFaction", e)
    }
}

fun Player.getAlignMap(): Int {
    if (this.getCurMap().getSubArea() == null)
        return -1
    if (this.getCurMap().getSubArea()!!.alignement == 0)
        return 1
    if (this.getCurMap().getSubArea()!!.alignement == this.get_align().toInt())
        return 1
    return -1
}
