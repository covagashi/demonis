package org.starloco.locos.login.security

/**
 * Freno a la fuerza bruta del login (sprint 43, T8b). Cuenta los fallos de contraseña por cuenta y
 * por IP real (la de la cabecera PROXY de la pasarela). Al llegar a [maxFailures] dentro de
 * [windowMs], esa cuenta o esa IP queda bloqueada [blockMs]: el login rechaza el intento sin mirar
 * la contraseña. Las IP de loopback (bot, smokes y pruebas locales) no se bloquean; las cuentas sí.
 * Con [maxFailures] a 0 el freno está apagado.
 */
class LoginThrottle(
    private val maxFailures: Int = DEFAULT_MAX_FAILURES,
    private val windowMs: Long = DEFAULT_MINUTES * MINUTE_MS,
    private val blockMs: Long = DEFAULT_MINUTES * MINUTE_MS,
    private val now: () -> Long = System::currentTimeMillis
) {

    private class Entry {
        val failures = ArrayDeque<Long>()
        var blockedUntil = 0L
    }

    private val entries = HashMap<String, Entry>()

    @Synchronized
    fun isBlocked(account: String?, ip: String?): Boolean {
        if (maxFailures <= 0) return false
        val t = now()
        return keys(account, ip).any { key -> (entries[key]?.blockedUntil ?: 0L) > t }
    }

    @Synchronized
    fun recordFailure(account: String?, ip: String?) {
        if (maxFailures <= 0) return
        val t = now()
        if (entries.size > MAX_ENTRIES) prune(t)
        for (key in keys(account, ip)) {
            val e = entries.getOrPut(key) { Entry() }
            while (e.failures.isNotEmpty() && t - e.failures.first() >= windowMs) e.failures.removeFirst()
            e.failures.addLast(t)
            if (e.failures.size >= maxFailures) {
                e.blockedUntil = t + blockMs
                e.failures.clear()
            }
        }
    }

    /** Un acierto limpia los fallos de la cuenta; los de la IP siguen, por si hay otros detrás. */
    @Synchronized
    fun recordSuccess(account: String?) {
        if (account != null) entries.remove(ACCOUNT + account.lowercase())
    }

    private fun keys(account: String?, ip: String?): List<String> {
        val list = ArrayList<String>(2)
        if (!account.isNullOrEmpty()) list.add(ACCOUNT + account.lowercase())
        if (!ip.isNullOrEmpty() && !isLoopback(ip)) list.add(IP + ip)
        return list
    }

    private fun prune(t: Long) {
        entries.values.removeIf { e ->
            e.blockedUntil <= t && (e.failures.isEmpty() || t - e.failures.last() >= windowMs)
        }
    }

    companion object {
        const val DEFAULT_MAX_FAILURES = 5
        const val DEFAULT_MINUTES = 15L
        private const val MINUTE_MS = 60_000L
        private const val MAX_ENTRIES = 50_000
        private const val ACCOUNT = "a:"
        private const val IP = "i:"

        /** 127.0.0.0/8 y ::1. */
        @JvmStatic
        fun isLoopback(ip: String): Boolean = ip.startsWith("127.") || ip == "::1" || ip == "0:0:0:0:0:0:0:1"

        /** Instancia del login, creada con los valores de `config.properties` al arrancar. */
        @Volatile
        @JvmField
        var instance: LoginThrottle = LoginThrottle()
    }
}
