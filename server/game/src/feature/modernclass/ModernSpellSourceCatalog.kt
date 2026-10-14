/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellSourceCatalog.kt
Descripción: Centralise los 154 définitions modernos y válido 132 hechizos Dofus Portal para los seis clases reconstruites todo en préservant los 22 hechizos Roublard.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import java.util.Collections
import java.util.Comparator
import java.util.LinkedHashMap

object ModernSpellSourceCatalog {
    /*
     * El contrato histórico  subsiste que para el Roublard, voluntariamente fuera de perímetro.
     * Los seis otros clases deben provenir del catálogo Portal r133 con runtime actif.
     */
    const val SOURCE_VERSION = "3.3.4.7-beta"
    const val SUPPORT_MAPPED_SOURCE_ID = "MAPPED_SOURCE_ID"
    const val PORTAL_SOURCE_VERSION_PREFIX = "portal-"
    const val PORTAL_SUPPORT_MARKER = "PORTAL_RUNTIME"
    const val EXPECTED_CLASS_COUNT = 7
    const val EXPECTED_SPELLS_PER_CLASS = 22
    const val EXPECTED_SPELL_COUNT = 154

    @Volatile
    private var bySourceSpellId: Map<Int, Definition> = Collections.emptyMap()

    @Volatile
    private var byDemonisSpellId: Map<Int, Definition> = Collections.emptyMap()

    @Volatile
    private var byClassId: Map<Int, List<Definition>> = Collections.emptyMap()

    @JvmStatic
    @Synchronized
    fun initialize(sourceDefinitions: Collection<Definition>?) {
        if (sourceDefinitions == null) {
            throw IllegalArgumentException("El catálogo fuente moderno no puede inicializarse con una fuente nula.")
        }

        val ordered = ArrayList(sourceDefinitions)
        ordered.sortWith(Comparator.comparingInt<Definition> { it.demonisClassId }
                .thenComparingInt { it.sourcePosition }
                .thenComparingInt { it.sourceSpellId })

        val sourceIndex = LinkedHashMap<Int, Definition>()
        val demonisIndex = LinkedHashMap<Int, Definition>()
        val classIndex = LinkedHashMap<Int, MutableList<Definition>>()

        for (definition in ordered) {
            validateDefinition(definition)
            if (sourceIndex.put(definition.sourceSpellId, definition) != null) {
                throw IllegalStateException("Identificador fuente duplicado : " + definition.sourceSpellId)
            }
            if (demonisIndex.put(definition.demonisSpellId!!, definition) != null) {
                throw IllegalStateException("Identificador de hechizo Demonis moderno duplicado : " + definition.demonisSpellId)
            }
            classIndex.getOrPut(definition.demonisClassId) { ArrayList() }.add(definition)
        }

        if (sourceIndex.size != EXPECTED_SPELL_COUNT) {
            throw IllegalStateException("El catálogo fuente moderno debe contener exactamente 154 hechizos, encontrado : " + sourceIndex.size)
        }
        if (classIndex.size != EXPECTED_CLASS_COUNT) {
            throw IllegalStateException("El catálogo fuente moderno debe cubrir exactamente siete clases, encontrado : " + classIndex.size)
        }

        val immutableByClass = LinkedHashMap<Int, List<Definition>>()
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            val definitions = classIndex[classId]
            if (definitions == null) {
                throw IllegalStateException("Clase moderna ausente del catálogo fuente : " + classId)
            }
            if (definitions.size != EXPECTED_SPELLS_PER_CLASS) {
                throw IllegalStateException("La classe moderne " + classId + " debe contener 22 hechizos fuente, encontrado : " + definitions.size)
            }
            for (index in definitions.indices) {
                val expectedPosition = index + 1
                if (definitions[index].sourcePosition != expectedPosition) {
                    throw IllegalStateException("Posición fuente discontinua para la clase " + classId + " : attendu " + expectedPosition + ", recibido " + definitions[index].sourcePosition)
                }
            }
            immutableByClass[classId] = Collections.unmodifiableList(ArrayList(definitions))
        }

        bySourceSpellId = Collections.unmodifiableMap(LinkedHashMap(sourceIndex))
        byDemonisSpellId = Collections.unmodifiableMap(LinkedHashMap(demonisIndex))
        byClassId = Collections.unmodifiableMap(immutableByClass)
    }

    private fun validateDefinition(definition: Definition?) {
        if (definition == null) {
            throw IllegalStateException("El catálogo fuente moderno contiene una definición nula.")
        }
        if (!ModernClassRegistry.isExpectedModernClassId(definition.demonisClassId)) {
            throw IllegalStateException("Classe Demonis moderne inattendue : " + definition.demonisClassId)
        }
        if (definition.sourceSpellId <= 0) {
            throw IllegalStateException("Identificador fuente inválido : " + definition.sourceSpellId)
        }
        if (definition.demonisSpellId == null || definition.demonisSpellId <= 0) {
            throw IllegalStateException("Mapeo Demonis ausente para el hechizo fuente " + definition.sourceSpellId)
        }
        if (definition.demonisSpellId != definition.sourceSpellId) {
            throw IllegalStateException("El contrato moderno impone un mapeo fuente/Demonis 1:1 para el hechizo " + definition.sourceSpellId)
        }
        if (definition.sourcePosition < 1 || definition.sourcePosition > EXPECTED_SPELLS_PER_CLASS) {
            throw IllegalStateException("Posición fuente inválida para " + definition.sourceSpellId + " : " + definition.sourcePosition)
        }

        if (isPortalManagedClass(definition.demonisClassId)) {
            validatePortalDefinition(definition)
        } else {
            validateUnchangedDefinition(definition)
        }
    }

    private fun validatePortalDefinition(definition: Definition) {
        val version = definition.sourceVersion
        val status = definition.supportStatus
        if (version == null || !version.startsWith(PORTAL_SOURCE_VERSION_PREFIX)) {
            throw IllegalStateException("Versión Portal esperada para el hechizo " + definition.sourceSpellId + " : " + version)
        }
        if (status == null || !status.contains(PORTAL_SUPPORT_MARKER)) {
            throw IllegalStateException("Estado Portal esperado para el hechizo " + definition.sourceSpellId + " : " + status)
        }
        if (!definition.isRuntimeEnabled) {
            throw IllegalStateException("El runtime Portal debe estar activo para el hechizo " + definition.sourceSpellId)
        }
    }

    private fun validateUnchangedDefinition(definition: Definition) {
        if (SOURCE_VERSION != definition.sourceVersion) {
            throw IllegalStateException("Versión histórica inesperada para la clase fuera de perímetro " + definition.demonisClassId + " / hechizo " + definition.sourceSpellId)
        }
        if (SUPPORT_MAPPED_SOURCE_ID != definition.supportStatus) {
            throw IllegalStateException("Estado histórico inesperado para la clase fuera de perímetro " + definition.demonisClassId + " / hechizo " + definition.sourceSpellId)
        }
        if (definition.isRuntimeEnabled) {
            throw IllegalStateException("El runtime histórico debe permanecer desactivado fuera de perímetro para el hechizo " + definition.sourceSpellId)
        }
    }

    @JvmStatic
    fun isPortalManagedClass(classId: Int): Boolean {
        return (classId == ModernClassRegistry.ZOBAL
                || classId == ModernClassRegistry.STEAMER
                || classId == ModernClassRegistry.ELIOTROPE
                || classId == ModernClassRegistry.HUPPERMAGE
                || classId == ModernClassRegistry.OUGINAK
                || classId == ModernClassRegistry.FORGELANCE)
    }

    @JvmStatic
    fun size(): Int {
        return bySourceSpellId.size
    }

    @JvmStatic
    fun isInitialized(): Boolean {
        return size() == EXPECTED_SPELL_COUNT
    }

    @JvmStatic
    fun getBySourceSpellId(sourceSpellId: Int): Definition? {
        return bySourceSpellId[sourceSpellId]
    }

    @JvmStatic
    fun getByDemonisSpellId(demonisSpellId: Int): Definition? {
        return byDemonisSpellId[demonisSpellId]
    }

    @JvmStatic
    fun isMappedDemonisSpellId(demonisSpellId: Int): Boolean {
        return byDemonisSpellId.containsKey(demonisSpellId)
    }

    @JvmStatic
    fun getByClassId(classId: Int): List<Definition> {
        val definitions = byClassId[classId]
        return definitions ?: Collections.emptyList()
    }

    @JvmStatic
    fun getAll(): Map<Int, Definition> {
        return bySourceSpellId
    }

    class Definition(val sourceSpellId: Int, val demonisSpellId: Int?, val demonisClassId: Int, val className: String?,
                     val sourceVersion: String?, val sourcePosition: Int, val supportStatus: String?, val isRuntimeEnabled: Boolean)
}
