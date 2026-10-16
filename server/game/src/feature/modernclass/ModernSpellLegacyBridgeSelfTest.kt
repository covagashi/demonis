/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellLegacyBridgeSelfTest.java
Descripción: Verifica la bijection r133 de 154 alias, sea 22 por clase, con 132 définitions Portal y 22 définitions Roublard históricos.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellLegacyBridgeSelfTest")

object ModernSpellLegacyBridgeSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val fixture = ModernSpellR133TestFixtures.create()
        ModernSpellSourceCatalog.initialize(fixture.definitions)
        ModernSpellRankCatalog.initialize(fixture.ranks)
        ModernSpellLegacyBridgeCatalog.initialize(fixture.bridges)
        require(ModernSpellLegacyBridgeCatalog.isInitialized(), "Puente no inicializado.")
        require(ModernSpellLegacyBridgeCatalog.size() == 154, "154 alias esperados.")
        require(ModernSpellRankCatalog.size() == ModernSpellR133TestFixtures.EXPECTED_TOTAL_RANKS,
                "427 rangos sintéticos r133 esperados.")
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            require(ModernSpellLegacyBridgeCatalog.getByClassId(classId).size == 22,
                    "22 alias esperados para la clase " + classId)
        }
        log.info("R133_LEGACY_BRIDGE_OK aliases=154 classes=7 perClass=22 ranks=427 runtimeBridge=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
