package gateway

import com.fasterxml.jackson.core.JsonProcessingException
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import com.fasterxml.jackson.databind.node.ObjectNode

/**
 * Informes del cliente web (sprint 41, T2): `POST /report` con un lote JSON
 * `{"sid": "<id de pestaña>", "events": [{...}, ...]}`. La pasarela los valida, recorta y escribe
 * uno por línea en `client-*.jsonl` (logger `client.report`); nunca guarda la IP, que solo sirve
 * para el límite por IP en memoria. Formato y campos en `docs/telemetria.md`.
 */
object Reports {

    private val mapper = ObjectMapper()

    /** Claves admitidas en cada evento; el resto se descarta. */
    private val FIELDS = setOf(
        "kind", "level", "msg", "stack", "count", "at", "version", "browser", "os", "url", "map", "cell",
        "account", "player", "hero", "phase", "fight", "renderer", "breadcrumbs", "data",
    )
    private val LEVELS = setOf("error", "warn", "info")
    private val KIND = Regex("""[a-zA-Z0-9_.:-]{1,64}""")
    private val SID = Regex("""[a-zA-Z0-9_-]{4,64}""")

    const val MAX_EVENTS = 20
    const val MAX_STRING = 2000
    const val MAX_EVENT_JSON = 8000
    private const val MAX_DEPTH = 4
    private const val MAX_ARRAY = 40

    class Event(val kind: String, val level: String, val json: String)

    class Batch(val sid: String, val events: List<Event>, val dropped: Int)

    /** Lote validado, o null si el cuerpo no es un lote. Los eventos inválidos cuentan en `dropped`. */
    fun parse(body: String): Batch? {
        val root = try {
            mapper.readTree(body)
        } catch (_: JsonProcessingException) {
            return null
        }
        if (root == null || !root.isObject) return null
        val sid = root.path("sid").asText("")
        if (!SID.matches(sid)) return null
        val events = root.path("events")
        if (!events.isArray) return null
        val out = ArrayList<Event>()
        var dropped = 0
        for ((i, e) in events.withIndex()) {
            val ev = if (i < MAX_EVENTS) event(e, sid) else null
            if (ev == null) dropped++ else out += ev
        }
        return Batch(sid, out, dropped)
    }

    private fun event(node: JsonNode, sid: String): Event? {
        if (!node.isObject) return null
        val kind = node.path("kind").asText("")
        if (!KIND.matches(kind)) return null
        val level = node.path("level").asText("error").takeIf { it in LEVELS } ?: "error"
        val clean = mapper.createObjectNode()
        clean.put("sid", sid)
        for ((k, v) in node.properties()) {
            if (k in FIELDS) clean.set<JsonNode>(k, trim(v, 0) ?: continue)
        }
        clean.put("kind", kind)
        clean.put("level", level)
        val json = mapper.writeValueAsString(clean)
        if (json.length > MAX_EVENT_JSON) return null
        return Event(kind, level, json)
    }

    private fun trim(v: JsonNode, depth: Int): JsonNode? = when {
        v.isTextual -> mapper.nodeFactory.textNode(v.asText().take(MAX_STRING))
        v.isNumber || v.isBoolean || v.isNull -> v
        depth >= MAX_DEPTH -> null
        v.isArray -> mapper.createArrayNode().also { a -> v.take(MAX_ARRAY).forEach { x -> trim(x, depth + 1)?.let(a::add) } }
        v.isObject -> mapper.createObjectNode().also { o ->
            (v as ObjectNode).properties().take(MAX_ARRAY).forEach { (k, x) -> trim(x, depth + 1)?.let { o.set<JsonNode>(k.take(64), it) } }
        }
        else -> null
    }
}

/**
 * Cubo de fichas por clave (IP): [perMinute] eventos por minuto con ráfagas de hasta [burst].
 * Sin hilos: se recarga al consultar. Olvida las claves llenas cuando pasa de [maxKeys].
 */
class ReportLimiter(
    private val perMinute: Int,
    private val burst: Int,
    private val maxKeys: Int = 10_000,
    private val now: () -> Long = System::currentTimeMillis,
) {
    private class Bucket(var tokens: Double, var at: Long)

    private val buckets = HashMap<String, Bucket>()

    /** Cuántos de [n] eventos caben para [key] (y los descuenta). */
    @Synchronized
    fun take(key: String, n: Int): Int {
        val t = now()
        if (buckets.size > maxKeys) buckets.entries.removeIf { refill(it.value, t) >= burst }
        val b = buckets.getOrPut(key) { Bucket(burst.toDouble(), t) }
        refill(b, t)
        val granted = minOf(n, b.tokens.toInt())
        b.tokens -= granted
        return granted
    }

    private fun refill(b: Bucket, t: Long): Double {
        b.tokens = minOf(burst.toDouble(), b.tokens + (t - b.at) * perMinute / MS_PER_MIN)
        b.at = t
        return b.tokens
    }

    private companion object {
        const val MS_PER_MIN = 60_000.0
    }
}
