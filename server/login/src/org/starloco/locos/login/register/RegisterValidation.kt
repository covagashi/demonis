package org.starloco.locos.login.register

/**
 * Reglas de cuenta, apodo y contraseña del registro web (sprint 43, T2). Devuelven el código de
 * error estable (`invalid_account`, `invalid_pseudo`, ...) o null si valen.
 *
 * - Cuenta: lo que el login acepta como nombre (`PacketHandler.isValidInput`, `[a-zA-Z0-9_@.-]`),
 *   recortado a 3 a 20 caracteres de `[a-zA-Z0-9_-]`; se guarda en minúsculas.
 * - Apodo: las reglas de `ChooseNickName` (sin símbolos ni acentos, ni `admin` ni `modo`, distinto de
 *   la cuenta), con 3 a 20 caracteres y empezando por letra; admite cifras.
 * - Contraseña: 8 a 32 caracteres ASCII imprimibles sin espacios. El tope es 32 porque el cliente
 *   Dofus la cifra con la clave `HC` de 32 letras (`Password.decryptPassword`, una letra por carácter).
 */
object RegisterValidation {

    const val ACCOUNT_MIN = 3
    const val ACCOUNT_MAX = 20
    const val PSEUDO_MIN = 3
    const val PSEUDO_MAX = 20
    const val PASSWORD_MIN = 8
    const val PASSWORD_MAX = 32
    const val EMAIL_MAX = 100

    private val ACCOUNT = Regex("[a-zA-Z0-9_-]{$ACCOUNT_MIN,$ACCOUNT_MAX}")
    private val PSEUDO = Regex("[a-zA-Z][a-zA-Z0-9]{${PSEUDO_MIN - 1},${PSEUDO_MAX - 1}}")
    private val EMAIL = Regex("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")
    private val FORBIDDEN_IN_PSEUDO = listOf("admin", "modo")

    @JvmStatic
    fun account(account: String): String? = if (ACCOUNT.matches(account)) null else "invalid_account"

    @JvmStatic
    fun pseudo(pseudo: String, account: String): String? {
        if (!PSEUDO.matches(pseudo)) return "invalid_pseudo"
        val lower = pseudo.lowercase()
        if (lower == account.lowercase()) return "invalid_pseudo"
        if (FORBIDDEN_IN_PSEUDO.any { lower.contains(it) }) return "invalid_pseudo"
        return null
    }

    @JvmStatic
    fun password(password: String, account: String): String? {
        if (password.length !in PASSWORD_MIN..PASSWORD_MAX) return "invalid_password"
        if (!password.all { it.code in 0x21..0x7E }) return "invalid_password"
        if (password.equals(account, ignoreCase = true)) return "invalid_password"
        return null
    }

    @JvmStatic
    fun email(email: String): String? =
        if (email.length <= EMAIL_MAX && EMAIL.matches(email)) null else "invalid_email"
}
