package feature.league

import java.time.Clock
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter

/**
 * Reglas puras de la liga (sprint 45, `docs/pvp-fantasma.md`): Elo, divisiones, temporadas, cierre,
 * límites del día y sospechas. Sin SQL ni `World`, para probarlas con datos simulados.
 */
object Elo {
    const val START = 1000
    const val K_NEW = 40
    const val K_SETTLED = 24

    /** Combates en la temporada por debajo de los cuales se usa [K_NEW]. */
    const val NEW_FIGHTS = 10

    fun k(fightsInSeason: Int): Int = if (fightsInSeason < NEW_FIGHTS) K_NEW else K_SETTLED

    fun expected(own: Int, rival: Int): Double = 1.0 / (1.0 + Math.pow(10.0, (rival - own) / 400.0))

    /** Cambio de puntos de un lado: `round(K * (S - E))`, con mitades hacia fuera del cero. */
    fun change(own: Int, rival: Int, won: Boolean, fightsInSeason: Int): Int {
        val s = if (won) 1.0 else 0.0
        return roundHalfAway(k(fightsInSeason) * (s - expected(own, rival)))
    }

    fun roundHalfAway(x: Double): Int = (Math.signum(x) * Math.floor(Math.abs(x) + 0.5)).toInt()

    /** Puntuación tras aplicar el cambio, sin bajar de 0. */
    fun apply(rating: Int, change: Int): Int = maxOf(0, rating + change)
}

enum class Division(val id: Int, val label: String, val min: Int, val wingGrade: Int, val reward: Int) {
    BRONZE(0, "Bronce", 0, 1, 25),
    SILVER(1, "Plata", 1100, 3, 50),
    GOLD(2, "Oro", 1250, 5, 100),
    PLATINUM(3, "Platino", 1400, 7, 150),
    DIAMOND(4, "Diamante", 1550, 9, 200),
    LEGEND(5, "Leyenda", 1700, 10, 300),
    ;

    companion object {
        fun of(rating: Int): Division = entries.last { rating >= it.min }

        fun byId(id: Int): Division? = entries.firstOrNull { it.id == id }
    }
}

/** Días y meses de la liga en `Europe/Madrid`, con un reloj inyectable. */
class LeagueCalendar(private val clock: Clock = Clock.systemUTC()) {

    fun now(): Instant = clock.instant()

    fun today(): LocalDate = LocalDate.now(clock.withZone(ZONE))

    /** Inicio del día de hoy en Madrid. */
    fun dayStart(): Instant = today().atStartOfDay(ZONE).toInstant()

    /** Id de la temporada del mes en curso (`2026-11`). */
    fun seasonId(): String = YearMonth.now(clock.withZone(ZONE)).format(SEASON_FORMAT)

    companion object {
        val ZONE: ZoneId = ZoneId.of("Europe/Madrid")
        private val SEASON_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM")

        fun nextSeason(id: String): String = YearMonth.parse(id, SEASON_FORMAT).plusMonths(1).format(SEASON_FORMAT)

        fun isSeasonId(id: String): Boolean = Regex("\\d{4}-\\d{2}").matches(id)
    }
}

/** Una fila de `pippop_league_players`. Los contadores son de [season]; en otra temporada valen 0. */
data class LeaguePlayer(
    val playerId: Int,
    val accountId: Int,
    val rating: Int = Elo.START,
    val fights: Int = 0,
    val wins: Int = 0,
    val losses: Int = 0,
    val season: String = "",
    val ghost: GhostConfig = GhostConfig(),
) {
    fun fightsIn(season: String) = if (this.season == season) fights else 0

    fun winsIn(season: String) = if (this.season == season) wins else 0

    fun lossesIn(season: String) = if (this.season == season) losses else 0

    /** División en la temporada: Bronce si aún no ha peleado en ella. */
    fun divisionIn(season: String): Division = if (fightsIn(season) == 0) Division.BRONZE else Division.of(rating)
}

/** Una fila de `pippop_league_history`. */
data class HistoryEntry(
    val season: String,
    val playerId: Int,
    val accountId: Int,
    val position: Int,
    val rating: Int,
    val division: Int,
    val wins: Int,
    val losses: Int,
    val points: Int,
)

/** Cierre de temporada: clasificación final, recompensas y reinicio parcial. */
object SeasonClose {
    const val MIN_FIGHTS = 5

    /** Bonus de los tres primeros de la clasificación general. */
    val PODIUM = listOf(150, 100, 50)

    /** Elo descendente, más victorias y después id más bajo. */
    val ORDER: Comparator<LeaguePlayer> =
        compareByDescending<LeaguePlayer> { it.rating }.thenByDescending { it.wins }.thenBy { it.playerId }

    /** Clasificación final de [season] con los puntos que tocan a cada uno. */
    fun standings(rows: Collection<LeaguePlayer>, season: String): List<HistoryEntry> =
        rows.filter { it.fightsIn(season) >= MIN_FIGHTS }
            .sortedWith(ORDER)
            .mapIndexed { i, p ->
                val division = Division.of(p.rating)
                HistoryEntry(
                    season, p.playerId, p.accountId, i + 1, p.rating, division.id, p.wins, p.losses,
                    division.reward + PODIUM.getOrElse(i) { 0 },
                )
            }

    /** `1000 + trunc((viejo - 1000) / 2)`. */
    fun resetRating(rating: Int): Int = Elo.START + (rating - Elo.START) / 2
}

/** Ventanas de emparejamiento de la cola. */
object Matching {
    const val LIVE_ELO_BASE = 200
    const val LIVE_ELO_PER_SECOND = 10
    const val GHOST_STEP_SECONDS = 30
    const val GHOST_STEP_LEVELS = 10
    const val GHOST_MAX_WINDOW = 50

    fun levelWindow(level: Int): Int = maxOf(10, level * 15 / 100)

    /** En vivo, la diferencia de nivel debe caber en la ventana del de menos nivel. */
    fun levelsOk(a: Int, b: Int): Boolean = Math.abs(a - b) <= levelWindow(minOf(a, b))

    fun eloOk(a: Int, b: Int, waitedSeconds: Long): Boolean = Math.abs(a - b) <= LIVE_ELO_BASE + LIVE_ELO_PER_SECOND * waitedSeconds

    /** Ventana de nivel para buscar fantasma: crece 10 cada 30 s pasada la espera, hasta 50. */
    fun ghostLevelWindow(level: Int, waitedSeconds: Long, waitSeconds: Int): Int {
        val base = levelWindow(level)
        val steps = maxOf(0L, (waitedSeconds - waitSeconds) / GHOST_STEP_SECONDS).toInt()
        return maxOf(base, minOf(GHOST_MAX_WINDOW, base + steps * GHOST_STEP_LEVELS))
    }
}

/** Una fila de `pippop_league_fights`. */
data class LeagueFight(
    val id: Long = 0,
    val season: String,
    val startedAt: Instant,
    val durationMs: Long,
    val mode: RankedContext.Mode,
    val attackerId: Int,
    val attackerAccount: Int,
    val defenderId: Int,
    val defenderAccount: Int,
    val winnerId: Int,
    val attackerBefore: Int,
    val attackerAfter: Int,
    val defenderBefore: Int,
    val defenderAfter: Int,
    val snapshotVersion: Int,
    val seed: Long,
    val attackerSpells: Int,
    val defenderSpells: Int,
    val defenderSeen: Boolean,
) {
    val attackerWon get() = winnerId == attackerId
}

/**
 * Contadores del día: ataques (en vivo cuentan los dos lados; contra fantasma, solo el atacante),
 * defensas de fantasma y combates por pareja. Se rehacen al cambiar de día.
 */
class DailyCounters {
    private val attacks = HashMap<Int, Int>()
    private val defenses = HashMap<Int, Int>()
    private val pairs = HashMap<Long, Int>()

    fun clear() {
        attacks.clear()
        defenses.clear()
        pairs.clear()
    }

    fun add(mode: RankedContext.Mode, attackerId: Int, defenderId: Int, delta: Int = 1) {
        bump(attacks, attackerId, delta)
        if (mode == RankedContext.Mode.LIVE) bump(attacks, defenderId, delta) else bump(defenses, defenderId, delta)
        bump(pairs, pairKey(attackerId, defenderId), delta)
    }

    fun attacks(playerId: Int) = attacks[playerId] ?: 0

    fun defenses(playerId: Int) = defenses[playerId] ?: 0

    fun pair(a: Int, b: Int) = pairs[pairKey(a, b)] ?: 0

    private fun <K> bump(map: HashMap<K, Int>, key: K, delta: Int) {
        val v = (map[key] ?: 0) + delta
        if (v <= 0) map.remove(key) else map[key] = v
    }

    companion object {
        fun pairKey(a: Int, b: Int): Long = (minOf(a, b).toLong() shl 32) or (maxOf(a, b).toLong() and 0xffffffffL)
    }
}

/** Detección de cuentas que se dejan ganar: no castiga, solo da los motivos para `audit.league`. */
object Suspicion {
    const val MIN_PAIR_FIGHTS = 5
    const val DOMINANCE = 0.9

    /** [winsA] y [winsB]: victorias de cada lado de la pareja en la temporada, contando este combate. */
    fun reasons(winsA: Int, winsB: Int, loserSpells: Int): List<String> {
        val out = ArrayList<String>()
        val total = winsA + winsB
        if (total >= MIN_PAIR_FIGHTS && maxOf(winsA, winsB) >= DOMINANCE * total) out += "pareja $winsA-$winsB"
        if (loserSpells == 0) out += "perdedor sin hechizos"
        return out
    }
}
