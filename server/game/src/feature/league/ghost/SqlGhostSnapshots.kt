package feature.league.ghost

import client.Player
import feature.league.GhostSnapshotRef
import feature.league.GhostSnapshotStore
import java.sql.Connection
import java.sql.ResultSet
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import javax.sql.DataSource

/**
 * [GhostSnapshotStore] sobre `demonis_game.pippop_ghost_snapshots` (la BD de [database.Database.getDynamics]).
 * La serialización y la regla de versiones viven en [GhostSnapshotService]; aquí solo el SQL.
 */
class SqlGhostSnapshots(private val source: () -> DataSource) : GhostSnapshotStore {

    private val rows = Rows()

    val service = GhostSnapshotService(rows)

    @Volatile private var fightsTableSeen = false

    fun createTable() = use { it.createStatement().use { s -> s.execute(CREATE) } }

    override fun saveIfChanged(player: Player): GhostSnapshotRef? {
        val snapshot = GhostCapture.capture(player) ?: return service.latest(player.id)
        return service.save(snapshot, player.getAccID())
    }

    override fun latest(playerId: Int): GhostSnapshotRef? = service.latest(playerId)

    fun load(playerId: Int, version: Int): GhostSnapshot? = service.load(playerId, version)

    private inner class Rows : GhostSnapshotRows {

        override fun latest(playerId: Int): GhostSnapshotRow? = use { c ->
            c.prepareStatement("SELECT * FROM $TABLE WHERE player_id = ? ORDER BY version DESC LIMIT 1").use { p ->
                p.setInt(1, playerId)
                p.executeQuery().use { rs -> if (rs.next()) row(rs) else null }
            }
        }

        override fun find(playerId: Int, version: Int): GhostSnapshotRow? = use { c ->
            c.prepareStatement("SELECT * FROM $TABLE WHERE player_id = ? AND version = ?").use { p ->
                p.setInt(1, playerId)
                p.setInt(2, version)
                p.executeQuery().use { rs -> if (rs.next()) row(rs) else null }
            }
        }

        override fun insert(row: GhostSnapshotRow): Boolean = use { c ->
            c.prepareStatement("INSERT IGNORE INTO $TABLE (player_id, version, account_id, hash, payload, created_at) VALUES (?, ?, ?, ?, ?, NOW())").use { p ->
                p.setInt(1, row.playerId)
                p.setInt(2, row.version)
                p.setInt(3, row.accountId)
                p.setString(4, row.hash)
                p.setString(5, row.payload)
                p.executeUpdate() == 1
            }
        }

        override fun versions(playerId: Int): List<Int> = use { c ->
            c.prepareStatement("SELECT version FROM $TABLE WHERE player_id = ?").use { p ->
                p.setInt(1, playerId)
                p.executeQuery().use { rs ->
                    val out = ArrayList<Int>()
                    while (rs.next()) out += rs.getInt(1)
                    out
                }
            }
        }

        override fun protectedVersions(playerId: Int): Set<Int> = use { c ->
            if (!fightsTableExists(c)) return@use emptySet()
            c.prepareStatement("SELECT DISTINCT snapshot_version FROM $FIGHTS WHERE defender_id = ? AND mode = 'ghost' AND season = ?").use { p ->
                p.setInt(1, playerId)
                p.setString(2, currentSeason())
                p.executeQuery().use { rs ->
                    val out = HashSet<Int>()
                    while (rs.next()) out += rs.getInt(1)
                    out
                }
            }
        }

        override fun delete(playerId: Int, versions: Collection<Int>) {
            if (versions.isEmpty()) return
            use { c ->
                c.prepareStatement("DELETE FROM $TABLE WHERE player_id = ? AND version = ?").use { p ->
                    for (v in versions) {
                        p.setInt(1, playerId)
                        p.setInt(2, v)
                        p.addBatch()
                    }
                    p.executeBatch()
                }
            }
        }
    }

    /** El registro de la liga (sprint 45) puede no existir aún: entonces no hay versiones protegidas. */
    private fun fightsTableExists(c: Connection): Boolean {
        if (fightsTableSeen) return true
        c.prepareStatement("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?").use { p ->
            p.setString(1, FIGHTS)
            p.executeQuery().use { rs -> fightsTableSeen = rs.next() }
        }
        return fightsTableSeen
    }

    private fun <T> use(block: (Connection) -> T): T = source().connection.use(block)

    private fun row(rs: ResultSet) = GhostSnapshotRow(
        playerId = rs.getInt("player_id"),
        version = rs.getInt("version"),
        accountId = rs.getInt("account_id"),
        hash = rs.getString("hash"),
        payload = rs.getString("payload"),
    )

    companion object {
        const val TABLE = "pippop_ghost_snapshots"
        const val FIGHTS = "pippop_league_fights"

        private val SEASON = DateTimeFormatter.ofPattern("yyyy-MM")
        private val ZONE = ZoneId.of("Europe/Madrid")

        /** Temporada en curso, `AAAA-MM` en `Europe/Madrid`. */
        fun currentSeason(): String = YearMonth.now(ZONE).format(SEASON)

        val CREATE = """
            CREATE TABLE IF NOT EXISTS $TABLE (
              `player_id` int(11) NOT NULL,
              `version` int(11) NOT NULL,
              `account_id` int(11) NOT NULL,
              `hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
              `payload` mediumtext NOT NULL,
              `created_at` datetime NOT NULL,
              PRIMARY KEY (`player_id`, `version`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """.trimIndent()
    }
}
