package org.starloco.locos.kernel

import org.slf4j.LoggerFactory

/**
 * Registro por categorías heredado de Demonis (`Logs/<categoría>/<fecha>`). Desde el sprint 41 cada
 * categoría es el logger `audit.<categoría>` de logback (`audit-login-*.jsonl`, ver `logback.xml`).
 * La API no cambia.
 */
class Logging {

    fun initialize() = Unit

    fun stop() = Unit

    fun write(name: String, arg0: String) {
        LoggerFactory.getLogger("audit.$name").info(arg0)
    }

    companion object {
        private val singleton = Logging()

        @JvmStatic
        fun getInstance(): Logging {
            return singleton
        }
    }
}
