package gateway

import io.ktor.http.HttpHeaders
import io.ktor.server.websocket.DefaultWebSocketServerSession
import io.ktor.websocket.CloseReason
import io.ktor.websocket.Frame
import io.ktor.websocket.close
import io.ktor.websocket.readText
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.slf4j.LoggerFactory
import java.io.IOException
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors

private val log = LoggerFactory.getLogger("gateway.Bridge")

/**
 * Une un WebSocket del navegador con una conexión TCP al login o al game. Un mensaje de texto es
 * un paquete en cada sentido; el `\n\0` del cliente Flash y el `\0` del servidor los pone y los
 * quita la pasarela. El primer envío TCP es la cabecera PROXY v1 con la IP del navegador. Si se
 * cierra un lado, se cierra el otro.
 */
class Bridge(private val config: GatewayConfig, private val limiter: ConnectionLimiter) {

    suspend fun run(ws: DefaultWebSocketServerSession, target: InetSocketAddress) {
        val request = ws.call.request
        val origin = request.headers[HttpHeaders.Origin]
        if (config.allowedOrigins.isNotEmpty() && origin !in config.allowedOrigins) {
            ws.close(CloseReason(CloseReason.Codes.VIOLATED_POLICY, "origen no admitido"))
            return
        }
        val ip = resolveClientIp(request.local.remoteAddress, request.headers[HttpHeaders.XForwardedFor], config.trustedProxies)
        if (ip == null) {
            ws.close(CloseReason(CloseReason.Codes.PROTOCOL_ERROR, "IP de origen ilegible"))
            return
        }
        val key = ip.hostAddress
        if (!limiter.tryAcquire(key)) {
            log.warn("{}: demasiadas conexiones abiertas", key)
            ws.close(CloseReason(CloseReason.Codes.TRY_AGAIN_LATER, "demasiadas conexiones"))
            return
        }
        try {
            relay(ws, target, ip, request.local.remotePort)
        } finally {
            limiter.release(key)
        }
    }

    private suspend fun relay(ws: DefaultWebSocketServerSession, target: InetSocketAddress, ip: InetAddress, port: Int) {
        val socket = try {
            withContext(IO) {
                Socket().apply {
                    bind(InetSocketAddress(config.sourceAddress, 0))
                    connect(target, CONNECT_TIMEOUT_MS)
                    tcpNoDelay = true
                }
            }
        } catch (e: IOException) {
            log.error("{}: sin conexión con {}: {}", ip.hostAddress, target, e.toString())
            ws.close(CloseReason(CloseReason.Codes.TRY_AGAIN_LATER, "servidor no disponible"))
            return
        }
        log.info("{} -> {} abierta", ip.hostAddress, target)
        socket.use {
            val out = socket.getOutputStream()
            coroutineScope {
                launch(IO) { serverToBrowser(ws, socket) }
                try {
                    withContext(IO) {
                        out.write(proxyHeader(ip, port, socket.inetAddress, socket.port).toByteArray(StandardCharsets.US_ASCII))
                        out.flush()
                    }
                    browserToServer(ws, out)
                } catch (e: IOException) {
                    log.info("{} -> {}: {}", ip.hostAddress, target, e.toString())
                } finally {
                    // Cierra el TCP: el servidor ve el fin de la sesión y el lector se desbloquea.
                    runCatching { socket.shutdownOutput() }
                    socket.close()
                }
            }
        }
        log.info("{} -> {} cerrada", ip.hostAddress, target)
    }

    private suspend fun browserToServer(ws: DefaultWebSocketServerSession, out: java.io.OutputStream) {
        for (frame in ws.incoming) {
            when (frame) {
                is Frame.Text -> {
                    val text = frame.readText()
                    val reason = rejectClientMessage(text, config.maxClientMessageChars)
                    if (reason != null) {
                        ws.close(CloseReason(CloseReason.Codes.CANNOT_ACCEPT, reason))
                        return
                    }
                    withContext(IO) {
                        out.write(encodeClientPacket(text))
                        out.flush()
                    }
                }
                is Frame.Binary -> {
                    ws.close(CloseReason(CloseReason.Codes.CANNOT_ACCEPT, "solo mensajes de texto"))
                    return
                }
                else -> Unit
            }
        }
    }

    private suspend fun serverToBrowser(ws: DefaultWebSocketServerSession, socket: Socket) {
        val splitter = PacketSplitter(config.maxServerPacketBytes)
        val buf = ByteArray(READ_BUFFER)
        val input = socket.getInputStream()
        val reason = try {
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                for (packet in splitter.feed(buf, n)) ws.send(Frame.Text(packet))
            }
            CloseReason(CloseReason.Codes.NORMAL, "el servidor cerró la conexión")
        } catch (e: PacketTooLargeException) {
            log.error("{}", e.message)
            CloseReason(CloseReason.Codes.INTERNAL_ERROR, "paquete del servidor demasiado grande")
        } catch (_: IOException) {
            // El socket lo cerró el otro sentido: el navegador ya se fue.
            return
        }
        runCatching { ws.close(reason) }
    }

    private companion object {
        const val CONNECT_TIMEOUT_MS = 5000
        const val READ_BUFFER = 16 * 1024

        /** Hilos virtuales: cada conexión bloquea uno en la lectura del socket sin agotar un pool. */
        val IO = Executors.newVirtualThreadPerTaskExecutor().asCoroutineDispatcher()
    }
}
