package feature.telemetry

import client.Player
import database.Database
import org.slf4j.LoggerFactory
import java.sql.SQLException
import java.sql.Statement
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private val log = LoggerFactory.getLogger("feature.telemetry.PlaySessions")

/**
 * Sesiones de juego para el tablero de enganche (sprint 41, T5): una fila de
 * `demonis_login.pippop_play_sessions` por personaje que entra en el mundo, con su inicio, su fin y
 * un latido (`last_seen`) cada 5 minutos. Si el game se cae, al arrancar cierra las abiertas en su
 * último latido. Solo ids de cuenta y personaje: ni IP ni nombres (`docs/telemetria.md`).
 *
 * Las escrituras van en un hilo propio para no frenar el manejador de paquetes.
 */
object PlaySessions {

    const val TABLE = "pippop_play_sessions"

    private val open = ConcurrentHashMap<Int, Long>()
    private val io = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "play-sessions").apply { isDaemon = true } }

    val CREATE = """
        CREATE TABLE IF NOT EXISTS $TABLE (
          `id` bigint(20) NOT NULL AUTO_INCREMENT,
          `account_id` int(11) NOT NULL,
          `player_id` int(11) NOT NULL,
          `started_at` datetime NOT NULL,
          `last_seen` datetime NOT NULL,
          `ended_at` datetime DEFAULT NULL,
          PRIMARY KEY (`id`),
          KEY `account_time` (`account_id`, `started_at`),
          KEY `started` (`started_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    """.trimIndent()

    /** Al arrancar: crea la tabla, cierra lo que dejó abierto una caída y programa el latido. */
    fun recoverOpen() {
        exec(CREATE)
        exec("UPDATE $TABLE SET ended_at = last_seen WHERE ended_at IS NULL")
        io.scheduleAtFixedRate({ exec("UPDATE $TABLE SET last_seen = NOW() WHERE ended_at IS NULL") }, HEARTBEAT_MIN, HEARTBEAT_MIN, TimeUnit.MINUTES)
    }

    fun start(player: Player) {
        val playerId = player.getId()
        val accountId = player.getAccount().id
        io.execute {
            closeNow(open.remove(playerId))
            try {
                Database.getStatics().dataSource.connection.use { conn ->
                    conn.prepareStatement(
                        "INSERT INTO $TABLE (account_id, player_id, started_at, last_seen) VALUES (?, ?, NOW(), NOW())",
                        Statement.RETURN_GENERATED_KEYS,
                    ).use { p ->
                        p.setInt(1, accountId)
                        p.setInt(2, playerId)
                        p.executeUpdate()
                        p.generatedKeys.use { k -> if (k.next()) open[playerId] = k.getLong(1) }
                    }
                }
            } catch (e: SQLException) {
                log.warn("No se pudo abrir la sesión de juego de {}: {}", playerId, e.toString())
            }
        }
    }

    fun end(player: Player) {
        val id = open.remove(player.getId()) ?: return
        io.execute { closeNow(id) }
    }

    private fun closeNow(id: Long?) {
        if (id == null) return
        try {
            Database.getStatics().dataSource.connection.use { conn ->
                conn.prepareStatement("UPDATE $TABLE SET ended_at = NOW(), last_seen = NOW() WHERE id = ?").use { p ->
                    p.setLong(1, id)
                    p.executeUpdate()
                }
            }
        } catch (e: SQLException) {
            log.warn("No se pudo cerrar la sesión de juego {}: {}", id, e.toString())
        }
    }

    private fun exec(sql: String) {
        try {
            Database.getStatics().dataSource.connection.use { conn -> conn.createStatement().use { it.execute(sql) } }
        } catch (e: SQLException) {
            log.warn("Sesiones de juego: {}", e.toString())
        }
    }

    private const val HEARTBEAT_MIN = 5L
}
