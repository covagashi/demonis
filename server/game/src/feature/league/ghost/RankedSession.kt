package feature.league.ghost

import client.Player
import feature.league.GhostConfig
import feature.league.RankedContext
import fight.Fighter
import java.util.Random
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

/**
 * Estado de un combate puntuado mientras dura: lo cuelga `Fight.ranked`. Guarda dónde estaba cada
 * jugador para devolverlo al acabar, cuenta los hechizos de cada lado y asegura que el resultado se
 * avisa una sola vez.
 */
class RankedSession(
    val context: RankedContext,
    val attacker: Player,
    /** Solo en vivo. */
    val defender: Player?,
    /** Solo contra fantasma. */
    val snapshot: GhostSnapshot?,
    val config: GhostConfig,
) {
    /** Lo aleatorio del combate que decide el servidor (mapa, IA del fantasma) sale de aquí. */
    val random = Random(context.seed)
    val createdAt = System.currentTimeMillis()

    val ghostId: Int? = snapshot?.let { GhostClone.cloneId(it.playerId) }

    private val attackerCasts = AtomicInteger()
    private val defenderCasts = AtomicInteger()
    private val ended = AtomicBoolean(false)
    private val returned = AtomicBoolean(false)
    private val positions = HashMap<Int, Pair<Short, Int>>()

    val players: List<Player> get() = listOfNotNull(attacker, defender)

    fun isGhost(fighter: Fighter): Boolean = ghostId != null && fighter.getId() == ghostId

    /** Equipo 0 es siempre el atacante; equipo 1, el defensor o su fantasma (y sus invocaciones). */
    fun onCast(fighter: Fighter) {
        if (fighter.getTeam() == 0) attackerCasts.incrementAndGet() else defenderCasts.incrementAndGet()
    }

    fun attackerSpells(): Int = attackerCasts.get()

    fun defenderSpells(): Int = defenderCasts.get()

    fun remember(p: Player) {
        val map = p.curMap ?: return
        val cell = p.curCell ?: return
        synchronized(positions) { positions[p.id] = map.getId() to cell.getId() }
    }

    fun positionOf(p: Player): Pair<Short, Int>? = synchronized(positions) { positions[p.id] }

    /** `true` solo la primera vez: quien lo consigue avisa del resultado. */
    fun claimEnd(): Boolean = ended.compareAndSet(false, true)

    fun isEnded(): Boolean = ended.get()

    /** `true` solo la primera vez: quien lo consigue devuelve a los jugadores a su sitio. */
    fun claimReturn(): Boolean = returned.compareAndSet(false, true)

    /** Id real del personaje del equipo [team]. */
    fun playerIdOfTeam(team: Int): Int = if (team == 0) context.attackerId else context.defenderId
}
