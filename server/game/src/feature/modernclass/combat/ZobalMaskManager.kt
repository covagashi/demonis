/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: ZobalMaskManager.java
Descripción: Gestiona el exclusivité, los estados y los bonus persistants de muy máscaras Zobal.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import feature.dualclass.ClassOwnership
import common.PathFinding
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernClassRegistry
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant

class ZobalMaskManager private constructor() {

    fun setMask(fight: Fight, caster: Fighter, stateId: Int) {
        setMask(fight, caster, stateId, 1, null)
    }

    /**
     * Báscula un máscara issu de la matriz Portal sin réinjecter los anciennes valores r125.
     * Los líneas Portal del hechizo corriente aplican luego sus bonus certifiés.
     */
    fun setPortalMask(fight: Fight?, caster: Fighter?, spellId: Int, stateId: Int) {
        if (fight == null || caster == null || !isMaskState(stateId)) return
        val previousState = getCurrentMask(caster)
        clearMasks(fight, caster)
        caster.removeZobalMaskBuffs(22009, 22015, 22019)
        caster.removeZobalModifiersFromSpell(22009)
        caster.removeZobalModifiersFromSpell(22015)
        caster.removeZobalModifiersFromSpell(22019)
        PortalMechanicStateManager.INSTANCE.clearMeleeDamagePercent(fight, caster)
        caster.setState(stateId, -1)
        ModernStateProtocol.send(fight, caster, caster, spellId, stateId, true)
        if (previousState != stateId) ZobalRuntimeCatalog.onMaskChanged(fight, caster, stateId)
    }

    /**
     * Inicializa la posture de base del Zobal al principio del combate.
     * El estado Intrépide inicial autoriza los hechizos liés al máscara de clase sin aplicar
     * los bonus del hechizo Máscara de el Intrépide ni disparar Carnavalo.
     */
    fun initializeCombatMask(fight: Fight?, fighter: Fighter?) {
        if (fight == null || fighter == null || fighter.getPlayer() == null) {
            return
        }
        if (!ClassOwnership.matches(fighter, ModernClassRegistry.ZOBAL) || getCurrentMask(fighter) != 0) {
            return
        }

        fighter.setState(ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE, -1)
        ModernStateProtocol.send(fight, fighter, fighter, ZobalRuntimeCatalog.MASQUE_INTREPIDE,
                ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE, true)
    }

    /**
     * Reemplaza el máscara actif, quita sus modificadores permanentes luego aplica los valores del rango Portal adapté seleccionado.
     */
    fun setMask(fight: Fight?, caster: Fighter?, stateId: Int, grade: Int, data: ZobalRuntimeData.RankData?) {
        if (fight == null || caster == null || !isMaskState(stateId)) {
            return
        }

        val previousState = getCurrentMask(caster)
        clearMasks(fight, caster)
        caster.removeZobalMaskBuffs(
                ZobalRuntimeCatalog.MASQUE_INTREPIDE,
                ZobalRuntimeCatalog.MASQUE_PLEUTRE,
                ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)
        caster.removeZobalModifiersFromSpell(ZobalRuntimeCatalog.MASQUE_INTREPIDE)
        caster.removeZobalModifiersFromSpell(ZobalRuntimeCatalog.MASQUE_PLEUTRE)
        caster.removeZobalModifiersFromSpell(ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)

        caster.setState(stateId, -1)
        ModernStateProtocol.send(fight, caster, caster, maskSpell(stateId), stateId, true)

        if (data != null) {
            applyMaskBonuses(fight, caster, stateId, grade, data)
        }
        if (previousState != stateId) {
            ZobalRuntimeCatalog.onMaskChanged(fight, caster, stateId)
        }
    }

    private fun applyMaskBonuses(fight: Fight, caster: Fighter, stateId: Int, grade: Int, data: ZobalRuntimeData.RankData) {
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE) {
            applyIntrepide(fight, caster, grade, data)
            return
        }
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE) {
            val flee = data.firstEffect(752, false)
            if (flee != null) {
                caster.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, flee.min(), -1, caster, ZobalRuntimeCatalog.MASQUE_PLEUTRE)
            }
            Effect.applyDemonisDirectEffect(fight, caster, caster, caster.getCell(), ZobalRuntimeCatalog.MASQUE_PLEUTRE,
                    grade, EffectConstant.STATS_ADD_PM, 1, 1, -1, -1, false)
            applyAlliedMaskBonus(fight, caster, stateId, data, grade)
            return
        }
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE) {
            val melee = data.firstEffect(2800, false)
            val tackle = data.firstEffect(753, false)
            if (melee != null) {
                caster.addZobalModifier(ModernClassEffectRegistry.ZOBAL_MELEE_DAMAGE, melee.min(), -1, caster, ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)
            }
            if (tackle != null) {
                caster.addZobalModifier(ModernClassEffectRegistry.ZOBAL_TACKLE, tackle.min(), -1, caster, ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)
            }
            applyAlliedMaskBonus(fight, caster, stateId, data, grade)
        }
    }

    private fun applyIntrepide(fight: Fight, caster: Fighter, grade: Int, data: ZobalRuntimeData.RankData) {
        Effect.applyDemonisDirectEffect(fight, caster, caster, caster.getCell(), ZobalRuntimeCatalog.MASQUE_INTREPIDE,
                grade, EffectConstant.STATS_ADD_PA, 1, 1, -1, -1, false)
        applyAlliedMaskBonus(fight, caster, ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE, data, grade)
        val pull = data.firstEffect(6, false) ?: return
        for (target in fight.getFighters(3)) {
            if (target == null || target === caster || target.isDead() || target.getCell() == null) {
                continue
            }
            if (!isInOrthogonalCross(fight, caster.getCell(), target.getCell(), Math.max(1, pull.param1), false)) {
                continue
            }
            Effect.applyDemonisDirectEffect(fight, caster, target, caster.getCell(), ZobalRuntimeCatalog.MASQUE_INTREPIDE,
                    grade, 6, Math.max(1, pull.min()), Math.max(1, pull.min()), -1, 0, false)
        }
    }

    /**
     * Los efectos aliados de máscara su temporaires. Los otros Zobals su exclus a fin que un cambio de máscara no reemplaza su limpia posture.
     */
    private fun applyAlliedMaskBonus(fight: Fight, caster: Fighter, stateId: Int, data: ZobalRuntimeData.RankData, grade: Int) {
        for (ally in fight.getFighters(3)) {
            if (ally == null || ally === caster || ally.isDead() || ally.getTeam() != caster.getTeam() || ally.getCell() == null) {
                continue
            }
            if (ClassOwnership.matches(ally, ModernClassRegistry.ZOBAL)) {
                continue
            }
            if (!isInOrthogonalCross(fight, caster.getCell(), ally.getCell(), 1, true)) {
                continue
            }
            if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE) {
                Effect.applyDemonisDirectEffect(fight, caster, ally, caster.getCell(), ZobalRuntimeCatalog.MASQUE_INTREPIDE,
                        grade, EffectConstant.STATS_ADD_PA, 1, 1, -1, alliedDuration(data, 111), false)
            } else if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE) {
                val flee = alliedEffect(data, 752)
                val mp = alliedEffect(data, 128)
                if (flee != null) {
                    ally.addZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE, flee.min(), Math.max(1, flee.duration), caster, ZobalRuntimeCatalog.MASQUE_PLEUTRE)
                }
                if (mp != null) {
                    Effect.applyDemonisDirectEffect(fight, caster, ally, caster.getCell(), ZobalRuntimeCatalog.MASQUE_PLEUTRE,
                            grade, EffectConstant.STATS_ADD_PM, mp.min(), mp.max(), -1, Math.max(1, mp.duration), false)
                }
            } else if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE) {
                val melee = alliedEffect(data, 2800)
                val tackle = alliedEffect(data, 753)
                if (melee != null) {
                    ally.addZobalModifier(ModernClassEffectRegistry.ZOBAL_MELEE_DAMAGE, melee.min(), Math.max(1, melee.duration), caster, ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)
                }
                if (tackle != null) {
                    ally.addZobalModifier(ModernClassEffectRegistry.ZOBAL_TACKLE, tackle.min(), Math.max(1, tackle.duration), caster, ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE)
                }
            }
        }
    }

    /**
     * Reproduit las zonas en cruz Dofus Portal sobria los cuatro direcciones orthogonales de la rejilla isométrique.
     */
    private fun isInOrthogonalCross(fight: Fight?, center: GameCase?, target: GameCase?, radius: Int, includeCenter: Boolean): Boolean {
        if (fight == null || center == null || target == null || radius < 0) {
            return false
        }
        val origin = GameCase.getCaseCoordonnee(fight.getMap(), center.getId())
        val point = GameCase.getCaseCoordonnee(fight.getMap(), target.getId())
        if (origin == null || point == null) {
            return false
        }
        val distance = PathFinding.getDistanceBetween(fight.getMap(), center.getId(), target.getId())
        if (distance == 0) {
            return includeCenter
        }
        return distance <= radius && (origin.x == point.x || origin.y == point.y)
    }

    private fun alliedDuration(data: ZobalRuntimeData.RankData, effectId: Int): Int {
        val effect = alliedEffect(data, effectId)
        return if (effect == null) 1 else Math.max(1, effect.duration)
    }

    private fun alliedEffect(data: ZobalRuntimeData.RankData, effectId: Int): ZobalRuntimeData.EffectData? {
        var selected: ZobalRuntimeData.EffectData? = null
        for (effect in data.effectsById(effectId, false)) {
            if (effect.duration <= 0) {
                continue
            }
            if (selected == null || effect.duration > selected.duration) {
                selected = effect
            }
        }
        return selected
    }

    fun getCurrentMask(fighter: Fighter?): Int {
        if (fighter == null) return 0
        for (stateId in MASK_STATES) if (fighter.haveState(stateId)) return stateId
        return 0
    }

    fun hasAnyMask(fighter: Fighter?, vararg stateIds: Int): Boolean {
        if (fighter == null) return false
        for (stateId in stateIds) if (fighter.haveState(stateId)) return true
        return false
    }

    fun clearMasks(fight: Fight?, fighter: Fighter?) {
        if (fighter == null) return
        for (maskState in MASK_STATES) {
            if (!fighter.haveState(maskState)) continue
            fighter.setState(maskState, 0)
            if (fight != null) {
                ModernStateProtocol.send(fight, fighter, fighter, maskSpell(maskState), maskState, false)
            }
        }
    }

    private fun isMaskState(stateId: Int): Boolean {
        for (maskState in MASK_STATES) if (maskState == stateId) return true
        return false
    }

    private fun maskSpell(stateId: Int): Int {
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE) return ZobalRuntimeCatalog.MASQUE_PLEUTRE
        if (stateId == ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE) return ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE
        return ZobalRuntimeCatalog.MASQUE_INTREPIDE
    }

    companion object {
        @JvmField
        val INSTANCE = ZobalMaskManager()

        private val MASK_STATES = intArrayOf(
                ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE,
                ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE,
                ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE)

        /**
         * Expose la regla pure usada por el self-test sin necesitar una instancia de combate.
         */
        @JvmStatic
        fun resolveInitialMaskState(classId: Int, currentMask: Int): Int {
            if (classId == ModernClassRegistry.ZOBAL && currentMask == 0) {
                return ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE
            }
            return currentMask
        }
    }
}
