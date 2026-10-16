/*
Versión: 1.0.126-r99
Author: Demonis contributor
Script/File: SpellGradeRoublardRuntimeSelfTest.java
Descripción: Verifica el routage direct de 22 hechizos Roublard supportés por r94 y la no-regresión de hechizos Retro.
Ejecutar como: self-test Java
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight.spells

import feature.modernclass.combat.RoublardRuntimeCatalog
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("fight.spells.SpellGradeRoublardRuntimeSelfTest")

class SpellGradeRoublardRuntimeSelfTest private constructor() {
    companion object {
        private val ROUBLARD_ALIASES = intArrayOf(
                21001, 21003, 21005, 21007, 21009, 21011, 21013, 21015, 21017, 21019, 21021,
                21023, 21025, 21027, 21029, 21031, 21033, 21035, 21037, 21039, 21041, 21043
        )

        @JvmStatic
        fun main(args: Array<String>) {
            var supported = 0
            var guarded = 0
            for (alias in ROUBLARD_ALIASES) {
                require(SpellGrade.usesDemonisRoublardRuntime(alias)) { "Alias no enrutado : $alias" }
                if (RoublardRuntimeCatalog.isSupportedSpell(alias)) supported++ else guarded++
            }
            require(!SpellGrade.usesDemonisRoublardRuntime(3)) { "Un hechizo Retro no debe usar el runtime Roublard." }
            require(supported == 22) { "22 hechizos soportados esperados, recibido $supported" }
            require(guarded == 0) { "Ningún hechizo Roublard debe quedar protegido en r94, recibido $guarded" }
            log.info("R99_SPELLGRADE_ROUBLARD_ROUTE_OK aliases=22 supported=22 guarded=0 direct=1")
        }

        private fun require(condition: Boolean, message: () -> String) {
            if (!condition) throw IllegalStateException(message())
        }
    }
}
