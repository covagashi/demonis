/*
Versión: 1.0.121-r84
Author: Demonis contributor
Script/File: ModernSpellProgressionPolicy.java
Descripción: Centralise la progression Unity de 154 hechizos modernos retenidos y de sus alias a fin de prohibir toda gasto manual de puntos sobria estos hechizos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

object ModernSpellProgressionPolicy {
    @JvmStatic
    fun resolveSourceSpellId(spellId: Int): Int? {
        if (ModernSpellSourceCatalog.isInitialized() && ModernSpellSourceCatalog.isMappedDemonisSpellId(spellId)) {
            return spellId
        }
        if (ModernSpellLegacyBridgeCatalog.isInitialized()) {
            return ModernSpellLegacyBridgeCatalog.getSourceSpellId(spellId)
        }
        return null
    }

    @JvmStatic
    fun usesAutomaticRank(spellId: Int): Boolean {
        if (!ModernSpellRankCatalog.isInitialized()) {
            return false
        }
        val sourceSpellId = resolveSourceSpellId(spellId)
        return sourceSpellId != null && !ModernSpellRankCatalog.getRanksByDemonisSpellId(sourceSpellId).isEmpty()
    }

    @JvmStatic
    fun isLegacyAlias(spellId: Int): Boolean {
        return ModernSpellLegacyBridgeCatalog.isInitialized() && ModernSpellLegacyBridgeCatalog.isLegacySpellId(spellId)
    }

    @JvmStatic
    fun getActiveRank(spellId: Int, playerLevel: Int): ModernSpellRankCatalog.Rank? {
        val sourceSpellId = resolveSourceSpellId(spellId)
        return if (sourceSpellId == null) null else ModernSpellRankCatalog.getActiveRank(sourceSpellId, playerLevel)
    }

    @JvmStatic
    fun getNextUnlockLevel(spellId: Int, playerLevel: Int): Int? {
        val sourceSpellId = resolveSourceSpellId(spellId)
        return if (sourceSpellId == null) null else ModernSpellRankCatalog.getNextUnlockLevel(sourceSpellId, playerLevel)
    }

    @JvmStatic
    fun canSpendSpellPoints(spellId: Int): Boolean {
        return !usesAutomaticRank(spellId)
    }

    @JvmStatic
    fun canRefundSpellPoints(spellId: Int): Boolean {
        // Automatic ranks cost nothing, even when represented by a legacy alias.
        // Never infer un historical investment from the effective combate grado.
        return !usesAutomaticRank(spellId)
    }
}
