package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import fight.spells.LaunchedSpell
import fight.spells.SpellGrade

import java.util.ArrayList

/**
 * Creado por Locos el 04/10/2015.
 */
class IA32(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA32") {

    private var attack = 0

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var action = false
            var nearestEnnemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
            val Exclusions = ArrayList<Fighter?>()

            for (S in this.highests!!) {
                if (S != null && S.maxPO > maxPo) {
                    if (S.typeSwitchSpellEffects == 0 && LaunchedSpell.cooldownGood(this.fighter, S.spellID)) {
                        maxPo = S.maxPO

                        if (S.isModifPO)
                            maxPo = maxPo + this.fighter.getBuffValue(117) - this.fighter.getBuffValue(116)

                        val numLunchT = S.getMaxLaunchByTarget()
                        if (numLunchT - LaunchedSpell.getNbLaunchTarget(this.fighter, nearestEnnemy, S.spellID) <= 0 && numLunchT > 0) {
                            if (!Exclusions.contains(nearestEnnemy))
                                Exclusions.add(nearestEnnemy)

                            nearestEnnemy = Function.getInstance().getNearestEnnemyWithExclusion(this.fight, this.fighter, Exclusions)
                            if (nearestEnnemy == null) {
                                nearestEnnemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)
                            }
                        }
                    }
                }
            }

            var longestEnnemy = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, maxPo)//po max+ 1;
            if (longestEnnemy != null) if (longestEnnemy.isHide()) longestEnnemy = null

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossible(this.fight, this.fighter, this.invocations)) {
                    time = 1000
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, nearestEnnemy)) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossibleloin(this.fight, this.fighter, this.invocations, longestEnnemy)) {
                    time = 1000
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 70) != 0) {
                    time = 1000
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().buffIfPossible(this.fight, this.fighter, this.fighter, this.buffs)) {
                    time = 400
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && longestEnnemy != null && !action) {
                if (Function.getInstance().debuffIfPossible(this.fight, this.fighter, longestEnnemy)) {
                    time = 800
                    action = true
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && nearestEnnemy != null && !action) {
                val value = Function.getInstance().debuffIfPossible(this.fight, this.fighter, nearestEnnemy)
                if (value) {
                    time = 800
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && this.fighter.getCurPa(this.fight) > 0 && !action) {
                val value = Function.getInstance().movetoAttackwithLOS(this.fight, this.fighter, nearestEnnemy, maxPo)
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            val MaxAttackPossible = Function.getInstance().getMaxLaunchableAttaque(this.fight, this.fighter)
            for (i in 0 until MaxAttackPossible) {
                if (this.fighter.getCurPa(this.fight) > 0 && nearestEnnemy != null && !action) {
                    var value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                    if (value != -1) {
                        time = value
                        action = true
                        this.attack++
                    }
                    val value2 = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                    if (value2 != -1) {
                        time = value2
                        action = true
                        this.attack++
                    }
                    if (i == MaxAttackPossible - 1) {
                        if (this.fighter.getCurPm(this.fight) > 0) {
                            value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                            if (value != 0) time = value
                        }
                    }
                }

            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                if (value != 0) {
                    time = value
                    this.isStop = true
                }
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0)
                this.isStop = true

            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
