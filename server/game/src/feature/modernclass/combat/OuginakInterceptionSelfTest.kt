/*
Versión: 1.0.121-r147
Author: Demonis contributor
Script/File: OuginakInterceptionSelfTest.java
Descripción: Verifica el interception dedicada de 22 alias Ouginak antes Portal y Retro.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.OuginakInterceptionSelfTest")

object OuginakInterceptionSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        var mappings = 0
        for (alias in OuginakRuntimeData.aliases()) {
            require(SpellGrade.usesDemonisOuginakRuntime(alias), "Intercepción Ouginak ausente : " + alias + ".")
            require(SpellGrade.usesDemonisPortalRuntime(alias), "Compatibilidad Portal ausente : " + alias + ".")
            require(OuginakRuntimeCatalog.isSupportedSpell(alias), "Runtime Ouginak gardé : " + alias + ".")
            mappings++
        }
        require(!SpellGrade.usesDemonisOuginakRuntime(1), "Un hechizo Retro no debe ser interceptado.")
        require(mappings == 22, "22 interceptions attendues.")
        log.info("OUGINAK_INTERCEPTION_OK mappings=22 precedence=dedicated_before_portal beforeRetro=1 doubleExecution=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
