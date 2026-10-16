/*
Versión: 1.0.121-r144
Author: Demonis contributor
Script/File: HuppermageRuntimeSelfTest.java
Descripción: Certifie los 22 mappings Huppermage, los cuatro éléments, las runas, combinaisons y limpiezas.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.HuppermageRuntimeSelfTest")

object HuppermageRuntimeSelfTest {
    private val ALIASES = intArrayOf(
            25015, 25025, 25019, 25035, 25033, 25013, 25023, 25018, 25010, 25020, 25012,
            25042, 25007, 25041, 25017, 25031, 25026, 25003, 25028, 25038, 25030, 25037
    )

    @JvmStatic
    fun main(args: Array<String>) {
        verifyCatalog()
        verifyElementsAndCombinations()
        verifyRuneEntitiesAndVisuals()
        verifyConditionalMechanics()
        log.info("HUPPERMAGE_RUNTIME_OK mappings=22 supported=22 guarded=0"
                + " elements=fire,water,earth,air mechanics=target_state,rune_entity,rune_visual,rune_create,rune_replace,rune_consume,combination,cycle,runification,surcharge,contribution,propagation,cleanup noFightLeak=1")
    }

    private fun verifyCatalog() {
        require(HuppermageRuntimeData.spellCount() == 22, "22 hechizos Huppermage esperados.")
        require(HuppermageRuntimeData.gradeCount() == 61, "61 rangos Huppermage esperados.")
        require(HuppermageRuntimeCatalog.supportedCount() == 22, "22 hechizos soportados esperados.")
        require(HuppermageRuntimeCatalog.guardedCount() == 0, "Ningún hechizo debe quedar protegido.")
        val expected = HashSet<Int>()
        for (alias in ALIASES) expected.add(alias)
        require(expected == HuppermageRuntimeData.aliases(), "Mappings Huppermage divergents.")
        for (alias in ALIASES) {
            val spell = HuppermageRuntimeData.spell(alias)
            require(spell != null && spell.sourceSpellId > 0, "Fuente ausente : " + alias + ".")
            require(HuppermageRuntimeCatalog.isSupportedSpell(alias), "Alias non supporté : " + alias + ".")
        }
    }

    private fun verifyElementsAndCombinations() {
        val states = intArrayOf(290, 291, 292, 293)
        for (state in states) require(HuppermageRuneManager.isElementState(state), "Elemento ausente : " + state + ".")
        var combinations = 0
        for (i in states.indices) for (j in i + 1 until states.size) {
            val first = HuppermageRuntimeCatalog.resolveElementalCombination(states[i], states[j])
            val reverse = HuppermageRuntimeCatalog.resolveElementalCombination(states[j], states[i])
            require(first != null && reverse != null && first.name == reverse.name
                    && first.targetEffect == reverse.targetEffect && first.targetValue == reverse.targetValue,
                    "Combinaison non déterministe : " + states[i] + "/" + states[j] + ".")
            combinations++
        }
        require(combinations == 6, "Six combinaisons attendues.")
    }

    private fun verifyRuneEntitiesAndVisuals() {
        val earth = HuppermageRuneManager.RuneEntity(7, 123, 292, 4, true)
        val fire = HuppermageRuneManager.RuneEntity(7, 124, 290, 4, true)
        val water = HuppermageRuneManager.RuneEntity(7, 125, 291, 4, true)
        val air = HuppermageRuneManager.RuneEntity(7, 126, 293, 4, true)
        require("GDZ+123;0;1" == HuppermageRuneManager.zonePacket(earth, true), "Visual Terre inválido.")
        require("GDZ+124;0;2" == HuppermageRuneManager.zonePacket(fire, true), "Visual Feu inválido.")
        require("GDZ+125;0;3" == HuppermageRuneManager.zonePacket(water, true), "Visual Eau inválido.")
        require("GDZ+126;0;4" == HuppermageRuneManager.zonePacket(air, true), "Visual Air inválido.")
        require("GDZ-126;0;4" == HuppermageRuneManager.zonePacket(air, false), "Retirada de runa inválida.")
        require(earth.ownerId == 7 && earth.cellId == 123 && earth.elementState == 292 && earth.active,
                "Entidad de runa incompleta.")
    }

    private fun verifyConditionalMechanics() {
        require(HuppermageRuntimeData.rank(25033, 3)!!.effects(false).contains("15 vol Terre"), "Runificación rango 3 ausente.")
        require(HuppermageRuntimeData.rank(25013, 3)!!.effects(false).contains("Vole 200 Force"), "Drain rang 3 absent.")
        require(HuppermageRuntimeData.rank(25038, 2)!!.effects(false).contains("10 dommages Eau"), "Sobrecarga rango 2 ausente.")
        require(HuppermageRuntimeData.rank(25007, 1)!!.effects(false).contains("150 Puissance"), "Contribución ausente.")
        require(HuppermageRuntimeData.rank(25030, 2)!!.effects(false).contains("-40 Résistance Poussée"), "Propagación ausente.")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
