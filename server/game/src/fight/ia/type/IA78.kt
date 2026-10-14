package fight.ia.type

import fight.Fight
import fight.Fighter
import fight.ia.AbstractNeedSpell
import fight.ia.util.Function
import fight.spells.Spell
import fight.spells.SpellGrade

import java.util.HashMap

/**
 * Created by Arwase se 10/12/2022.
 */
class IA78(fight: Fight, fighter: Fighter, count: Byte) : AbstractNeedSpell(fight, fighter, count, "IA78") {

    override fun apply() {
        // Difícil de hacer una IA 'genérico' para este mob
        if (!this.isStop && this.fighter.canPlay() && this.count > 0) {

            var time = 100
            var maxPo = 1 // se set de variables un poco inútil
            var action = false // En verdad se se en fou (enfaite no por eso el temporizador de hechizo pero se va arreglarse) que él a ya tapper en el turno de reflexion o no, se debería acumular las acciones

            val spellsdegatStat = HashMap<Spell, SpellGrade>()

            // Sobria todos los sors se toma la PO Máx ! aquí eso será 20, Un poco inútil en sí porque faudrait el asociado a la PO Mín
            for (spellStats in this.highests!!) {
                if (spellStats.maxPO > maxPo) {
                    // Se toma que los hechizos que tape el queda se se en fou de la PO
                    if (spellStats.typeSwitchSpellEffects == 0) {
                        maxPo = spellStats.maxPO
                        spellsdegatStat[spellStats.spell] = spellStats
                    }
                }
            }

            var L = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 8, maxPo + 1)// pomax +1;
            var C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, (2 + this.fighter.getCurPm(this.fight)))//3 = po min 1 + 2; car glouton
            // Hace falta un truc más complejo para la distancia teórico con el attirance pero se verá más tard

            val Invo = Function.getInstance().getNearestInvoc(this.fight, this.fighter)//2 = po min 1 + 1;

            if (C != null && C.isHide()) C = null // La es normal Si es invisible eso no existe
            if (L != null && L.isHide()) L = null // La es normal Si es invisible eso no existe
            // Prioridad 1, verificador si un enemigo es a PM distancia de gluton,
            if (C != null) {
                if (this.fighter.getDistanceBetween(C) <= 1) { // Si cac se gluton direct,
                    val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                    if (value != 0) {
                        time = value
                        action = true
                    }
                } else {  // Si PM entonces se mueve luego gluton,
                    if (this.fighter.getCurPm(this.fight) > 0) {
                        val value = Function.getInstance().movecacIfPossible(this.fight, this.fighter, C)
                        if (value != 0) {
                            time = value
                            action = true
                        }
                    }
                    if (this.fighter.getDistanceBetween(C) <= 1) {
                        val value = Function.getInstance().attackIfPossible(this.fight, this.fighter, this.cacs)
                        if (value != 0) {
                            time += value
                            action = true
                        }
                    }

                }
            }   // Si el hechizo no es dispo se mueve hacia enemigo (en línea eso serai mieux si se gestiona el attirance correctement)

            // ESO SE VERÁ
            // Si en línea se atrae, +PM O no y gluton
            // Prioridad 2 , Si se a menos de 40% de HP se cura
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().HealIfPossible(this.fight, this.fighter, true, 40) != 0) {
                    time = 1000
                    action = true
                }
            }
            // Prioridad 3, Invocación poutch,
            if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                if (Function.getInstance().invocIfPossible(this.fight, this.fighter, this.invocations)) {
                    time = 2000
                    action = true
                }
            }
            // Prioridad 4, Se boost una invocación si se puede cualquier campamentos
            if (Invo != null && !action) {
                if (this.fighter.getDistanceBetween(Invo) <= 3) {
                    if (this.fighter.getCurPa(this.fight) > 0) {
                        if (Function.getInstance().buffIfPossible(this.fight, this.fighter, Invo, this.buffs)) {
                            time = 400

                        }
                    }
                }  // Si no de invo a lado, se mira si y'a una invo a PM+2 + alcance del hechizo así que 5
                else if (this.fighter.getDistanceBetween(Invo) <= 3 + this.fighter.getCurPm(this.fight)) {
                    if (this.fighter.getCurPm(this.fight) > 0) { //Si sí, se se rapproche de el invo
                        val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, Invo)
                        if (value != 0) {
                            time = value
                        }
                    }
                    if (this.fighter.getCurPa(this.fight) > 0 && !action) {
                        if (Function.getInstance().buffIfPossible(this.fight, this.fighter, Invo, this.buffs)) {
                            time = 400
                        }
                    }
                }
            }

            // Prioridad 5
            // En el idea faudrait probar si se puede atraer antes así que la es que fin de turno
            // Se bucle en los hechizos
            if (!action) {
                for (spellstat in spellsdegatStat.values) {
                    // Se bucle sobria el número de veces
                    val EnnemiesInRangeNoMove = Function.getXEnnemiesinRange(this.fight, this.fighter, spellstat.minPO, spellstat.maxPO, spellstat.maxLaunchbyTurn)

                    if (EnnemiesInRangeNoMove!!.size > 0) {
                        time = Function.getInstance().attackallpossibletargetTillEnd(this.fight, this.fighter, EnnemiesInRangeNoMove, spellstat)
                    } else {
                        time = 0
                    }
                    // Se se se acerca o se éloigne si él nosotros queda de hechizo a lanzar y que él su en la zona
                    val EnnemiesInRangeMoveForward = Function.getXEnnemiesinRange(this.fight, this.fighter, spellstat.maxPO + 1, (spellstat.maxPO + this.fighter.getCurPm(this.fight)), spellstat.maxLaunchbyTurn)
                    val EnnemiesInRangeMoveBackward = Function.getXEnnemiesinRange(this.fight, this.fighter, (spellstat.minPO - this.fighter.getCurPm(this.fight)), spellstat.minPO - 1, spellstat.maxLaunchbyTurn)
                    //  Se mueve detrás para tape si más de objetivo potentiel
                    if (EnnemiesInRangeMoveForward!!.size < EnnemiesInRangeMoveBackward!!.size) {
                        if (this.fighter.getCurPm(this.fight) > 0) {
                            val value = Function.getInstance().moveFarIfPossible(this.fight, this.fighter)
                            if (value != 0) {
                                time = 800
                                action = true
                            }
                        }
                    } else {
                        if (this.fighter.getCurPm(this.fight) > 0) { //Si sí, se se rapproche de un gars del grupo
                            val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, EnnemiesInRangeMoveForward!![0])
                            if (value != 0) {
                                time = 2000
                                action = true
                            }
                        }
                    }
                }
            }

            // Se termina por se acercarse si se a encore de PM
            C = Function.getInstance().getNearestEnnemynbrcasemax(this.fight, this.fighter, 0, 40)
            if (this.fighter.getCurPm(this.fight) > 0 && !action && C!!.getDistanceBetween(this.fighter) > 1) {
                val value = Function.getInstance().moveautourIfPossible(this.fight, this.fighter, C)
                if (value != 0) {
                    time = 2000
                }
            }
            if (this.fighter.getCurPa(this.fight) == 0 && this.fighter.getCurPm(this.fight) == 0) this.isStop = true
            addNext(this::decrementCount, time)
        } else {
            this.isStop = true
        }
    }
}
