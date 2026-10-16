/*
Versión: 1.0.121-r150
Author: Demonis contributor
Script/File: ModernSpellVisualRegistrySelfTest.java
Descripción: Verifica la couverture VFX y animations Dofus 2.68 de 154 hechizos modernos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernSpellVisualRegistrySelfTest")

object ModernSpellVisualRegistrySelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        require(ModernSpellVisualRegistry.all().size == 154, "El registro visual debe contener 154 hechizos.")
        var withGfx = 0
        var supplemental = 0
        for (spellId in ModernSpellRegistry.getAllModernSpellIds()) {
            val visual = ModernSpellVisualRegistry.get(spellId)
            require(visual != null, "Mapeo visual ausente para el hechizo " + spellId)
            require(visual!!.animationId >= -1, "Animación inválida para el hechizo " + spellId)
            if (visual.primaryGfxId > 0) withGfx++
            for (event in visual.getSupplemental()) {
                require(event != null && event.gfxId > 0,
                        "VFX complementario inválido para el hechizo " + spellId)
                supplemental++
            }
        }
        require(withGfx == 146, "146 hechizos deben disponer de un VFX principal 2.68, obtenido=" + withGfx)
        require(supplemental > 0, "Los proyectiles, impactos y efectos técnicos deben estar presentes.")
        log.info("R150_MODERN_SPELL_VISUALS_OK spells=154 primary=" + withGfx
                + " supplemental=" + supplemental)
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
