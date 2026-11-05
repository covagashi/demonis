package org.starloco.locos.kernel

import org.slf4j.LoggerFactory
import telemetry.Metrics
import telemetry.MetricsServer

/**
 * Métricas del login (sprint 41, T3) en `http://127.0.0.1:9102/metrics` (`DEMONIS_METRICS_ADDR`):
 * logins por resultado y conexiones abiertas. Cada intento deja además una línea en el logger
 * `login.auth` (sin IP; la IP está solo en los logs de seguridad).
 */
object LoginMetrics {

    val registry = Metrics()
    private val logins = registry.counter("pippop_logins_total", "Intentos de login por resultado", "result")
    private val registrations = registry.counter("pippop_registrations_total", "Altas de cuenta desde la web por resultado", "result")
    private val auth = LoggerFactory.getLogger("login.auth")

    fun start() {
        registry.gauge("pippop_login_sessions", "Conexiones abiertas con el login") {
            Config.loginServer?.clients?.size ?: 0
        }
        MetricsServer.registerJvm(registry)
        MetricsServer.start(registry, DEFAULT_PORT)
    }

    /** [result]: `ok`, `unknownAccount`, `badPassword`, `throttled` (freno de fuerza bruta) o `invalidPacket`. */
    fun login(result: String, account: String?) {
        logins.inc(result)
        val b = if (result == "ok") auth.atInfo() else auth.atWarn()
        b.addKeyValue("event", "login").addKeyValue("result", result).addKeyValue("account", account).log("login {}", result)
    }

    /** [result]: `ok` o el código de error del registro (sprint 43, T2). */
    fun register(result: String) {
        registrations.inc(result)
    }

    private const val DEFAULT_PORT = 9102
}
