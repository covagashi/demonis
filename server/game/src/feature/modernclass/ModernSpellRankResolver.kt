/*
Versión: 1.0.121-r43
Author: Demonis contributor
Script/File: ModernSpellRankResolver.kt
Descripción: Resuelve el rango effectif de un hechizo moderno a salir del nivel del personaje y de rellanos DofusDB, sin persister de apodo-grado Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.ArrayList
import java.util.Collections
import java.util.Comparator

object ModernSpellRankResolver {

    @JvmStatic
    fun resolveRankIndex(playerLevel: Int, sourceRanks: List<RankDefinition>): Int {
        val ranks = validateAndSort(sourceRanks)
        if (playerLevel < ranks[0].unlockLevel) return -1
        var active = 0
        for (i in 1 until ranks.size) {
            if (playerLevel < ranks[i].unlockLevel) break
            active = i
        }
        return active
    }

    @JvmStatic
    fun resolveActiveRank(playerLevel: Int, sourceRanks: List<RankDefinition>): RankDefinition? {
        val ranks = validateAndSort(sourceRanks)
        val index = resolveRankIndex(playerLevel, ranks)
        return if (index < 0) null else ranks[index]
    }

    @JvmStatic
    fun getNextUnlockLevel(playerLevel: Int, sourceRanks: List<RankDefinition>): Int? {
        val ranks = validateAndSort(sourceRanks)
        for (rank in ranks) {
            if (rank.unlockLevel > playerLevel) return rank.unlockLevel
        }
        return null
    }

    @JvmStatic
    fun isMaximumRank(playerLevel: Int, sourceRanks: List<RankDefinition>): Boolean {
        return getNextUnlockLevel(playerLevel, sourceRanks) == null && resolveRankIndex(playerLevel, sourceRanks) >= 0
    }

    private fun validateAndSort(sourceRanks: List<RankDefinition>?): List<RankDefinition> {
        if (sourceRanks == null || sourceRanks.isEmpty()) {
            throw IllegalArgumentException("Un hechizo moderno debe exponer al menos un rango.")
        }
        val ranks = ArrayList(sourceRanks)
        ranks.sortWith(Comparator.comparingInt<RankDefinition> { it.unlockLevel }.thenComparingInt { it.rankIndex })
        var previousLevel = -1
        var expectedIndex = 0
        for (rank in ranks) {
            if (rank == null) throw IllegalArgumentException("Un rango moderno no puede ser nulo.")
            if (rank.rankIndex != expectedIndex) {
                throw IllegalArgumentException("Index de rang moderne non continu : attendu " + expectedIndex + ", recibido " + rank.rankIndex)
            }
            if (rank.unlockLevel < 1 || rank.unlockLevel <= previousLevel) {
                throw IllegalArgumentException("Los niveles de desbloqueo modernos deben ser estrictamente crecientes y >= 1.")
            }
            previousLevel = rank.unlockLevel
            expectedIndex++
        }
        return Collections.unmodifiableList(ranks)
    }

    class RankDefinition(val rankIndex: Int, val unlockLevel: Int, val sourceSpellLevelId: Int)
}
