package feature.league

import client.Player
import database.Database
import feature.donations.GamePoints
import game.world.World
import kernel.Config
import org.slf4j.LoggerFactory
import java.security.SecureRandom
import java.sql.SQLException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private val log = LoggerFactory.getLogger("feature.league.League")
private val audit = LoggerFactory.getLogger("audit.league")

/**
 * Liga mensual del Kolizeum 1 contra 1 (sprint 45, `docs/pvp-fantasma.md`): une [LeagueService] y
 * [LeagueQueue] con el mundo, los paquetes `YKZ|`, los comandos `.liga` y [LeagueHooks].
 */
object League : RankedFightListener, WingGradeSource {

    const val DEFAULT_WAIT_SECONDS = 30
    const val DEFAULT_ATTACKS_PER_DAY = 20
    const val DEFAULT_DEFENSES_PER_DAY = 5
    const val DEFAULT_MIN_LEVEL = 20
    private const val SEASON_CHECK_MINUTES = 10L

    val store = SqlLeagueStore { Database.getDynamics().dataSource }

    private val settings: LeagueSettings
        get() = Config.INSTANCE.let {
            LeagueSettings(it.LEAGUE_ENABLED, it.LEAGUE_QUEUE_WAIT_SECONDS, it.LEAGUE_ATTACKS_PER_DAY, it.LEAGUE_DEFENSES_PER_DAY, it.LEAGUE_MIN_LEVEL)
        }

    val service = LeagueService(store, LeagueCalendar(), { settings }, GamePoints, GameLeagueWorld) { audit.info(it) }

    val queue = LeagueQueue(QueueAdapter, { settings.waitSeconds }, SecureRandom())

    private val scheduler = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "league").apply { isDaemon = true } }

    @Volatile private var ready = false

    val enabled get() = ready && Config.INSTANCE.LEAGUE_ENABLED

    /** Al arrancar el game: tablas, filas, temporada, cola cada 2 s y comprobación de temporada cada 10 min. */
    fun start(): Boolean {
        if (!Config.INSTANCE.LEAGUE_ENABLED) return false
        try {
            store.createTables()
            service.load()
        } catch (e: SQLException) {
            log.error("Liga: no se pudo preparar las tablas", e)
            return false
        }
        ready = true
        if (LeagueHooks.starter == null) log.warn("Liga: sin LeagueHooks.starter; la cola no arrancará combates")
        if (LeagueHooks.snapshots == null) log.warn("Liga: sin LeagueHooks.snapshots; la cola no encontrará fantasmas")
        scheduler.scheduleWithFixedDelay({ safely("cola") { queue.tick(System.currentTimeMillis()) } }, LeagueQueue.TICK_SECONDS, LeagueQueue.TICK_SECONDS, TimeUnit.SECONDS)
        scheduler.scheduleWithFixedDelay(
            { safely("temporada") { if (service.checkSeason()) log.info("Liga: temporada cerrada; abierta {}", service.season) } },
            SEASON_CHECK_MINUTES, SEASON_CHECK_MINUTES, TimeUnit.MINUTES,
        )
        log.info("Liga: temporada {} con {} personajes", service.season, service.rows().size)
        return true
    }

    @Suppress("TooGenericExceptionCaught")
    private fun safely(what: String, block: () -> Unit) {
        try {
            block()
        } catch (e: Exception) {
            log.error("Liga: fallo en {}", what, e)
        }
    }

    /** Elo y división de la temporada en curso, para el paquete `YKZ|M` del combate. */
    fun opponentInfo(playerId: Int): Pair<Int, Int> = service.opponentInfo(playerId)

    override fun wingGrade(player: Player): Int = service.wingGrade(realId(player.getId()))

    /** El fantasma en combate lleva `-(1_000_000 + playerId)` (`docs/pvp-fantasma.md`). */
    fun realId(id: Int): Int = if (id <= -GHOST_ID_BASE) -id - GHOST_ID_BASE else id

    private const val GHOST_ID_BASE = 1_000_000

    override fun onRankedFightEnd(result: RankedFightResult) {
        if (!ready) return
        try {
            service.onFightEnd(result)
        } catch (e: SQLException) {
            log.error("Liga: no se pudo contar el combate {}", result.context, e)
            audit.info("combate perdido por un fallo de la BD: {} gana {}", result.context, result.winnerId)
        }
    }

    // region Jugador

    /** Al entrar con un personaje: `R`, `C`, `L` y el aviso de las defensas. */
    fun onJoin(player: Player) {
        if (!enabled) return
        try {
            val (packets, message) = service.joinPackets(player.getId())
            for (p in packets) player.send(p)
            if (message != null) player.sendMessage(message)
        } catch (e: SQLException) {
            log.warn("Liga: aviso al entrar de {}: {}", player.getId(), e.toString())
        }
    }

    /** Al desconectarse sale de la cola. */
    fun onLeave(player: Player) {
        if (ready) queue.leave(player.getId())
    }

    fun receive(player: Player, packet: String) {
        if (!enabled) {
            player.send(LeagueProtocol.reject(LeagueProtocol.Codes.DISABLED))
            return
        }
        val parts = packet.split('|')
        val id = player.getId()
        try {
            when (parts.getOrNull(1)) {
                "I" -> {
                    player.send(service.ratingPacket(id))
                    player.send(service.configPacket(id))
                    player.send(queue.statusPacket(id, System.currentTimeMillis()))
                }
                "J" -> join(player)
                "Q" -> if (!queue.leave(id)) player.send(LeagueProtocol.status(LeagueProtocol.States.IDLE, 0))
                "C" -> {
                    val profile = parts.getOrNull(2)?.firstOrNull() ?: 'a'
                    val spells = parts.getOrNull(3).orEmpty().split(',').mapNotNull { it.trim().toIntOrNull() }
                    service.configure(id, profile, spells)
                    player.send(service.configPacket(id))
                    // Configurar el fantasma lo deja listo para defender: instantánea al momento.
                    LeagueHooks.snapshots?.let { snapshots -> scheduler.execute { safely("instantánea") { snapshots.saveIfChanged(player) } } }
                }
                "T" -> {
                    val scope = parts.getOrNull(2)?.firstOrNull() ?: 'g'
                    val page = parts.getOrNull(4)?.toIntOrNull() ?: 0
                    player.send(service.rankingPacket(scope, parts.getOrNull(3).orEmpty(), page))
                }
                "P" -> {
                    val target = parts.getOrNull(2)?.toIntOrNull()
                    player.send(if (target == null) LeagueProtocol.reject(LeagueProtocol.Codes.NOT_FOUND) else service.profilePacket(target))
                }
            }
        } catch (e: SQLException) {
            log.error("Liga: {} de {}", packet, id, e)
        }
    }

    private fun join(player: Player) {
        val id = player.getId()
        val code = when {
            queue.contains(id) -> LeagueProtocol.Codes.QUEUED
            player.getLevel() < settings.minLevel -> LeagueProtocol.Codes.LEVEL
            player.fight != null || player.kolizeum != null || player.deathMatch != null -> LeagueProtocol.Codes.FIGHT
            busy(player) -> LeagueProtocol.Codes.BUSY
            !service.canAttack(id) -> LeagueProtocol.Codes.LIMIT
            else -> null
        }
        if (code != null) {
            if (code == LeagueProtocol.Codes.BUSY) {
                log.info("Liga: {} ocupado (intercambio={}, duelo={}, muerto={}, fantasma={})", player.getName(),
                    player.exchangeAction != null, player.duelId, player.isDead(), player.isGhost)
            }
            player.send(LeagueProtocol.reject(code))
            return
        }
        val account = player.account ?: return
        val map = player.curMap ?: return
        val rating = service.row(id)?.rating ?: Elo.START
        queue.join(QueueEntry(id, account.id, player.getLevel(), account.currentIp, rating, System.currentTimeMillis(), map.getId().toInt()))
        LeagueHooks.snapshots?.let { snapshots -> scheduler.execute { safely("instantánea") { snapshots.saveIfChanged(player) } } }
    }

    // `isBusyForJob` (away) no vale: el game lo pone a true en cada desplazamiento (GameClient.kt:1144).
    private fun busy(player: Player): Boolean =
        player.exchangeAction != null || player.duelId > 0 || player.isDead().toInt() != 0 || player.isGhost

    // endregion

    // region Comandos

    /** `.liga sospechas|stats|cerrar|elo <personaje> <valor>`, con permiso `POINTS`. */
    fun command(player: Player, msg: String): Boolean {
        val parts = msg.trim().split(Regex("\\s+"))
        if (parts[0].lowercase() != ".liga") return false
        if (player.getGroupe()?.haveCommand("POINTS") != true) {
            player.sendMessage("¡Comando inválido!")
            return true
        }
        if (!enabled) {
            player.sendMessage("La liga no está activa en este servidor.")
            return true
        }
        try {
            when (parts.getOrNull(1)?.lowercase()) {
                "sospechas" -> service.suspicionReport().ifEmpty { listOf("Sin sospechas en la temporada ${service.season}.") }.forEach(player::sendMessage)
                "stats" -> service.statsReport().forEach(player::sendMessage)
                "cerrar" -> {
                    val closed = service.season
                    val next = service.forceClose()
                    audit.info("temporada {} cerrada a mano por {}", closed, player.getName())
                    player.sendMessage("Temporada $closed cerrada. Abierta $next.")
                }
                "elo" -> {
                    val target = parts.getOrNull(2)?.let(World.world::getPlayerByName)
                    val value = parts.getOrNull(3)?.toIntOrNull()
                    if (target == null || value == null) {
                        player.sendMessage("Uso: .liga elo <personaje> <valor>")
                    } else {
                        val row = service.setRating(target.getId(), value)
                        audit.info("elo de {} puesto a {} por {}", target.getName(), row.rating, player.getName())
                        target.send(service.ratingPacket(target.getId()))
                        player.sendMessage("Elo de ${target.getName()}: ${row.rating}.")
                    }
                }
                else -> player.sendMessage("Uso: .liga sospechas, .liga stats, .liga cerrar, .liga elo <personaje> <valor>")
            }
        } catch (e: SQLException) {
            log.error("Liga: {}", msg, e)
            player.sendMessage("No se pudo consultar la liga. Inténtalo más tarde.")
        }
        return true
    }

    // endregion

    private fun online(playerId: Int): Player? =
        World.world.getPlayer(playerId)?.takeIf { it.isOnline() && it.account?.gameClient != null }

    /** Los personajes del mundo vistos por la liga. */
    private object GameLeagueWorld : LeagueWorld {
        override fun info(playerId: Int): LeaguePlayerInfo? {
            val p = World.world.getPlayer(playerId) ?: return null
            return LeaguePlayerInfo(playerId, p.getName(), p.getClasse(), p.getLevel(), p.account?.id ?: return null)
        }

        override fun send(playerId: Int, packet: String): Boolean {
            val p = online(playerId) ?: return false
            p.send(packet)
            return true
        }

        override fun message(playerId: Int, text: String) {
            online(playerId)?.sendMessage(text)
        }

        override fun hasSpell(playerId: Int, spellId: Int): Boolean = World.world.getPlayer(playerId)?.hasSpell(spellId) == true
    }

    /** La cola vista desde el game: estado de los jugadores, límites, fantasmas y [LeagueHooks.starter]. */
    private object QueueAdapter : QueuePorts {
        override fun season() = service.season

        override fun stillQueued(entry: QueueEntry): Boolean {
            val p = online(entry.playerId) ?: return false
            return p.fight == null && p.kolizeum == null && p.deathMatch == null && p.curMap?.getId()?.toInt() == entry.mapId
        }

        override fun liveAllowed(a: QueueEntry, b: QueueEntry): Boolean =
            a.accountId != b.accountId && (a.ip != b.ip || Config.INSTANCE.LEAGUE_SAME_IP_ALLOWED) && service.pairOk(a.playerId, b.playerId) &&
                service.canAttack(a.playerId) && service.canAttack(b.playerId)

        override fun ghostCandidates(attacker: QueueEntry, levelWindow: Int, queued: Set<Int>): List<GhostCandidate> {
            val snapshots = LeagueHooks.snapshots ?: return emptyList()
            return service.ghostCandidates(attacker, levelWindow, queued) { snapshots.latest(it) }
        }

        override fun starter(): QueueStarter? {
            val starter = LeagueHooks.starter ?: return null
            return object : QueueStarter {
                override fun startLive(attacker: QueueEntry, defender: QueueEntry, context: RankedContext): Boolean {
                    val a = online(attacker.playerId) ?: return false
                    val d = online(defender.playerId) ?: return false
                    return starter.startLive(a, d, context)
                }

                override fun startGhost(attacker: QueueEntry, ghost: GhostCandidate, context: RankedContext): Boolean {
                    val a = online(attacker.playerId) ?: return false
                    return starter.startGhost(a, ghost.snapshot, ghost.config, context)
                }
            }
        }

        override fun started(context: RankedContext) = service.begin(context)

        override fun send(playerId: Int, packet: String) {
            online(playerId)?.send(packet)
        }

        override fun warn(message: String) = log.warn(message)
    }
}
