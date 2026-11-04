package gateway

import io.ktor.server.application.Application
import io.ktor.server.application.install
import io.ktor.server.engine.embeddedServer
import io.ktor.server.netty.Netty
import io.ktor.server.response.respondText
import io.ktor.server.routing.get
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.pingPeriod
import io.ktor.server.websocket.timeout
import io.ktor.server.websocket.webSocket
import kotlin.time.Duration.Companion.seconds

fun Application.gatewayModule(config: GatewayConfig) {
    val bridge = Bridge(config, ConnectionLimiter(config.maxPerIp, config.maxTotal))
    install(WebSockets) {
        pingPeriod = 30.seconds
        timeout = 60.seconds
        // En UTF-8 un carácter ocupa como mucho 4 bytes; el límite fino en caracteres va en Bridge.
        maxFrameSize = config.maxClientMessageChars * 4L
        masking = false
    }
    routing {
        get("/health") { call.respondText("ok") }
        webSocket("/login") { bridge.run(this, config.login) }
        webSocket("/game") { bridge.run(this, config.game) }
    }
}

fun main() {
    val config = GatewayConfig.fromEnv()
    embeddedServer(Netty, port = config.port, host = config.listenHost) { gatewayModule(config) }
        .start(wait = true)
}
