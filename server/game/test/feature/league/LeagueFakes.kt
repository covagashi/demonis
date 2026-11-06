package feature.league

import feature.donations.PointsLedger
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime

/** [LeagueStore] en memoria para los tests. */
class MemoryLeagueStore : LeagueStore {
    val playersById = LinkedHashMap<Int, LeaguePlayer>()
    val fights = ArrayList<LeagueFight>()
    val seasons = LinkedHashMap<String, Instant?>()
    val historyRows = LinkedHashMap<Pair<String, Int>, HistoryEntry>()

    override fun players() = playersById.values.toList()

    override fun savePlayer(p: LeaguePlayer) {
        playersById[p.playerId] = p
    }

    override fun insertFight(f: LeagueFight): Long {
        val id = fights.size + 1L
        fights += f.copy(id = id)
        return id
    }

    override fun fightsFrom(since: Instant) = fights.filter { !it.startedAt.isBefore(since) }

    override fun seasonFights(season: String) = fights.filter { it.season == season }

    override fun unseenDefenses(playerId: Int, limit: Int) =
        fights.filter { it.defenderId == playerId && it.mode == RankedContext.Mode.GHOST && !it.defenderSeen }.reversed().take(limit)

    override fun markSeen(fightIds: Collection<Long>) {
        for (i in fights.indices) if (fights[i].id in fightIds) fights[i] = fights[i].copy(defenderSeen = true)
    }

    override fun activeSeason() = seasons.entries.lastOrNull { it.value == null }?.key

    override fun openSeason(id: String, at: Instant) {
        if (id !in seasons) seasons[id] = null
    }

    override fun isClosed(id: String) = seasons[id] != null

    override fun markClosed(id: String, at: Instant) {
        seasons[id] = at
    }

    override fun insertHistory(rows: List<HistoryEntry>): Set<Int> {
        val out = HashSet<Int>()
        for (r in rows) {
            val key = r.season to r.playerId
            if (key in historyRows) continue
            historyRows[key] = r
            out += r.playerId
        }
        return out
    }

    override fun history(playerId: Int, limit: Int) =
        historyRows.values.filter { it.playerId == playerId }.sortedByDescending { it.season }.take(limit)
}

class MemoryLedger(val accounts: MutableMap<Int, Int>) : PointsLedger {
    override fun exists(accountId: Int) = accountId in accounts

    override fun add(accountId: Int, delta: Int): Int {
        val v = (accounts[accountId] ?: 0) + delta
        accounts[accountId] = v
        return v
    }

    override fun balance(accountId: Int) = accounts[accountId] ?: 0

    override fun notifyCredit(accountId: Int, points: Int, balance: Int) = false

    override fun notifyBalance(accountId: Int, balance: Int) = Unit
}

class FakeWorld : LeagueWorld {
    val infos = HashMap<Int, LeaguePlayerInfo>()
    val online = HashSet<Int>()
    val spells = HashMap<Int, Set<Int>>()
    val sent = ArrayList<Pair<Int, String>>()
    val messages = ArrayList<Pair<Int, String>>()

    fun add(id: Int, account: Int, level: Int = 50, classId: Int = 1, name: String = "P$id", isOnline: Boolean = true) {
        infos[id] = LeaguePlayerInfo(id, name, classId, level, account)
        if (isOnline) online += id
    }

    fun packets(id: Int) = sent.filter { it.first == id }.map { it.second }

    override fun info(playerId: Int) = infos[playerId]

    override fun send(playerId: Int, packet: String): Boolean {
        if (playerId !in online) return false
        sent += playerId to packet
        return true
    }

    override fun message(playerId: Int, text: String) {
        if (playerId in online) messages += playerId to text
    }

    override fun hasSpell(playerId: Int, spellId: Int) = spellId in (spells[playerId] ?: emptySet())
}

/** Reloj que avanza a mano. */
class MutableClock(var instant: Instant) : Clock() {
    override fun getZone(): ZoneId = ZoneId.of("UTC")

    override fun withZone(zone: ZoneId?): Clock = object : Clock() {
        override fun getZone(): ZoneId = zone ?: ZoneId.of("UTC")

        override fun withZone(zone: ZoneId?): Clock = this@MutableClock.withZone(zone)

        override fun instant(): Instant = this@MutableClock.instant
    }

    override fun instant(): Instant = instant

    fun advanceSeconds(s: Long) {
        instant = instant.plusSeconds(s)
    }

    companion object {
        fun madrid(year: Int, month: Int, day: Int, hour: Int = 12, minute: Int = 0) =
            MutableClock(ZonedDateTime.of(year, month, day, hour, minute, 0, 0, LeagueCalendar.ZONE).toInstant())
    }
}
