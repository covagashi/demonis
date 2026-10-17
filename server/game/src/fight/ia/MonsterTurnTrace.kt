/* Version: 1.8.63-work ; Auteur: Demonis contributor.
 * Mesures facultatives, sans nom de personnage, paquet ou donnée de compte.
 * Port de upstream 1.8.102 (fight/ia/MonsterTurnTrace.java, sprint S07). La salida va al logger en vez
 * de System.out (regla de logging del S04). */
package fight.ia

import org.slf4j.LoggerFactory
import java.util.function.Consumer
import java.util.function.LongSupplier

class MonsterTurnTrace(private val clock: LongSupplier, private val output: Consumer<String>) {
    private var enabled = false
    private var fight = 0
    private var actor = 0
    private var start = 0L
    private var computation = 0L
    private var decision = 0L
    private var action = 0L
    private var completed = 0L
    private var requested = 0L

    constructor() : this(LongSupplier { System.nanoTime() }, Consumer { LOG.info(it) })

    @Synchronized
    fun nextActor(fightId: Int, actorId: Int, monster: Boolean, trace: Boolean) {
        val now = clock.asLong
        if (enabled) output.accept("[IA-TIMING] fight=" + fight + " actor=" + actor + " startNs=" + start +
                " computeMs=" + ms(computation) + " lastDecisionNs=" + decision + " lastActionNs=" + action +
                " lastActionCompletedNs=" + completed + " endRequestNs=" + requested + " nextActorNs=" + now +
                " requestToNextMs=" + (if (requested == 0L) -1 else ms(now - requested)) + " totalMs=" + ms(now - start))
        enabled = monster && trace; fight = fightId; actor = actorId; start = now
        computation = 0; decision = 0; action = 0; completed = 0; requested = 0
    }

    @Synchronized
    fun decisionStart(): Long = if (enabled) clock.asLong else 0

    @Synchronized
    fun decisionFinished(began: Long) {
        if (enabled && began != 0L) { decision = clock.asLong; computation += Math.max(0, decision - began) }
    }

    @Synchronized
    fun action(pending: Boolean) {
        if (enabled) { if (pending) action = clock.asLong else if (action != 0L) completed = clock.asLong }
    }

    @Synchronized
    fun endRequested() { if (enabled && requested == 0L) requested = clock.asLong }

    private companion object {
        private val LOG = LoggerFactory.getLogger("fight.ia.MonsterTurnTrace")
        private fun ms(nanos: Long): Long = nanos / 1_000_000
    }
}
