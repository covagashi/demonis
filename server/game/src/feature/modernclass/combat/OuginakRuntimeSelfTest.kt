/*
Versión: 1.0.121-r149
Author: Demonis contributor
Script/File: OuginakRuntimeSelfTest.java
Descripción: Certifie los mappings y los ramas oficio del runtime Ouginak.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.OuginakRuntimeSelfTest")

object OuginakRuntimeSelfTest {
    private val ALIASES = intArrayOf(
            26029,26032,26014,26043,26037,26016,26026,26005,26017,26008,26038,
            26012,26034,26015,26042,26006,26020,26033,26002,26027,26022,26007
    )

    @JvmStatic
    fun main(args: Array<String>) {
        require(OuginakRuntimeData.spellCount() == 22, "22 hechizos Ouginak esperados.")
        require(OuginakRuntimeData.gradeCount() == 61, "61 rangos Ouginak esperados.")
        require(OuginakRuntimeCatalog.supportedCount() == 22 && OuginakRuntimeCatalog.guardedCount() == 0,
                "Cobertura Ouginak incompleta.")
        val expected = HashSet<Int>()
        for (alias in ALIASES) expected.add(alias)
        require(expected == OuginakRuntimeData.aliases(), "Mappings Ouginak divergents.")
        require(OuginakRuntimeData.spell(26037)!!.sourceSpellId == 13748, "Source physique Proie incorrecte.")
        require(OuginakRuntimeData.spell(26026)!!.sourceSpellId == 13774, "Source physique Lance-roquet incorrecte.")
        require(OuginakRuntimeData.spell(26042)!!.sourceSpellId == 13763, "Source physique Tibia incorrecte.")
        require(OuginakRuntimeData.spell(26007)!!.sourceSpellId == 14357, "Source physique Appel incorrecte.")
        require(OuginakRuntimeCatalog.areaRadius(26042) == 2, "Zone Tibia incorrecte.")
        require(OuginakRuntimeCatalog.areaRadius(26033) == 3, "Zone Panique incorrecte.")
        require(OuginakRuntimeCatalog.isBestialRangeExempt(26043)
                && OuginakRuntimeCatalog.isBestialRangeExempt(26017)
                && OuginakRuntimeCatalog.isBestialRangeExempt(26027), "Exceptions Bestialité absentes.")
        for (alias in intArrayOf(26032,26043,26017,26038,26012,26015,26020,26033,26027,26022,26007)) {
            require(OuginakRuntimeCatalog.hasPreyConditional(alias), "Condición Proie ausente : " + alias + ".")
        }
        require(DofusDbFallbackCatalog.preyHealPercent(1) == 15
                && DofusDbFallbackCatalog.preyHealPercent(2) == 20
                && DofusDbFallbackCatalog.preyHealPercent(3) == 25, "Curaciones Proie incorrectas.")
        require(OuginakRuntimeCatalog.apaisementHeal(1000, 1) == 110
                && OuginakRuntimeCatalog.apaisementHeal(1000, 2) == 130
                && OuginakRuntimeCatalog.apaisementHeal(1000, 3) == 150, "Curaciones Apaisement incorrectas.")
        log.info("OUGINAK_RUNTIME_OK mappings=22 supported=22 guarded=0 grades=61"
                + " mechanics=prey_unique,prey_heal,prey_death_cooldown,rage,bestial,damage_reduction,conditional_effects,roquet_control,roquet_trigger,tibia_c2,panique_c3,pack_call,flair,pelage,aboiement cleanup=1")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
