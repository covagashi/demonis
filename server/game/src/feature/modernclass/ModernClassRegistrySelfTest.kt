/*
Versión: 1.0.121-r151
Author: Demonis contributor
Script/File: ModernClassRegistrySelfTest.java
Descripción: Verifica el registre moderno, los rellanos Retro équilibrés y los GFX jugadores Dofus 2.68 del checkpoint r151.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernClassRegistrySelfTest")

object ModernClassRegistrySelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val definitions = ArrayList<ModernClassRegistry.Definition>()
        definitions.add(def(21,13,"Roublard","roublard",4,"bombes",13))
        definitions.add(def(22,14,"Zobal","zobal",11,"masques",14))
        definitions.add(def(23,15,"Steamer","steamer",3,"tourelles",15))
        definitions.add(def(24,16,"Eliotrope","eliotrope",5,"portails",16))
        definitions.add(def(25,17,"Huppermage","huppermage",1,"etats-elementaires",17))
        definitions.add(def(26,18,"Ouginak","ouginak",6,"rage-proie",18))
        definitions.add(def(27,20,"Forgelance","forgelance",8,"lance",20))
        ModernClassRegistry.initialize(definitions)

        require(ModernClassRegistry.getPlayableClassIds().size == 19, "Le registre doit exposer 19 classes jouables.")
        require(ModernClassRegistry.getModernClasses().size == 7, "Le registre doit exposer exactement sept classes modernes.")
        for (definition in ModernClassRegistry.getModernClasses().values) {
            require(ModernClassRegistry.isModernClass(definition.demonisId), "Classe moderne non reconnue : " + definition.demonisId)
            val expectedMale = expectedGfx(definition.demonisId, 0)
            val expectedFemale = expectedGfx(definition.demonisId, 1)
            require(ModernClassRegistry.getPlayerGfxId(definition.demonisId, 0) == expectedMale,
                    "GFX masculino inválido para " + definition.name)
            require(ModernClassRegistry.getPlayerGfxId(definition.demonisId, 1) == expectedFemale,
                    "GFX femenino inválido para " + definition.name)
            require(ModernClassRegistry.PROGRESSION_UNITY_AUTO_RANK == definition.progressionModel,
                    "Progresión moderna inesperada para " + definition.name)
            require("0,1|50,2|150,3|250,4|350,5" == definition.boostForce,
                    "Umbrales Fuerza modernos inválidos para " + definition.name)
            require(definition.boostForce == definition.boostIntel
                            && definition.boostForce == definition.boostChance
                            && definition.boostForce == definition.boostAgi,
                    "Las cuatro curvas elementales deben permanecer equilibradas para " + definition.name)
        }
        log.info("MODERN_CLASS_REGISTRY_OK playable=19 modern=7 liveVisuals=7")
    }

    private fun expectedGfx(classId: Int, sex: Int): Int {
        return when (classId) {
            ModernClassRegistry.ROUBLARD -> if (sex == 1) 31407 else 31405
            ModernClassRegistry.ZOBAL -> if (sex == 1) 31438 else 31437
            ModernClassRegistry.STEAMER -> if (sex == 1) 31664 else 31663
            ModernClassRegistry.ELIOTROPE -> if (sex == 1) 33180 else 33179
            ModernClassRegistry.HUPPERMAGE -> if (sex == 1) 33286 else 33285
            ModernClassRegistry.OUGINAK -> if (sex == 1) 33499 else 33498
            ModernClassRegistry.FORGELANCE -> if (sex == 1) 33633 else 33221
            else -> throw IllegalArgumentException("Classe moderne inattendue : " + classId)
        }
    }

    private fun def(demonisId: Int, breedId: Int, name: String, asset: String,
                    fallback: Int, mechanic: String, order: Int): ModernClassRegistry.Definition {
        val elemental = "0,1|50,2|150,3|250,4|350,5"
        return ModernClassRegistry.Definition(demonisId, breedId, name, asset, fallback, mechanic,
                "DofusDB", "3.3.4.7-beta", "3.2.7.15",
                "https://dofusdb.fr/fr/database/breeds/" + breedId,
                ModernClassRegistry.PROGRESSION_UNITY_AUTO_RANK, true, order, "SOURCE_INDEXED",
                "0,1", "0,3", elemental, elemental, elemental, elemental)
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
