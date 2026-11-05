package feature.donations

import com.fasterxml.jackson.core.JsonProcessingException
import com.fasterxml.jackson.databind.JsonNode
import com.fasterxml.jackson.databind.ObjectMapper
import java.math.BigDecimal
import java.math.RoundingMode
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.security.MessageDigest

/**
 * Aviso del webhook de Ko-fi (sprint 42): `POST` con `application/x-www-form-urlencoded` y un campo
 * `data` que es un JSON. Ko-fi no firma el cuerpo: manda el `verification_token` de la cuenta, que
 * hace de secreto compartido. Campos en `docs/donaciones.md`.
 */
class KofiEvent(
    val token: String,
    val messageId: String,
    val transactionId: String,
    val type: String,
    val amount: BigDecimal?,
    val currency: String,
    val fromName: String,
    val message: String?,
    val email: String?,
)

object Kofi {

    private val mapper = ObjectMapper()
    private val ID = Regex("""[A-Za-z0-9-]{1,64}""")
    private const val MAX_NAME = 64

    /**
     * Tipos que dan puntos por su importe: `Tip` (antes `Donation`), `Subscription` y `Shop Order`
     * (la página de apoyo de Pippop es un artículo de la tienda de Ko-fi). `Commission` no.
     */
    val CREDITED_TYPES = setOf("Tip", "Donation", "Subscription", "Shop Order")
    const val CURRENCY = "EUR"

    /** Evento del cuerpo del POST, o null si no es un aviso de Ko-fi bien formado. */
    fun parse(body: String): KofiEvent? {
        val data = formField(body, "data") ?: return null
        val root: JsonNode = try {
            mapper.readTree(data)
        } catch (_: JsonProcessingException) {
            return null
        } ?: return null
        if (!root.isObject) return null
        val tx = text(root, "kofi_transaction_id") ?: return null
        val msgId = text(root, "message_id") ?: return null
        if (!ID.matches(tx) || !ID.matches(msgId)) return null
        return KofiEvent(
            token = text(root, "verification_token").orEmpty(),
            messageId = msgId,
            transactionId = tx,
            type = text(root, "type").orEmpty(),
            amount = text(root, "amount")?.toBigDecimalOrNull(),
            currency = text(root, "currency").orEmpty().uppercase(),
            fromName = text(root, "from_name").orEmpty().take(MAX_NAME),
            message = text(root, "message"),
            email = text(root, "email")?.lowercase(),
        )
    }

    /** Comparación de tiempo constante; un token configurado vacío nunca vale. */
    fun tokenMatches(expected: String, given: String): Boolean {
        if (expected.isEmpty()) return false
        return MessageDigest.isEqual(expected.toByteArray(StandardCharsets.UTF_8), given.toByteArray(StandardCharsets.UTF_8))
    }

    /** Puntos de una donación (redondeo hacia abajo), o null si no da puntos (tipo, moneda o importe). */
    fun points(event: KofiEvent, pointsPerEuro: Int): Int? {
        if (event.type !in CREDITED_TYPES || event.currency != CURRENCY) return null
        val amount = event.amount ?: return null
        if (amount.signum() <= 0) return null
        val points = amount.multiply(BigDecimal(pointsPerEuro)).setScale(0, RoundingMode.DOWN)
        return points.toInt().takeIf { it > 0 }
    }

    private fun text(node: JsonNode, key: String): String? =
        node.get(key)?.takeIf { !it.isNull }?.asText()?.takeIf { it.isNotEmpty() }

    private fun formField(body: String, name: String): String? = body.split('&')
        .firstOrNull { it.indexOf('=') > 0 && decode(it.substringBefore('=')) == name }
        ?.let { decode(it.substringAfter('=')) }

    private fun decode(s: String): String? = try {
        URLDecoder.decode(s, StandardCharsets.UTF_8)
    } catch (_: IllegalArgumentException) {
        null
    }
}
