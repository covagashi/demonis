package feature.donations

/**
 * Código de apoyo de una cuenta (sprint 42, `docs/donaciones.md`): `PIP-` más el id de la cuenta
 * en base 32 de Crockford y un carácter de control. El jugador lo escribe en el mensaje de Ko-fi y
 * el webhook lo busca en el texto. No es secreto: quien escribe el código de otro le regala puntos.
 */
object SupportCode {

    private const val ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
    private const val BASE = 32
    private const val PREFIX = "PIP-"
    private val IN_TEXT = Regex("""\bPIP[-\s]?([0-9A-Z]{2,8})\b""", RegexOption.IGNORE_CASE)
    private val PREFIX_RE = Regex("""^PIP[-\s]?""", RegexOption.IGNORE_CASE)

    fun encode(accountId: Int): String {
        require(accountId > 0) { "id de cuenta no válido: $accountId" }
        val body = StringBuilder()
        var n = accountId
        while (n > 0) {
            body.append(ALPHABET[n % BASE])
            n /= BASE
        }
        body.reverse()
        return PREFIX + body + ALPHABET[check(body)]
    }

    /** Id de cuenta del código, o null si no es un código o falla el control. */
    fun decode(code: String): Int? {
        val raw = normalize(code.trim().replace(PREFIX_RE, ""))
        if (raw.length < 2) return null
        val body = raw.dropLast(1)
        var n = 0L
        for (c in body) {
            val v = ALPHABET.indexOf(c)
            if (v < 0) return null
            n = n * BASE + v
            if (n > Int.MAX_VALUE) return null
        }
        if (n <= 0 || ALPHABET[check(body)] != raw.last()) return null
        return n.toInt()
    }

    /** Primer código válido dentro de un texto libre (el mensaje de la donación). */
    fun find(text: String?): Int? {
        if (text.isNullOrEmpty()) return null
        return IN_TEXT.findAll(text).firstNotNullOfOrNull { decode(it.groupValues[1]) }
    }

    /** Crockford: O es 0, I y L son 1; mayúsculas. */
    private fun normalize(s: String) = s.uppercase().replace('O', '0').replace('I', '1').replace('L', '1')

    private fun check(body: CharSequence): Int {
        var sum = 0
        for ((i, c) in body.withIndex()) sum += (i + 1) * ALPHABET.indexOf(c)
        return sum % BASE
    }
}
