/*
Versión: 1.0.121-r150
Author: Demonis contributor
Script/File: ModernClassVisualRegistry.kt
Descripción: Centralise los GFX de clases modernos y los parámetros visuales de sus mecánicas sin usar el visuel como identité oficio.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass

object ModernClassVisualRegistry {
    const val ROUBLARD_MALE = 31405
    const val ROUBLARD_FEMALE = 31407
    const val ROUBLARD_ROUBL4BOT = 31519
    const val ROUBLARD_BOMB_WATER = 31561
    const val ROUBLARD_BOMB_FIRE = 31562
    const val ROUBLARD_BOMB_AIR = 31563
    const val ROUBLARD_BOMB_EARTH = 32865
    const val ROUBLARD_BOMB_PRIMARY = ROUBLARD_BOMB_FIRE
    const val ROUBLARD_WALL_COLOR = 11
    const val ROUBLARD_WALL_CELL_SKIN = "Haaaaaaaaa3005;"

    const val ZOBAL_MALE = 31437
    const val ZOBAL_FEMALE = 31438
    const val ZOBAL_GRIMACING_MASK = 34754

    const val STEAMER_MALE = 31663
    const val STEAMER_FEMALE = 31664
    const val STEAMER_HARPONNEUSE_PLACEHOLDER = 31930
    const val STEAMER_GARDIENNE_PLACEHOLDER = 31928
    const val STEAMER_TACTIRELLE_PLACEHOLDER = 31926

    const val ELIOTROPE_MALE = 33179
    const val ELIOTROPE_FEMALE = 33180
    const val ELIOTROPE_PORTAL_PLACEHOLDER = 33092

    const val HUPPERMAGE_MALE = 33285
    const val HUPPERMAGE_FEMALE = 33286
    const val HUPPERMAGE_RUNE_WATER = 33405
    const val HUPPERMAGE_RUNE_FIRE = 33406
    const val HUPPERMAGE_RUNE_AIR = 33407
    const val HUPPERMAGE_RUNE_EARTH = 33408
    const val OUGINAK_MALE = 33498
    const val OUGINAK_FEMALE = 33499
    const val OUGINAK_ROQUET = 33907
    const val FORGELANCE_MALE = 33221
    const val FORGELANCE_FEMALE = 33633
    const val FORGELANCE_SPEAR_SOURCE = 7139
    const val FORGELANCE_SPEAR_DEMONIS = 37139

    @JvmStatic
    fun resolvePlayerGfxId(classId: Int, sex: Int, fallbackGfxId: Int): Int {
        return when (classId) {
            ModernClassRegistry.ROUBLARD -> if (sex == 1) ROUBLARD_FEMALE else ROUBLARD_MALE
            ModernClassRegistry.ZOBAL -> if (sex == 1) ZOBAL_FEMALE else ZOBAL_MALE
            ModernClassRegistry.STEAMER -> if (sex == 1) STEAMER_FEMALE else STEAMER_MALE
            ModernClassRegistry.ELIOTROPE -> if (sex == 1) ELIOTROPE_FEMALE else ELIOTROPE_MALE
            ModernClassRegistry.HUPPERMAGE -> if (sex == 1) HUPPERMAGE_FEMALE else HUPPERMAGE_MALE
            ModernClassRegistry.OUGINAK -> if (sex == 1) OUGINAK_FEMALE else OUGINAK_MALE
            ModernClassRegistry.FORGELANCE -> if (sex == 1) FORGELANCE_FEMALE else FORGELANCE_MALE
            else -> fallbackGfxId
        }
    }

    @JvmStatic
    fun isLivePlayerVisual(classId: Int): Boolean {
        return classId >= ModernClassRegistry.ROUBLARD && classId <= ModernClassRegistry.FORGELANCE
    }
}
