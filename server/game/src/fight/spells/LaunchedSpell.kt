/*
Versión: 1.6.4
Author: Demonis contributor
Script/File: LaunchedSpell.java
Descripción: Sigue las limitaciones de relanza en combate y aplica los relances modernos certifiées sin modificar los hechizos Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight.spells

import fight.Fighter
import feature.modernclass.ModernSpellRegistry
import client.getValueOfClassObject

class LaunchedSpell(t: Fighter?, SS: SpellGrade, caster: Fighter) {

    var target: Fighter? = null
    private val spellStats: SpellGrade
    var cooldown = 0
        private set
    val createdRound: Int

    init {
        this.createdRound = if (caster.fight == null) 0 else caster.fight!!.getTurnTotal()
        this.target = t
        this.spellStats = SS
        if (caster.type == 1
                && caster.player!!.objectsClassSpell.containsKey(SS.spellID)) {
            val modi = caster.player!!.getValueOfClassObject(SS.spellID, 286)
            val fixed = caster.player!!.getValueOfClassObject(SS.spellID, 292)
            this.cooldown = if (fixed > 0) fixed else SS.coolDown - modi
        } else {
            this.cooldown = SS.coolDown
        }
        this.cooldown = ModernSpellRegistry.effectiveCooldown(caster, SS.spellID, this.cooldown)
    }

    val spellId: Int
        get() = spellStats.spellID

    fun actuCooldown() {
        this.cooldown--
    }

    companion object {
        @JvmStatic
        fun cooldownGood(fighter: Fighter, id: Int): Boolean {
            for (S in fighter.launchedSorts) {
                if (S.spellId == id && S.cooldown > 0)
                    return false
            }
            return true
        }

        @JvmStatic
        fun getNbLaunch(fighter: Fighter, id: Int): Int {
            var nb = 0
            for (S in fighter.launchedSorts)
                if (S.spellId == id)
                    if (!isModernQuota(id) || fighter.fight == null || S.createdRound == fighter.fight!!.getTurnTotal())
                        nb++
            return nb
        }

        @JvmStatic
        fun getNbLaunchTarget(fighter: Fighter, target: Fighter?, id: Int): Int {
            if (target == null)
                return 0

            var nb = 0
            for (S in fighter.launchedSorts)
                if (S.target != null)
                    if (S.spellId == id && S.target!!.id == target.id
                            && (!isModernQuota(id) || fighter.fight == null || S.createdRound == fighter.fight!!.getTurnTotal()))
                        nb++
            return nb
        }

        /**
         * Verifica un quota de lanzar. Una valor maximale nula conserva la convention Retro « ilimitado ».
         */
        @JvmStatic
        fun hasRemainingLaunches(maximum: Int, alreadyLaunched: Int): Boolean {
            return maximum <= 0 || Math.max(0, alreadyLaunched) < maximum
        }

        private fun isModernQuota(id: Int): Boolean {
            return ModernSpellRegistry.isModernSpell(id) || feature.modernclass.combat.SteamerTurretSpellGrade.isTechnicalId(id)
        }

        /**
         * Reduce la relanza activa de un hechizo en respectant un suelo explicite.
         */
        @JvmStatic
        fun reduceCooldown(fighter: Fighter?, spellId: Int, amount: Int, minimum: Int): Int {
            if (fighter == null || amount <= 0) {
                return 0
            }
            var changed = 0
            val safeMinimum = Math.max(0, minimum)
            for (launched in fighter.launchedSorts) {
                if (launched == null || launched.spellId != spellId || launched.cooldown <= safeMinimum) {
                    continue
                }
                launched.cooldown = reduceCooldownValue(launched.cooldown, amount, safeMinimum)
                changed++
            }
            return changed
        }

        /**
         * Calcula una nueva relanza sin bajar bajo el suelo pedido.
         */
        @JvmStatic
        fun reduceCooldownValue(current: Int, amount: Int, minimum: Int): Int {
            val safeCurrent = Math.max(0, current)
            val safeMinimum = Math.max(0, minimum)
            return Math.max(safeMinimum, safeCurrent - Math.max(0, amount))
        }

        /**
         * Fuerza la relanza de todas los ocurrencias actives de un hechizo. Vuelve falso cuando ninguna ocurrencia no es registrada.
         */
        @JvmStatic
        fun forceCooldown(fighter: Fighter?, spellId: Int, cooldown: Int): Boolean {
            if (fighter == null) {
                return false
            }
            var changed = false
            val safeCooldown = Math.max(0, cooldown)
            for (launched in fighter.launchedSorts) {
                if (launched == null || launched.spellId != spellId) {
                    continue
                }
                launched.cooldown = safeCooldown
                changed = true
            }
            return changed
        }
    }
}
