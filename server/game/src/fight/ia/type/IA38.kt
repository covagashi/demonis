package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import fight.canCastSpell1
import fight.tryCastSpell

/**
 * Creado por Locos el 04/10/2015.
 */
class IA38(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA38") {

    private var boost = false

    init {
        // Upstream 1.8.102 (IA38.java:19-27).
        // Koudanlulk is mixed: the PM gift is useful on an ally despite its damage.
        // Generic damage-majority classification excludes it from BUFF at low ranks.
        for (spell in fighter.getMob()?.getSpells()?.values ?: emptyList()) {
            if (spell.getSpellID() == 631) {
                if (this.buffs?.contains(spell) != true) this.buffs?.add(spell)
                this.cacs?.remove(spell)
                this.highests?.remove(spell)
            }
        }
    }

    private fun supportAlly(ally: Fighter?): Boolean {
        if (ally == null || ally === this.fighter || ally.isDead
                || ally.getTeam2() != this.fighter.getTeam2()) return false
        val cell = ally.getCell() ?: return false
        // The native cast still enforces PA, range, states, cooldown and turn limits.
        for (spell in this.buffs ?: emptyList())
            if (spell.getSpellID() == 631
                    && this.fight.canCastSpell1(this.fighter, spell, cell, -1))
                return this.fight.tryCastSpell(this.fighter, spell, cell.id) == 0
        return Function.getInstance().buffIfPossible(this.fight, this.fighter, ally, this.buffs)
    }

    override fun apply() {
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {
            var time = 100
            var maxPo = 1
            var maxPoBuff = 1
            var action = false
            val ennemy = Function.getInstance().getNearestEnnemy(this.fight, this.fighter)

            maxPo = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.highests)
            maxPoBuff = Function.getInstance().getMaxPoUsableSpell(this.fighter, this.buffs)

            var L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
            var A = Function.getInstance().getNearestAminbrcasemax(this.fight, this.fighter, 0, maxPoBuff + 1)//2 = po min 1 + 1;

            if (maxPo == 1) L = null
            if (C != null) if (C.isHide()) C = null
            if (L != null) if (L.isHide()) L = null

            // Upstream 1.8.102 (IA38.java:59-64).
            // Do not walk away from an already reachable ally before trying support.
            if (this.fighter.getCurPa(this.fight) > 0 && supportAlly(A)) {
                this.boost = true
                addNext(this::decrementCount, 400)
                return
            }

            if (this.fighter.getCurPm(this.fight) > 0 && L == null && C == null && A == null && !this.boost) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, Function.getInstance().getNearestAminbrcasemax(this.fight, this.fighter, 0, 100))
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    A = Function.getInstance().getNearestAminbrcasemax(this.fight, this.fighter, 0, maxPoBuff + 1)//2 = po min 1 + 1;
                    if (maxPo == 1) L = null
                }
            } else if (this.fighter.getCurPm(this.fight) > 0 && L == null && C == null) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                if (value != 0) {
                    time = value
                    action = true
                    L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 1, maxPo + 1)// pomax +1;
                    C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 2)//2 = po min 1 + 1;
                    A = Function.getInstance().getNearestAminbrcasemax(this.fight, this.fighter, 0, maxPoBuff + 1)//2 = po min 1 + 1;
                    if (maxPo == 1) L = null
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossible(this.fight, this.fighter, this.invocations)) {
                    time = 400
                    action = true
                }
            }
            if (this.fighter.getCurPa(this.fight) > 0 && !action && A != null) {
                if (supportAlly(A)) {
                    time = 400
                    action = true
                    this.boost = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && L != null && C == null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                }
            } else if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPa(this.fight) > 0 && C != null && !action) {
                val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.highests)
                if (value != 0) {
                    time = value
                    action = true
                }
            }

            if (this.fighter.getCurPm(this.fight) > 0 && !action) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, ennemy)
                if (value != 0) time = value
            }

            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
