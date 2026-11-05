package gateway

import telemetry.Metrics
import telemetry.MetricsServer

/**
 * Métricas de la pasarela (sprint 41, T3) en `http://127.0.0.1:9103/metrics`
 * (`DEMONIS_METRICS_ADDR`). La «latencia de la pasarela» son dos histogramas: lo que tarda en
 * conectar con el login o el game y lo que tarda en entregar al navegador cada paquete del
 * servidor (crece si el navegador o su red no dan abasto).
 */
class GatewayMetrics(val registry: Metrics = Metrics()) {

    val connections = registry.counter("pippop_gateway_connections_total", "WebSockets aceptados por ruta", "route")
    val rejected = registry.counter("pippop_gateway_rejected_total", "WebSockets o mensajes rechazados", "reason")
    val connectSeconds = registry.histogram(
        "pippop_gateway_connect_seconds", "Tiempo de conexión TCP con el servidor", Metrics.LATENCY_BUCKETS, "route",
    )
    val relaySeconds = registry.histogram(
        "pippop_gateway_relay_seconds", "Tiempo de entrega al navegador de un paquete del servidor", Metrics.LATENCY_BUCKETS,
    )
    val packets = registry.counter("pippop_gateway_packets_total", "Paquetes por sentido", "direction")
    val reports = registry.counter("pippop_client_reports_total", "Informes del cliente web por tipo", "kind")
    val reportsDropped = registry.counter("pippop_client_reports_dropped_total", "Informes descartados", "reason")

    fun start(open: () -> Map<String, Int>) {
        registry.gauge("pippop_gateway_open", "WebSockets abiertos por ruta", "route", open)
        MetricsServer.registerJvm(registry)
        MetricsServer.start(registry, DEFAULT_PORT)
    }

    private companion object {
        const val DEFAULT_PORT = 9103
    }
}
