/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: ModernClassesRuntimeAuditSelfTest.java
Descripción: Certifie el inventario y el routage exclusivo de 154 hechizos de siete clases modernos.
Run as: java -cp build/classes feature.modernclass.ModernClassesRuntimeAuditSelfTest
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor Demonis
*/
package feature.modernclass

import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernClassesRuntimeAuditSelfTest")

object ModernClassesRuntimeAuditSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val aliases = HashSet<Int>()
        val sources = HashSet<Int>()
        var total = 0
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            var count = 0
            for (alias in ModernSpellRegistry.getClassSpellIds(classId)) {
                val definition = ModernSpellRegistry.getDefinition(alias)
                require(definition != null, "Definición ausente : " + alias)
                require(aliases.add(alias), "Alias duplicado : " + alias)
                require(sources.add(definition!!.sourceSpellId), "Fuente duplicada : " + definition.sourceSpellId)
                require(ModernSpellRegistry.hasRuntimeRoute(alias), "Hechizo sin runtime : " + alias)
                require(alias / 1000 == classId, "Alias hors espace classe : " + alias + " / " + classId)
                count++
            }
            require(count == 22, "La classe " + classId + " expose " + count + " hechizos en lugar de 22.")
            total += count
            log.info("{}", className(classId) + " : 22 / 22 hechizos verificados")
        }
        require(total == 154 && ModernSpellRegistry.getDefinitions().size == 154, "Total moderno distinto de 154.")
        require("STEAMER_COMPAS_FALLBACK" == ModernSpellRegistry.runtimeRoute(23012), "Compás no usa su fallback aislado.")
        require("PORTAL_MATRIX" == ModernSpellRegistry.runtimeRoute(23026), "El resto del Steamer debe permanecer en Portal.")
        require("NONE" == ModernSpellRegistry.runtimeRoute(1), "Un hechizo Retro no debe ser enrutado moderno.")
        log.info("ModernClassesGlobal : 154 / 154 hechizos verificados")
        log.info("MODERN_CLASSES_1_7_0_RUNTIME_AUDIT_OK aliases=154 sources=154 routes=154")
    }

    private fun className(classId: Int): String {
        return when (classId) {
            21 -> "Roublard"
            22 -> "Zobal"
            23 -> "Steamer"
            24 -> "Eliotrope"
            25 -> "Huppermage"
            26 -> "Ouginak"
            27 -> "Forgelance"
            else -> "Classe-" + classId
        }
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
