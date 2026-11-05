package telemetry

import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.classic.spi.ThrowableProxyUtil
import ch.qos.logback.core.encoder.EncoderBase
import java.nio.charset.StandardCharsets
import java.time.Instant

/**
 * Un evento de log por línea en JSON (sprint 41, T1). Campos fijos: `ts` (ISO-8601 UTC), `service`,
 * `level`, `logger`, `thread`, `msg` y, si lo hay, `error` con la traza. Después, planos, los del
 * MDC (`account`, `player`, `session` en el login y el game) y los pares clave-valor de slf4j 2
 * (`log.atInfo().addKeyValue(...)`). Un valor [RawJson] se escribe tal cual; números y booleanos,
 * sin comillas. Una clave que choca con un campo fijo se descarta.
 *
 * En `logback.xml`: `<encoder class="telemetry.JsonLineEncoder"><service>game</service></encoder>`.
 */
class JsonLineEncoder : EncoderBase<ILoggingEvent>() {

    /** Nombre del servicio en cada línea (`game`, `login`, `gateway`). */
    var service: String = ""

    override fun headerBytes(): ByteArray? = null

    override fun footerBytes(): ByteArray? = null

    override fun encode(event: ILoggingEvent): ByteArray = (line(event) + "\n").toByteArray(StandardCharsets.UTF_8)

    fun line(event: ILoggingEvent): String {
        val out = StringBuilder(256)
        out.append('{')
        field(out, "ts", Instant.ofEpochMilli(event.timeStamp).toString(), first = true)
        if (service.isNotEmpty()) field(out, "service", service)
        field(out, "level", event.level.toString())
        field(out, "logger", event.loggerName)
        field(out, "thread", event.threadName)
        field(out, "msg", event.formattedMessage ?: "")
        event.throwableProxy?.let { field(out, "error", ThrowableProxyUtil.asString(it)) }
        val seen = HashSet(RESERVED)
        event.mdcPropertyMap?.forEach { (k, v) -> if (seen.add(k) && v != null) field(out, k, v) }
        event.keyValuePairs?.forEach { kv -> if (kv.key != null && seen.add(kv.key)) value(out, kv.key, kv.value) }
        out.append('}')
        return out.toString()
    }

    private fun field(out: StringBuilder, key: String, v: String, first: Boolean = false) {
        if (!first) out.append(',')
        quote(out, key)
        out.append(':')
        quote(out, v)
    }

    private fun value(out: StringBuilder, key: String, v: Any?) {
        out.append(',')
        quote(out, key)
        out.append(':')
        when (v) {
            null -> out.append("null")
            is RawJson -> out.append(v.json)
            is Boolean -> out.append(v)
            is Int, is Long, is Short, is Byte -> out.append(v)
            is Double -> if (v.isFinite()) out.append(v) else quote(out, v.toString())
            is Float -> if (v.isFinite()) out.append(v) else quote(out, v.toString())
            else -> quote(out, v.toString())
        }
    }

    companion object {
        private val RESERVED = setOf("ts", "service", "level", "logger", "thread", "msg", "error")

        /** Escribe [s] como cadena JSON con comillas. */
        fun quote(out: StringBuilder, s: String) {
            out.append('"')
            for (c in s) {
                when {
                    c == '"' -> out.append("\\\"")
                    c == '\\' -> out.append("\\\\")
                    c == '\n' -> out.append("\\n")
                    c == '\r' -> out.append("\\r")
                    c == '\t' -> out.append("\\t")
                    c < ' ' || c == '\u2028' || c == '\u2029' -> out.append("\\u").append(c.code.toString(16).padStart(4, '0'))
                    else -> out.append(c)
                }
            }
            out.append('"')
        }

        fun quote(s: String): String = StringBuilder(s.length + 2).also { quote(it, s) }.toString()
    }
}

/** Valor que ya es JSON válido (lo garantiza quien lo crea) y se escribe sin comillas. */
class RawJson(val json: String) {
    override fun toString(): String = json
}
