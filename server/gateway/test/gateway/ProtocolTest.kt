package gateway

import java.net.InetAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ProtocolTest {

    @Test
    fun `troceo por 0x00 con paquetes partidos entre lecturas`() {
        val s = PacketSplitter(1024)
        assertEquals(listOf("HG"), s.feed("<policy/>\u0000HG\u0000Ad".toByteArray().copyOfRange(9, 15)))
        assertEquals(emptyList(), s.feed("Ad".toByteArray()))
        assertEquals(listOf("AdAdmin", "Ac0"), s.feed("min\u0000\u0000Ac0\u0000".toByteArray()))
    }

    @Test
    fun `un caracter UTF-8 partido entre dos lecturas no se rompe`() {
        val s = PacketSplitter(1024)
        val bytes = "BMñandú\u0000".toByteArray()
        assertEquals(emptyList(), s.feed(bytes.copyOfRange(0, 3)))
        assertEquals(listOf("BMñandú"), s.feed(bytes.copyOfRange(3, bytes.size)))
    }

    @Test
    fun `paquete del servidor sin terminar por encima del limite`() {
        val s = PacketSplitter(8)
        assertEquals(listOf("12345678"), s.feed("12345678\u0000".toByteArray()))
        assertFailsWith<PacketTooLargeException> { s.feed("123456789".toByteArray()) }
    }

    @Test
    fun `paquete del navegador`() {
        assertEquals("AT12\n\u0000", String(encodeClientPacket("AT12")))
        assertNull(rejectClientMessage("BM*|hola", 16))
        assertNotNull(rejectClientMessage("x".repeat(17), 16))
        assertNotNull(rejectClientMessage("AT1\u0000AT2", 16))
    }

    @Test
    fun `IP del navegador`() {
        val proxies = setOf("127.0.0.1")
        assertEquals("203.0.113.9", resolveClientIp("127.0.0.1", "10.0.0.1, 203.0.113.9", proxies)?.hostAddress)
        assertEquals("127.0.0.1", resolveClientIp("127.0.0.1", null, proxies)?.hostAddress)
        // X-Forwarded-For de quien no es proxy de confianza: se ignora.
        assertEquals("198.51.100.4", resolveClientIp("198.51.100.4", "203.0.113.9", proxies)?.hostAddress)
        // Proxy de confianza con una cabecera que no es una IP: se rechaza.
        assertNull(resolveClientIp("127.0.0.1", "evil.example", proxies))
        assertEquals("1.2.3.4", resolveClientIp("::ffff:1.2.3.4", null, proxies)?.hostAddress)
    }

    @Test
    fun `literales IP sin resolver nombres`() {
        assertNull(parseIpLiteral("localhost"))
        assertNull(parseIpLiteral("zz::1"))
        assertNull(parseIpLiteral("1.2.3.256"))
        assertEquals("2001:db8:0:0:0:0:0:1", parseIpLiteral("2001:db8::1")?.hostAddress)
    }

    @Test
    fun `cabecera PROXY v1`() {
        val lo = InetAddress.getByName("127.0.0.1")
        assertEquals(
            "PROXY TCP4 203.0.113.9 127.0.0.1 51000 1135\r\n",
            proxyHeader(InetAddress.getByName("203.0.113.9"), 51000, lo, 1135),
        )
        assertEquals(
            "PROXY TCP6 2001:db8:0:0:0:0:0:1 ::ffff:127.0.0.1 51000 15555\r\n",
            proxyHeader(InetAddress.getByName("2001:db8::1"), 51000, lo, 15555),
        )
    }

    @Test
    fun `limite de conexiones por IP y total`() {
        val l = ConnectionLimiter(maxPerIp = 2, maxTotal = 3)
        assertTrue(l.tryAcquire("a"))
        assertTrue(l.tryAcquire("a"))
        assertFalse(l.tryAcquire("a"))
        assertTrue(l.tryAcquire("b"))
        assertFalse(l.tryAcquire("c"))
        l.release("a")
        assertTrue(l.tryAcquire("c"))
        l.release("a"); l.release("b"); l.release("c")
        assertEquals(0, l.open("a"))
        assertTrue(l.tryAcquire("a"))
    }
}
