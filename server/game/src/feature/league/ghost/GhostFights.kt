package feature.league.ghost

import area.map.GameMap
import client.Player
import client.teleport
import common.SocketManager
import database.Database
import feature.league.GhostConfig
import feature.league.GhostSnapshotRef
import feature.league.LeagueHooks
import feature.league.RankedContext
import feature.league.RankedFightResult
import feature.league.RankedFightStarter
import fight.Fight
import fight.Fighter
import fight.arena.FightManager
import game.world.World
import kernel.Constant
import org.slf4j.LoggerFactory
import util.TimerWaiter
import java.util.Random
import java.util.concurrent.TimeUnit

private val log = LoggerFactory.getLogger("feature.league.ghost.GhostFights")

/**
 * Combate puntuado 1 contra 1 (sprint 44, `docs/pvp-fantasma.md`): en vivo entre dos jugadores o
 * contra el fantasma de un personaje. Como el duelo a muerte: mapas del Kolizeum, tipo desafío
 * (sin experiencia, drops, energía ni honor) y vuelta a donde estaba cada uno. Al acabar avisa a
 * la liga por [LeagueHooks.listener] una sola vez.
 */
object GhostFights : RankedFightStarter {

    const val DEFAULT_ELO = 1000
    private const val START_DELAY_MS = 2000L
    private const val RETURN_DELAY_MS = 500L

    /**
     * Elo y división de un personaje para el `YKZ|M`. Lo conecta el orquestador con la liga; hasta
     * entonces, la puntuación inicial en Bronce.
     */
    @Volatile var opponentInfo: (Int) -> Pair<Int, Int> = { DEFAULT_ELO to 0 }

    val snapshots = SqlGhostSnapshots { Database.getDynamics().dataSource }

    /** Al arrancar el game: tabla de instantáneas y ganchos de la liga. */
    fun install() {
        try {
            snapshots.createTable()
        } catch (e: java.sql.SQLException) {
            log.error("Fantasmas: no se pudo preparar la tabla {}", SqlGhostSnapshots.TABLE, e)
        }
        LeagueHooks.starter = this
        LeagueHooks.snapshots = snapshots
    }

    /** Desde `PlayerData.update`: un fallo de la instantánea no puede romper el guardado. */
    @Suppress("TooGenericExceptionCaught")
    @JvmStatic
    fun onPlayerSaved(player: Player) {
        val store = LeagueHooks.snapshots ?: return
        try {
            store.saveIfChanged(player)
        } catch (e: Exception) {
            log.warn("Fantasmas: instantánea de {} no guardada: {}", player.id, e.toString())
        }
    }

    override fun startLive(attacker: Player, defender: Player, context: RankedContext): Boolean {
        if (context.mode != RankedContext.Mode.LIVE || attacker === defender) return false
        if (attacker.id != context.attackerId || defender.id != context.defenderId) return false
        if (!isFree(attacker) || !isFree(defender)) return false
        val session = RankedSession(context, attacker, defender, null, GhostConfig())
        return launch(session)
    }

    override fun startGhost(attacker: Player, snapshot: GhostSnapshotRef, config: GhostConfig, context: RankedContext): Boolean {
        if (context.mode != RankedContext.Mode.GHOST) return false
        if (attacker.id != context.attackerId || snapshot.playerId != context.defenderId || attacker.id == snapshot.playerId) return false
        if (!isFree(attacker)) return false
        val version = if (context.snapshotVersion > 0) context.snapshotVersion else snapshot.version
        val snap = snapshots.load(snapshot.playerId, version) ?: return false
        val session = RankedSession(context, attacker, null, snap, config)
        return launch(session)
    }

    fun isGhost(fight: Fight, fighter: Fighter): Boolean = fight.ranked?.isGhost(fighter) == true

    fun session(fight: Fight): RankedSession? = fight.ranked

    /** `YKZ|M|<modo>|<idRival>|<nombre>|<clase>|<nivel>|<elo>|<división>`. */
    fun matchPacket(mode: RankedContext.Mode, rivalId: Int, name: String, classId: Int, level: Int, elo: Int, division: Int): String =
        "YKZ|M|${mode.wire}|$rivalId|$name|$classId|$level|$elo|$division"

    /** Equipo ganador cuando acaba un combate: el que no murió; si los dos, gana el 1 (como `Fight`). */
    fun winnerTeam(team0Dead: Boolean, team1Dead: Boolean, team0Left: Boolean, team1Left: Boolean): Int? = when {
        team0Dead -> 1
        team1Dead -> 0
        team0Left && !team1Left -> 1
        team1Left && !team0Left -> 0
        else -> null
    }

    private fun isFree(p: Player): Boolean =
        p.isOnline() && p.fight == null && p.kolizeum == null && p.deathMatch == null && p.curMap != null && p.curCell != null &&
            p.account?.gameClient != null

    private fun pickMap(random: Random): GameMap? {
        val ids = FightManager.maps
        if (ids.isEmpty()) return null
        val first = random.nextInt(ids.size)
        for (i in ids.indices) {
            val map = World.world.getMap(ids[(first + i) % ids.size]) ?: continue
            if (map.getPlaces().length > 1) return map
        }
        return null
    }

    private fun launch(session: RankedSession): Boolean {
        val map = pickMap(session.random) ?: return false
        for (p in session.players) {
            session.remember(p)
            p.setOldPosition()
            p.teleport(map, map.getRandomFreeCellId())
        }
        TimerWaiter.addNext({ create(session, map) }, START_DELAY_MS, TimeUnit.MILLISECONDS)
        return true
    }

    @Suppress("TooGenericExceptionCaught")
    private fun create(session: RankedSession, map: GameMap) {
        val ready = session.players.all { it.isOnline() && it.fight == null && it.curMap?.getId() == map.getId() }
        if (!ready) {
            abort(session, "algún jugador ya no está libre en el mapa")
            return
        }
        try {
            sendMatch(session)
            val second = session.defender ?: ghostFor(session, map)
            val fight = Fight(session, map.fights.lastOrNull()?.getId()?.plus(1) ?: 1, map, session.attacker, second)
            map.fights.add(fight)
            SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(map)
        } catch (e: Exception) {
            log.error("Fantasmas: no se pudo montar el combate {}", session.context, e)
            abort(session, "error al montar el combate")
        }
    }

    private fun ghostFor(session: RankedSession, map: GameMap): Player {
        val snap = checkNotNull(session.snapshot) { "combate contra fantasma sin instantánea" }
        val owner = World.world.getPlayer(snap.playerId)
        val wings = LeagueHooks.wings
        val grade = if (snap.align == 0) 0 else if (owner != null && wings != null) wings.wingGrade(owner) else snap.grade
        return GhostClone.build(snap, map, grade)
    }

    private fun sendMatch(session: RankedSession) {
        val ctx = session.context
        val (defElo, defDiv) = opponentInfo(ctx.defenderId)
        val defender = session.defender
        val snap = session.snapshot
        val name = defender?.getName() ?: snap?.name.orEmpty()
        val classId = defender?.classe ?: snap?.classId ?: 0
        val level = defender?.level ?: snap?.level ?: 0
        session.attacker.send(matchPacket(ctx.mode, ctx.defenderId, name, classId, level, defElo, defDiv))
        if (defender != null) {
            val (attElo, attDiv) = opponentInfo(ctx.attackerId)
            val a = session.attacker
            defender.send(matchPacket(ctx.mode, ctx.attackerId, a.getName(), a.classe, a.level, attElo, attDiv))
        }
    }

    /** No llegó a empezar: cada uno a su sitio y el resultado sin ganador (no cuenta). */
    private fun abort(session: RankedSession, reason: String) {
        log.info("Fantasmas: combate puntuado anulado ({}): {}", reason, session.context)
        for (p in session.players) sendBack(session, p)
        if (session.claimEnd()) notify(session, null, 0)
    }

    /** `GE` del combate puntuado: sin experiencia ni objetos. Devuelve a cada jugador a su sitio. */
    fun ge(fight: Fight, win: Int): String {
        val packet = StringBuilder("GE").append(System.currentTimeMillis() - fight.getStartTime())
        packet.append('|').append(fight.getInit0().getId()).append('|').append(Constant.FIGHT_TYPE_CHALLENGE).append('|')
        val winners = if (win == 1) fight.getTeam0() else fight.getTeam1()
        val losers = if (win == 1) fight.getTeam1() else fight.getTeam0()
        for (f in winners.values) {
            if (f.isInvocation()) continue
            packet.append("2;").append(f.getId()).append(';').append(f.getPacketsName()).append(';').append(f.getLvl())
                .append(";0;").append(if (f.getPdv() == 0 || f.hasLeft()) 1 else 0).append(';').append(f.xpString(";")).append(";0;;;;0|")
        }
        for (f in losers.values) {
            if (f.isInvocation()) continue
            packet.append("0;").append(f.getId()).append(';').append(f.getPacketsName()).append(';').append(f.getLvl())
                .append(";0;1;").append(f.xpString(";")).append(";;;;|")
        }
        fight.ranked?.let { returnPlayers(fight, it) }
        return packet.toString()
    }

    /** Fin normal (`verifIfTeamAllDead`), también si algo falló a mitad. */
    fun finished(fight: Fight, team0Dead: Boolean, team1Dead: Boolean) {
        val s = fight.ranked ?: return
        returnPlayers(fight, s)
        if (!s.claimEnd()) return
        val team = winnerTeam(team0Dead, team1Dead, gone(fight.getInit0()), gone(fight.getInit1()))
        notify(s, team?.let(s::playerIdOfTeam), duration(fight, s))
    }

    /** Uno de los dos se fue durante la colocación: el combate se anula y pierde quien se fue. */
    fun cancelled(fight: Fight, leaver: Player) {
        val s = fight.ranked ?: return
        if (s.claimReturn()) for (p in s.players) sendBack(s, p)
        if (!s.claimEnd()) return
        val winner = if (leaver.id == s.context.attackerId) s.context.defenderId else s.context.attackerId
        notify(s, winner, duration(fight, s))
    }

    private fun gone(f: Fighter?): Boolean = f == null || f.hasLeft() || f.isDead()

    private fun duration(fight: Fight, s: RankedSession): Long {
        val start = if (fight.getStartTime() > 0) fight.getStartTime() else s.createdAt
        return (System.currentTimeMillis() - start).coerceAtLeast(0)
    }

    /**
     * Como el Kolizeum: quien sigue en el combate vuelve a su sitio al cargar el mapa tras el `GE`;
     * quien se fue antes (y ya está en el mapa del Kolizeum) se teletransporta.
     */
    private fun returnPlayers(fight: Fight, s: RankedSession) {
        if (!s.claimReturn()) return
        for (p in s.players) {
            val fighter = fight.getTeam0()[p.id] ?: fight.getTeam1()[p.id]
            if (p.isOnline() && (fighter == null || fighter.hasLeft())) sendBack(s, p) else place(s, p)
        }
    }

    /** Teletransporte de vuelta (o solo la posición si está desconectado). */
    private fun sendBack(s: RankedSession, p: Player) {
        val pos = s.positionOf(p) ?: return
        if (!p.isOnline()) {
            place(s, p)
            return
        }
        TimerWaiter.addNext({
            if (p.fight != null) return@addNext
            if (!p.isOnline()) place(s, p) else if (p.curMap?.getId() != pos.first) p.teleport(pos.first, pos.second)
        }, RETURN_DELAY_MS, TimeUnit.MILLISECONDS)
    }

    /** Deja la posición vieja sin avisar al cliente: la usa al cargar el mapa o al volver a entrar. */
    private fun place(s: RankedSession, p: Player) {
        val pos = s.positionOf(p) ?: return
        val map = World.world.getMap(pos.first) ?: return
        p.curMap = map
        p.curCell = map.getCase(pos.second)
    }

    @Suppress("TooGenericExceptionCaught")
    private fun notify(s: RankedSession, winnerId: Int?, durationMs: Long) {
        val listener = LeagueHooks.listener ?: return
        try {
            listener.onRankedFightEnd(RankedFightResult(s.context, winnerId, durationMs, s.attackerSpells(), s.defenderSpells()))
        } catch (e: Exception) {
            log.error("Fantasmas: la liga falló al recibir el resultado de {}", s.context, e)
        }
    }
}
