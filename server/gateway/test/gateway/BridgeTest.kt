package gateway

import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import java.io.ByteArrayOutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** La pasarela contra un servidor TCP falso que habla como MINA (paquetes terminados en `0x00`). */
class BridgeTest {

    private lateinit var tcp: ServerSocket
    private val accepted = LinkedBlockingQueue<Socket>()
    private lateinit var server: EmbeddedServer<*, *>
    private var wsPort = 0

    @BeforeTest
    fun start() {
        tcp = ServerSocket(0, 50, java.net.InetAddress.getByName("127.0.0.1"))
        Thread {
            while (!tcp.isClosed) runCatching { accepted.put(tcp.accept()) }
        }.apply { isDaemon = true }.start()
        wsPort = ServerSocket(0).use { it.localPort }
        val target = InetSocketAddress("127.0.0.1", tcp.localPort)
        val config = GatewayConfig(port = wsPort, login = target, game = target, maxPerIp = 2, maxClientMessageChars = 64)
        server = embeddedServer(Netty, port = wsPort, host = "127.0.0.1") { gatewayModule(config) }.start(wait = false)
    }

    @AfterTest
    fun stop() {
        server.stop(100, 500)
        tcp.close()
    }

    private fun client(ip: String? = null) =
        WsClient("ws://127.0.0.1:$wsPort/game", if (ip == null) emptyMap() else mapOf("X-Forwarded-For" to ip))

    private fun accept(): Socket = accepted.poll(5, TimeUnit.SECONDS)!!.apply { soTimeout = 5000 }

    /** Lee del socket hasta [delim] incluido. */
    private fun Socket.readUntil(delim: String): String {
        val out = ByteArrayOutputStream()
        while (!out.toString(Charsets.UTF_8).endsWith(delim)) {
            val b = getInputStream().read()
            if (b < 0) break
            out.write(b)
        }
        return out.toString(Charsets.UTF_8)
    }

    @Test
    fun `cabecera PROXY, paquetes en los dos sentidos y cierre desde el servidor`() {
        client("203.0.113.9").use { ws ->
            val s = accept()
            assertEquals("127.0.0.2", s.inetAddress.hostAddress)
            val header = s.readUntil("\r\n")
            assertTrue(header.startsWith("PROXY TCP4 203.0.113.9 127.0.0.1 "), header)
            assertTrue(header.endsWith(" ${tcp.localPort}\r\n"), header)

            s.getOutputStream().write("<policy/>\u0000HG\u0000BMñandú\u0000".toByteArray())
            assertEquals("<policy/>", ws.next())
            assertEquals("HG", ws.next())
            assertEquals("BMñandú", ws.next())

            ws.send("AT1234")
            ws.send("BM*|ñ")
            assertEquals("AT1234\n\u0000", s.readUntil("\u0000"))
            assertEquals("BM*|ñ\n\u0000", s.readUntil("\u0000"))

            s.close()
            assertEquals(1000, ws.closeCode())
        }
    }

    @Test
    fun `cierre desde el navegador cierra el TCP`() {
        val ws = client()
        val s = accept()
        assertTrue(s.readUntil("\r\n").startsWith("PROXY TCP4 127.0.0.1 "))
        ws.close()
        assertEquals(-1, s.getInputStream().read())
    }

    @Test
    fun `mensaje demasiado largo o con 0x00 cierra la conexion`() {
        client().use { ws ->
            val s = accept()
            s.readUntil("\r\n")
            ws.send("x".repeat(65))
            assertEquals(1003, ws.closeCode())
            assertEquals(-1, s.getInputStream().read())
        }
        client().use { ws ->
            val s = accept()
            s.readUntil("\r\n")
            ws.send("AT1\u0000AT2")
            assertEquals(1003, ws.closeCode())
            assertEquals(-1, s.getInputStream().read())
        }
    }

    @Test
    fun `limite de conexiones por IP real`() {
        val a1 = client("198.51.100.1")
        val a2 = client("198.51.100.1")
        accept(); accept()
        client("198.51.100.1").use { assertEquals(1013, it.closeCode()) }
        // Otra IP detrás del mismo proxy no se ve afectada.
        client("198.51.100.2").use { accept().readUntil("\r\n").let { h -> assertTrue(h.contains("198.51.100.2"), h) } }
        a1.close()
        a2.close()
    }
}
