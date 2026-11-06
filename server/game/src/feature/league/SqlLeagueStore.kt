package feature.league

import java.sql.Connection
import java.sql.ResultSet
import java.sql.Timestamp
import java.time.Instant
import javax.sql.DataSource

/** [LeagueStore] sobre las tablas `pippop_league_*` de `demonis_game`. */
class SqlLeagueStore(private val source: () -> DataSource) : LeagueStore {

    fun createTables() = use { c -> c.createStatement().use { s -> for (sql in CREATE) s.execute(sql) } }

    override fun players(): List<LeaguePlayer> = use { c ->
        c.prepareStatement("SELECT * FROM $PLAYERS").use { p ->
            p.executeQuery().use { rs ->
                val out = ArrayList<LeaguePlayer>()
                while (rs.next()) out += player(rs)
                out
            }
        }
    }

    override fun savePlayer(p: LeaguePlayer) {
        use { c ->
            c.prepareStatement(
                "REPLACE INTO $PLAYERS (player_id, account_id, rating, fights, wins, losses, season, ai_profile, ai_spells, updated_at) " +
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())",
            ).use { s ->
                s.setInt(1, p.playerId)
                s.setInt(2, p.accountId)
                s.setInt(3, p.rating)
                s.setInt(4, p.fights)
                s.setInt(5, p.wins)
                s.setInt(6, p.losses)
                s.setString(7, p.season)
                s.setString(8, p.ghost.profile.toString())
                s.setString(9, p.ghost.prioritySpells.joinToString(","))
                s.executeUpdate()
            }
        }
    }

    override fun insertFight(f: LeagueFight): Long = use { c ->
        c.prepareStatement(
            "INSERT INTO $FIGHTS (season, started_at, duration_ms, mode, attacker_id, attacker_account, defender_id, defender_account, " +
                "winner_id, attacker_before, attacker_after, defender_before, defender_after, snapshot_version, seed, attacker_spells, " +
                "defender_spells, defender_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            java.sql.Statement.RETURN_GENERATED_KEYS,
        ).use { s ->
            var i = 1
            s.setString(i++, f.season)
            s.setTimestamp(i++, Timestamp.from(f.startedAt))
            s.setLong(i++, f.durationMs)
            s.setString(i++, f.mode.wire)
            s.setInt(i++, f.attackerId)
            s.setInt(i++, f.attackerAccount)
            s.setInt(i++, f.defenderId)
            s.setInt(i++, f.defenderAccount)
            s.setInt(i++, f.winnerId)
            s.setInt(i++, f.attackerBefore)
            s.setInt(i++, f.attackerAfter)
            s.setInt(i++, f.defenderBefore)
            s.setInt(i++, f.defenderAfter)
            s.setInt(i++, f.snapshotVersion)
            s.setLong(i++, f.seed)
            s.setInt(i++, f.attackerSpells)
            s.setInt(i++, f.defenderSpells)
            s.setBoolean(i, f.defenderSeen)
            s.executeUpdate()
            s.generatedKeys.use { k -> if (k.next()) k.getLong(1) else 0L }
        }
    }

    override fun fightsFrom(since: Instant): List<LeagueFight> = fights("started_at >= ? ORDER BY id") { it.setTimestamp(1, Timestamp.from(since)) }

    override fun seasonFights(season: String): List<LeagueFight> = fights("season = ? ORDER BY id") { it.setString(1, season) }

    override fun unseenDefenses(playerId: Int, limit: Int): List<LeagueFight> =
        fights("defender_id = ? AND defender_seen = 0 AND mode = 'ghost' ORDER BY id DESC LIMIT ?") {
            it.setInt(1, playerId)
            it.setInt(2, limit)
        }

    override fun markSeen(fightIds: Collection<Long>) {
        if (fightIds.isEmpty()) return
        use { c ->
            c.prepareStatement("UPDATE $FIGHTS SET defender_seen = 1 WHERE id = ?").use { s ->
                for (id in fightIds) {
                    s.setLong(1, id)
                    s.addBatch()
                }
                s.executeBatch()
            }
        }
    }

    override fun activeSeason(): String? = use { c ->
        c.prepareStatement("SELECT id FROM $SEASONS WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1").use { s ->
            s.executeQuery().use { rs -> if (rs.next()) rs.getString(1) else null }
        }
    }

    override fun openSeason(id: String, at: Instant) {
        use { c ->
            c.prepareStatement("INSERT IGNORE INTO $SEASONS (id, opened_at) VALUES (?, ?)").use { s ->
                s.setString(1, id)
                s.setTimestamp(2, Timestamp.from(at))
                s.executeUpdate()
            }
        }
    }

    override fun isClosed(id: String): Boolean = use { c ->
        c.prepareStatement("SELECT closed_at FROM $SEASONS WHERE id = ?").use { s ->
            s.setString(1, id)
            s.executeQuery().use { rs -> rs.next() && rs.getTimestamp(1) != null }
        }
    }

    override fun markClosed(id: String, at: Instant) {
        use { c ->
            c.prepareStatement("UPDATE $SEASONS SET closed_at = ? WHERE id = ? AND closed_at IS NULL").use { s ->
                s.setTimestamp(1, Timestamp.from(at))
                s.setString(2, id)
                s.executeUpdate()
            }
        }
    }

    /** En una transacción: o entra todo lo que falte o nada. */
    override fun insertHistory(rows: List<HistoryEntry>): Set<Int> = use { c ->
        val inserted = HashSet<Int>()
        val auto = c.autoCommit
        c.autoCommit = false
        try {
            c.prepareStatement(
                "INSERT IGNORE INTO $HISTORY (season, player_id, account_id, position, rating, division, wins, losses, points) " +
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            ).use { s ->
                for (r in rows) {
                    var i = 1
                    s.setString(i++, r.season)
                    s.setInt(i++, r.playerId)
                    s.setInt(i++, r.accountId)
                    s.setInt(i++, r.position)
                    s.setInt(i++, r.rating)
                    s.setInt(i++, r.division)
                    s.setInt(i++, r.wins)
                    s.setInt(i++, r.losses)
                    s.setInt(i, r.points)
                    if (s.executeUpdate() == 1) inserted += r.playerId
                }
            }
            c.commit()
        } catch (e: java.sql.SQLException) {
            c.rollback()
            throw e
        } finally {
            c.autoCommit = auto
        }
        inserted
    }

    override fun history(playerId: Int, limit: Int): List<HistoryEntry> = use { c ->
        c.prepareStatement("SELECT * FROM $HISTORY WHERE player_id = ? ORDER BY season DESC LIMIT ?").use { s ->
            s.setInt(1, playerId)
            s.setInt(2, limit)
            s.executeQuery().use { rs ->
                val out = ArrayList<HistoryEntry>()
                while (rs.next()) {
                    out += HistoryEntry(
                        rs.getString("season"), rs.getInt("player_id"), rs.getInt("account_id"), rs.getInt("position"),
                        rs.getInt("rating"), rs.getInt("division"), rs.getInt("wins"), rs.getInt("losses"), rs.getInt("points"),
                    )
                }
                out
            }
        }
    }

    private fun fights(where: String, bind: (java.sql.PreparedStatement) -> Unit): List<LeagueFight> = use { c ->
        c.prepareStatement("SELECT * FROM $FIGHTS WHERE $where").use { s ->
            bind(s)
            s.executeQuery().use { rs ->
                val out = ArrayList<LeagueFight>()
                while (rs.next()) out += fight(rs)
                out
            }
        }
    }

    private fun <T> use(block: (Connection) -> T): T = source().connection.use(block)

    private fun player(rs: ResultSet): LeaguePlayer {
        val profile = rs.getString("ai_profile")?.firstOrNull()?.takeIf { it in GhostConfig.PROFILES } ?: 'a'
        val spells = rs.getString("ai_spells").orEmpty().split(',').mapNotNull { it.trim().toIntOrNull() }.take(GhostConfig.MAX_PRIORITY)
        return LeaguePlayer(
            rs.getInt("player_id"), rs.getInt("account_id"), rs.getInt("rating"), rs.getInt("fights"), rs.getInt("wins"),
            rs.getInt("losses"), rs.getString("season").orEmpty(), GhostConfig(profile, spells),
        )
    }

    private fun fight(rs: ResultSet) = LeagueFight(
        id = rs.getLong("id"),
        season = rs.getString("season"),
        startedAt = rs.getTimestamp("started_at").toInstant(),
        durationMs = rs.getLong("duration_ms"),
        mode = if (rs.getString("mode") == RankedContext.Mode.GHOST.wire) RankedContext.Mode.GHOST else RankedContext.Mode.LIVE,
        attackerId = rs.getInt("attacker_id"),
        attackerAccount = rs.getInt("attacker_account"),
        defenderId = rs.getInt("defender_id"),
        defenderAccount = rs.getInt("defender_account"),
        winnerId = rs.getInt("winner_id"),
        attackerBefore = rs.getInt("attacker_before"),
        attackerAfter = rs.getInt("attacker_after"),
        defenderBefore = rs.getInt("defender_before"),
        defenderAfter = rs.getInt("defender_after"),
        snapshotVersion = rs.getInt("snapshot_version"),
        seed = rs.getLong("seed"),
        attackerSpells = rs.getInt("attacker_spells"),
        defenderSpells = rs.getInt("defender_spells"),
        defenderSeen = rs.getBoolean("defender_seen"),
    )

    companion object {
        const val PLAYERS = "pippop_league_players"
        const val FIGHTS = "pippop_league_fights"
        const val SEASONS = "pippop_league_seasons"
        const val HISTORY = "pippop_league_history"

        /** Las mismas sentencias van en `server/docker/db-init/20-migrations.sql`. */
        val CREATE = listOf(
            """
            CREATE TABLE IF NOT EXISTS $PLAYERS (
              `player_id` int(11) NOT NULL,
              `account_id` int(11) NOT NULL,
              `rating` int(11) NOT NULL DEFAULT 1000,
              `fights` int(11) NOT NULL DEFAULT 0,
              `wins` int(11) NOT NULL DEFAULT 0,
              `losses` int(11) NOT NULL DEFAULT 0,
              `season` varchar(7) NOT NULL DEFAULT '',
              `ai_profile` char(1) NOT NULL DEFAULT 'a',
              `ai_spells` varchar(32) NOT NULL DEFAULT '',
              `updated_at` datetime NOT NULL,
              PRIMARY KEY (`player_id`),
              KEY `account` (`account_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """.trimIndent(),
            """
            CREATE TABLE IF NOT EXISTS $FIGHTS (
              `id` bigint(20) NOT NULL AUTO_INCREMENT,
              `season` varchar(7) NOT NULL,
              `started_at` datetime NOT NULL,
              `duration_ms` bigint(20) NOT NULL DEFAULT 0,
              `mode` varchar(5) NOT NULL,
              `attacker_id` int(11) NOT NULL,
              `attacker_account` int(11) NOT NULL,
              `defender_id` int(11) NOT NULL,
              `defender_account` int(11) NOT NULL,
              `winner_id` int(11) NOT NULL,
              `attacker_before` int(11) NOT NULL,
              `attacker_after` int(11) NOT NULL,
              `defender_before` int(11) NOT NULL,
              `defender_after` int(11) NOT NULL,
              `snapshot_version` int(11) NOT NULL DEFAULT 0,
              `seed` bigint(20) NOT NULL,
              `attacker_spells` int(11) NOT NULL DEFAULT 0,
              `defender_spells` int(11) NOT NULL DEFAULT 0,
              `defender_seen` tinyint(1) NOT NULL DEFAULT 0,
              PRIMARY KEY (`id`),
              KEY `defender_seen` (`defender_id`, `defender_seen`),
              KEY `attacker_time` (`attacker_id`, `started_at`),
              KEY `season` (`season`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """.trimIndent(),
            """
            CREATE TABLE IF NOT EXISTS $SEASONS (
              `id` varchar(7) NOT NULL,
              `opened_at` datetime NOT NULL,
              `closed_at` datetime DEFAULT NULL,
              PRIMARY KEY (`id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """.trimIndent(),
            """
            CREATE TABLE IF NOT EXISTS $HISTORY (
              `season` varchar(7) NOT NULL,
              `player_id` int(11) NOT NULL,
              `account_id` int(11) NOT NULL,
              `position` int(11) NOT NULL,
              `rating` int(11) NOT NULL,
              `division` tinyint(4) NOT NULL,
              `wins` int(11) NOT NULL,
              `losses` int(11) NOT NULL,
              `points` int(11) NOT NULL,
              PRIMARY KEY (`season`, `player_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """.trimIndent(),
        )
    }
}
