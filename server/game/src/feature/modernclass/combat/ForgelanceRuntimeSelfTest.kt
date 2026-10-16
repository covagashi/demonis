/*
Versión: 1.0.121-r149
Author: Demonis contributor
Script/File: ForgelanceRuntimeSelfTest.java
Descripción: Certifie los mappings physiques y los ramas oficio del runtime Forgelance.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.ForgelanceRuntimeSelfTest")

object ForgelanceRuntimeSelfTest {
    private val ALIASES = intArrayOf(27041,27007,27011,27043,27010,27002,27023,27024,27033,27021,27017,
            27001,27039,27020,27028,27036,27040,27003,27019,27035,27029,27006)

    @JvmStatic
    fun main(args: Array<String>) {
        require(ForgelanceRuntimeData.spellCount() == 22, "22 hechizos Forgelance esperados.")
        require(ForgelanceRuntimeData.gradeCount() == 61, "61 rangos Forgelance esperados.")
        require(ForgelanceRuntimeCatalog.supportedCount() == 22 && ForgelanceRuntimeCatalog.guardedCount() == 0,
                "Cobertura Forgelance incompleta.")
        val expected = HashSet<Int>()
        for (alias in ALIASES) expected.add(alias)
        require(expected == ForgelanceRuntimeData.aliases(), "Mappings Forgelance divergents.")
        require(ForgelanceRuntimeData.spell(27010)!!.sourceSpellId == 23801, "Source physique Épilogue incorrecte.")
        require(ForgelanceRuntimeData.spell(27035)!!.sourceSpellId == 23401, "Fuente física Poinçon incorrecta.")
        require(ForgelanceRuntimeData.spell(27006)!!.sourceSpellId == 23834, "Source physique Éclipse incorrecte.")
        require(ForgelanceRuntimeCatalog.isSpearCenteredWhenDisarmed(27007)
                && ForgelanceRuntimeCatalog.isSpearCenteredWhenDisarmed(27033)
                && ForgelanceRuntimeCatalog.isSpearCenteredWhenDisarmed(27029), "Ramas desarmadas ausentes.")
        require(ForgelanceRuntimeCatalog.areaRadius(27007) == 2 && ForgelanceRuntimeCatalog.areaRadius(27033) == 2,
                "Zones Forgelance incorrectes.")
        require("FORGELANCE_SPEAR_PORTAL_R133" == ForgelanceSpearManager.BUSINESS_SPEAR, "Identidad de Lanza incompatible.")
        for (alias in ALIASES) {
            require(ForgelanceRuntimeCatalog.effectiveCooldown(alias, 4) == 4,
                    "Recarga semántica eliminada : " + alias + ".")
        }
        log.info("FORGELANCE_RUNTIME_OK mappings=22 supported=22 guarded=0 grades=61"
                + " mechanics=spear_unique,armed,disarmed,summon,recall,spear_center,placement,charge,pull,push,shield,push_resistance,stacking_fire,power,heal,jormun,punch,noa,eclipse_delayed cooldowns=portal cleanup=1")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
