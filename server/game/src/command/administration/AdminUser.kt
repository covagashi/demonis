package command.administration;

import client.Account;
import client.Player;
import common.SocketManager;
import game.GameClient;
import game.world.World;
import kernel.Config;
import kernel.Main;

import javax.swing.Timer;
import java.awt.event.ActionEvent;
import java.awt.event.ActionListener;

abstract class AdminUser(player: Player) {

    private val account: Account = player.getAccount()
    private val player: Player = player
    private val client: GameClient? = player.getAccount().gameClient

    private var timerStart: Boolean = false
    private var timer: Timer? = null

    fun getAccount(): Account {
        return account
    }

    fun getPlayer(): Player {
        return player
    }

    fun getClient(): GameClient? {
        return client
    }

    fun isTimerStart(): Boolean {
        return timerStart
    }

    fun setTimerStart(timerStart: Boolean) {
        this.timerStart = timerStart
    }

    fun getTimer(): Timer? {
        return timer
    }

    fun setTimer(timer: Timer?) {
        this.timer = timer
    }

    fun createTimer(timer: Int): Timer {
        World.sendWebhookInformations(Config.INSTANCE.DISCORD_CHANNEL_INFO ?: "", " Se ha programado un reinicio en " + timer + " minutes.", this.getPlayer())
        val action = object : ActionListener {
            var time = timer

            override fun actionPerformed(event: ActionEvent) {
                time = time - 1
                if (time == 1)
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$time minute")
                else
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;$time minutes")
                if (time <= 0) Main.INSTANCE.stop("Shutdown by an administrator")
            }
        }
        return Timer(60000, action)
    }

    // Format 1.43.7 console admin (cf. dofus.aks.Basics.onAuthorizedCommand) :
    //   BAT{type}|{reportFlag}|{commandName}|{message}
    //   - tipo        : 0 = log, 1 = error, 2 = info
    //   - reportFlag  : 0 = no de enlace report
    //   - commandName : nombre de la commande (vacío aceptado)
    //   - mensaje     : contenido, puede contener de '|' (joinés cliente-side)
    fun sendMessage(message: String) {
        this.player.send(buildConsolePacket(0, message))
    }

    fun sendErrorMessage(message: String) {
        this.player.send(buildConsolePacket(1, message))
    }

    fun sendSuccessMessage(message: String) {
        this.player.send(buildConsolePacket(2, message))
    }

    abstract fun apply(packet: String)

    companion object {
        private fun buildConsolePacket(type: Int, message: String?): String {
            var message = message
            if (message == null) message = ""
            return "BAT" + type + "|0||" + message.replace("\r", "").replace("\n", "")
        }
    }
}
