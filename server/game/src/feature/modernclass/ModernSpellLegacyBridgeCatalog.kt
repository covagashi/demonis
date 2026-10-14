/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellLegacyBridgeCatalog.kt
Descripción: Centralise la bijection de 154 alias Demonis hacia los identificadores internes estables de 154 définitions modernos.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import java.util.Collections
import java.util.Comparator
import java.util.LinkedHashMap

object ModernSpellLegacyBridgeCatalog {
    const val EXPECTED_ALIAS_COUNT = 154
    const val BRIDGE_STATUS = "LEGACY_ALIAS_ONLY"

    @Volatile
    private var byLegacySpellId: Map<Int, Entry> = Collections.emptyMap()

    @Volatile
    private var bySourceSpellId: Map<Int, Entry> = Collections.emptyMap()

    @Volatile
    private var byClassId: Map<Int, List<Entry>> = Collections.emptyMap()

    @JvmStatic
    @Synchronized
    fun initialize(sourceEntries: Collection<Entry>?) {
        if (!ModernSpellSourceCatalog.isInitialized()) {
            throw IllegalStateException("El catálogo fuente moderno debe inicializarse antes del puente legacy.")
        }
        if (!ModernSpellRankCatalog.isInitialized()) {
            throw IllegalStateException("El catálogo de rangos modernos debe inicializarse antes del puente legacy.")
        }
        if (sourceEntries == null) {
            throw IllegalArgumentException("El puente legacy no puede inicializarse con una fuente nula.")
        }

        val ordered = ArrayList(sourceEntries)
        ordered.sortWith(Comparator.comparingInt<Entry> { it.demonisClassId }.thenComparingInt { it.sourcePosition })

        val legacyIndex = LinkedHashMap<Int, Entry>()
        val sourceIndex = LinkedHashMap<Int, Entry>()
        val classIndex = LinkedHashMap<Int, MutableList<Entry>>()

        for (entry in ordered) {
            validateEntry(entry)
            if (legacyIndex.put(entry.legacySpellId, entry) != null) {
                throw IllegalStateException("ID legacy moderne dupliqué : " + entry.legacySpellId)
            }
            if (sourceIndex.put(entry.sourceSpellId, entry) != null) {
                throw IllegalStateException("Identificador interno moderno duplicado en el puente legacy : " + entry.sourceSpellId)
            }
            classIndex.getOrPut(entry.demonisClassId) { ArrayList() }.add(entry)
        }

        if (legacyIndex.size != EXPECTED_ALIAS_COUNT || sourceIndex.size != EXPECTED_ALIAS_COUNT) {
            throw IllegalStateException("Le pont legacy doit contenir exactement 154 correspondances.")
        }

        val immutableByClass = LinkedHashMap<Int, List<Entry>>()
        for (classId in ModernClassRegistry.getExpectedModernClassIds()) {
            val entries = classIndex[classId]
            if (entries == null || entries.size != ModernSpellSourceCatalog.EXPECTED_SPELLS_PER_CLASS) {
                throw IllegalStateException("La classe moderne " + classId + " doit exposer 22 correspondances legacy.")
            }
            for (index in entries.indices) {
                val expectedPosition = index + 1
                if (entries[index].sourcePosition != expectedPosition) {
                    throw IllegalStateException("Posición legacy discontinua para la clase " + classId + ".")
                }
            }
            immutableByClass[classId] = Collections.unmodifiableList(ArrayList(entries))
        }

        byLegacySpellId = Collections.unmodifiableMap(LinkedHashMap(legacyIndex))
        bySourceSpellId = Collections.unmodifiableMap(LinkedHashMap(sourceIndex))
        byClassId = Collections.unmodifiableMap(immutableByClass)
    }

    private fun validateEntry(entry: Entry?) {
        if (entry == null) {
            throw IllegalStateException("El puente legacy contiene una entrada nula.")
        }
        if (!ModernClassRegistry.isExpectedModernClassId(entry.demonisClassId)) {
            throw IllegalStateException("Clase moderna inesperada en el puente : " + entry.demonisClassId)
        }
        if (entry.sourcePosition < 1 || entry.sourcePosition > ModernSpellSourceCatalog.EXPECTED_SPELLS_PER_CLASS) {
            throw IllegalStateException("Posición fuente inválida : " + entry.sourcePosition)
        }
        val legacyMin = entry.demonisClassId * 1000 + 1
        val legacyMax = entry.demonisClassId * 1000 + 44
        if (entry.legacySpellId < legacyMin || entry.legacySpellId > legacyMax) {
            throw IllegalStateException("ID legacy hors plage de la classe " + entry.demonisClassId + " : " + entry.legacySpellId)
        }
        val definition = ModernSpellSourceCatalog.getBySourceSpellId(entry.sourceSpellId)
        if (definition == null) {
            throw IllegalStateException("Definición moderna ausente del catálogo fuente : " + entry.sourceSpellId)
        }
        if (definition.demonisClassId != entry.demonisClassId || definition.sourcePosition != entry.sourcePosition) {
            throw IllegalStateException("El puente legacy no corresponde a la clase/posición de la definición moderna para " + entry.sourceSpellId)
        }
        if (BRIDGE_STATUS != entry.bridgeStatus) {
            throw IllegalStateException("Statut de pont inattendu : " + entry.bridgeStatus)
        }
        if (entry.isRuntimeEnabled) {
            throw IllegalStateException("El puente moderno no debe activar el runtime de combate : " + entry.legacySpellId)
        }
    }

    @JvmStatic
    fun isInitialized(): Boolean {
        return byLegacySpellId.size == EXPECTED_ALIAS_COUNT && bySourceSpellId.size == EXPECTED_ALIAS_COUNT
    }

    @JvmStatic
    fun size(): Int {
        return byLegacySpellId.size
    }

    @JvmStatic
    fun isLegacySpellId(spellId: Int): Boolean {
        return byLegacySpellId.containsKey(spellId)
    }

    @JvmStatic
    fun getSourceSpellId(legacySpellId: Int): Int? {
        val entry = byLegacySpellId[legacySpellId]
        return entry?.sourceSpellId
    }

    @JvmStatic
    fun getLegacySpellId(sourceSpellId: Int): Int? {
        val entry = bySourceSpellId[sourceSpellId]
        return entry?.legacySpellId
    }

    @JvmStatic
    fun getByClassId(classId: Int): List<Entry> {
        val entries = byClassId[classId]
        return entries ?: Collections.emptyList()
    }

    class Entry(val legacySpellId: Int, val sourceSpellId: Int, val demonisClassId: Int, val sourcePosition: Int,
                val bridgeStatus: String?, val isRuntimeEnabled: Boolean)
}
