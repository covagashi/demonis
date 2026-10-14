/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: DofusDbFallbackCatalog.java
Descripción: Centralise exclusivement los complementos DofusDB autorizados para los mecánicas que los páginas Dofus Portal r133 no détaillent suficientemente.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

object DofusDbFallbackCatalog {
    const val SOURCE_VERSION = "3.3.4.7-beta"

    const val OUGINAK_PREY_STATE = 516
    const val OUGINAK_BESTIAL_STATE = 517
    const val UNTACKLEABLE_STATE = 96
    const val WEAKENED_STATE = 42
    const val OUGINAK_PELAGE_STATE = 4144
    const val OUGINAK_ABOIEMENT_STATE = 4145

    const val HUPPER_FIRE_STATE = 290
    const val HUPPER_WATER_STATE = 291
    const val HUPPER_EARTH_STATE = 292
    const val HUPPER_AIR_STATE = 293

    const val FORGELANCE_GRAVITY_STATE = 7

    @JvmStatic
    fun preyHealPercent(grade: Int): Int {
        return when (grade) {
            1 -> 15
            2 -> 20
            3 -> 25
            else -> 0
        }
    }

    @JvmStatic
    fun baseDamageBonus(alias: Int, grade: Int): Int {
        if (alias == 26032 || alias == 26012) {
            return when (grade) {
                1 -> 4
                2 -> 5
                3 -> 6
                else -> 0
            }
        }
        if (alias == 27021) {
            return when (grade) {
                1 -> 3
                2 -> 4
                3 -> 5
                else -> 0
            }
        }
        if (alias == 27028) {
            return when (grade) {
                1 -> 8
                2 -> 10
                3 -> 12
                else -> 0
            }
        }
        if (alias == 23033) {
            return when (grade) {
                1 -> 3
                2 -> 6
                3 -> 9
                else -> 0
            }
        }
        return 0
    }

    @JvmStatic
    fun turretEvolutionPrimaryBonus(businessType: String?, spellGrade: Int, evolution: Int): Int {
        if (evolution < 2) return 0
        if (SteamerTurretManager.BUSINESS_OFFENSIVE_COURANT == businessType
                || SteamerTurretManager.BUSINESS_OFFENSIVE_BRISE == businessType) {
            val evo2 = intArrayOf(10, 15, 20)
            val evo3 = intArrayOf(15, 20, 25)
            return valueForGrade(if (evolution == 2) evo2 else evo3, spellGrade)
        }
        if (SteamerTurretManager.BUSINESS_DEFENSIVE == businessType) {
            val evo2 = intArrayOf(6, 8, 10)
            val evo3 = intArrayOf(8, 10, 12)
            return valueForGrade(if (evolution == 2) evo2 else evo3, spellGrade)
        }
        if (SteamerTurretManager.BUSINESS_TACTICAL == businessType) {
            val evo2 = intArrayOf(20, 30, 40)
            val evo3 = intArrayOf(30, 40, 50)
            return valueForGrade(if (evolution == 2) evo2 else evo3, spellGrade)
        }
        return 0
    }

    @JvmStatic
    fun turretEvolutionSecondaryBonus(businessType: String?, spellGrade: Int, evolution: Int): Int {
        if (evolution < 3) return 0
        if (SteamerTurretManager.BUSINESS_OFFENSIVE_COURANT == businessType
                || SteamerTurretManager.BUSINESS_OFFENSIVE_BRISE == businessType) {
            return valueForGrade(intArrayOf(5, 10, 15), spellGrade)
        }
        if (SteamerTurretManager.BUSINESS_DEFENSIVE == businessType) return 1
        if (SteamerTurretManager.BUSINESS_TACTICAL == businessType) {
            return valueForGrade(intArrayOf(30, 40, 50), spellGrade)
        }
        return 0
    }

    @JvmStatic
    fun hupperCombination(firstState: Int, secondState: Int): HupperCombination? {
        val low = Math.min(firstState, secondState)
        val high = Math.max(firstState, secondState)
        if (low == HUPPER_FIRE_STATE && high == HUPPER_WATER_STATE) {
            return HupperCombination("Ébullition", -60, HupperCombination.FLEE, 0)
        }
        if (low == HUPPER_FIRE_STATE && high == HUPPER_AIR_STATE) {
            return HupperCombination("Carbonisation", -2, HupperCombination.AP, 0)
        }
        if (low == HUPPER_WATER_STATE && high == HUPPER_EARTH_STATE) {
            return HupperCombination("Enlisement", -3, HupperCombination.MP, 0)
        }
        if (low == HUPPER_EARTH_STATE && high == HUPPER_AIR_STATE) {
            return HupperCombination("Assèchement", -3, HupperCombination.RANGE, 0)
        }
        if (low == HUPPER_WATER_STATE && high == HUPPER_AIR_STATE) {
            return HupperCombination("Cristallisation", -15, HupperCombination.OUTGOING_FINAL, 0)
        }
        if (low == HUPPER_FIRE_STATE && high == HUPPER_EARTH_STATE) {
            return HupperCombination("Éruption", 115, HupperCombination.INCOMING_MULTIPLIER, 0)
        }
        return null
    }

    @JvmStatic
    fun eclipseDamageMin(grade: Int): Int {
        return if (grade <= 1) 54 else 67
    }

    @JvmStatic
    fun eclipseDamageMax(grade: Int): Int {
        return if (grade <= 1) 61 else 76
    }

    private fun valueForGrade(values: IntArray, grade: Int): Int {
        if (grade < 1 || grade > values.size) return 0
        return values[grade - 1]
    }

    class HupperCombination(@JvmField val name: String, @JvmField val targetValue: Int,
                                                @JvmField val targetEffect: Int, @JvmField val reserved: Int) {
        companion object {
            const val FLEE = 1
            const val AP = 2
            const val MP = 3
            const val RANGE = 4
            const val OUTGOING_FINAL = 5
            const val INCOMING_MULTIPLIER = 6
        }
    }
}
