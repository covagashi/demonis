/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellR133TestFixtures.java
Descripción: Provee un catálogo synthétique respectant el contrato r133 de 154 hechizos, 427 rangos y 154 bridges para los self-tests fuera de línea.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList

object ModernSpellR133TestFixtures {
    const val EXPECTED_TOTAL_RANKS = 427

    @JvmStatic
    fun create(): Fixture {
        val definitions = ArrayList<ModernSpellSourceCatalog.Definition>()
        val ranks = ArrayList<ModernSpellRankCatalog.Rank>()
        val bridges = ArrayList<ModernSpellLegacyBridgeCatalog.Entry>()
        var source = 100000

        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            for (position in 1..ModernSpellSourceCatalog.EXPECTED_SPELLS_PER_CLASS) {
                val sourceId = source++
                val alias = classId * 1000 + (position * 2 - 1)
                val roublard = classId == ModernClassRegistry.ROUBLARD
                definitions.add(ModernSpellSourceCatalog.Definition(
                        sourceId,
                        sourceId,
                        classId,
                        if (roublard) "Roublard" else "Classe " + classId,
                        if (roublard) ModernSpellSourceCatalog.SOURCE_VERSION else "portal-r133-20260828",
                        position,
                        if (roublard) ModernSpellSourceCatalog.SUPPORT_MAPPED_SOURCE_ID else "R133_PORTAL_RUNTIME",
                        !roublard))

                ranks.add(rank(sourceId, 0, 1))
                ranks.add(rank(sourceId, 1, 66))
                if (position <= 17) {
                    ranks.add(rank(sourceId, 2, 132))
                }
                bridges.add(ModernSpellLegacyBridgeCatalog.Entry(
                        alias, sourceId, classId, position, ModernSpellLegacyBridgeCatalog.BRIDGE_STATUS, false))
            }
        }
        return Fixture(definitions, ranks, bridges)
    }

    private fun rank(sourceId: Int, index: Int, unlockLevel: Int): ModernSpellRankCatalog.Rank {
        return ModernSpellRankCatalog.Rank(sourceId, index, sourceId * 10 + index, unlockLevel,
                3, 1, 6, "10", 2, null, null, null, null, null, null)
    }

    class Fixture(val definitions: List<ModernSpellSourceCatalog.Definition>,
                  val ranks: List<ModernSpellRankCatalog.Rank>,
                  val bridges: List<ModernSpellLegacyBridgeCatalog.Entry>)
}
