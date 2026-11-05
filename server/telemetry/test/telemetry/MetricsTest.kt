package telemetry

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class MetricsTest {

    @Test
    fun countersGaugesAndHistogramsRenderInTextFormat() {
        val m = Metrics()
        val logins = m.counter("pippop_logins_total", "Logins", "result")
        logins.inc("ok")
        logins.inc("ok")
        logins.inc("bad\"pass")
        m.gauge("pippop_players_online", "Jugadores") { 3 }
        val h = m.histogram("pippop_latency_seconds", "Latencia", listOf(0.1, 1.0))
        h.observe(0.05)
        h.observe(0.5)
        h.observe(7.0)
        val text = m.render()
        assertTrue(text.contains("# TYPE pippop_logins_total counter\n"), text)
        assertTrue(text.contains("pippop_logins_total{result=\"ok\"} 2\n"), text)
        assertTrue(text.contains("pippop_logins_total{result=\"bad\\\"pass\"} 1\n"), text)
        assertTrue(text.contains("pippop_players_online 3\n"), text)
        assertTrue(text.contains("pippop_latency_seconds_bucket{le=\"0.1\"} 1\n"), text)
        assertTrue(text.contains("pippop_latency_seconds_bucket{le=\"1\"} 2\n"), text)
        assertTrue(text.contains("pippop_latency_seconds_bucket{le=\"+Inf\"} 3\n"), text)
        assertTrue(text.contains("pippop_latency_seconds_count 3\n"), text)
        assertEquals(2.0, logins.get("ok"))
    }

    @Test
    fun counterWithoutLabelsStartsAtZero() {
        val m = Metrics()
        m.counter("pippop_x_total", "X")
        assertTrue(m.render().contains("pippop_x_total 0\n"))
    }

    @Test
    fun metricsAddressFromEnv() {
        assertNull(MetricsServer.parseAddress("off", 9101))
        assertEquals(9101, MetricsServer.parseAddress(null, 9101)!!.port)
        assertEquals("127.0.0.1", MetricsServer.parseAddress(":9200", 9101)!!.hostString)
        assertEquals(9200, MetricsServer.parseAddress("0.0.0.0:9200", 9101)!!.port)
    }
}
