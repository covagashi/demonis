package telemetry

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.AppenderBase
import java.util.concurrent.atomic.AtomicLong

/**
 * Appender de logback que solo cuenta eventos por nivel (sprint 41, T3): de ahí salen los errores
 * por minuto del tablero de salud (`rate(pippop_log_events_total{level="ERROR"}[5m])`). Se cuelga
 * del logger raíz en cada `logback.xml`.
 */
class LogEventCounter : AppenderBase<ILoggingEvent>() {

    override fun append(event: ILoggingEvent) {
        when (event.level.toInt()) {
            Level.ERROR_INT -> error.incrementAndGet()
            Level.WARN_INT -> warn.incrementAndGet()
            else -> Unit
        }
    }

    companion object {
        private val error = AtomicLong()
        private val warn = AtomicLong()

        fun snapshot(): Map<String, Long> = mapOf("ERROR" to error.get(), "WARN" to warn.get())
    }
}
