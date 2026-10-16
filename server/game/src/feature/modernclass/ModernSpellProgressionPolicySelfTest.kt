/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellProgressionPolicySelfTest.java
Descripción: Verifica la progression de grados con 154 hechizos y 427 rangos synthétiques, de hechizos voluntariamente limités a dos grados.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellProgressionPolicySelfTest")

object ModernSpellProgressionPolicySelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val fixture = ModernSpellR133TestFixtures.create()
        ModernSpellSourceCatalog.initialize(fixture.definitions)
        ModernSpellRankCatalog.initialize(fixture.ranks)
        ModernSpellLegacyBridgeCatalog.initialize(fixture.bridges)

        val threeGrade = fixture.bridges.get(0)
        val twoGrade = fixture.bridges.get(21)
        require(ModernSpellRankCatalog.size() == ModernSpellR133TestFixtures.EXPECTED_TOTAL_RANKS,
                "427 rangos sintéticos esperados.")
        require(ModernSpellProgressionPolicy.getActiveRank(threeGrade.legacySpellId, 65)!!.getRankIndex() == 0,
                "Rango 0 esperado antes del segundo umbral.")
        require(ModernSpellProgressionPolicy.getActiveRank(threeGrade.legacySpellId, 66)!!.getRankIndex() == 1,
                "Rango 1 esperado en el segundo umbral.")
        require(ModernSpellProgressionPolicy.getActiveRank(threeGrade.sourceSpellId, 132)!!.getRankIndex() == 2,
                "Rango 2 esperado para un hechizo de tres grados.")
        require(ModernSpellProgressionPolicy.getActiveRank(twoGrade.legacySpellId, 200)!!.getRankIndex() == 1,
                "El último grado de un hechizo de dos grados debe quedar como rango 1 sin crear rango 2.")
        require(!ModernSpellProgressionPolicy.canSpendSpellPoints(threeGrade.legacySpellId),
                "Los puntos de hechizo deben seguir gestionados por la política moderna.")
        log.info("R133_PROGRESSION_POLICY_OK spells=154 ranks=427 twoGradePolicy=OK")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
