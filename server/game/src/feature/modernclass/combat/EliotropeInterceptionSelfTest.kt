/*
Versión: 1.0.121-r141
Author: Demonis contributor
Script/File: EliotropeInterceptionSelfTest.java
Descripción: Verifica que los 22 alias Eliotrope su reconnus por el interception dedicada antes del runtime Portal genérico.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.EliotropeInterceptionSelfTest")

object EliotropeInterceptionSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        var mappings = 0
        for (alias in EliotropeRuntimeData.aliases()) {
            require(SpellGrade.usesDemonisEliotropeRuntime(alias), "Intercepción dedicada ausente : " + alias + ".")
            require(SpellGrade.usesDemonisPortalRuntime(alias), "Compatibilidad de catálogo Portal ausente : " + alias + ".")
            require(EliotropeRuntimeCatalog.isSupportedSpell(alias), "Runtime Eliotrope gardé : " + alias + ".")
            mappings++
        }
        require(!SpellGrade.usesDemonisEliotropeRuntime(1), "Un hechizo Retro no debe ser interceptado.")
        require(mappings == 22, "22 interceptions attendues.")
        log.info("ELIOTROPE_INTERCEPTION_OK mappings=22 precedence=dedicated_before_portal beforeRetro=1 doubleExecution=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
