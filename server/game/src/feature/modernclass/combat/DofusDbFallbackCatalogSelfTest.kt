/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: DofusDbFallbackCatalogSelfTest.java
Descripción: Verifica los valores DofusDB usadas exclusivement como fallback para los définitions Portal incomplètes autorizadas en r133.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.DofusDbFallbackCatalogSelfTest")

object DofusDbFallbackCatalogSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require("3.3.4.7-beta" == DofusDbFallbackCatalog.SOURCE_VERSION, "Version DofusDB fallback inattendue.")
        require(DofusDbFallbackCatalog.preyHealPercent(1) == 15, "Proie grade 1 doit soigner 15%.")
        require(DofusDbFallbackCatalog.preyHealPercent(2) == 20, "Proie grade 2 doit soigner 20%.")
        require(DofusDbFallbackCatalog.preyHealPercent(3) == 25, "Proie grade 3 doit soigner 25%.")
        require(DofusDbFallbackCatalog.baseDamageBonus(26032, 1) == 4 && DofusDbFallbackCatalog.baseDamageBonus(26032, 3) == 6,
                "Os à Moelle debe usar el bonus DofusDB 4/5/6.")
        require(DofusDbFallbackCatalog.baseDamageBonus(26012, 1) == 4 && DofusDbFallbackCatalog.baseDamageBonus(26012, 3) == 6,
                "Carcasse debe usar el bonus DofusDB 4/5/6.")
        require(DofusDbFallbackCatalog.baseDamageBonus(27021, 1) == 3 && DofusDbFallbackCatalog.baseDamageBonus(27021, 3) == 5,
                "Lance à Incendie debe usar el bonus DofusDB 3/4/5.")
        require(DofusDbFallbackCatalog.baseDamageBonus(27028, 1) == 8 && DofusDbFallbackCatalog.baseDamageBonus(27028, 3) == 12,
                "Muspel debe usar el bonus DofusDB 8/10/12.")
        require(DofusDbFallbackCatalog.eclipseDamageMin(1) == 54 && DofusDbFallbackCatalog.eclipseDamageMax(1) == 61,
                "Disque de Sigel grade 1 incorrect.")
        require(DofusDbFallbackCatalog.eclipseDamageMin(2) == 67 && DofusDbFallbackCatalog.eclipseDamageMax(2) == 76,
                "Disque de Sigel grade 2 incorrect.")

        val eauFeu = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_WATER_STATE, DofusDbFallbackCatalog.HUPPER_FIRE_STATE)
        val feuAir = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_FIRE_STATE, DofusDbFallbackCatalog.HUPPER_AIR_STATE)
        val terreEau = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_EARTH_STATE, DofusDbFallbackCatalog.HUPPER_WATER_STATE)
        val airTerre = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_AIR_STATE, DofusDbFallbackCatalog.HUPPER_EARTH_STATE)
        val eauAir = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_WATER_STATE, DofusDbFallbackCatalog.HUPPER_AIR_STATE)
        val terreFeu = DofusDbFallbackCatalog.hupperCombination(
                DofusDbFallbackCatalog.HUPPER_EARTH_STATE, DofusDbFallbackCatalog.HUPPER_FIRE_STATE)
        require(eauFeu != null && eauFeu.targetValue == -60, "Ébullition DofusDB incorrecte.")
        require(feuAir != null && feuAir.targetValue == -2, "Carbonisation DofusDB incorrecte.")
        require(terreEau != null && terreEau.targetValue == -3, "Enlisement DofusDB incorrect.")
        require(airTerre != null && airTerre.targetValue == -3, "Assèchement DofusDB incorrecto.")
        require(eauAir != null && eauAir.targetValue == -15, "Cristallisation DofusDB incorrecte.")
        require(terreFeu != null && terreFeu.targetValue == 115, "Éruption DofusDB incorrecte.")

        require(DofusDbFallbackCatalog.OUGINAK_BESTIAL_STATE == 517, "État Forme Bestiale incorrect.")
        log.info("R133_DOFUSDB_FALLBACK_OK version=" + DofusDbFallbackCatalog.SOURCE_VERSION
                + " prey=15/20/25 hupper=6 steamer=3x3 forgelance=validated")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
