package feature.league

import feature.donations.PointsLedger
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap

/** Ajustes de `game/config.properties` (`league.*`). */
data class LeagueSettings(
    val enabled: Boolean = false,
    val waitSeconds: Int = 30,
    val attacksPerDay: Int = 20,
    val defensesPerDay: Int = 5,
    val minLevel: Int = 20,
    val pairPerDay: Int = 3,
)

/** Lo que la liga necesita del mundo: datos de personajes y avisos a los conectados. */
interface LeagueWorld {
    fun info(playerId: Int): LeaguePlayerInfo?

    /** Manda el paquete si el personaje está conectado; false si no lo está. */
    fun send(playerId: Int, packet: String): Boolean

    /** Mensaje de chat si está conectado. */
    fun message(playerId: Int, text: String)

    fun hasSpell(playerId: Int, spellId: Int): Boolean
}

/** Un fantasma elegible para la cola. */
data class GhostCandidate(val playerId: Int, val accountId: Int, val rating: Int, val snapshot: GhostSnapshotRef, val config: GhostConfig)

/** Cómo quedó un combate puntuado contado. */
data class FightOutcome(val fight: LeagueFight, val attackerChange: Int, val defenderChange: Int, val suspicions: List<String>)

/**
 * Reglas de la liga con estado: filas de los personajes en memoria (escritura directa en el
 * almacén), temporada activa, contadores del día, resultado de cada combate, cierre de temporada,
 * clasificación y perfiles. Sin `World` ni `Config`: todo entra por los puertos, para los tests.
 */
class LeagueService(
    val store: LeagueStore,
    val calendar: LeagueCalendar,
    private val settings: () -> LeagueSettings,
    private val ledger: PointsLedger,
    private val world: LeagueWorld,
    private val audit: (String) -> Unit = {},
) {
    private val rows = ConcurrentHashMap<Int, LeaguePlayer>()
    private val today = DailyCounters()
    private val pendingCounters = DailyCounters()
    private val pending = ArrayList<RankedContext>()
    private var todayKey: LocalDate? = null

    /** Temporada activa (la guardada, que [forceClose] puede adelantar al mes siguiente). */
    @Volatile var season: String = ""
        private set

    /** Al arrancar: filas a memoria, temporada y contadores del día. */
    @Synchronized
    fun load() {
        rows.clear()
        for (p in store.players()) rows[p.playerId] = p
        checkSeason()
        todayKey = null
        refreshDay()
    }

    fun row(playerId: Int): LeaguePlayer? = rows[playerId]

    fun rows(): Collection<LeaguePlayer> = rows.values

    // region Temporadas

    /**
     * Abre la temporada del mes si no hay ninguna y cierra la activa si es de un mes anterior.
     * Devuelve true si cerró una.
     */
    @Synchronized
    fun checkSeason(): Boolean {
        val current = calendar.seasonId()
        val active = store.activeSeason()
        if (active == null) {
            store.openSeason(current, calendar.now())
            season = current
            return false
        }
        if (active >= current) {
            season = active
            return false
        }
        closeSeason(active, current)
        return true
    }

    /** `.liga cerrar`: cierra la temporada activa ya y abre la del mes siguiente. */
    @Synchronized
    fun forceClose(): String {
        val next = LeagueCalendar.nextSeason(season)
        closeSeason(season, next)
        return next
    }

    /**
     * Cierre idempotente: el histórico se inserta de una vez y solo se dan puntos por las filas que
     * entran ahora; el reinicio solo toca las filas que aún no son de [next]; al final se marca
     * cerrada. Si el game se cae a mitad, repetirlo no reparte dos veces.
     */
    @Synchronized
    fun closeSeason(closing: String, next: String) {
        if (store.isClosed(closing)) {
            store.openSeason(next, calendar.now())
            season = next
            return
        }
        val entries = SeasonClose.standings(rows.values, closing).map { e ->
            if (world.info(e.playerId) == null || !ledger.exists(e.accountId)) e.copy(points = 0) else e
        }
        val inserted = store.insertHistory(entries)
        var given = 0
        for (e in entries.filter { it.playerId in inserted }) {
            if (e.points == 0) {
                audit("temporada $closing: recompensa saltada de ${e.playerId} (cuenta ${e.accountId}), el personaje o la cuenta ya no existen")
            } else {
                reward(closing, e)
                given += e.points
            }
        }
        for (p in rows.values.filter { it.season != next }) {
            save(p.copy(rating = SeasonClose.resetRating(p.rating), fights = 0, wins = 0, losses = 0, season = next))
        }
        store.markClosed(closing, calendar.now())
        store.openSeason(next, calendar.now())
        season = next
        audit("temporada $closing cerrada: ${entries.size} clasificados, $given puntos; abierta $next")
    }

    private fun reward(closing: String, e: HistoryEntry) {
        val balance = ledger.add(e.accountId, e.points)
        ledger.notifyBalance(e.accountId, balance)
        world.message(
            e.playerId,
            "Temporada $closing cerrada: puesto ${e.position}, ${Division.byId(e.division)?.label}. +${e.points} puntos de tienda.",
        )
        audit("temporada $closing: ${e.playerId} puesto ${e.position} elo ${e.rating} división ${e.division}, +${e.points} puntos a la cuenta ${e.accountId}, saldo $balance")
    }

    // endregion

    // region Límites del día

    private fun refreshDay() {
        val day = calendar.today()
        if (day == todayKey) return
        today.clear()
        for (f in store.fightsFrom(calendar.dayStart())) today.add(f.mode, f.attackerId, f.defenderId)
        todayKey = day
    }

    @Synchronized
    fun attacksToday(playerId: Int): Int {
        refreshDay()
        return today.attacks(playerId) + pendingCounters.attacks(playerId)
    }

    @Synchronized
    fun defensesToday(playerId: Int): Int {
        refreshDay()
        return today.defenses(playerId) + pendingCounters.defenses(playerId)
    }

    @Synchronized
    fun pairToday(a: Int, b: Int): Int {
        refreshDay()
        return today.pair(a, b) + pendingCounters.pair(a, b)
    }

    fun canAttack(playerId: Int) = attacksToday(playerId) < settings().attacksPerDay

    fun canDefend(playerId: Int) = defensesToday(playerId) < settings().defensesPerDay

    fun pairOk(a: Int, b: Int) = pairToday(a, b) < settings().pairPerDay

    /** Un combate que acaba de arrancar cuenta para los límites hasta que acabe. */
    @Synchronized
    fun begin(context: RankedContext) {
        pending += context
        pendingCounters.add(context.mode, context.attackerId, context.defenderId)
    }

    private fun end(context: RankedContext) {
        if (pending.remove(context)) pendingCounters.add(context.mode, context.attackerId, context.defenderId, -1)
    }

    // endregion

    // region Combates

    /** Cuenta un combate puntuado: Elo de los dos lados, registro, avisos y sospechas. */
    @Synchronized
    fun onFightEnd(result: RankedFightResult): FightOutcome? {
        val ctx = result.context
        end(ctx)
        val winner = result.winnerId
        if (winner == null || (winner != ctx.attackerId && winner != ctx.defenderId)) {
            audit("combate ${ctx.mode.wire} ${ctx.attackerId} contra ${ctx.defenderId} sin ganador válido (${winner ?: "-"}): no cuenta")
            return null
        }
        refreshDay()
        val a = rowOrNew(ctx.attackerId)
        val d = rowOrNew(ctx.defenderId)
        val attackerWon = winner == ctx.attackerId
        val aAfter = Elo.apply(a.rating, Elo.change(a.rating, d.rating, attackerWon, a.fightsIn(season)))
        val dAfter = Elo.apply(d.rating, Elo.change(d.rating, a.rating, !attackerWon, d.fightsIn(season)))
        val newA = played(a, aAfter, attackerWon)
        val newD = played(d, dAfter, !attackerWon)
        save(newA)
        save(newD)
        today.add(ctx.mode, ctx.attackerId, ctx.defenderId)

        val attackerInfo = world.info(ctx.attackerId)
        val aDiv = newA.divisionIn(season).id
        val dDiv = newD.divisionIn(season).id
        world.send(ctx.attackerId, LeagueProtocol.result(ctx.mode, attackerWon, aAfter - a.rating, aAfter, aDiv))
        val defenderSaw = if (ctx.mode == RankedContext.Mode.LIVE) {
            world.send(ctx.defenderId, LeagueProtocol.result(ctx.mode, !attackerWon, dAfter - d.rating, dAfter, dDiv))
            true
        } else {
            attackerInfo != null && world.send(ctx.defenderId, LeagueProtocol.defense(attackerInfo, !attackerWon, dAfter - d.rating, dAfter, dDiv))
        }
        world.send(ctx.attackerId, ratingPacket(ctx.attackerId))
        world.send(ctx.defenderId, ratingPacket(ctx.defenderId))

        val fight = LeagueFight(
            season = season,
            startedAt = calendar.now().minusMillis(result.durationMs),
            durationMs = result.durationMs,
            mode = ctx.mode,
            attackerId = ctx.attackerId,
            attackerAccount = newA.accountId,
            defenderId = ctx.defenderId,
            defenderAccount = newD.accountId,
            winnerId = winner,
            attackerBefore = a.rating,
            attackerAfter = aAfter,
            defenderBefore = d.rating,
            defenderAfter = dAfter,
            snapshotVersion = ctx.snapshotVersion,
            seed = ctx.seed,
            attackerSpells = result.attackerSpellsCast,
            defenderSpells = result.defenderSpellsCast,
            defenderSeen = defenderSaw,
        )
        val id = store.insertFight(fight)
        audit(
            "combate $id ${ctx.mode.wire} $season: atacante ${ctx.attackerId} ${a.rating}->$aAfter, defensor ${ctx.defenderId} " +
                "${d.rating}->$dAfter, gana $winner, semilla ${ctx.seed}, versión ${ctx.snapshotVersion}, ${result.durationMs} ms, " +
                "hechizos ${result.attackerSpellsCast}/${result.defenderSpellsCast}",
        )
        val suspicions = if (ctx.mode == RankedContext.Mode.LIVE) suspicions(fight, result) else emptyList()
        for (s in suspicions) audit("sospecha combate $id: ${ctx.attackerId} contra ${ctx.defenderId}, $s")
        return FightOutcome(fight.copy(id = id), aAfter - a.rating, dAfter - d.rating, suspicions)
    }

    private fun suspicions(fight: LeagueFight, result: RankedFightResult): List<String> {
        val a = fight.attackerId
        val b = fight.defenderId
        val pair = store.seasonFights(season).filter { (it.attackerId == a && it.defenderId == b) || (it.attackerId == b && it.defenderId == a) }
        val loserSpells = if (fight.attackerWon) result.defenderSpellsCast else result.attackerSpellsCast
        return Suspicion.reasons(pair.count { it.winnerId == a }, pair.count { it.winnerId == b }, loserSpells)
    }

    private fun played(p: LeaguePlayer, rating: Int, won: Boolean): LeaguePlayer {
        val fights = p.fightsIn(season)
        val wins = p.winsIn(season)
        val losses = p.lossesIn(season)
        return p.copy(
            rating = rating, fights = fights + 1, wins = wins + if (won) 1 else 0, losses = losses + if (won) 0 else 1, season = season,
            accountId = world.info(p.playerId)?.accountId ?: p.accountId,
        )
    }

    private fun rowOrNew(playerId: Int): LeaguePlayer =
        rows[playerId] ?: LeaguePlayer(playerId, world.info(playerId)?.accountId ?: 0, season = season)

    private fun save(p: LeaguePlayer) {
        store.savePlayer(p)
        rows[p.playerId] = p
    }

    // endregion

    // region Fantasma

    fun ghostConfig(playerId: Int): GhostConfig = rows[playerId]?.ghost ?: GhostConfig()

    /** `YKZ|C`: guarda el perfil y los hechizos que tenga el personaje; los demás se descartan. */
    @Synchronized
    fun configure(playerId: Int, profile: Char, spells: List<Int>): GhostConfig {
        if (profile !in GhostConfig.PROFILES) return ghostConfig(playerId)
        val valid = spells.distinct().filter { world.hasSpell(playerId, it) }.take(GhostConfig.MAX_PRIORITY)
        val config = GhostConfig(profile, valid)
        save(rowOrNew(playerId).copy(ghost = config))
        return config
    }

    /**
     * Fantasmas elegibles para [attacker], todos a la misma distancia de Elo mínima (la cola
     * desempata al azar con la semilla). [snapshot] da la última instantánea de un personaje.
     */
    @Synchronized
    fun ghostCandidates(
        attacker: QueueEntry,
        levelWindow: Int,
        queued: Set<Int>,
        snapshot: (Int) -> GhostSnapshotRef?,
    ): List<GhostCandidate> {
        val sorted = rows.values.filter {
            it.playerId != attacker.playerId && it.accountId != attacker.accountId && it.playerId !in queued
        }.sortedBy { Math.abs(it.rating - attacker.rating) }
        val out = ArrayList<GhostCandidate>()
        var best = -1
        for (p in sorted) {
            val distance = Math.abs(p.rating - attacker.rating)
            if (best >= 0 && distance > best) break
            val candidate = candidate(p, attacker, levelWindow, snapshot)
            if (candidate != null) {
                best = distance
                out += candidate
            }
        }
        return out
    }

    private fun candidate(p: LeaguePlayer, attacker: QueueEntry, levelWindow: Int, snapshot: (Int) -> GhostSnapshotRef?): GhostCandidate? {
        val info = world.info(p.playerId) ?: return null
        if (info.accountId == attacker.accountId || Math.abs(info.level - attacker.level) > levelWindow) return null
        if (!canDefend(p.playerId) || !pairOk(attacker.playerId, p.playerId)) return null
        val ref = snapshot(p.playerId) ?: return null
        if (Math.abs(ref.level - attacker.level) > levelWindow) return null
        return GhostCandidate(p.playerId, info.accountId, p.rating, ref, p.ghost)
    }

    // endregion

    // region Paquetes

    fun opponentInfo(playerId: Int): Pair<Int, Int> {
        val p = rows[playerId] ?: return Elo.START to Division.BRONZE.id
        return p.rating to p.divisionIn(season).id
    }

    fun wingGrade(playerId: Int): Int = rows[playerId]?.divisionIn(season)?.wingGrade ?: Division.BRONZE.wingGrade

    private fun ranked(): List<LeaguePlayer> = rows.values.filter { it.fightsIn(season) > 0 }.sortedWith(SeasonClose.ORDER)

    fun position(playerId: Int): Int {
        val p = rows[playerId] ?: return 0
        if (p.fightsIn(season) == 0) return 0
        return ranked().indexOfFirst { it.playerId == playerId } + 1
    }

    fun ratingPacket(playerId: Int): String {
        val p = rows[playerId] ?: LeaguePlayer(playerId, 0)
        return LeagueProtocol.rating(
            season, p.rating, p.divisionIn(season).id, p.winsIn(season), p.lossesIn(season),
            attacksToday(playerId), settings().attacksPerDay, position(playerId),
        )
    }

    fun configPacket(playerId: Int) = LeagueProtocol.config(ghostConfig(playerId))

    /** `YKZ|T`: ámbito `g`, `d` (filtro = división) o `c` (filtro = clase), 20 por página. */
    fun rankingPacket(scope: Char, filter: String, page: Int): String {
        val all = ranked()
        val list = when (scope) {
            'g' -> all
            'd' -> {
                val division = filter.toIntOrNull()?.let(Division::byId) ?: return LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND)
                all.filter { Division.of(it.rating) == division }
            }
            'c' -> {
                val classId = filter.toIntOrNull() ?: return LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND)
                all.filter { world.info(it.playerId)?.classId == classId }
            }
            else -> return LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND)
        }
        if (page < 0 || (page > 0 && page * PAGE >= list.size)) return LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND)
        val rowsOut = list.withIndex().drop(page * PAGE).take(PAGE).mapNotNull { (i, p) ->
            val info = world.info(p.playerId) ?: return@mapNotNull null
            RankingRow(i + 1, info, p.rating, Division.of(p.rating).id, p.wins, p.losses)
        }
        return LeagueProtocol.ranking(scope, if (scope == 'g') "" else filter, page, list.size, rowsOut)
    }

    fun profilePacket(playerId: Int): String {
        val info = world.info(playerId) ?: return LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND)
        val p = rows[playerId] ?: LeaguePlayer(playerId, info.accountId)
        return LeagueProtocol.profile(
            info, p.rating, p.divisionIn(season).id, p.winsIn(season), p.lossesIn(season), store.history(playerId, HISTORY),
        )
    }

    /** Al entrar: `R`, `C` y `L` (marcando vistas las defensas) y el mensaje de chat si hubo alguna. */
    @Synchronized
    fun joinPackets(playerId: Int): Pair<List<String>, String?> {
        val unseen = store.unseenDefenses(playerId, UNSEEN_LIMIT)
        val lines = unseen.map { f ->
            val info = world.info(f.attackerId)
            LeagueProtocol.DefenseLine(
                f.startedAt.epochSecond, info?.name ?: "?", info?.classId ?: 0, info?.level ?: 0,
                !f.attackerWon, f.defenderAfter - f.defenderBefore,
            )
        }
        if (unseen.isNotEmpty()) store.markSeen(unseen.map { it.id })
        val packets = listOf(ratingPacket(playerId), configPacket(playerId), LeagueProtocol.defenses(lines))
        return packets to if (lines.isEmpty()) null else LeagueProtocol.defensesMessage(lines)
    }

    // endregion

    // region Administración

    @Synchronized
    fun setRating(playerId: Int, rating: Int): LeaguePlayer {
        val p = rowOrNew(playerId).copy(rating = maxOf(0, rating))
        save(p)
        audit("elo de $playerId puesto a ${p.rating} a mano")
        return p
    }

    /** `.liga sospechas`: parejas con 5 o más combates y un lado con el 90 % y derrotas sin hechizos. */
    fun suspicionReport(): List<String> {
        val fights = store.seasonFights(season).filter { it.mode == RankedContext.Mode.LIVE }
        val out = ArrayList<String>()
        for ((key, list) in fights.groupBy { DailyCounters.pairKey(it.attackerId, it.defenderId) }) {
            val a = (key shr 32).toInt()
            val b = key.toInt()
            val wa = list.count { it.winnerId == a }
            val wb = list.count { it.winnerId == b }
            if (Suspicion.reasons(wa, wb, 1).isNotEmpty()) out += "${name(a)} contra ${name(b)}: $wa-$wb en ${list.size} combates"
        }
        for (f in fights.filter { (if (it.attackerWon) it.defenderSpells else it.attackerSpells) == 0 }.takeLast(SUSPICION_LIMIT)) {
            val loser = if (f.attackerWon) f.defenderId else f.attackerId
            out += "combate ${f.id}: ${name(loser)} perdió contra ${name(f.winnerId)} sin lanzar hechizos"
        }
        return out
    }

    /** `.liga stats`: combates de la temporada y victorias de atacantes contra fantasmas por división. */
    fun statsReport(): List<String> {
        val fights = store.seasonFights(season)
        val live = fights.count { it.mode == RankedContext.Mode.LIVE }
        val ghosts = fights.filter { it.mode == RankedContext.Mode.GHOST }
        val out = arrayListOf("Temporada $season: ${fights.size} combates, $live en vivo y ${ghosts.size} contra fantasma; ${ranked().size} clasificados.")
        for ((division, list) in ghosts.groupBy { Division.of(it.defenderBefore) }.toSortedMap()) {
            val wins = list.count { it.attackerWon }
            out += "${division.label}: ${list.size} contra fantasma, ganan los atacantes $wins (${wins * 100 / list.size} %)"
        }
        return out
    }

    private fun name(playerId: Int) = world.info(playerId)?.name ?: "#$playerId"

    // endregion

    companion object {
        const val PAGE = 20
        const val HISTORY = 12
        const val UNSEEN_LIMIT = 20
        const val SUSPICION_LIMIT = 10
    }
}
