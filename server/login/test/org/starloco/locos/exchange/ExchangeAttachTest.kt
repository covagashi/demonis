package org.starloco.locos.exchange

import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.session.IoSession
import org.starloco.locos.exchange.packet.PacketHandler
import org.starloco.locos.`object`.Server
import java.lang.reflect.Proxy
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertSame

// Sprint S08, T1: arreglo de upstream 1.14.8 (attachClient y detachClient del login).
class ExchangeAttachTest {

    private class FakeSession {
        val sent = mutableListOf<String>()
        var connected = true
        val session: IoSession = Proxy.newProxyInstance(
            IoSession::class.java.classLoader, arrayOf(IoSession::class.java)
        ) { _, method, args ->
            when (method.name) {
                "write" -> {
                    val buf = args[0] as IoBuffer
                    val bytes = ByteArray(buf.remaining())
                    buf.get(bytes)
                    sent += String(bytes)
                    null
                }
                "isConnected" -> connected
                "close", "closeNow" -> { connected = false; null }
                "getId" -> 0L
                "hashCode" -> System.identityHashCode(this)
                "equals" -> false
                else -> null
            }
        } as IoSession
    }

    private val serverId = 9_901

    @AfterTest
    fun limpiar() {
        Server.servers.remove(serverId)
    }

    @Test
    fun `una segunda conexión del game no pisa a la primera mientras siga conectada`() {
        val server = Server(serverId, "clave", 0)
        val a = FakeSession()
        val b = FakeSession()
        val first = ExchangeClient(a.session)
        val second = ExchangeClient(b.session)

        PacketHandler.parser(first, "SK$serverId;clave;10")
        PacketHandler.parser(second, "SK$serverId;clave;10")

        assertEquals(listOf("SKK#"), a.sent)
        assertEquals(listOf("SKR#"), b.sent)
        assertSame(first, server.client)
    }

    @Test
    fun `cerrar una sesión que ya no es la del servidor no lo deja a 0`() {
        val server = Server(serverId, "clave", 0)
        val a = FakeSession()
        val b = FakeSession()
        val first = ExchangeClient(a.session)
        val second = ExchangeClient(b.session)

        PacketHandler.parser(first, "SK$serverId;clave;10")
        PacketHandler.parser(first, "SS1")
        a.connected = false
        PacketHandler.parser(second, "SK$serverId;clave;10")
        server.detachClient(first)

        assertSame(second, server.client)
        assertEquals(1, server.state)

        server.detachClient(second)
        assertEquals(null, server.client)
        assertEquals(0, server.state)
    }

    @Test
    fun `una conexión desplazada no habla por el servidor`() {
        val server = Server(serverId, "clave", 0)
        val a = FakeSession()
        val b = FakeSession()
        val first = ExchangeClient(a.session)
        val second = ExchangeClient(b.session)

        PacketHandler.parser(first, "SK$serverId;clave;10")
        a.connected = false
        PacketHandler.parser(second, "SK$serverId;clave;10")
        PacketHandler.parser(first, "SS1")

        assertEquals(0, server.state)
    }
}
