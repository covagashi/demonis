/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellRankCatalog.kt
Descripción: Carga los rangos de 154 hechizos modernos y resuelve el grado actif sin imposer muy grados a los hechizos Portal que no en poseen physiquement que dos.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import java.util.Collections
import java.util.Comparator
import java.util.LinkedHashMap

object ModernSpellRankCatalog {
    const val TRIDENT_SOURCE_SPELL_ID = 23735

    @Volatile
    private var bySourceSpellId: Map<Int, List<Rank>> = Collections.emptyMap()

    @Volatile
    private var rankCount = 0

    @JvmStatic
    @Synchronized
    fun initialize(sourceRanks: Collection<Rank>?) {
        if (!ModernSpellSourceCatalog.isInitialized()) {
            throw IllegalStateException("El catálogo de hechizos modernos debe cargarse antes de los rangos.")
        }
        if (sourceRanks == null) {
            throw IllegalArgumentException("La lista de rangos modernos no puede ser nula.")
        }

        val ordered = ArrayList(sourceRanks)
        ordered.sortWith(Comparator.comparingInt<Rank> { it.sourceSpellId }.thenComparingInt { it.rankIndex })

        val grouped = LinkedHashMap<Int, MutableList<Rank>>()
        for (rank in ordered) {
            if (rank == null) {
                throw IllegalStateException("El catálogo de rangos contiene una entrada nula.")
            }
            if (ModernSpellSourceCatalog.getBySourceSpellId(rank.sourceSpellId) == null) {
                throw IllegalStateException("Rango huérfano para el hechizo moderno " + rank.sourceSpellId)
            }
            grouped.getOrPut(rank.sourceSpellId) { ArrayList() }.add(rank)
        }

        if (grouped.size != ModernSpellSourceCatalog.EXPECTED_SPELL_COUNT) {
            throw IllegalStateException("Cada hechizo moderno retenido debe tener al menos un rango : " + grouped.size + "/" + ModernSpellSourceCatalog.EXPECTED_SPELL_COUNT + ".")
        }

        val immutable = LinkedHashMap<Int, List<Rank>>()
        for (definition in ModernSpellSourceCatalog.getAll().values) {
            val ranks = grouped[definition.sourceSpellId]
            if (ranks == null || ranks.isEmpty()) {
                throw IllegalStateException("Ningún rango para el hechizo moderno " + definition.sourceSpellId)
            }
            val resolverRanks = ArrayList<ModernSpellRankResolver.RankDefinition>()
            for (index in ranks.indices) {
                val rank = ranks[index]
                if (rank.rankIndex != index) {
                    throw IllegalStateException("Índice de rango discontinuo para el hechizo " + rank.sourceSpellId + " : " + rank.rankIndex)
                }
                resolverRanks.add(rank.toResolverDefinition())
            }
            ModernSpellRankResolver.resolveRankIndex(Int.MAX_VALUE, resolverRanks)
            immutable[definition.sourceSpellId] = Collections.unmodifiableList(ArrayList(ranks))
        }

        bySourceSpellId = Collections.unmodifiableMap(immutable)
        rankCount = ordered.size
    }

    @JvmStatic
    fun isInitialized(): Boolean {
        return rankCount >= ModernSpellSourceCatalog.EXPECTED_SPELL_COUNT
                && bySourceSpellId.size == ModernSpellSourceCatalog.EXPECTED_SPELL_COUNT
    }

    @JvmStatic
    fun size(): Int {
        return rankCount
    }

    @JvmStatic
    fun getRanksBySourceSpellId(sourceSpellId: Int): List<Rank> {
        val ranks = bySourceSpellId[sourceSpellId]
        return ranks ?: Collections.emptyList()
    }

    @JvmStatic
    fun getRanksByDemonisSpellId(demonisSpellId: Int): List<Rank> {
        val definition = ModernSpellSourceCatalog.getByDemonisSpellId(demonisSpellId)
        return if (definition == null) Collections.emptyList() else getRanksBySourceSpellId(definition.sourceSpellId)
    }

    @JvmStatic
    fun getActiveRank(demonisSpellId: Int, playerLevel: Int): Rank? {
        val ranks = getRanksByDemonisSpellId(demonisSpellId)
        if (ranks.isEmpty()) {
            return null
        }
        val resolverRanks = toResolverDefinitions(ranks)
        val index = ModernSpellRankResolver.resolveRankIndex(playerLevel, resolverRanks)
        return if (index < 0) null else ranks[index]
    }

    @JvmStatic
    fun getNextUnlockLevel(demonisSpellId: Int, playerLevel: Int): Int? {
        val ranks = getRanksByDemonisSpellId(demonisSpellId)
        if (ranks.isEmpty()) {
            return null
        }
        return ModernSpellRankResolver.getNextUnlockLevel(playerLevel, toResolverDefinitions(ranks))
    }

    private fun toResolverDefinitions(ranks: List<Rank>): List<ModernSpellRankResolver.RankDefinition> {
        val result = ArrayList<ModernSpellRankResolver.RankDefinition>(ranks.size)
        for (rank in ranks) {
            result.add(rank.toResolverDefinition())
        }
        return result
    }

    class Rank(val sourceSpellId: Int, @get:JvmName("getRankIndexProp") val rankIndex: Int, val sourceSpellLevelId: Int, val unlockLevel: Int,
               val apCost: Int?, val rangeMin: Int?, val rangeMax: Int?, val criticalRate: String?,
               val castsPerTurn: Int?, val castsPerTarget: Int?, val cooldown: Int?,
               val lineOnly: Boolean?, val diagonalOnly: Boolean?, val lineOfSight: Boolean?, val modifiableRange: Boolean?) {

        fun getRankIndex(): Int {
            return rankIndex
        }

        fun toResolverDefinition(): ModernSpellRankResolver.RankDefinition {
            return ModernSpellRankResolver.RankDefinition(rankIndex, unlockLevel, sourceSpellLevelId)
        }
    }
}
