/*
Versión: 1.0.121-r150
Author: Demonis contributor
Script/File: ModernClassVisualRegistrySelfTest.kt
Descripción: Verifica los véritables GFX Dofus 2.68 reconstruits para Retro y sus entités dédiées.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.ModernClassVisualRegistrySelfTest")

object ModernClassVisualRegistrySelfTest {

    @JvmStatic
    fun main(args: Array<String>) {
        val players = arrayOf(
                intArrayOf(ModernClassRegistry.ROUBLARD, 31405, 31407), intArrayOf(ModernClassRegistry.ZOBAL, 31437, 31438),
                intArrayOf(ModernClassRegistry.STEAMER, 31663, 31664), intArrayOf(ModernClassRegistry.ELIOTROPE, 33179, 33180),
                intArrayOf(ModernClassRegistry.HUPPERMAGE, 33285, 33286), intArrayOf(ModernClassRegistry.OUGINAK, 33498, 33499),
                intArrayOf(ModernClassRegistry.FORGELANCE, 33221, 33633)
        )
        for (player in players) {
            require(ModernClassVisualRegistry.resolvePlayerGfxId(player[0], 0, -1) == player[1],
                    "GFX masculino incorrecto para la clase " + player[0])
            require(ModernClassVisualRegistry.resolvePlayerGfxId(player[0], 1, -1) == player[2],
                    "GFX femenino incorrecto para la clase " + player[0])
            require(player[1] != player[2], "Los dos sexos deben disponer de GFX distintos.")
            require(ModernClassVisualRegistry.isLivePlayerVisual(player[0]), "Visuel moderne inactif : " + player[0])
        }
        require(ModernClassVisualRegistry.ROUBLARD_ROUBL4BOT == 31519, "Roublabot 2.68 incorrect.")
        require(ModernClassVisualRegistry.ROUBLARD_BOMB_WATER == 31561, "Bombe Eau 2.68 incorrecte.")
        require(ModernClassVisualRegistry.ROUBLARD_BOMB_FIRE == 31562, "Bombe Feu 2.68 incorrecte.")
        require(ModernClassVisualRegistry.ROUBLARD_BOMB_AIR == 31563, "Bombe Air 2.68 incorrecte.")
        require(ModernClassVisualRegistry.ROUBLARD_BOMB_EARTH == 32865, "Bombe Terre 2.68 incorrecte.")
        require(ModernClassVisualRegistry.ZOBAL_GRIMACING_MASK == 34754, "Grimace 2.68 incorrecte.")
        require(ModernClassVisualRegistry.STEAMER_HARPONNEUSE_PLACEHOLDER == 31930, "Harponneuse 2.68 incorrecte.")
        require(ModernClassVisualRegistry.STEAMER_GARDIENNE_PLACEHOLDER == 31928, "Gardienne 2.68 incorrecte.")
        require(ModernClassVisualRegistry.STEAMER_TACTIRELLE_PLACEHOLDER == 31926, "Tactirelle 2.68 incorrecte.")
        require(ModernClassVisualRegistry.ELIOTROPE_PORTAL_PLACEHOLDER == 33092, "Portail 2.68 incorrect.")
        require(ModernClassVisualRegistry.HUPPERMAGE_RUNE_WATER == 33405, "Rune Eau 2.68 incorrecte.")
        require(ModernClassVisualRegistry.HUPPERMAGE_RUNE_FIRE == 33406, "Rune Feu 2.68 incorrecte.")
        require(ModernClassVisualRegistry.HUPPERMAGE_RUNE_AIR == 33407, "Rune Air 2.68 incorrecte.")
        require(ModernClassVisualRegistry.HUPPERMAGE_RUNE_EARTH == 33408, "Rune Terre 2.68 incorrecte.")
        require(ModernClassVisualRegistry.OUGINAK_ROQUET == 33907, "Roquet 2.68 incorrect.")
        require(ModernClassVisualRegistry.FORGELANCE_SPEAR_DEMONIS == 37139, "Lance 2.68 incorrecte.")
        require(ModernClassVisualRegistry.resolvePlayerGfxId(1, 0, 1234) == 1234,
                "Una clase Retro debe conservar su GFX de origen.")
        log.info("R150_MODERN_CLASS_VISUALS_OK players=14 entities=11 portal=33092 runes=4 spear=37139")
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) {
            throw IllegalStateException(message)
        }
    }
}
