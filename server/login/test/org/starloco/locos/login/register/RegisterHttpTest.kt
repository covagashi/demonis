package org.starloco.locos.login.register

import java.net.http.HttpClient
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class RegisterHttpTest {

    private class Memory : AccountStore {
        val rows = HashSet<String>()
        override fun accountExists(account: String) = account in rows
        override fun pseudoExists(pseudo: String) = false
        override fun insert(account: String, passwordHash: String, pseudo: String, email: String?) {
            rows += account
        }
    }

    private val store = Memory()
    private val http = RegisterHttp(RegisterService(store, null, 3, 100) { it })

    private fun post(json: String, peer: String = "127.0.0.1", xff: String? = null) =
        http.handle("POST", json.toByteArray(), peer, xff)

    @Test
    fun `alta buena responde ok true`() {
        val r = post("""{"account":"ana","password":"Secreta123","pseudo":"Anita"}""")
        assertEquals(200, r.status)
        assertEquals("""{"ok":true}""", r.body)
        assertTrue("ana" in store.rows)
    }

    @Test
    fun `los errores llevan su codigo`() {
        assertEquals("""{"ok":false,"error":"invalid_account"}""", post("""{"account":"a","password":"Secreta123","pseudo":"Anita"}""").body)
        post("""{"account":"ana","password":"Secreta123","pseudo":"Anita"}""")
        val taken = post("""{"account":"ana","password":"Secreta123","pseudo":"Otra"}""")
        assertEquals(409, taken.status)
        assertEquals("""{"ok":false,"error":"account_taken"}""", taken.body)
    }

    @Test
    fun `json roto o con campos que no son texto es 400`() {
        for (bad in listOf("", "no es json", "[]", """{"account":1,"password":"Secreta123","pseudo":"Anita"}""", """{"account":"ana"}""")) {
            val r = post(bad)
            assertEquals(400, r.status, bad)
            assertFalse(r.body.contains("true"))
        }
    }

    @Test
    fun `solo POST y cuerpo de hasta 4 KB`() {
        assertEquals(405, http.handle("GET", ByteArray(0), "127.0.0.1", null).status)
        assertEquals(413, http.handle("POST", ByteArray(RegisterHttp.MAX_BODY + 1) { 'a'.code.toByte() }, "127.0.0.1", null).status)
    }

    @Test
    fun `el limite por IP usa X-Forwarded-For solo si el peer es loopback`() {
        fun alta(n: Int, peer: String, xff: String?) =
            post("""{"account":"cuenta$n","password":"Secreta123","pseudo":"Nombre${"abcdefgh"[n]}"}""", peer, xff)
        // Detras de Caddy: tres de la misma IP real y la cuarta rechazada, aunque el peer sea 127.0.0.1.
        for (n in 0..2) assertEquals(200, alta(n, "127.0.0.1", "203.0.113.7").status)
        val limited = alta(3, "127.0.0.1", "203.0.113.7")
        assertEquals(429, limited.status)
        assertEquals("""{"ok":false,"error":"rate_limited"}""", limited.body)
        assertEquals(200, alta(4, "127.0.0.1", "203.0.113.8").status, "otra IP real")
        // Un peer que no es loopback no puede falsear la cabecera: cuenta su propia IP.
        for (n in 5..7) assertEquals(200, alta(n, "198.51.100.9", "203.0.113.99").status)
    }

    @Test
    fun `clientIp ignora cabeceras inventadas`() {
        assertEquals("203.0.113.7", RegisterHttp.clientIp("127.0.0.1", "1.2.3.4, 203.0.113.7"))
        assertEquals("127.0.0.1", RegisterHttp.clientIp("127.0.0.1", "no-es-una-ip"))
        assertEquals("127.0.0.1", RegisterHttp.clientIp("127.0.0.1", null))
        assertEquals("198.51.100.9", RegisterHttp.clientIp("198.51.100.9", "203.0.113.7"))
        assertEquals("2001:db8:0:0:0:0:0:1", RegisterHttp.clientIp("::1", "2001:db8::1"))
    }

    @Test
    fun `servidor real en loopback y puerto libre`() {
        val port = java.net.ServerSocket(0).use { it.localPort }
        val server = http.start(port)!!
        try {
            val req = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:$port/register"))
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString("""{"account":"real","password":"Secreta123","pseudo":"Realista"}"""))
                .build()
            val res = HttpClient.newHttpClient().send(req, java.net.http.HttpResponse.BodyHandlers.ofString())
            assertEquals(200, res.statusCode())
            assertEquals("""{"ok":true}""", res.body())
            assertTrue(res.headers().firstValue("Content-Type").orElse("").startsWith("application/json"))
        } finally {
            server.stop(0)
        }
    }
}
