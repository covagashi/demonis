package game.filter

import org.apache.mina.core.service.IoHandlerAdapter
import org.apache.mina.core.session.IoSession
import org.apache.mina.filter.codec.ProtocolCodecFilter
import org.apache.mina.filter.codec.textline.LineDelimiter
import org.apache.mina.filter.codec.textline.TextLineCodecFactory
import org.apache.mina.transport.socket.nio.NioSocketAcceptor
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ProxyProtocolFilterTest {

    @Test
    fun `cabeceras validas`() {
        assertEquals("203.0.113.7", ProxyProtocolFilter.parseHeader("PROXY TCP4 203.0.113.7 127.0.0.1 51000 15555\r\n"))
        assertEquals("2001:db8:0:0:0:0:0:1", ProxyProtocolFilter.parseHeader("PROXY TCP6 2001:db8::1 ::1 51000 1135\r\n"))
    }

    @Test
    fun `cabeceras invalidas`() {
        listOf(
            "PROXY TCP4 203.0.113.7 127.0.0.1 51000 15555\n",
            "PROXY TCP4 203.0.113.7 127.0.0.1 51000\r\n",
            "PROXY UNKNOWN\r\n",
            "PROXY TCP4 256.0.0.1 127.0.0.1 1 2\r\n",
            "PROXY TCP4 example.com 127.0.0.1 1 2\r\n",
            "PROXY TCP6 zz::1 ::1 1 2\r\n",
            "PROXY TCP4 2001:db8::1 127.0.0.1 1 2\r\n",
            "PROXY TCP4 10.0.0.1 127.0.0.1 1 70000\r\n",
            "AT1234\n\u0000\r\n",
        ).forEach { assertNull(ProxyProtocolFilter.parseHeader(it), it) }
    }

    // --- Aceptador MINA real con la misma cadena que el game: proxy + codec ---

    private class Event(val kind: String, val ip: String, val text: String = "")

    private val events = LinkedBlockingQueue<Event>()
    private lateinit var acceptor: NioSocketAcceptor
    private var serverPort = 0

    @BeforeTest
    fun start() {
        acceptor = NioSocketAcceptor()
        acceptor.filterChain.addLast("proxy", ProxyProtocolFilter(setOf(GATEWAY)))
        acceptor.filterChain.addLast(
            "codec",
            ProtocolCodecFilter(TextLineCodecFactory(StandardCharsets.UTF_8, LineDelimiter.NUL, LineDelimiter("\n\u0000"))),
        )
        acceptor.handler = object : IoHandlerAdapter() {
            override fun sessionCreated(session: IoSession) {
                events.put(Event("created", ProxyProtocolFilter.remoteIp(session)))
                session.write("HG") // como GameClient: el servidor habla primero
            }

            override fun sessionOpened(session: IoSession) {
                events.put(Event("opened", ProxyProtocolFilter.remoteIp(session)))
            }

            override fun messageReceived(session: IoSession, message: Any) {
                events.put(Event("message", ProxyProtocolFilter.remoteIp(session), message as String))
            }

            override fun sessionClosed(session: IoSession) {
                events.put(Event("closed", ProxyProtocolFilter.remoteIp(session)))
            }
        }
        acceptor.bind(InetSocketAddress("127.0.0.1", 0))
        serverPort = acceptor.localAddress.port
    }

    @AfterTest
    fun stop() {
        acceptor.unbind()
        acceptor.dispose(true)
    }

    private fun connect(from: String): Socket = Socket().apply {
        bind(InetSocketAddress(InetAddress.getByName(from), 0))
        connect(InetSocketAddress("127.0.0.1", serverPort), 2000)
        soTimeout = 3000
    }

    private fun next(): Event = events.poll(3, TimeUnit.SECONDS) ?: error("sin evento")

    private fun Socket.send(s: String) {
        getOutputStream().write(s.toByteArray(StandardCharsets.UTF_8))
        getOutputStream().flush()
    }

    private fun Socket.readPacket(): String? {
        val out = StringBuilder()
        while (true) {
            val b = getInputStream().read()
            if (b < 0) return null
            if (b == 0) return out.toString()
            out.append(b.toChar())
        }
    }

    @Test
    fun `la pasarela da la IP real antes de crear la sesion`() {
        connect(GATEWAY).use { s ->
            // Cabecera en dos trozos y pegada al primer paquete.
            s.send("PROXY TCP4 203.0.113.7 127.0.0.1 51000")
            Thread.sleep(100)
            assertNull(events.peek(), "sessionCreated antes de la cabecera")
            s.send(" $serverPort\r\nAT1234\n\u0000")
            assertEquals("HG", s.readPacket())
            listOf("created", "opened").forEach {
                val e = next()
                assertEquals(it, e.kind)
                assertEquals("203.0.113.7", e.ip)
            }
            val m = next()
            assertEquals("message", m.kind)
            assertEquals("AT1234", m.text)
            assertEquals("203.0.113.7", m.ip)
        }
        assertEquals("closed", next().kind)
    }

    @Test
    fun `la pasarela sin cabecera se cierra sin llegar al handler`() {
        connect(GATEWAY).use { s ->
            s.send("AT1234\n\u0000")
            assertNull(s.readPacket())
        }
        Thread.sleep(200)
        assertNull(events.poll())
    }

    @Test
    fun `fuera de la pasarela la cabecera no se interpreta`() {
        connect("127.0.0.1").use { s ->
            assertEquals("HG", s.readPacket())
            s.send("PROXY TCP4 203.0.113.7 127.0.0.1 51000 $serverPort\r\n\u0000")
            assertEquals("127.0.0.1", next().ip) // created
            next() // opened
            val m = next()
            assertEquals("message", m.kind)
            assertEquals("127.0.0.1", m.ip)
            assertEquals("PROXY TCP4 203.0.113.7 127.0.0.1 51000 $serverPort\r", m.text)
        }
    }

    private companion object {
        const val GATEWAY = "127.0.0.2"
    }
}
