package org.starloco.locos.login.register

import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import org.slf4j.LoggerFactory
import org.starloco.locos.kernel.LoginMetrics
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

private val log = LoggerFactory.getLogger("org.starloco.locos.login.register.RegisterHttp")

/**
 * `POST /register` en un `HttpServer` del JDK que escucha solo en `127.0.0.1` (sprint 43, T2), como el
 * webhook de Ko-fi del game. Desde fuera se llega por Caddy (`/register`). Cuerpo JSON
 * `{account, password, pseudo, email?, turnstileToken?}`; respuesta JSON `{"ok":true}` o
 * `{"ok":false,"error":"<codigo>"}`.
 */
class RegisterHttp(private val service: RegisterService) {

    /** Respuesta de [handle]: código HTTP y cuerpo JSON. Separado del servidor para los tests. */
    class Reply(val status: Int, val body: String)

    /**
     * [peer] es la IP del socket; [forwardedFor] la cabecera `X-Forwarded-For`, que solo se usa si el
     * peer es el propio Caddy en loopback (se toma el último valor, el que añade el proxy).
     */
    @Suppress("ReturnCount", "TooGenericExceptionCaught")
    fun handle(method: String, body: ByteArray, peer: String, forwardedFor: String?): Reply {
        if (method != "POST") return reply(METHOD_NOT_ALLOWED, RegisterResult.error("server"))
        if (body.size > MAX_BODY) return reply(PAYLOAD_TOO_LARGE, RegisterResult.error("server"))
        val request = parse(body) ?: return reply(BAD_REQUEST, RegisterResult.error("server"))
        val ip = clientIp(peer, forwardedFor)
        val result = try {
            service.register(request, ip)
        } catch (e: RuntimeException) {
            log.error("Registro: error inesperado", e)
            RegisterResult.error("server")
        }
        LoginMetrics.register(result.error ?: "ok")
        return reply(statusOf(result), result)
    }

    fun start(port: Int, host: String = "127.0.0.1"): HttpServer? = try {
        val server = HttpServer.create(InetSocketAddress(host, port), 0)
        server.createContext("/register") { ex -> ex.use { respond(it) } }
        // Cada alta hace un bcrypt (unos 60 ms de CPU): pocos hilos bastan y acotan el daño de una ráfaga.
        server.executor = Executors.newFixedThreadPool(THREADS) { r -> Thread(r, "register-http").apply { isDaemon = true } }
        server.start()
        log.info("Registro de cuentas en http://{}:{}/register", host, port)
        server
    } catch (e: IOException) {
        log.warn("Registro de cuentas apagado: no se puede escuchar en {}: {}", port, e.toString())
        null
    }

    private fun respond(ex: HttpExchange) {
        val bytes = try {
            ex.requestBody.readNBytes(MAX_BODY + 1)
        } catch (e: IOException) {
            log.debug("Registro: cuerpo ilegible: {}", e.toString())
            ByteArray(0)
        }
        val peer = (ex.remoteAddress.address as InetAddress).hostAddress
        val reply = handle(ex.requestMethod, bytes, peer, ex.requestHeaders.getFirst("X-Forwarded-For"))
        val out = reply.body.toByteArray(StandardCharsets.UTF_8)
        ex.responseHeaders.add("Content-Type", "application/json; charset=utf-8")
        ex.responseHeaders.add("Cache-Control", "no-store")
        ex.sendResponseHeaders(reply.status, out.size.toLong())
        ex.responseBody.use { it.write(out) }
    }

    private fun parse(body: ByteArray): RegisterRequest? {
        val root: JsonNode = runCatching { MAPPER.readTree(body) }.getOrNull() ?: return null
        if (!root.isObject) return null
        fun text(name: String): String? = root.get(name)?.takeIf { it.isTextual }?.asText()
        return RegisterRequest(
            account = text("account") ?: return null,
            password = text("password") ?: return null,
            pseudo = text("pseudo") ?: return null,
            email = text("email"),
            turnstileToken = text("turnstileToken")
        )
    }

    private fun reply(status: Int, result: RegisterResult) = Reply(
        status,
        if (result.ok) """{"ok":true}""" else """{"ok":false,"error":"${result.error}"}"""
    )

    private fun statusOf(result: RegisterResult): Int = when (result.error) {
        null -> OK
        "account_taken", "pseudo_taken" -> CONFLICT
        "rate_limited" -> TOO_MANY_REQUESTS
        "server" -> ERROR
        else -> BAD_REQUEST
    }

    companion object {
        const val MAX_BODY = 4 * 1024
        const val OK = 200
        const val BAD_REQUEST = 400
        const val METHOD_NOT_ALLOWED = 405
        const val CONFLICT = 409
        const val PAYLOAD_TOO_LARGE = 413
        const val TOO_MANY_REQUESTS = 429
        const val ERROR = 500
        private const val THREADS = 4
        private val MAPPER = ObjectMapper()

        /**
         * IP del cliente: la de `X-Forwarded-For` (su último valor, literal de IP válido) solo si el
         * peer es loopback, es decir, el Caddy local; si no, la del socket.
         */
        @JvmStatic
        fun clientIp(peer: String, forwardedFor: String?): String {
            if (forwardedFor.isNullOrBlank() || !isLoopback(peer)) return peer
            val last = forwardedFor.substringAfterLast(',').trim()
            val literal = last.isNotEmpty() && last.length <= 45 && last.all { it.isLetterOrDigit() || it == '.' || it == ':' }
            if (!literal || !(last.contains('.') || last.contains(':'))) return peer
            return runCatching { InetAddress.getByName(last).hostAddress }.getOrDefault(peer)
        }

        private fun isLoopback(ip: String) = ip.startsWith("127.") || ip == "::1" || ip == "0:0:0:0:0:0:0:1"
    }
}
