package org.starloco.locos.login.register

import com.sun.net.httpserver.HttpServer
import java.io.IOException
import java.net.InetSocketAddress
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** `siteverify` simulado con un HttpServer local: no se sale a internet. */
class TurnstileVerifierTest {

    private fun withServer(status: Int, reply: String, block: (url: String, seen: MutableList<String>) -> Unit) {
        val seen = ArrayList<String>()
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/") { ex ->
            seen += String(ex.requestBody.readAllBytes())
            val out = reply.toByteArray()
            ex.sendResponseHeaders(status, out.size.toLong())
            ex.responseBody.use { it.write(out) }
        }
        server.start()
        try {
            block("http://127.0.0.1:${server.address.port}/siteverify", seen)
        } finally {
            server.stop(0)
        }
    }

    @Test
    fun `success true pasa y manda secreto, token e IP`() = withServer(200, """{"success":true}""") { url, seen ->
        assertTrue(TurnstileVerifier("sec ret", url).verify("tok&en", "203.0.113.7"))
        assertEquals("secret=sec+ret&response=tok%26en&remoteip=203.0.113.7", seen.single())
    }

    @Test
    fun `success false no pasa`() = withServer(200, """{"success":false,"error-codes":["invalid-input-response"]}""") { url, _ ->
        assertFalse(TurnstileVerifier("s", url).verify("tok", "1.1.1.1"))
    }

    @Test
    fun `sin token no se pregunta`() = withServer(200, """{"success":true}""") { url, seen ->
        assertFalse(TurnstileVerifier("s", url).verify(null, "1.1.1.1"))
        assertFalse(TurnstileVerifier("s", url).verify("", "1.1.1.1"))
        assertTrue(seen.isEmpty())
    }

    @Test
    fun `un fallo del servicio es IOException`() = withServer(503, "") { url, _ ->
        assertFailsWith<IOException> { TurnstileVerifier("s", url).verify("tok", "1.1.1.1") }
    }
}
