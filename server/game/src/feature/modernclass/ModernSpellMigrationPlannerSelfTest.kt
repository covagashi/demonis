/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellMigrationPlannerSelfTest.java
Descripción: Verifica la migration de un alias histórico con el contrato r133 de 154 hechizos y un número de grados dinámico.
Ejecutar como: Validación fuera de línea / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellMigrationPlannerSelfTest")

object ModernSpellMigrationPlannerSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val fixture = ModernSpellR133TestFixtures.create()
        ModernSpellSourceCatalog.initialize(fixture.definitions)
        ModernSpellRankCatalog.initialize(fixture.ranks)
        ModernSpellLegacyBridgeCatalog.initialize(fixture.bridges)

        val sample = fixture.bridges.get(0)
        val plan = ModernSpellMigrationPlanner.planLegacySpell(
                sample.legacySpellId, 5, 'b', 66)
        require(plan != null, "Plan absent.")
        require(plan!!.sourceSpellId == sample.sourceSpellId, "Source incorrecte.")
        require(plan.action == ModernSpellMigrationPlanner.Action.MIGRATE_ID_KEEP_SLOT, "Migration attendue.")
        require(plan.refundableSpellPoints == 10, "10 puntos históricos esperados.")
        require(plan.currentSlot == 'b', "Slot perdu.")
        log.info("R133_MIGRATION_PLANNER_OK spells=154 ranks=427")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
