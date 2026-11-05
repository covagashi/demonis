package job

import client.Player
import game.GameMetrics
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.job")

/**
 * Telemetría de oficios (sprint 41, ampliación). Cada rechazo, fabricación y recolección deja una
 * línea en el log JSON del game (logger `game.job`, con `event`, `skill`, `reason` y el detalle
 * como pares clave-valor) y suma en `pippop_job_*_total`. Los rechazos van en WARN: son los clics
 * que no hacen nada en el cliente o que el servidor contesta con `EcEI`/`GA0`, y la herramienta
 * `tools/telemetria/resumen.mjs` los agrupa por motivo.
 */
object JobTelemetry {

    /** El servidor rechaza usar un recurso o taller (`DemonisJobs.refuse`) o una fabricación (`EcEI`). */
    fun rejected(player: Player?, event: String, skill: Int, reason: String, detail: Map<String, Any?> = emptyMap()) {
        GameMetrics.jobRejected.inc(reason)
        val b = who(log.atWarn(), player).addKeyValue("event", event).addKeyValue("skill", skill).addKeyValue("reason", reason)
        player?.let { b.addKeyValue("map", it.curMap?.id?.toInt()).addKeyValue("cell", it.curCell?.id?.toInt()) }
        for ((k, v) in detail) b.addKeyValue(k, v)
        b.log("oficio: {} rechazado ({})", event, reason)
    }

    fun crafted(player: Player?, skill: Int, templateId: Int, success: Boolean, repeat: Int, slots: Int) {
        GameMetrics.crafts.add(repeat.toDouble(), if (success) "ok" else "failed")
        who(log.atInfo(), player).addKeyValue("event", "craft").addKeyValue("skill", skill).addKeyValue("template", templateId)
            .addKeyValue("ok", success).addKeyValue("repeat", repeat).addKeyValue("slots", slots)
            .log("oficio: fabricación {} de {}", if (success) "correcta" else "fallida", templateId)
    }

    fun harvest(player: Player?, skill: Int, result: String, detail: Map<String, Any?> = emptyMap()) {
        GameMetrics.harvests.inc(result)
        val b = who(if (result == "ok") log.atInfo() else log.atWarn(), player)
            .addKeyValue("event", "harvest").addKeyValue("skill", skill).addKeyValue("result", result)
        for ((k, v) in detail) b.addKeyValue(k, v)
        b.log("oficio: recolección {}", result)
    }

    /**
     * Cuenta y personaje aunque no haya MDC: la fabricación corre en `TimerWaiter`, fuera del hilo
     * del paquete. Con MDC, el codificador se queda con el del MDC (es el mismo).
     */
    private fun who(b: org.slf4j.spi.LoggingEventBuilder, player: Player?): org.slf4j.spi.LoggingEventBuilder {
        if (player == null) return b
        return b.addKeyValue("player", player.getName()).addKeyValue("account", player.account?.name)
    }

    /** Mesa como `plantilla*cantidad,...` para ver qué receta mandó el cliente. */
    fun recipe(items: Map<Int, Int>): String = items.entries.sortedBy { it.key }.joinToString(",") { "${it.key}*${it.value}" }
}
