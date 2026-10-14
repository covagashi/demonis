package job

import client.Player
import common.SocketManager
import util.TimerWaiter

import java.util.concurrent.TimeUnit

class JobCraft(@JvmField var jobAction: JobAction, @JvmField var player: Player) {

    private var time = 0
    private var itsOk = true

    init {
        TimerWaiter.addNext(Runnable {
            if (itsOk) jobAction.craft(false, -1)
        }, CRAFT_TIME.toLong(), TimeUnit.MILLISECONDS)

        TimerWaiter.addNext(Runnable {
            if (!itsOk) repeat(time + 1, time, player)
        }, CRAFT_TIME.toLong(), TimeUnit.MILLISECONDS)
    }

    fun setAction(time: Int) {
        this.time = time
        this.jobAction.broken = false
        this.itsOk = false
    }

    fun repeat(time1: Int, time2: Int, player: Player) {
        this.player.sendMessage("La creación es instantánea, puede crear un bug de interfaz")
        this.jobAction.player = player
        this.jobAction.isRepeat = true
        var isOneShotCraft = false
        if (this.jobAction.broke || this.jobAction.broken || player.exchangeAction == null || !player.isOnline) {
            if (player.exchangeAction == null)
                this.jobAction.broken = true
            if (player.isOnline)
                SocketManager.GAME_SEND_Ea_PACKET(this.jobAction.player, if (this.jobAction.broken) "2" else "4")
            this.end()
            return
        } else {
            SocketManager.GAME_SEND_EA_PACKET(this.jobAction.player, 0.toString() + "")
            this.jobAction.craft(this.jobAction.isRepeat, time1 - 1)
            isOneShotCraft = true
        }

        if (time2 <= 0 || isOneShotCraft && !this.jobAction.isMagging()) this.end()
        else {
            TimerWaiter.addNext(Runnable { this.repeat(time1, (time2 - 1), player) }, CRAFT_TIME.toLong(), TimeUnit.MILLISECONDS)
        }
    }

    fun end() {
        SocketManager.GAME_SEND_Ea_PACKET(this.jobAction.player, "1")
        if (this.jobAction.data.isNotEmpty())
            SocketManager.GAME_SEND_EXCHANGE_MOVE_OK_FM(this.jobAction.player, 'O', "+", this.jobAction.data)

        if (this.jobAction.isMagging()) {
            this.jobAction.ingredients.clear()
        }
        this.jobAction.isRepeat = false
        //this.jobAction.setJobCraft(null);

    }

    companion object {
        private const val CRAFT_TIME: Short = 200
    }
}
