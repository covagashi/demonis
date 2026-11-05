package gateway

import java.net.InetAddress
import java.net.InetSocketAddress

/**
 * Configuración por variables de entorno (sprint 35). Valores por defecto para el Docker local:
 * login en `127.0.0.1:1135`, game en `127.0.0.1:15555` y la pasarela en `ws://127.0.0.1:8090`.
 */
data class GatewayConfig(
    val listenHost: String = "127.0.0.1",
    val port: Int = 8090,
    val login: InetSocketAddress = InetSocketAddress("127.0.0.1", 1135),
    val game: InetSocketAddress = InetSocketAddress("127.0.0.1", 15555),
    /** IP de origen de las conexiones al servidor; el servidor solo acepta la cabecera PROXY desde ella. */
    val sourceAddress: InetAddress = InetAddress.getByName("127.0.0.2"),
    /** Quién puede dar la IP del navegador en `X-Forwarded-For` (el Caddy con TLS). */
    val trustedProxies: Set<String> = setOf("127.0.0.1", "0:0:0:0:0:0:0:1"),
    /** Orígenes HTTP admitidos (`Origin`); vacío admite cualquiera. */
    val allowedOrigins: Set<String> = emptySet(),
    val maxPerIp: Int = 16,
    val maxTotal: Int = 4000,
    val maxClientMessageChars: Int = 8192,
    val maxServerPacketBytes: Int = 4 * 1024 * 1024,
    /** Informes del cliente (`POST /report`, sprint 41): tamaño del lote y eventos por minuto por IP. */
    val maxReportBytes: Int = 32 * 1024,
    val reportsPerMinute: Int = 30,
    val reportsBurst: Int = 60,
) {
    companion object {
        fun fromEnv(env: Map<String, String> = System.getenv()): GatewayConfig {
            val d = GatewayConfig()
            fun str(k: String) = env[k]?.trim()?.takeIf(String::isNotEmpty)
            fun int(k: String, def: Int) = str(k)?.toInt() ?: def
            fun list(k: String) = str(k)?.split(',')?.map(String::trim)?.filter(String::isNotEmpty)?.toSet()
            fun addr(k: String, def: InetSocketAddress) = str(k)?.let {
                InetSocketAddress(it.substringBeforeLast(':'), it.substringAfterLast(':').toInt())
            } ?: def
            return GatewayConfig(
                listenHost = str("GATEWAY_LISTEN_HOST") ?: d.listenHost,
                port = int("GATEWAY_PORT", d.port),
                login = addr("GATEWAY_LOGIN", d.login),
                game = addr("GATEWAY_GAME", d.game),
                sourceAddress = str("GATEWAY_SOURCE_ADDRESS")?.let(InetAddress::getByName) ?: d.sourceAddress,
                trustedProxies = list("GATEWAY_TRUSTED_PROXIES")
                    ?.map { parseIpLiteral(it)?.hostAddress ?: error("GATEWAY_TRUSTED_PROXIES: $it no es una IP") }
                    ?.toSet() ?: d.trustedProxies,
                allowedOrigins = list("GATEWAY_ALLOWED_ORIGINS") ?: d.allowedOrigins,
                maxPerIp = int("GATEWAY_MAX_PER_IP", d.maxPerIp),
                maxTotal = int("GATEWAY_MAX_TOTAL", d.maxTotal),
                maxClientMessageChars = int("GATEWAY_MAX_MESSAGE", d.maxClientMessageChars),
                reportsPerMinute = int("GATEWAY_REPORTS_PER_MINUTE", d.reportsPerMinute),
                reportsBurst = int("GATEWAY_REPORTS_BURST", d.reportsBurst),
            )
        }
    }
}
