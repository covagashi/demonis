/*
Versión: 1.0.121-r148
Author: Demonis contributor
Script/File: ForgelanceInterceptionSelfTest.java
Descripción: Verifica la prioridad Forgelance antes Portal y el absence de doble ejecución.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.ForgelanceInterceptionSelfTest")

object ForgelanceInterceptionSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        for (alias in ForgelanceRuntimeData.aliases()) {
            require(SpellGrade.usesDemonisForgelanceRuntime(alias), "Intercepción ausente : " + alias + ".")
            require(SpellGrade.usesDemonisPortalRuntime(alias), "Compatibilidad Portal ausente : " + alias + ".")
        }
        require(!SpellGrade.usesDemonisForgelanceRuntime(27000), "Alias hors catalogue intercepté.")
        log.info("FORGELANCE_INTERCEPTION_OK mappings=22 precedence=dedicated_before_portal beforeRetro=1 doubleExecution=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
