/*
Versión: 1.0.121-r145
Author: Demonis contributor
Script/File: ModernImmediateEffectSelfTest.java
Descripción: Verifica la politique de immediatete de degats modernos y los identificadores de element del diario Retro.
Run as: java feature.modernclass.combat.ModernImmediateEffectSelfTest
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.Effect
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.ModernImmediateEffectSelfTest")

object ModernImmediateEffectSelfTest {
    @JvmStatic
    fun main(args: Array<String>) {
        val immediate = intArrayOf(85,86,87,88,89,91,92,93,94,95,96,97,98,99,100,108,275,276,277,278,279,671,672)
        for (effectId in immediate) {
            require(Effect.isDemonisImmediateHealthEffect(effectId), "primitive PV non reconnue: " + effectId)
            require(Effect.demonisModernRuntimeDuration(effectId, 1) == 0,
                    "primitive PV encore differee: " + effectId)
        }

        require(Effect.demonisModernRuntimeDuration(112, 2) == 2, "duree du bonus dommages alteree")
        require(Effect.demonisModernRuntimeDuration(128, -1) == -1, "duree infinie PM alteree")
        require(Effect.demonisModernRuntimeDuration(950, 1) == 1, "duree d'etat alteree")

        require(Effect.demonisClientElementForEffect(96) == 3, "elemento Eau cliente inválido")
        require(Effect.demonisClientElementForEffect(97) == 1, "elemento Terre cliente inválido")
        require(Effect.demonisClientElementForEffect(98) == 4, "elemento Air cliente inválido")
        require(Effect.demonisClientElementForEffect(99) == 2, "elemento Feu cliente inválido")
        require(Effect.demonisClientElementForEffect(100) == 0, "elemento Neutre cliente inválido")
        require(Effect.demonisClientElementForEffect(108) == -1, "elemento soin cliente inválido")

        log.info("R145_IMMEDIATE_EFFECT_PROTOCOL_OK immediate=" + immediate.size
                + " classes=zobal,steamer,eliotrope,huppermage clientElements=water:3,earth:1,air:4,fire:2,neutral:0 heal:-1 undefined=0")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
