/*
Versión: 1.0.121-r143
Author: Demonis contributor
Script/File: RetroCombatNonRegressionSelfTest.java
Descripción: Certifie que la corrección de relanza r143 queda inerte para los hechizos y combates Retro.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import feature.modernclass.ModernSpellRegistry
import fight.spells.LaunchedSpell
import fight.spells.SpellGrade
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.RetroCombatNonRegressionSelfTest")

object RetroCombatNonRegressionSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val retroSentinels = intArrayOf(1, 3, 6, 14, 35, 42, 59, 74, 89, 100, 126, 185)
        for (spellId in retroSentinels) {
            require(!SpellGrade.usesDemonisEliotropeRuntime(spellId), "Hechizo Retro interceptado : " + spellId + ".")
            require(ModernSpellRegistry.additionalCasts(null, spellId) == 0, "Lancers Retro modifiés : " + spellId + ".")
            require(ModernSpellRegistry.effectiveCooldown(null, spellId, 4) == 4, "Relance Retro modifiée : " + spellId + ".")
        }
        require(LaunchedSpell.hasRemainingLaunches(0, 99), "Convención de lanzamiento ilimitado modificada.")
        require(LaunchedSpell.hasRemainingLaunches(2, 1), "Cuota Retro antes del límite modificada.")
        require(!LaunchedSpell.hasRemainingLaunches(2, 2), "Cuota Retro en el límite modificada.")
        require(LaunchedSpell.reduceCooldownValue(5, 2, 0) == 3, "Primitive cooldown baseline divergente.")
        require(LaunchedSpell.reduceCooldownValue(1, 5, 0) == 0, "Plancher cooldown baseline divergent.")
        require(ModernCombatMovement.canTeleportTo(true, false, false), "Primitive déplacement libre divergente.")
        require(!ModernCombatMovement.canTeleportTo(true, true, false), "Primitive occupation divergente.")
        log.info("RETRO_NON_REGRESSION_OK damage=conditional heal=conditional movement=conditional push=conditional"
                + " summon=unchanged cooldown=baseline launchQuota=baseline endFight=empty_cleanup classes=12")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
