/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: PortalRuntimeDataSelfTest.java
Descripción: Verifica el contrato 132 hechizos / 366 grados y los sentinelles oficio de la matriz Dofus Portal intégrée al runtime.
Ejecutar como: Herramienta de self-test servidor
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.PortalRuntimeDataSelfTest")

object PortalRuntimeDataSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require(PortalRuntimeData.spellCount() == 132, "132 hechizos Portal esperados")
        require(PortalRuntimeData.gradeCount() == 366, "366 grados Portal esperados")
        val byClass = PortalRuntimeData.gradesPerClass()
        for (classId in 22..27) {
            require(byClass[classId] == 61, "61 grados esperados para la clase " + classId)
        }
        val longView1 = PortalRuntimeData.rank(23026, 1)
        val longView2 = PortalRuntimeData.rank(23026, 2)
        val longView3 = PortalRuntimeData.rank(23026, 3)
        require(longView1 != null && longView1.apCost == 3 && longView1.rangeMax == 4 && longView1.criticalRate == 10 && longView1.castsPerTurn == 3,
                "Longue-vue rango 1 inválido")
        require(longView2 != null && longView2.unlockLevel == 66 && longView2.rangeMax == 5,
                "Longue-vue rango 2 inválido")
        require(longView3 != null && longView3.unlockLevel == 132 && longView3.rangeMax == 6,
                "Longue-vue rango 3 inválido")
        require(longView1!!.normalEffects.contains("15 à 17 dommages Eau")
                        && longView1.normalEffects.contains("Marée Basse :")
                        && longView1.normalEffects.contains("3 Portée")
                        && longView1.normalEffects.contains("Marée Haute :")
                        && longView1.normalEffects.contains("-2 PM"),
                "Longue-vue rango 1 no reproduce la centinela Portal")
        require(!containsAnyLongViewForbidden(longView1) && !containsAnyLongViewForbidden(longView2!!) && !containsAnyLongViewForbidden(longView3!!),
                "Catalejo contiene una mecánica histórica prohibida")
        log.info("PASS PortalRuntimeDataSelfTest spells=132 grades=366 classes=6 longue-vue=OK")
    }

    private fun containsAnyLongViewForbidden(data: PortalRuntimeData.RankData): Boolean {
        for (line in data.normalEffects) {
            val lower = PortalModernRuntimeCatalog.canonicalLine(line).lowercase()
            if (lower.contains("terre") || lower.contains("symétr") || lower.contains("fait avancer") || lower.contains("centre")) return true
        }
        return false
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
