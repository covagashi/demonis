package fight.ia

import fight.Fight
import fight.Fighter
import kernel.GameplayOptions

import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import fight.endTurn
import fight.getFighterByOrdreJeu
import fight.isCurAction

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

    // Upstream 1.8.102 (AbstractIA.java:20-21): volatile, la escriben los hilos de las IA.
    @Volatile
    override var isStop: Boolean = false
    private var terminalScheduled = false

    init {
        this.executor = Executors.newSingleThreadScheduledExecutor { r ->
            val thread = Thread(r)
            //thread.setDaemon(true);
            thread.name = IA
            thread
        }
    }

    override fun endTurn() {
        // Upstream 1.8.102 (AbstractIA.java:52-88).
        // Une IA tardive ne termine jamais le tour de l'acteur suivant.
        if (executor.isShutdown || fighter.isDead || fight.isFinish()
                || fight.getFighterByOrdreJeu() !== fighter) {
            executor.shutdownNow()
            return
        }
        val monster = fighter.getMob() != null
        val terminalDelay = if (monster) GameplayOptions.getMonsterEndTurnDelayMillis() else 500
        if (monster && isStop && (fight.isCurAction() || fight.isTraped())) {
            scheduleTerminal(this::endTurn, 50)
            return
        }
        if (this.isStop && !this.fighter.isDead) {
            if (this.fighter.haveInvocation()) {
                if (terminalScheduled) return
                terminalScheduled = true
                scheduleTerminal({
                    // Recontrôle après l'attente : pas d'avance sur un effet en cours.
                    terminalScheduled = false
                    if (monster && (fight.isCurAction() || fight.isTraped())) { endTurn(); return@scheduleTerminal }
                    this.fight.endTurn(false, this.fighter)
                    this.executor.shutdownNow()
                }, terminalDelay)
            } else {
                this.fight.endTurn(false, this.fighter)
                this.executor.shutdownNow()
            }
        } else {
            if (this.fighter.isDead)
                this.executor.shutdownNow()

            if (!this.fight.isFinish())
                scheduleTerminal(this::endTurn, if (monster) 50 else 500)
            else
                this.executor.shutdownNow()
        }
    }

    protected fun decrementCount() {
        this.count--
        this.runDecision()
    }

    protected fun nondecrementCount() {
        this.runDecision()
    }

    fun runDecision() {
        if (executor.isShutdown || fighter.isDead || fight.isFinish()
                || fight.getFighterByOrdreJeu() !== fighter) return
        val began = fight.monsterTurnTrace.decisionStart()
        try {
            apply()
        } finally {
            fight.monsterTurnTrace.decisionFinished(began)
            // All native IA subclasses write stop directly. Do not wait for
            // the old one-second watcher after their last decision.
            if (fighter.getMob() != null && (isStop || count <= 0)) {
                isStop = true
                scheduleTerminal(this::endTurn, GameplayOptions.getMonsterEndTurnDelayMillis())
            }
        }
    }

    private fun scheduleTerminal(action: Runnable, delay: Int) {
        if (!executor.isShutdown) executor.schedule(action, delay.toLong(), TimeUnit.MILLISECONDS)
    }

    override fun addNext(runnable: Runnable, time: Int) {
        /*while(this.fight.isCurAction() || this.fight.isTraped())
            try {
                time -= 20;
                Thread.sleep(20);
            } catch (InterruptedException e) {}*/
        if (executor.isShutdown) return
        // Preserve requested action/animation time. Remove only the artificial
        // 500ms floor for a monster's short idle/decision callback.
        val delay = if (fighter.getMob() != null && time <= 100) Math.max(50, time) else Math.max(500, time)
        executor.schedule(runnable, delay.toLong(), TimeUnit.MILLISECONDS)
    }
}
