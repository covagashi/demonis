/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: PortalModernRuntimeCatalogSelfTest.java
Descripción: Verifica la couverture runtime de 132 hechizos y 366 grados Portal con fallback DofusDB limitado y adaptations logiques explícitamente autorizadas.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.LinkedHashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.PortalModernRuntimeCatalogSelfTest")

object PortalModernRuntimeCatalogSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require(PortalRuntimeData.spellCount() == 132, "132 hechizos Portal esperados.")
        require(PortalRuntimeData.gradeCount() == 366, "366 grados Portal esperados.")

        val spellsByClass = LinkedHashMap<Int, Int>()
        val gradesByClass = PortalRuntimeData.gradesPerClass()
        val lineClasses = LinkedHashMap<String, Int>()
        var normalLines = 0
        var criticalLines = 0
        var referenceOnly = 0

        for (alias in PortalRuntimeData.aliases()) {
            require(PortalModernRuntimeCatalog.isSupportedSpell(alias), "Alias Portal non routé : " + alias + ".")
            val classId = PortalRuntimeData.classId(alias)
            val spellCount = spellsByClass[classId]
            spellsByClass[classId] = if (spellCount == null) 1 else spellCount + 1

            var gradeCount = 0
            for (grade in 1..3) {
                val rank = PortalRuntimeData.rank(alias, grade)
                if (rank == null) continue
                gradeCount++
                for (line in rank.normalEffects) {
                    normalLines++
                    referenceOnly += checkLine(alias, grade, false, line, lineClasses)
                }
                for (line in rank.criticalEffects) {
                    criticalLines++
                    referenceOnly += checkLine(alias, grade, true, line, lineClasses)
                }
            }
            require(gradeCount == 2 || gradeCount == 3,
                    "Número de grados Portal inválido para " + alias + " : " + gradeCount + ".")
        }

        require(spellsByClass.size == 6, "6 classes Portal attendues.")
        for ((key, value) in spellsByClass) {
            require(value == 22, "22 hechizos esperados para la clase " + key + ".")
            require(gradesByClass[key] != null && gradesByClass[key] == 61,
                    "61 grados esperados para la clase " + key + ".")
        }

        require(referenceOnly == 0, "Ninguna línea Portal debe quedar en referencia sola tras el fallback autorizado.")

        log.info("R133_PORTAL_RUNTIME_COVERAGE_OK spells=132 grades=366 classes=6 perClass=22 gradesPerClass=61"
                + " normalLines=" + normalLines + " criticalLines=" + criticalLines
                + " referenceOnly=" + referenceOnly + " categories=" + lineClasses)
    }

    private fun checkLine(alias: Int, grade: Int, critical: Boolean, line: String, classes: MutableMap<String, Int>): Int {
        val classification = PortalModernRuntimeCatalog.classifyPortalLine(line)
        require("UNCLASSIFIED" != classification,
                "Ligne Portal non classée : alias=" + alias + " grade=" + grade + " critical=" + critical + " line=" + line + ".")
        val count = classes[classification]
        classes[classification] = if (count == null) 1 else count + 1
        return if ("PORTAL_REFERENCE_ONLY" == classification) 1 else 0
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
