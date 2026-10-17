package fight.turn

import fight.Fight
import fight.Fighter
import util.TimerWaiter

import java.util.concurrent.TimeUnit
import fight.endTurn

class Turn(private val fight: Fight, private val fighter: Fighter, durationMillis: Int) : Runnable {

    val startTime: Long
    private val durationMillis: Int
    private var stop = false

    init {
        this.durationMillis = Math.max(1000, durationMillis)
        TimerWaiter.addNext(this, this.durationMillis + 2000L, TimeUnit.MILLISECONDS)
        this.startTime = System.currentTimeMillis()
    }

    fun getDurationMillis(): Int {
        return durationMillis
    }

    fun stop() {
        this.stop = true
    }

    override fun run() {
        if (this.stop || this.fighter.isDead) {
            this.stop()
            return
        }

        if (this.fight.getOrderPlaying() == null) {
            this.stop()
            return
        }

        if (this.fight.getOrderPlaying()[this.fight.getCurPlayer()] == null) {
            this.stop()
            return
        }

        if (this.fight.getOrderPlaying()[this.fight.getCurPlayer()] !== this.fighter) {
            this.stop()
            return
        }
        this.fight.endTurn(false)
    }
}
