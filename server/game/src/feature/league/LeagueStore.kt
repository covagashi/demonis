package feature.league

import java.time.Instant

/** Persistencia de la liga; en el game, [SqlLeagueStore] sobre `demonis_game`. */
interface LeagueStore {
    fun players(): List<LeaguePlayer>

    /** Inserta o reemplaza la fila del personaje. */
    fun savePlayer(p: LeaguePlayer)

    /** Guarda un combate y devuelve su id. */
    fun insertFight(f: LeagueFight): Long

    /** Combates empezados desde [since] (para los contadores del día). */
    fun fightsFrom(since: Instant): List<LeagueFight>

    fun seasonFights(season: String): List<LeagueFight>

    /** Defensas de fantasma de [playerId] sin ver, de la más nueva a la más vieja. */
    fun unseenDefenses(playerId: Int, limit: Int): List<LeagueFight>

    fun markSeen(fightIds: Collection<Long>)

    /** La temporada abierta más reciente (`closed_at` vacío), o null si no hay ninguna. */
    fun activeSeason(): String?

    /** Crea la temporada si no existe. */
    fun openSeason(id: String, at: Instant)

    fun isClosed(id: String): Boolean

    fun markClosed(id: String, at: Instant)

    /** Inserta las filas que no estén (todas o ninguna) y devuelve los ids de personaje insertados. */
    fun insertHistory(rows: List<HistoryEntry>): Set<Int>

    /** Histórico de un personaje, de la temporada más reciente a la más vieja. */
    fun history(playerId: Int, limit: Int): List<HistoryEntry>
}
