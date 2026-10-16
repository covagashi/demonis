/*
Versión: 1.0.121-r36
Author: Demonis contributor
Script/File: ModernSpellRankResolverSelfTest.java
Descripción: Verifica los mojones de résolution de rangos modernos, notablemente el caso 1 / 66 / 132 usado como escenario de referencia.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.Arrays
import java.util.List
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellRankResolverSelfTest")

object ModernSpellRankResolverSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val ranks = Arrays.asList(
                ModernSpellRankResolver.RankDefinition(0, 1, 1001),
                ModernSpellRankResolver.RankDefinition(1, 66, 1002),
                ModernSpellRankResolver.RankDefinition(2, 132, 1003)
        )
        assertEquals(-1, ModernSpellRankResolver.resolveRankIndex(0, ranks), "nivel 0")
        assertEquals(0, ModernSpellRankResolver.resolveRankIndex(1, ranks), "nivel 1")
        assertEquals(0, ModernSpellRankResolver.resolveRankIndex(65, ranks), "nivel 65")
        assertEquals(1, ModernSpellRankResolver.resolveRankIndex(66, ranks), "nivel 66")
        assertEquals(1, ModernSpellRankResolver.resolveRankIndex(131, ranks), "nivel 131")
        assertEquals(2, ModernSpellRankResolver.resolveRankIndex(132, ranks), "nivel 132")
        assertEquals(2, ModernSpellRankResolver.resolveRankIndex(200, ranks), "nivel 200")
        assertEquals(Integer.valueOf(66), ModernSpellRankResolver.getNextUnlockLevel(65, ranks), "próximo rango nivel 65")
        assertEquals(Integer.valueOf(132), ModernSpellRankResolver.getNextUnlockLevel(66, ranks), "próximo rango nivel 66")
        if (!ModernSpellRankResolver.isMaximumRank(200, ranks)) throw IllegalStateException("El rango máximo debería detectarse en el nivel 200.")
        log.info("ModernSpellRankResolverSelfTest OK - bornes 1/66/132 et rang maximum.")
    }

    private fun assertEquals(expected: Any?, actual: Any?, label: String) {
        if (if (expected == null) actual != null else expected != actual) {
            throw IllegalStateException(label + " : attendu=" + expected + ", recibido=" + actual)
        }
    }
}
