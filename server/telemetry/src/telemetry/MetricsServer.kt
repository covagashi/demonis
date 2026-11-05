package telemetry

import com.sun.net.httpserver.HttpServer
import org.slf4j.LoggerFactory
import java.lang.management.ManagementFactory
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

private val log = LoggerFactory.getLogger("telemetry.MetricsServer")

/**
 * `/metrics` en un `HttpServer` del JDK (sprint 41, T3). Escucha en `127.0.0.1` por defecto: el
 * Prometheus del Docker está en la red de host y nada de fuera llega a esa interfaz.
 *
 * Dirección con `DEMONIS_METRICS_ADDR` (`host:puerto`); `off` lo apaga.
 */
object MetricsServer {

    /** Arranca el servidor de [metrics] o devuelve null si está apagado o el puerto está ocupado. */
    fun start(metrics: Metrics, defaultPort: Int, env: Map<String, String> = System.getenv()): HttpServer? {
        val addr = parseAddress(env["DEMONIS_METRICS_ADDR"], defaultPort) ?: return null
        return try {
            val server = HttpServer.create(addr, 0)
            server.createContext("/metrics") { ex ->
                ex.use {
                    val body = metrics.render().toByteArray(StandardCharsets.UTF_8)
                    ex.responseHeaders.add("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
                    ex.sendResponseHeaders(HTTP_OK, body.size.toLong())
                    ex.responseBody.write(body)
                }
            }
            server.executor = Executors.newSingleThreadExecutor { r -> Thread(r, "metrics-http").apply { isDaemon = true } }
            server.start()
            log.info("Métricas en http://{}:{}/metrics", addr.hostString, addr.port)
            server
        } catch (e: java.io.IOException) {
            log.warn("Métricas apagadas: no se puede escuchar en {}: {}", addr, e.toString())
            null
        }
    }

    /** `host:puerto`, `:puerto` o vacío (`127.0.0.1:<defaultPort>`); `off` o `0` apaga. */
    fun parseAddress(value: String?, defaultPort: Int): InetSocketAddress? {
        val v = value?.trim().orEmpty()
        if (v.equals("off", ignoreCase = true) || v == "0") return null
        if (v.isEmpty()) return InetSocketAddress("127.0.0.1", defaultPort)
        val host = v.substringBeforeLast(':', "127.0.0.1").ifEmpty { "127.0.0.1" }
        val port = v.substringAfterLast(':').toIntOrNull() ?: defaultPort
        return InetSocketAddress(host, port)
    }

    /** Memoria, hilos, recolector y tiempo en marcha de la JVM. */
    fun registerJvm(metrics: Metrics) {
        val memory = ManagementFactory.getMemoryMXBean()
        metrics.gauge("pippop_jvm_memory_used_bytes", "Memoria usada de la JVM", "area") {
            mapOf("heap" to memory.heapMemoryUsage.used, "nonheap" to memory.nonHeapMemoryUsage.used)
        }
        metrics.gauge("pippop_jvm_memory_max_bytes", "Memoria máxima de la JVM (-1 sin límite)", "area") {
            mapOf("heap" to memory.heapMemoryUsage.max, "nonheap" to memory.nonHeapMemoryUsage.max)
        }
        val threads = ManagementFactory.getThreadMXBean()
        metrics.gauge("pippop_jvm_threads", "Hilos vivos de la JVM") { threads.threadCount }
        val gcs = ManagementFactory.getGarbageCollectorMXBeans()
        metrics.gauge("pippop_jvm_gc_seconds", "Tiempo acumulado de recolección", "gc") {
            gcs.associate { it.name to it.collectionTime / MS_PER_S }
        }
        val runtime = ManagementFactory.getRuntimeMXBean()
        metrics.gauge("pippop_process_uptime_seconds", "Segundos desde el arranque") { runtime.uptime / MS_PER_S }
        metrics.counter("pippop_log_events_total", "Eventos de log por nivel desde el arranque", "level") {
            LogEventCounter.snapshot()
        }
    }

    private const val HTTP_OK = 200
    private const val MS_PER_S = 1000.0
}
