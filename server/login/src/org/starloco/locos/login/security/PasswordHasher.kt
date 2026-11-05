package org.starloco.locos.login.security

import at.favre.lib.crypto.bcrypt.BCrypt
import java.nio.charset.StandardCharsets
import java.security.MessageDigest

/**
 * Contraseñas de `demonis_login.accounts.pass` (sprint 43, T8a).
 *
 * Una fila que empieza por `$2` es un hash bcrypt (60 caracteres; también el `$2y$` del panel PHP).
 * Cualquier otra es una contraseña en claro de una cuenta antigua o creada desde el panel de
 * upstream: se acepta si coincide y se reescribe como hash en ese momento (migración perezosa).
 */
object PasswordHasher {

    /** Coste de bcrypt: unos 60 ms por comprobación, que el freno de fuerza bruta mantiene acotado. */
    const val COST = 10

    @JvmStatic
    fun isHash(stored: String): Boolean = stored.startsWith("\$2")

    @JvmStatic
    fun hash(plain: String): String = BCrypt.withDefaults().hashToString(COST, plain.toCharArray())

    /**
     * Comprueba [plain] contra el valor guardado. Si era una fila en claro y coincide, llama a
     * [onRehash] con el hash nuevo para que quien llama lo guarde.
     */
    @JvmStatic
    fun check(plain: String, stored: String, onRehash: (String) -> Unit): Boolean {
        if (plain.isEmpty() || stored.isEmpty()) return false
        if (isHash(stored)) {
            return runCatching { BCrypt.verifyer().verify(plain.toCharArray(), stored).verified }.getOrDefault(false)
        }
        val equal = MessageDigest.isEqual(
            plain.toByteArray(StandardCharsets.UTF_8),
            stored.toByteArray(StandardCharsets.UTF_8)
        )
        if (equal) onRehash(hash(plain))
        return equal
    }
}
