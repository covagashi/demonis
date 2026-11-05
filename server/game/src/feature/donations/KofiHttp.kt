package feature.donations

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import org.slf4j.LoggerFactory
import java.io.IOException
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

private val log = LoggerFactory.getLogger("feature.donations.KofiHttp")

/**
 * `POST /kofi` en un `HttpServer` del JDK que escucha solo en `127.0.0.1` (sprint 42). Desde fuera se
 * llega por el proxy con TLS (sprint 43). Ko-fi reintenta si no recibe un 200, así que un aviso ya
 * registrado contesta 200 igual.
 */
class KofiHttp(private val token: () -> String, private val service: DonationService) {

    /** Código HTTP para un cuerpo; separado del servidor para los tests. */
    fun handle(method: String, body: String): Int {
        if (method != "POST") return METHOD_NOT_ALLOWED
        val expected = token()
        if (expected.isEmpty()) return UNAVAILABLE
        val event = Kofi.parse(body) ?: return BAD_REQUEST
        if (!Kofi.tokenMatches(expected, event.token)) {
            log.warn("Ko-fi: token no válido en el aviso {}", event.messageId)
            return UNAUTHORIZED
        }
        service.receive(event)
        return OK
    }

    fun start(port: Int): HttpServer? = try {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", port), 0)
        server.createContext("/kofi") { ex -> ex.use { respond(it) } }
        server.executor = Executors.newSingleThreadExecutor { r -> Thread(r, "kofi-http").apply { isDaemon = true } }
        server.start()
        log.info("Webhook de Ko-fi en http://127.0.0.1:{}/kofi", port)
        server
    } catch (e: IOException) {
        log.warn("Webhook de Ko-fi apagado: no se puede escuchar en {}: {}", port, e.toString())
        null
    }

    private fun respond(ex: HttpExchange) {
        val status = try {
            val bytes = ex.requestBody.readNBytes(MAX_BODY + 1)
            if (bytes.size > MAX_BODY) PAYLOAD_TOO_LARGE else handle(ex.requestMethod, String(bytes, StandardCharsets.UTF_8))
        } catch (e: java.sql.SQLException) {
            log.error("Ko-fi: no se pudo registrar el aviso", e)
            ERROR
        }
        ex.sendResponseHeaders(status, -1)
    }

    companion object {
        const val MAX_BODY = 16 * 1024
        const val OK = 200
        const val BAD_REQUEST = 400
        const val UNAUTHORIZED = 401
        const val METHOD_NOT_ALLOWED = 405
        const val PAYLOAD_TOO_LARGE = 413
        const val ERROR = 500
        const val UNAVAILABLE = 503
    }
}
