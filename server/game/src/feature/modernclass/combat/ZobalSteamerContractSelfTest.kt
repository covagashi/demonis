/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: ZobalSteamerContractSelfTest.java
Descripción: Verifica los contratos de máscara Zobal y el fallback aislado de Compas.
Run as: java -cp build/classes feature.modernclass.combat.ZobalSteamerContractSelfTest
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor Demonis
*/
package feature.modernclass.combat

import feature.modernclass.ModernClassEffectRegistry
import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.ZobalSteamerContractSelfTest")

object ZobalSteamerContractSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require(PortalModernRuntimeCatalog.isZobalMaskSpell(22009), "Masque Intrépide non reconnu.")
        require(PortalModernRuntimeCatalog.isZobalMaskSpell(22015), "Masque Pleutre non reconnu.")
        require(PortalModernRuntimeCatalog.isZobalMaskSpell(22019), "Masque Psychopathe non reconnu.")
        require(PortalModernRuntimeCatalog.zobalMaskState(22009) == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE,
                "Estado Intrépido incoherente.")
        require(PortalModernRuntimeCatalog.zobalMaskState(22015) == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE,
                "Estado Pleutre incoherente.")
        require(PortalModernRuntimeCatalog.zobalMaskState(22019) == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE,
                "Estado Psicópata incoherente.")
        require(PortalModernRuntimeCatalog.requiredZobalMask(22001) == -1, "Brincadeira doit accepter Intrépide ou Pleutre.")
        require(PortalModernRuntimeCatalog.requiredZobalMask(22011) == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE,
                "Plastron doit exiger Intrépide.")
        require(PortalModernRuntimeCatalog.requiredZobalMask(22021) == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE,
                "Furia doit exiger Psychopathe.")
        require(PortalModernRuntimeCatalog.isSteamerSummonSpell(23025)
                        && PortalModernRuntimeCatalog.isSteamerSummonSpell(23022)
                        && PortalModernRuntimeCatalog.isSteamerSummonSpell(23041),
                "Las tres invocaciones Steamer no están bloqueadas sobre una celda libre.")

        val portalCompas = PortalRuntimeData.rank(SteamerRuntimeCatalog.COMPAS, 1)
        val fallbackCompas = SteamerRuntimeData.rank(SteamerRuntimeCatalog.COMPAS, 1)
        require(portalCompas != null && portalCompas.normalEffects.isEmpty(), "La laguna Portal de Compás ha cambiado : reauditar el fallback.")
        require(fallbackCompas != null && fallbackCompas.firstEffect(138, false) != null,
                "El fallback Compás no posee su bonus de potencia.")
        require(SpellGrade.usesDemonisSteamerFallbackRuntime(SteamerRuntimeCatalog.COMPAS), "Compás no es interceptado.")
        require(!SpellGrade.usesDemonisSteamerFallbackRuntime(23026), "Le fallback ne doit pas capturer Longue-vue.")
        log.info("ZOBAL_STEAMER_1_7_0_CONTRACT_OK masks=3 restrictions=3 summons=3 compas=fallback-isolated")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
