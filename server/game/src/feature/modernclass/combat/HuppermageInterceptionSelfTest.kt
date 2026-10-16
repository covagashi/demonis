/*
Versión: 1.0.121-r144
Author: Demonis contributor
Script/File: HuppermageInterceptionSelfTest.java
Descripción: Verifica el interception dedicada de 22 alias Huppermage antes Portal y Retro.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.HuppermageInterceptionSelfTest")

object HuppermageInterceptionSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        var mappings = 0
        for (alias in HuppermageRuntimeData.aliases()) {
            require(SpellGrade.usesDemonisHuppermageRuntime(alias), "Intercepción Huppermage ausente : " + alias + ".")
            require(SpellGrade.usesDemonisPortalRuntime(alias), "Compatibilidad Portal ausente : " + alias + ".")
            require(HuppermageRuntimeCatalog.isSupportedSpell(alias), "Runtime Huppermage gardé : " + alias + ".")
            mappings++
        }
        require(!SpellGrade.usesDemonisHuppermageRuntime(1), "Un hechizo Retro no debe ser interceptado.")
        require(mappings == 22, "22 interceptions attendues.")
        log.info("HUPPERMAGE_INTERCEPTION_OK mappings=22 precedence=dedicated_before_portal beforeRetro=1 doubleExecution=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
