/*
Versión: 1.0.121-r117
Author: Demonis contributor
Script/File: ModernClassEffectRegistry.kt
Descripción: Centralise los identificadores de efectos Demonis y los estados DofusDB consomés por los mecánicas de clases modernos.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import java.util.Arrays

object ModernClassEffectRegistry {
    const val ROUBLARD_BOMB_SPAWN = 32001
    const val ROUBLARD_BOMB_DETONATE = 32002
    const val ROUBLARD_BOMB_POWDER = 32003
    const val ROUBLARD_BOMB_SWAP = 32004
    const val ROUBLARD_PULSAR_DAMAGE = 32005
    const val ROUBLARD_RUNTIME_DISPATCH = 32006
    const val ROUBLARD_BOMB_COMBO_DISPLAY = 32013

    const val ZOBAL_SET_MASK = 32010
    const val ZOBAL_SHIELD = 32011
    const val ZOBAL_FURIA_POWER = 32012
    const val ZOBAL_FLEE = 32014
    const val ZOBAL_TACKLE = 32015
    const val ZOBAL_MELEE_DAMAGE = 32016
    const val ZOBAL_TRANSE_RESTORE = 32017

    const val STATE_ZOBAL_INTREPIDE = 98
    const val STATE_ZOBAL_PLEUTRE = 100
    const val STATE_ZOBAL_PSYCHOPATHE = 99
    const val STATE_ZOBAL_UNTACKLABLE = 96
    const val STATE_ZOBAL_UNHEALABLE = 76

    private val EFFECT_IDS = intArrayOf(
            ROUBLARD_BOMB_SPAWN,
            ROUBLARD_BOMB_DETONATE,
            ROUBLARD_BOMB_POWDER,
            ROUBLARD_BOMB_SWAP,
            ROUBLARD_PULSAR_DAMAGE,
            ROUBLARD_RUNTIME_DISPATCH,
            ROUBLARD_BOMB_COMBO_DISPLAY,
            ZOBAL_SET_MASK,
            ZOBAL_SHIELD,
            ZOBAL_FURIA_POWER,
            ZOBAL_FLEE,
            ZOBAL_TACKLE,
            ZOBAL_MELEE_DAMAGE,
            ZOBAL_TRANSE_RESTORE
    )

    private val STATE_IDS = intArrayOf(
            STATE_ZOBAL_INTREPIDE,
            STATE_ZOBAL_PLEUTRE,
            STATE_ZOBAL_PSYCHOPATHE,
            STATE_ZOBAL_UNTACKLABLE,
            STATE_ZOBAL_UNHEALABLE
    )

    @JvmStatic
    fun isKnownEffect(effectId: Int): Boolean {
        return Arrays.stream(EFFECT_IDS).anyMatch { value -> value == effectId }
    }

    @JvmStatic
    fun isKnownState(stateId: Int): Boolean {
        return Arrays.stream(STATE_IDS).anyMatch { value -> value == stateId }
    }

    @JvmStatic
    fun getEffectIds(): IntArray {
        return EFFECT_IDS.clone()
    }

    @JvmStatic
    fun getStateIds(): IntArray {
        return STATE_IDS.clone()
    }
}
