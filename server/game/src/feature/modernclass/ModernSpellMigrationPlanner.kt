/*
Versión: 1.0.121-r45
Author: Demonis contributor
Script/File: ModernSpellMigrationPlanner.java
Descripción: Prepara sin mutation la migration de alias modernos legacy hacia los Ids DofusDB en calculant el rango Unity esperado, el próximo rellano, la conservation del acortado y el remboursement histórico posible.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

object ModernSpellMigrationPlanner {
    enum class Action {
        MIGRATE_ID_KEEP_SLOT,
        LOCK_UNTIL_LEVEL
    }

    @JvmStatic
    fun planLegacySpell(legacySpellId: Int, currentLegacyGrade: Int, currentSlot: Char, playerLevel: Int): Plan? {
        if (!ModernSpellSourceCatalog.isInitialized()
                || !ModernSpellRankCatalog.isInitialized()
                || !ModernSpellLegacyBridgeCatalog.isInitialized()) {
            throw IllegalStateException("Los catálogos modernos deben inicializarse antes de preparar una migración.")
        }
        if (currentLegacyGrade < 1) {
            throw IllegalArgumentException("El grado legacy debe ser superior o igual a 1.")
        }
        if (playerLevel < 1) {
            throw IllegalArgumentException("El nivel de personaje debe ser superior o igual a 1.")
        }

        val sourceSpellId = ModernSpellLegacyBridgeCatalog.getSourceSpellId(legacySpellId)
        if (sourceSpellId == null) {
            return null
        }

        val definition = ModernSpellSourceCatalog.getBySourceSpellId(sourceSpellId)
        if (definition == null) {
            throw IllegalStateException("Definición DofusDB ausente para el alias legacy " + legacySpellId + ".")
        }

        val ranks = ModernSpellRankCatalog.getRanksBySourceSpellId(sourceSpellId)
        if (ranks.isEmpty()) {
            throw IllegalStateException("Ningún rango DofusDB para el hechizo " + sourceSpellId + ".")
        }

        val activeRank = ModernSpellProgressionPolicy.getActiveRank(legacySpellId, playerLevel)
        val nextUnlockLevel = ModernSpellProgressionPolicy.getNextUnlockLevel(legacySpellId, playerLevel)
        val firstUnlockLevel = ranks.get(0).unlockLevel
        val refundableSpellPoints = getLegacyInvestmentCost(currentLegacyGrade)
        val action = if (activeRank == null) Action.LOCK_UNTIL_LEVEL else Action.MIGRATE_ID_KEEP_SLOT

        return Plan(
                legacySpellId,
                sourceSpellId,
                definition.demonisClassId,
                definition.sourcePosition,
                currentLegacyGrade,
                currentSlot,
                playerLevel,
                firstUnlockLevel,
                if (activeRank == null) null else activeRank.rankIndex,
                if (activeRank == null) null else activeRank.unlockLevel,
                nextUnlockLevel,
                refundableSpellPoints,
                action,
                definition.isRuntimeEnabled
        )
    }

    @JvmStatic
    fun getLegacyInvestmentCost(currentLegacyGrade: Int): Int {
        if (currentLegacyGrade < 1) {
            throw IllegalArgumentException("El grado legacy debe ser superior o igual a 1.")
        }
        var total = 0
        for (level in 1 until currentLegacyGrade) {
            total += level
        }
        return total
    }

    class Plan(val legacySpellId: Int, val sourceSpellId: Int, val demonisClassId: Int, val sourcePosition: Int,
               val currentLegacyGrade: Int, val currentSlot: Char, val playerLevel: Int, val firstUnlockLevel: Int,
               val activeRankIndex: Int?, val activeRankUnlockLevel: Int?, val nextUnlockLevel: Int?,
               val refundableSpellPoints: Int, val action: Action, val isRuntimeReady: Boolean) {
        val isUnlockedForPlayer: Boolean
            get() = activeRankIndex != null
    }
}
