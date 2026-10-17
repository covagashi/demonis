package fight.ia

import fight.Fight
import fight.Fighter

import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import fight.endTurn

/**
 * Creado por Locos el 18/09/2015.
 */
abstract class AbstractIA(
    override var fight: Fight,
    override var fighter: Fighter,
    var count: Byte,
    IA: String
) : IA {

    private val executor: ScheduledExecutorService

    override var isStop: Boolean = false

    init {
        this.executor = Executors.newSingleThreadScheduledExecutor { r ->
            val thread = Thread(r)
            //thread.setDaemon(true);
            thread.name = IA
            thread
        }
    }

    override fun endTurn() {
        if (this.isStop && !this.fighter.isDead) {
            if (this.fighter.haveInvocation()) {
                this.addNext({
                    this.fight.endTurn(false, this.fighter)
                    this.executor.shutdownNow()
                }, 100)
            } else {
                this.fight.endTurn(false, this.fighter)
                this.executor.shutdownNow()
            }
        } else {
            if (this.fighter.isDead)
                this.executor.shutdownNow()

            if (!this.fight.isFinish())
                this.addNext(this::endTurn, 50)
            else
                this.executor.shutdownNow()
        }
    }

    protected fun decrementCount() {
        this.count--
        this.apply()
    }

    protected fun nondecrementCount() {
        this.apply()
    }

    override fun addNext(runnable: Runnable, time: Int) {
        /*while(this.fight.isCurAction() || this.fight.isTraped())
            try {
                time -= 20;
                Thread.sleep(20);
            } catch (InterruptedException e) {}*/
        executor.schedule(runnable, (if (time < 500) 500 else time).toLong(), TimeUnit.MILLISECONDS)
    }
}
