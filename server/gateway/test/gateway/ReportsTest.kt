package gateway

import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import java.net.ServerSocket
import java.net.URI
import java.net.http.HttpClient
import java.net.http.HttpRequest
import java.net.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ReportsTest {

    @Test
    fun keepsKnownFieldsAndTrims() {
        val long = "x".repeat(5000)
        val batch = Reports.parse(
            """{"sid":"tab-1234","events":[
                {"kind":"js.error","msg":"$long","map":7411,"ip":"1.2.3.4","data":{"a":[1,2,3]}},
                {"kind":"bad kind!"},
                {"kind":"job.craftNoAnswer","level":"warn"}
            ]}""",
        )
        assertNotNull(batch)
        assertEquals("tab-1234", batch.sid)
        assertEquals(2, batch.events.size)
        assertEquals(1, batch.dropped)
        val first = batch.events[0]
        assertEquals("error", first.level)
        assertTrue(first.json.contains("\"map\":7411"))
        assertTrue(!first.json.contains("1.2.3.4"), "la IP no se guarda")
        assertTrue(first.json.contains("\"msg\":\"" + "x".repeat(Reports.MAX_STRING) + "\""))
        assertEquals("warn", batch.events[1].level)
    }

    @Test
    fun rejectsWhatIsNotABatch() {
        assertNull(Reports.parse("no json"))
        assertNull(Reports.parse("""{"sid":"x","events":[]}"""))
        assertNull(Reports.parse("""{"sid":"tab-1234","events":{}}"""))
    }

    @Test
    fun limiterRefillsOverTime() {
        var t = 0L
        val l = ReportLimiter(perMinute = 60, burst = 3) { t }
        assertEquals(3, l.take("a", 5))
        assertEquals(0, l.take("a", 1))
        assertEquals(2, l.take("b", 2))
        t += 2000
        assertEquals(2, l.take("a", 5))
    }

    @Test
    fun postReportAnswers204AndRejectsGarbage() {
        val port = ServerSocket(0).use { it.localPort }
        val server = embeddedServer(Netty, port = port, host = "127.0.0.1") {
            gatewayModule(GatewayConfig(port = port, reportsBurst = 1))
        }.start(wait = false)
        try {
            val http = HttpClient.newHttpClient()
            fun post(body: String) = http.send(
                HttpRequest.newBuilder(URI("http://127.0.0.1:$port/report"))
                    .header("Content-Type", "text/plain")
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build(),
                HttpResponse.BodyHandlers.ofString(),
            ).statusCode()
            assertEquals(204, post("""{"sid":"tab-1234","events":[{"kind":"js.error","msg":"boom"}]}"""))
            assertEquals(429, post("""{"sid":"tab-1234","events":[{"kind":"js.error","msg":"otra"}]}"""))
            assertEquals(400, post("nada"))
        } finally {
            server.stop(100, 500)
        }
    }
}
