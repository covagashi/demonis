package gateway

import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpStatusCode
import io.ktor.server.application.Application
import io.ktor.server.application.ApplicationCall
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.request.receiveChannel
import io.ktor.server.response.header
import io.ktor.server.response.respond
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.options
import io.ktor.server.routing.post
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import io.ktor.server.websocket.webSocket
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import org.slf4j.LoggerFactory
import telemetry.RawJson
import kotlin.time.Duration.Companion.seconds

private val reportLog = LoggerFactory.getLogger("client.report")

fun Application.gatewayModule(config: GatewayConfig, metrics: GatewayMetrics = GatewayMetrics()) {
    val bridge = Bridge(config, ConnectionLimiter(config.maxPerIp, config.maxTotal), metrics)
    val reportLimiter = ReportLimiter(config.reportsPerMinute, config.reportsBurst)
    install(WebSockets) {
        pingPeriod = 30.seconds
        timeout = 60.seconds
        // En UTF-8 un carácter ocupa como mucho 4 bytes; el límite fino en caracteres va en Bridge.
        maxFrameSize = config.maxClientMessageChars * 4L
        masking = false
    }
    routing {
        get("/health") { call.respondText("ok") }
        webSocket("/login") { bridge.run(this, config.login, "login") }
        webSocket("/game") { bridge.run(this, config.game, "game") }
        // Informes del cliente web (sprint 41, T2). `text/plain` para que el navegador no pida
        // preflight; OPTIONS contesta igual por si otro cliente lo pide.
        options("/report") { cors(call, config); call.respond(HttpStatusCode.NoContent) }
        post("/report") { report(call, config, metrics, reportLimiter) }
    }
    metrics.start(bridge::openByRoute)
}

private fun cors(call: ApplicationCall, config: GatewayConfig): Boolean {
    val origin = call.request.headers[HttpHeaders.Origin]
    if (config.allowedOrigins.isNotEmpty() && origin != null && origin !in config.allowedOrigins) return false
    call.response.header(HttpHeaders.AccessControlAllowOrigin, origin ?: "*")
    call.response.header(HttpHeaders.AccessControlAllowMethods, "POST")
    call.response.header(HttpHeaders.AccessControlAllowHeaders, "Content-Type")
    call.response.header(HttpHeaders.Vary, "Origin")
    return true
}

private suspend fun report(call: ApplicationCall, config: GatewayConfig, metrics: GatewayMetrics, limiter: ReportLimiter) {
    if (!cors(call, config)) {
        metrics.reportsDropped.inc("origin")
        call.respond(HttpStatusCode.Forbidden)
        return
    }
    val bytes = call.receiveChannel().readRemaining(config.maxReportBytes + 1L).readByteArray()
    if (bytes.size > config.maxReportBytes) {
        metrics.reportsDropped.inc("tooLarge")
        call.respond(HttpStatusCode.PayloadTooLarge)
        return
    }
    val batch = Reports.parse(bytes.toString(Charsets.UTF_8))
    if (batch == null) {
        metrics.reportsDropped.inc("invalid")
        call.respond(HttpStatusCode.BadRequest)
        return
    }
    if (batch.dropped > 0) metrics.reportsDropped.add(batch.dropped.toDouble(), "invalid")
    val req = call.request
    val ip = resolveClientIp(req.local.remoteAddress, req.headers[HttpHeaders.XForwardedFor], config.trustedProxies)?.hostAddress ?: "?"
    val granted = limiter.take(ip, batch.events.size)
    if (granted < batch.events.size) metrics.reportsDropped.add((batch.events.size - granted).toDouble(), "rate")
    for (e in batch.events.take(granted)) {
        metrics.reports.inc(e.kind)
        val b = when (e.level) {
            "info" -> reportLog.atInfo()
            "warn" -> reportLog.atWarn()
            else -> reportLog.atError()
        }
        b.addKeyValue("kind", e.kind).addKeyValue("sid", batch.sid).addKeyValue("report", RawJson(e.json)).log("cliente: {}", e.kind)
    }
    call.respondText("", ContentType.Text.Plain, if (granted < batch.events.size) HttpStatusCode.TooManyRequests else HttpStatusCode.NoContent)
}

fun main() {
    val config = GatewayConfig.fromEnv()
    embeddedServer(Netty, port = config.port, host = config.listenHost) { gatewayModule(config) }
        .start(wait = true)
}
