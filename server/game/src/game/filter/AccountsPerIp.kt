package game.filter

import client.Account

/**
 * Límite de cuentas conectadas a la vez en el game desde una misma IP (Pippop, 4-nov-2026; el modo
 * Héroes cuenta: cada héroe es una cuenta). La IP es la real de `ProxyProtocolFilter.remoteIp`.
 * Las conexiones de loopback no cuentan: son las pruebas locales (smokes, bot, e2e) y, detrás de
 * la pasarela, ningún jugador llega con una IP de loopback.
 */
object AccountsPerIp {

    /** `ATE` con motivo: el game rechaza el ticket porque la IP ya tiene el máximo de cuentas. */
    const val REFUSED_PACKET = "ATEi"

    /** true si [ip] ya tiene [limit] cuentas conectadas sin contar [self]. */
    @JvmStatic
    fun refuses(ip: String, self: Account, accounts: Collection<Account>, limit: Int): Boolean {
        if (limit <= 0 || isLoopback(ip)) return false
        val others = snapshot(accounts).filter { it !== self && it.id != self.id && isConnected(it) }.map { it.currentIp }
        return refuses(ip, others, limit)
    }

    /** Regla sola: [otherIps] son las IP de las demás cuentas conectadas. */
    @JvmStatic
    fun refuses(ip: String, otherIps: List<String>, limit: Int): Boolean =
        limit > 0 && !isLoopback(ip) && otherIps.count { it == ip } >= limit

    /** [ip] tal como la da `remoteIp` (`hostAddress`: `127.0.0.1`, `0:0:0:0:0:0:0:1`). */
    @JvmStatic
    fun isLoopback(ip: String): Boolean =
        ip.startsWith("127.") || ip == "0:0:0:0:0:0:0:1" || ip == "::1"

    private fun isConnected(account: Account): Boolean =
        account.gameClient?.getSession()?.isConnected == true

    /** El mapa de cuentas de `World` no es concurrente: se copia y se reintenta si cambia a la vez. */
    private fun snapshot(accounts: Collection<Account>): List<Account> {
        repeat(3) {
            try {
                return accounts.toList()
            } catch (_: ConcurrentModificationException) {
                // otro hilo cargó una cuenta: se vuelve a copiar
            }
        }
        return emptyList()
    }
}
