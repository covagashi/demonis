package feature.league

import java.util.Random

/** Un jugador en la cola puntuada. */
class QueueEntry(
    val playerId: Int,
    val accountId: Int,
    val level: Int,
    val ip: String,
    val rating: Int,
    val joinedAtMs: Long,
    /** Mapa al entrar: si cambia de mapa a mano, sale de la cola. */
    val mapId: Int,
) {
    var state: String = LeagueProtocol.States.LIVE

    fun waitedSeconds(nowMs: Long): Long = maxOf(0L, (nowMs - joinedAtMs) / 1000)
}

/** Lo que la cola necesita del resto del game; en producción lo da `League`. */
interface QueuePorts {
    fun season(): String

    /** Sigue conectado, sin combate, en el mismo mapa y sin otra cola. */
    fun stillQueued(entry: QueueEntry): Boolean

    /** Misma cuenta, misma IP y límite de pareja (y de ataques de cada uno). */
    fun liveAllowed(a: QueueEntry, b: QueueEntry): Boolean

    /** Fantasmas elegibles a la distancia de Elo mínima (ver `LeagueService.ghostCandidates`). */
    fun ghostCandidates(attacker: QueueEntry, levelWindow: Int, queued: Set<Int>): List<GhostCandidate>

    /** El que monta los combates; null si el combate puntuado no está conectado. */
    fun starter(): QueueStarter?

    /** Un combate acaba de arrancar (cuenta para los límites hasta que acabe). */
    fun started(context: RankedContext)

    fun send(playerId: Int, packet: String)

    fun warn(message: String)
}

/** Arranque de combates por ids de la cola; en producción, un envoltorio de [RankedFightStarter]. */
interface QueueStarter {
    fun startLive(attacker: QueueEntry, defender: QueueEntry, context: RankedContext): Boolean

    fun startGhost(attacker: QueueEntry, ghost: GhostCandidate, context: RankedContext): Boolean
}

/**
 * Cola puntuada (sprint 44, T4): cada [tick] (2 s) empareja en vivo; pasada la espera busca
 * fantasma con una ventana de nivel creciente; a los 5 minutos saca al jugador con `none`.
 */
class LeagueQueue(
    private val ports: QueuePorts,
    private val waitSeconds: () -> Int,
    private val random: Random,
) {
    private val entries = LinkedHashMap<Int, QueueEntry>()
    private var lastWarnMs: Long? = null

    @Synchronized
    fun contains(playerId: Int) = playerId in entries

    @Synchronized
    fun queued(): Set<Int> = entries.keys.toSet()

    @Synchronized
    fun join(entry: QueueEntry): Boolean {
        if (entry.playerId in entries) return false
        entries[entry.playerId] = entry
        ports.send(entry.playerId, LeagueProtocol.status(LeagueProtocol.States.LIVE, 0))
        return true
    }

    /** Sale de la cola por cualquier motivo; true si estaba. */
    @Synchronized
    fun leave(playerId: Int): Boolean {
        entries.remove(playerId) ?: return false
        ports.send(playerId, LeagueProtocol.status(LeagueProtocol.States.IDLE, 0))
        return true
    }

    @Synchronized
    fun statusPacket(playerId: Int, nowMs: Long): String {
        val e = entries[playerId] ?: return LeagueProtocol.status(LeagueProtocol.States.IDLE, 0)
        return LeagueProtocol.status(e.state, e.waitedSeconds(nowMs))
    }

    @Synchronized
    fun tick(nowMs: Long) {
        for (e in entries.values.toList()) if (!ports.stillQueued(e)) leave(e.playerId)
        for (e in entries.values.toList()) {
            if (e.waitedSeconds(nowMs) >= MAX_SECONDS) {
                ports.send(e.playerId, LeagueProtocol.reject(LeagueProtocol.Codes.NONE))
                leave(e.playerId)
            }
        }
        if (!matchLive(nowMs)) return
        matchGhosts(nowMs)
    }

    /** Empareja en vivo mientras haya parejas; false si no hay quien monte combates. */
    private fun matchLive(nowMs: Long): Boolean {
        while (true) {
            val list = entries.values.toList()
            var best: Pair<QueueEntry, QueueEntry>? = null
            var bestDiff = Int.MAX_VALUE
            for (i in list.indices) for (j in i + 1 until list.size) {
                val a = list[i]
                val b = list[j]
                val diff = Math.abs(a.rating - b.rating)
                if (diff < bestDiff && compatible(a, b, nowMs)) {
                    best = a to b
                    bestDiff = diff
                }
            }
            val (a, b) = best ?: return true
            val starter = starterOrWarn(nowMs) ?: return false
            val context = RankedContext(ports.season(), RankedContext.Mode.LIVE, a.playerId, b.playerId, random.nextLong())
            leave(a.playerId)
            leave(b.playerId)
            if (starter.startLive(a, b, context)) ports.started(context)
            else ports.warn("Liga: no arrancó el combate en vivo ${a.playerId} contra ${b.playerId}")
        }
    }

    private fun compatible(a: QueueEntry, b: QueueEntry, nowMs: Long): Boolean =
        Matching.levelsOk(a.level, b.level) &&
            Matching.eloOk(a.rating, b.rating, maxOf(a.waitedSeconds(nowMs), b.waitedSeconds(nowMs))) &&
            ports.liveAllowed(a, b)

    private fun matchGhosts(nowMs: Long) {
        val wait = waitSeconds()
        for (e in entries.values.filter { it.waitedSeconds(nowMs) >= wait }) {
            if (!matchGhost(e, nowMs, wait)) return
        }
    }

    /** Busca fantasma para [e]; false si no hay quien monte combates. */
    private fun matchGhost(e: QueueEntry, nowMs: Long, wait: Int): Boolean {
        val waited = e.waitedSeconds(nowMs)
        if (e.state != LeagueProtocol.States.GHOST) {
            e.state = LeagueProtocol.States.GHOST
            ports.send(e.playerId, LeagueProtocol.status(e.state, waited))
        }
        val candidates = ports.ghostCandidates(e, Matching.ghostLevelWindow(e.level, waited, wait), entries.keys.toSet())
        if (candidates.isEmpty()) return true
        val starter = starterOrWarn(nowMs) ?: return false
        val seed = random.nextLong()
        val ghost = candidates[Random(seed).nextInt(candidates.size)]
        val context = RankedContext(ports.season(), RankedContext.Mode.GHOST, e.playerId, ghost.playerId, seed, ghost.snapshot.version)
        leave(e.playerId)
        if (starter.startGhost(e, ghost, context)) ports.started(context)
        else ports.warn("Liga: no arrancó el combate de ${e.playerId} contra el fantasma de ${ghost.playerId}")
        return true
    }

    private fun starterOrWarn(nowMs: Long): QueueStarter? {
        val starter = ports.starter()
        if (starter == null && lastWarnMs.let { it == null || nowMs - it >= WARN_EVERY_MS }) {
            lastWarnMs = nowMs
            ports.warn("Liga: hay rival en la cola pero el combate puntuado no está conectado (LeagueHooks.starter); no se arranca")
        }
        return starter
    }

    companion object {
        const val TICK_SECONDS = 2L
        const val MAX_SECONDS = 300L
        private const val WARN_EVERY_MS = 60_000L
    }
}
