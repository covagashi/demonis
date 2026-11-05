package game

import game.world.World
import kernel.Constant
import telemetry.Metrics
import telemetry.MetricsServer

/**
 * Métricas del game (sprint 41, T3) en `http://127.0.0.1:9101/metrics` (`DEMONIS_METRICS_ADDR`).
 * Las lee el Prometheus del perfil `telemetria` de `docker-compose.yml`.
 */
object GameMetrics {

    val registry = Metrics()

    val packetsReceived = registry.counter("pippop_game_packets_total", "Paquetes recibidos de los clientes")
    val packetErrors = registry.counter("pippop_game_packet_errors_total", "Paquetes cuyo manejador lanzó una excepción")
    private val fights = registry.counter("pippop_fights_started_total", "Combates que pasan de la colocación al juego", "type")

    /** Oficios: fabricaciones y recolecciones por resultado, y peticiones que el servidor ignora. */
    val crafts = registry.counter("pippop_job_crafts_total", "Fabricaciones por resultado", "result")
    val harvests = registry.counter("pippop_job_harvests_total", "Recolecciones por resultado", "result")
    val jobRejected = registry.counter("pippop_job_rejected_total", "Peticiones de oficio rechazadas o ignoradas", "reason")

    @Volatile
    private var started = false

    fun start() {
        if (started) return
        started = true
        registry.gauge("pippop_players_online", "Personajes conectados en el mundo") { World.world.getOnlinePlayers().size }
        registry.gauge("pippop_game_sessions", "Conexiones abiertas con el game (incluye pantallas previas)") {
            GameServer.INSTANCE.openSessions()
        }
        registry.gauge("pippop_fights_active", "Combates abiertos en los mapas") {
            World.world.getMaps().sumOf { it.fights.size }
        }
        MetricsServer.registerJvm(registry)
        MetricsServer.start(registry, DEFAULT_PORT)
    }

    fun fightStarted(type: Int) = fights.inc(fightTypeName(type))

    fun fightTypeName(type: Int): String = when (type) {
        Constant.FIGHT_TYPE_CHALLENGE -> "challenge"
        Constant.FIGHT_TYPE_AGRESSION -> "aggression"
        Constant.FIGHT_TYPE_CONQUETE -> "conquest"
        Constant.FIGHT_TYPE_DOPEUL -> "dopeul"
        Constant.FIGHT_TYPE_PVM -> "pvm"
        Constant.FIGHT_TYPE_PVT -> "collector"
        Constant.FIGHT_TYPE_GLADIATROOL -> "gladiatrool"
        else -> "type$type"
    }

    private const val DEFAULT_PORT = 9101
}
