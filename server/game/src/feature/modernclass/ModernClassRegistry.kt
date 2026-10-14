/*
Versión: 1.0.126-r99
Author: Demonis contributor
Script/File: ModernClassRegistry.java
Descripción: Centralise el registre de clases modernos, la progression Unity y la résolution de visuales jugadores certifiés.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import java.util.Collections
import java.util.LinkedHashMap

object ModernClassRegistry {
    const val ROUBLARD = 21
    const val ZOBAL = 22
    const val STEAMER = 23
    const val ELIOTROPE = 24
    const val HUPPERMAGE = 25
    const val OUGINAK = 26
    const val FORGELANCE = 27
    const val PROGRESSION_UNITY_AUTO_RANK = "UNITY_AUTO_RANK"

    private val EXPECTED_MODERN_IDS = intArrayOf(
        ROUBLARD, ZOBAL, STEAMER, ELIOTROPE, HUPPERMAGE, OUGINAK, FORGELANCE
    )
    @Volatile
    private var modernClasses: Map<Int, Definition> = emptyMap()

    @JvmStatic
    @Synchronized
    fun initialize(sourceDefinitions: Collection<Definition>?) {
        if (sourceDefinitions == null) {
            throw IllegalArgumentException("El registro moderno no puede inicializarse con una fuente nula.")
        }
        val ordered = ArrayList(sourceDefinitions)
        ordered.sortWith(compareBy<Definition> { it.displayOrder }.thenBy { it.demonisId })

        val definitions = LinkedHashMap<Int, Definition>()
        val sourceBreedOwners = LinkedHashMap<Int, Int>()
        for (definition in ordered) {
            if (!isExpectedModernClassId(definition.demonisId)) {
                throw IllegalStateException("Identifiant Demonis moderne inattendu : " + definition.demonisId)
            }
            if (!definition.isActive) {
                continue
            }
            if (PROGRESSION_UNITY_AUTO_RANK != definition.progressionModel) {
                throw IllegalStateException("Modelo de progresión moderno no soportado para " + definition.name + " : " + definition.progressionModel)
            }
            if (definitions.put(definition.demonisId, definition) != null) {
                throw IllegalStateException("Identificador de clase Demonis duplicado : " + definition.demonisId)
            }
            val previousBreed = sourceBreedOwners.put(definition.sourceBreedId, definition.demonisId)
            if (previousBreed != null) {
                throw IllegalStateException("Identificador de raza fuente duplicado : " + definition.sourceBreedId)
            }
        }
        if (definitions.size != EXPECTED_MODERN_IDS.size) {
            throw IllegalStateException("Le registre moderne doit contenir exactement sept classes actives, trouvé : " + definitions.size)
        }
        for (classId in EXPECTED_MODERN_IDS) {
            if (!definitions.containsKey(classId)) {
                throw IllegalStateException("Clase moderna obligatoria ausente del registro : " + classId)
            }
        }
        modernClasses = Collections.unmodifiableMap(definitions)
    }

    @JvmStatic
    fun isExpectedModernClassId(classId: Int): Boolean {
        for (expected in EXPECTED_MODERN_IDS) {
            if (expected == classId) return true
        }
        return false
    }

    @JvmStatic
    fun getExpectedModernClassIds(): IntArray {
        return EXPECTED_MODERN_IDS.clone()
    }

    @JvmStatic
    fun isPlayableClass(classId: Int): Boolean {
        return (classId in 1..12) || modernClasses.containsKey(classId)
    }

    @JvmStatic
    fun isModernClass(classId: Int): Boolean {
        return modernClasses.containsKey(classId)
    }

    @JvmStatic
    fun getPlayableClassIds(): IntArray {
        val result = IntArray(12 + modernClasses.size)
        for (i in 0 until 12) result[i] = i + 1
        var index = 12
        for (classId in modernClasses.keys) result[index++] = classId
        return result
    }

    @JvmStatic
    fun getModernClassIds(): IntArray {
        val result = IntArray(modernClasses.size)
        var index = 0
        for (classId in modernClasses.keys) result[index++] = classId
        return result
    }

    @JvmStatic
    fun getDefinition(classId: Int): Definition? {
        return modernClasses[classId]
    }

    @JvmStatic
    fun getVisualFallbackClassId(classId: Int): Int {
        val definition = modernClasses[classId]
        if (definition != null) return definition.visualFallbackClassId
        if (isExpectedModernClassId(classId)) {
            throw IllegalStateException("El registro moderno no está cargado para la clase Demonis " + classId + ".")
        }
        return classId
    }

    @JvmStatic
    fun getPlayerGfxId(classId: Int, sex: Int): Int {
        val fallbackGfxId = getVisualFallbackClassId(classId) * 10 + sex
        return ModernClassVisualRegistry.resolvePlayerGfxId(classId, sex, fallbackGfxId)
    }

    @JvmStatic
    fun getClassGfxId(classId: Int, variant: Int): Int {
        return getVisualFallbackClassId(classId) * 10 + variant
    }

    @JvmStatic
    fun getModernClasses(): Map<Int, Definition> {
        return modernClasses
    }

    class Definition(val demonisId: Int, val sourceBreedId: Int, name: String, assetKey: String,
                     val visualFallbackClassId: Int, mechanicKey: String, sourceProvider: String,
                     sourceVersion: String, sourceReferenceVersion: String, sourceUrl: String,
                     progressionModel: String, val isActive: Boolean, val displayOrder: Int, dataStatus: String,
                     boostVita: String, boostSage: String, boostForce: String, boostIntel: String,
                     boostChance: String, boostAgi: String) {
        val name: String = requireText(name, "name")
        val assetKey: String = requireText(assetKey, "assetKey")
        val mechanicKey: String = requireText(mechanicKey, "mechanicKey")
        val sourceProvider: String = requireText(sourceProvider, "sourceProvider")
        val sourceVersion: String = requireText(sourceVersion, "sourceVersion")
        val sourceReferenceVersion: String = requireText(sourceReferenceVersion, "sourceReferenceVersion")
        val sourceUrl: String = requireText(sourceUrl, "sourceUrl")
        val progressionModel: String = requireText(progressionModel, "progressionModel")
        val dataStatus: String = requireText(dataStatus, "dataStatus")
        val boostVita: String = requireText(boostVita, "boostVita")
        val boostSage: String = requireText(boostSage, "boostSage")
        val boostForce: String = requireText(boostForce, "boostForce")
        val boostIntel: String = requireText(boostIntel, "boostIntel")
        val boostChance: String = requireText(boostChance, "boostChance")
        val boostAgi: String = requireText(boostAgi, "boostAgi")

        private fun requireText(value: String?, field: String): String {
            if (value == null || value.trim().isEmpty()) {
                throw IllegalArgumentException("Champ moderne obligatoire vide : " + field)
            }
            return value
        }
    }
}
