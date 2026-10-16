/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellSourceCatalogSelfTest.java
Descripción: Verifica el contrato de 154 hechizos con 132 définitions Portal actives y 22 définitions Roublard históricos inchangées.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellSourceCatalogSelfTest")

object ModernSpellSourceCatalogSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val definitions = ArrayList<ModernSpellSourceCatalog.Definition>()
        var sequence = 100000
        var portal = 0
        var roublard = 0

        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            for (position in 1..ModernSpellSourceCatalog.EXPECTED_SPELLS_PER_CLASS) {
                val id = sequence++
                if (classId == ModernClassRegistry.ROUBLARD) {
                    definitions.add(ModernSpellSourceCatalog.Definition(id, id, classId, "Roublard",
                            ModernSpellSourceCatalog.SOURCE_VERSION, position,
                            ModernSpellSourceCatalog.SUPPORT_MAPPED_SOURCE_ID, false))
                    roublard++
                } else {
                    definitions.add(ModernSpellSourceCatalog.Definition(id, id, classId, "Classe " + classId,
                            "portal-r133-20260828", position, "R133_PORTAL_RUNTIME", true))
                    portal++
                }
            }
        }

        ModernSpellSourceCatalog.initialize(definitions)
        require(ModernSpellSourceCatalog.isInitialized(), "Catálogo fuente no inicializado.")
        require(ModernSpellSourceCatalog.size() == 154, "154 hechizos fuente esperados.")
        require(portal == 132, "132 hechizos Portal esperados.")
        require(roublard == 22, "22 hechizos Roublard esperados.")
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            require(ModernSpellSourceCatalog.getByClassId(classId).size == 22,
                    "22 hechizos esperados para la clase " + classId)
        }
        require(!ModernSpellSourceCatalog.isPortalManagedClass(ModernClassRegistry.ROUBLARD),
                "Le Roublard doit rester hors du contrat Portal r133.")
        for (classId in ModernClassRegistry.ZOBAL..ModernClassRegistry.FORGELANCE) {
            require(ModernSpellSourceCatalog.isPortalManagedClass(classId),
                    "Classe Portal r133 non reconnue : " + classId)
        }

        log.info("R133_SOURCE_CATALOG_OK spells=154 portal=132 roublard=22 classes=7 perClass=22")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
