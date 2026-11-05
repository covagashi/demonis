package kernel

import org.slf4j.LoggerFactory

/**
 * Registro por categorías heredado de Demonis (`Logs/<categoría>/<fecha>.log`). Desde el sprint 41
 * cada categoría es un logger de logback y acaba en los ficheros JSON de `logback.xml`:
 * - `security.<categoría>` para lo que lleva IP o toca cuentas (conexiones por IP, comandos de
 *   administración, baneos): solo en `security-*.jsonl`.
 * - `game.legacy.<categoría>` en ERROR para los errores (`Error`, `getGE`, `WebHookFail`): van al
 *   log principal y cuentan en `pippop_log_events_total`.
 * - `audit.<categoría>` para el resto (objetos, ventas, oficios, chat): `audit-*.jsonl`.
 *
 * La API (`Logging.getInstance().write(categoría, texto)`) no cambia.
 */
class Logging {

    fun initialize() = Unit

    fun stop() = Unit

    fun write(name: String, arg0: String) {
        if (!USE_LOG) return
        val (logger, error) = route(name)
        val log = LoggerFactory.getLogger(logger)
        if (error) log.error(arg0) else log.info(arg0)
    }

    companion object {
        private val singleton = Logging()

        private val SECURITY = setOf("AccountIpConnect", "CommandAdmin", "BanFail")
        private val ERRORS = setOf("error", "getge", "webhookfail")

        @JvmField
        var USE_LOG = true

        @JvmStatic
        fun getInstance(): Logging {
            return singleton
        }

        /** Logger de logback de una categoría y si es un error. */
        fun route(name: String): Pair<String, Boolean> = when {
            name in SECURITY -> "security.$name" to false
            name.lowercase() in ERRORS -> "game.legacy.$name" to true
            else -> "audit.$name" to false
        }
    }
}
