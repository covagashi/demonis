package gateway

import java.io.ByteArrayOutputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.nio.charset.StandardCharsets

/**
 * Corta el flujo TCP del servidor en paquetes. El encoder de MINA termina cada paquete con `0x00`
 * (`GameServer.kt` y `LoginServer.kt`, `TextLineCodecFactory(UTF_8, LineDelimiter.NUL, ...)`); se
 * decodifica en UTF-8 por paquete, ya cortado, para no partir un carácter entre dos lecturas.
 */
class PacketSplitter(private val maxPacketBytes: Int) {

    private val pending = ByteArrayOutputStream()

    /** Paquetes completos tras añadir [len] bytes de [data]. Los vacíos se descartan. */
    fun feed(data: ByteArray, len: Int = data.size): List<String> {
        val out = mutableListOf<String>()
        var start = 0
        for (i in 0 until len) {
            if (data[i] != NUL) continue
            pending.write(data, start, i - start)
            if (pending.size() > 0) out += pending.toString(StandardCharsets.UTF_8)
            pending.reset()
            start = i + 1
        }
        pending.write(data, start, len - start)
        if (pending.size() > maxPacketBytes) throw PacketTooLargeException(pending.size())
        return out
    }

    private companion object {
        const val NUL: Byte = 0
    }
}

class PacketTooLargeException(size: Int) : RuntimeException("paquete del servidor sin terminar de $size bytes")

/** Lo que el servidor espera del cliente Flash: cada paquete termina en `\n\0` (`dofus_proto.py`, `Conn.send`). */
fun encodeClientPacket(packet: String): ByteArray = (packet + "\n\u0000").toByteArray(StandardCharsets.UTF_8)

/**
 * Por qué se rechaza un mensaje del navegador antes de mandarlo al servidor, o null si vale.
 * Un mensaje es un paquete: un `0x00` dentro lo partiría en dos en el codec del servidor.
 */
fun rejectClientMessage(message: String, maxChars: Int): String? = when {
    message.length > maxChars -> "mensaje de ${message.length} caracteres (máximo $maxChars)"
    message.indexOf('\u0000') >= 0 -> "mensaje con 0x00"
    else -> null
}

/**
 * Literal IP normalizado, o null si [s] no es un literal IPv4/IPv6. Nunca resuelve nombres.
 * Una IPv4 escrita como IPv6 (`::ffff:a.b.c.d`) queda como IPv4.
 */
fun parseIpLiteral(s: String): InetAddress? {
    val v4 = s.matches(IPV4)
    val v6 = s.contains(':') && s.all { it in HEX || it == ':' || it == '.' }
    if (!v4 && !v6) return null
    return runCatching { InetAddress.getByName(s) }.getOrNull()
}

private const val HEX = "0123456789abcdefABCDEF"
private val IPV4 = Regex("""(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}""")

/**
 * IP del navegador. Si quien conecta es un proxy de confianza (Caddy), la última entrada de
 * `X-Forwarded-For`, que es la que añade ese proxy; si no, la del socket. La cabecera de
 * cualquier otro se ignora.
 */
fun resolveClientIp(peer: String, forwardedFor: String?, trustedProxies: Set<String>): InetAddress? {
    val direct = parseIpLiteral(peer) ?: return null
    if (forwardedFor.isNullOrBlank() || direct.hostAddress !in trustedProxies) return direct
    return parseIpLiteral(forwardedFor.substringAfterLast(',').trim())
}

/**
 * Cabecera PROXY v1 (la lee `ProxyProtocolFilter` en el login y en el game). Las dos direcciones
 * van en la misma familia: con un navegador IPv6, el destino IPv4 se escribe como `::ffff:a.b.c.d`.
 */
fun proxyHeader(client: InetAddress, clientPort: Int, server: InetAddress, serverPort: Int): String {
    val v4 = client is Inet4Address && server is Inet4Address
    val dst = when {
        v4 || server !is Inet4Address -> server.hostAddress
        else -> "::ffff:" + server.hostAddress
    }
    val src = if (!v4 && client is Inet4Address) "::ffff:" + client.hostAddress else client.hostAddress
    return "PROXY ${if (v4) "TCP4" else "TCP6"} $src $dst $clientPort $serverPort\r\n"
}

/** Conexiones abiertas por IP y en total. */
class ConnectionLimiter(private val maxPerIp: Int, private val maxTotal: Int) {

    private val perIp = HashMap<String, Int>()
    private var total = 0

    @Synchronized
    fun tryAcquire(ip: String): Boolean {
        val n = perIp[ip] ?: 0
        if (n >= maxPerIp || total >= maxTotal) return false
        perIp[ip] = n + 1
        total++
        return true
    }

    @Synchronized
    fun release(ip: String) {
        val n = perIp[ip] ?: return
        if (n <= 1) perIp.remove(ip) else perIp[ip] = n - 1
        total--
    }

    @Synchronized
    fun open(ip: String): Int = perIp[ip] ?: 0
}
