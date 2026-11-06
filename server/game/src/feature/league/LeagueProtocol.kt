package feature.league

/** Datos de un personaje que la liga necesita del mundo (nombre, clase, nivel y cuenta). */
data class LeaguePlayerInfo(val id: Int, val name: String, val classId: Int, val level: Int, val accountId: Int)

/** Una fila de la clasificación (`YKZ|T`). */
data class RankingRow(val position: Int, val info: LeaguePlayerInfo, val rating: Int, val division: Int, val wins: Int, val losses: Int)

/** Paquetes `YKZ|` del servidor al cliente (`docs/pvp-fantasma.md`, «Protocolo»). */
object LeagueProtocol {
    const val PREFIX = "YKZ|"

    /** Rechazos y avisos de `YKZ|X`. */
    object Codes {
        const val DISABLED = "disabled"
        const val LEVEL = "level"
        const val LIMIT = "limit"
        const val FIGHT = "fight"
        const val BUSY = "busy"
        const val QUEUED = "queued"
        const val NONE = "none"
        const val NOT_FOUND = "notfound"
    }

    object States {
        const val IDLE = "idle"
        const val LIVE = "live"
        const val GHOST = "ghost"
    }

    fun signed(n: Int): String = if (n >= 0) "+$n" else n.toString()

    private fun bit(b: Boolean) = if (b) "1" else "0"

    fun rating(season: String, elo: Int, division: Int, wins: Int, losses: Int, attacksToday: Int, attacksMax: Int, position: Int) =
        "${PREFIX}R|$season|$elo|$division|$wins|$losses|$attacksToday|$attacksMax|$position"

    fun config(config: GhostConfig) = "${PREFIX}C|${config.profile}|${config.prioritySpells.joinToString(",")}"

    fun status(state: String, seconds: Long) = "${PREFIX}S|$state|$seconds"

    fun result(mode: RankedContext.Mode, won: Boolean, change: Int, elo: Int, division: Int) =
        "${PREFIX}E|${mode.wire}|${bit(won)}|${signed(change)}|$elo|$division"

    fun defense(attacker: LeaguePlayerInfo, ghostWon: Boolean, change: Int, elo: Int, division: Int) =
        "${PREFIX}D|${attacker.name}|${attacker.classId}|${attacker.level}|${bit(ghostWon)}|${signed(change)}|$elo|$division"

    /** Una defensa no vista de `YKZ|L`. */
    data class DefenseLine(val epochSeconds: Long, val attacker: String, val classId: Int, val level: Int, val ghostWon: Boolean, val change: Int)

    fun defenses(lines: List<DefenseLine>) =
        "${PREFIX}L|" + lines.joinToString("~") { "${it.epochSeconds};${it.attacker};${it.classId};${it.level};${bit(it.ghostWon)};${signed(it.change)}" }

    fun ranking(scope: Char, filter: String, page: Int, total: Int, rows: List<RankingRow>) =
        "${PREFIX}T|$scope|$filter|$page|$total|" + rows.joinToString("~") {
            "${it.position};${it.info.id};${it.info.name};${it.info.classId};${it.info.level};${it.rating};${it.division};${it.wins};${it.losses}"
        }

    fun profile(info: LeaguePlayerInfo, elo: Int, division: Int, wins: Int, losses: Int, history: List<HistoryEntry>) =
        "${PREFIX}P|${info.id}|${info.name}|${info.classId}|${info.level}|$elo|$division|$wins|$losses|" +
            history.joinToString("~") { "${it.season};${it.division};${it.position}" }

    fun reject(code: String) = "${PREFIX}X|$code"

    /** Mensaje de chat al entrar con defensas sin ver. */
    fun defensesMessage(lines: List<DefenseLine>): String {
        val won = lines.count { it.ghostWon }
        val total = lines.sumOf { it.change }
        val times = if (lines.size == 1) "vez" else "veces"
        return "Tu fantasma ha defendido ${lines.size} $times mientras no estabas: $won victorias, ${lines.size - won} derrotas (Elo ${signedPlusMinus(total)})."
    }

    private fun signedPlusMinus(n: Int) = if (n == 0) "±0" else signed(n)
}
