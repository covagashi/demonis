package gateway

import java.net.URI
import java.net.http.HttpClient
import java.net.http.WebSocket
import java.util.concurrent.CompletionStage
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/** Cliente WebSocket de prueba (el del JDK): un mensaje de texto por paquete. */
class WsClient(uri: String, headers: Map<String, String> = emptyMap()) : AutoCloseable {

    val messages = LinkedBlockingQueue<String>()

    /** Código de cierre que mandó la pasarela (llega una vez). */
    val closes = LinkedBlockingQueue<Int>()
    private val partial = StringBuilder()

    val ws: WebSocket = HttpClient.newHttpClient().newWebSocketBuilder()
        .apply { headers.forEach { (k, v) -> header(k, v) } }
        .buildAsync(URI.create(uri), object : WebSocket.Listener {
            override fun onText(webSocket: WebSocket, data: CharSequence, last: Boolean): CompletionStage<*>? {
                partial.append(data)
                if (last) {
                    messages.put(partial.toString())
                    partial.setLength(0)
                }
                webSocket.request(1)
                return null
            }

            override fun onClose(webSocket: WebSocket, statusCode: Int, reason: String): CompletionStage<*>? {
                closes.put(statusCode)
                return null
            }

            override fun onError(webSocket: WebSocket, error: Throwable) {
                closes.put(-1)
            }
        }).get(5, TimeUnit.SECONDS)

    fun send(packet: String) {
        ws.sendText(packet, true).get(5, TimeUnit.SECONDS)
    }

    fun next(seconds: Long = 8): String? = messages.poll(seconds, TimeUnit.SECONDS)

    /** Siguiente paquete que empieza por [prefix], descartando los demás. */
    fun expect(prefix: String, seconds: Long = 10): String {
        val end = System.nanoTime() + TimeUnit.SECONDS.toNanos(seconds)
        while (System.nanoTime() < end) {
            val p = messages.poll(100, TimeUnit.MILLISECONDS) ?: continue
            if (p.startsWith(prefix)) return p
        }
        error("no llegó $prefix")
    }

    fun closeCode(seconds: Long = 5): Int? = closes.poll(seconds, TimeUnit.SECONDS)

    override fun close() {
        runCatching { ws.sendClose(WebSocket.NORMAL_CLOSURE, "").get(2, TimeUnit.SECONDS) }
        ws.abort()
    }
}
