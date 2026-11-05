package telemetry

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.LoggerContext
import ch.qos.logback.classic.spi.LoggingEvent
import org.slf4j.event.KeyValuePair
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class JsonLineEncoderTest {

    private fun event(msg: String): LoggingEvent {
        val ctx = LoggerContext()
        val e = LoggingEvent("x", ctx.getLogger("game.job"), Level.WARN, msg, null, null)
        e.timeStamp = 0
        e.threadName = "t1"
        return e
    }

    @Test
    fun oneLineWithMdcAndKeyValues() {
        val e = event("línea \"con\"\ncomillas")
        e.setMDCPropertyMap(mapOf("session" to "7"))
        e.addKeyValuePair(KeyValuePair("skill", 12))
        e.addKeyValuePair(KeyValuePair("ok", false))
        e.addKeyValuePair(KeyValuePair("report", RawJson("{\"a\":1}")))
        e.addKeyValuePair(KeyValuePair("level", "pisado"))
        val enc = JsonLineEncoder().apply { service = "game" }
        val line = enc.line(e)
        assertEquals(
            "{\"ts\":\"1970-01-01T00:00:00Z\",\"service\":\"game\",\"level\":\"WARN\",\"logger\":\"game.job\"," +
                "\"thread\":\"t1\",\"msg\":\"línea \\\"con\\\"\\ncomillas\",\"session\":\"7\",\"skill\":12,\"ok\":false,\"report\":{\"a\":1}}",
            line,
        )
        assertTrue(String(enc.encode(e), Charsets.UTF_8).endsWith("}\n"))
    }
}
