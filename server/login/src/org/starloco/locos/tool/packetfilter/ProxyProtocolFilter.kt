package org.starloco.locos.tool.packetfilter

import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.filterchain.IoFilter.NextFilter
import org.apache.mina.core.filterchain.IoFilterAdapter
import org.apache.mina.core.session.IdleStatus
import org.apache.mina.core.session.IoSession
import java.net.InetAddress
import java.net.InetSocketAddress
import java.nio.charset.StandardCharsets
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/**
 * Cabecera PROXY v1 de la pasarela WebSocket (sprint 35, ADR 0002 del cliente).
 *
 * Va la primera de la cadena, antes del codec. Una conexión que llega desde una IP de
 * [trusted] tiene que empezar por `PROXY TCP4|TCP6 <origen> <destino> <puerto> <puerto>\r\n`:
 * el filtro retiene `sessionCreated` y `sessionOpened` hasta leerla, guarda la IP de origen en el
 * atributo [REAL_IP] y solo entonces deja pasar los eventos, de modo que el handler ve la sesión ya
 * con su IP real. Sin cabecera válida en [HEADER_TIMEOUT_MS] la sesión se cierra. Las conexiones
 * de cualquier otra IP pasan intactas: una cabecera suya no se interpreta.
 *
 * Copia exacta de `game/src/game/filter/ProxyProtocolFilter.kt` (login y game no comparten
 * módulo).
 */
class ProxyProtocolFilter(private val trusted: Set<String> = trustedFromEnv()) : IoFilterAdapter() {

    override fun sessionCreated(nextFilter: NextFilter, session: IoSession) {
        if (socketIp(session) !in trusted) {
            nextFilter.sessionCreated(session)
            return
        }
        session.setAttribute(PENDING, IoBuffer.allocate(MAX_HEADER).setAutoExpand(false))
        TIMER.schedule(Runnable { if (session.containsAttribute(PENDING)) session.closeNow() }, HEADER_TIMEOUT_MS, TimeUnit.MILLISECONDS)
    }

    override fun sessionOpened(nextFilter: NextFilter, session: IoSession) {
        if (session.containsAttribute(PENDING)) session.setAttribute(OPENED, true)
        else nextFilter.sessionOpened(session)
    }

    override fun messageReceived(nextFilter: NextFilter, session: IoSession, message: Any) {
        val pending = session.getAttribute(PENDING) as IoBuffer?
        if (pending == null || message !is IoBuffer) {
            nextFilter.messageReceived(session, message)
            return
        }
        while (message.hasRemaining()) {
            if (!pending.hasRemaining()) {
                session.closeNow()
                return
            }
            val b = message.get()
            pending.put(b)
            if (b == LF) break
        }
        if (pending.position() == 0 || pending.get(pending.position() - 1) != LF) return

        val line = String(pending.array(), 0, pending.position(), StandardCharsets.US_ASCII)
        val ip = parseHeader(line)
        if (ip == null) {
            session.closeNow()
            return
        }
        session.removeAttribute(PENDING)
        session.setAttribute(REAL_IP, ip)
        nextFilter.sessionCreated(session)
        // El antiflood del handler puede haberla cerrado ya con la IP real.
        if (session.isClosing) return
        if (session.removeAttribute(OPENED) != null) nextFilter.sessionOpened(session)
        if (message.hasRemaining()) nextFilter.messageReceived(session, message)
    }

    override fun sessionClosed(nextFilter: NextFilter, session: IoSession) {
        // Si la cabecera no llegó, el handler nunca supo de esta sesión.
        if (session.removeAttribute(PENDING) == null) nextFilter.sessionClosed(session)
    }

    override fun sessionIdle(nextFilter: NextFilter, session: IoSession, status: IdleStatus) {
        if (!session.containsAttribute(PENDING)) nextFilter.sessionIdle(session, status)
    }

    override fun inputClosed(nextFilter: NextFilter, session: IoSession) {
        if (session.containsAttribute(PENDING)) session.closeNow()
        else nextFilter.inputClosed(session)
    }

    override fun exceptionCaught(nextFilter: NextFilter, session: IoSession, cause: Throwable) {
        if (session.containsAttribute(PENDING)) session.closeNow()
        else nextFilter.exceptionCaught(session, cause)
    }

    companion object {
        /** Atributo de sesión con la IP real del jugador (solo en conexiones de la pasarela). */
        const val REAL_IP = "proxy.realIp"
        private const val PENDING = "proxy.pending"
        private const val OPENED = "proxy.opened"
        private const val LF: Byte = 0x0A

        /** La línea más larga posible de PROXY v1, con su `\r\n`. */
        const val MAX_HEADER = 107
        const val HEADER_TIMEOUT_MS = 5000L

        /** IP de origen de la pasarela por defecto: loopback, pero distinta de la de un cliente local. */
        const val DEFAULT_TRUSTED = "127.0.0.2"

        private val TIMER = Executors.newSingleThreadScheduledExecutor { r ->
            Thread(r, "proxy-header-timeout").apply { isDaemon = true }
        }

        @JvmStatic
        fun trustedFromEnv(): Set<String> =
            (System.getenv("DEMONIS_PROXY_TRUSTED") ?: DEFAULT_TRUSTED)
                .split(',').map(String::trim).filter(String::isNotEmpty).toSet()

        /**
         * IP del jugador: la de la cabecera PROXY si la conexión viene de la pasarela, si no la del
         * socket. Es la que usan el antiflood, los baneos por IP y el control de multicuenta.
         */
        @JvmStatic
        fun remoteIp(session: IoSession): String =
            session.getAttribute(REAL_IP) as String? ?: socketIp(session)

        private fun socketIp(session: IoSession): String {
            val address = session.remoteAddress
            return if (address is InetSocketAddress) address.address.hostAddress
            else address.toString().removePrefix("/").substringBefore(':')
        }

        /** IP de origen de una línea `PROXY ...\r\n`, o null si no es una cabecera v1 válida. */
        @JvmStatic
        fun parseHeader(line: String): String? {
            if (!line.endsWith("\r\n")) return null
            val f = line.removeSuffix("\r\n").split(' ')
            if (f.size != 6 || f[0] != "PROXY") return null
            val v4 = when (f[1]) {
                "TCP4" -> true
                "TCP6" -> false
                else -> return null
            }
            val src = parseIp(f[2], v4) ?: return null
            parseIp(f[3], v4) ?: return null
            if (!isPort(f[4]) || !isPort(f[5])) return null
            return src
        }

        private fun parseIp(s: String, v4: Boolean): String? {
            val literal = if (v4) s.matches(IPV4) else s.contains(':') && s.all { it in HEX || it == ':' || it == '.' }
            if (!literal) return null
            // Con un literal, getByName no resuelve nombres: solo valida y normaliza.
            return runCatching { InetAddress.getByName(s).hostAddress }.getOrNull()
        }

        private fun isPort(s: String): Boolean =
            s.isNotEmpty() && s.length <= 5 && s.all(Char::isDigit) && s.toInt() in 0..65535

        private const val HEX = "0123456789abcdefABCDEF"
        private val IPV4 = Regex("""(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}""")
    }
}
