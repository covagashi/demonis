package fight.ia.util

import area.map.GameCase
import area.map.GameMap
import common.Formulas
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.*
import fight.traps.Glyph
import game.action.GameAction
import game.world.World
import guild.Guild
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils
import java.util.*
import org.slf4j.LoggerFactory
import fight.canCastSpell1
import fight.getEnnemiesAroundPlayerCac
import fight.onFighterDeplace
import fight.tryCastSpell

private val log = LoggerFactory.getLogger("fight.ia.util.Function")

/**
 * Creado por Locos el 04/10/2015.
 */
class Function {

    fun attackIfPossiblerat(fight: Fight?, fighter: Fighter?, target: Fighter?, loin: Boolean): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 489 && loin)
                SS = a
            if (a.spellID == 646 && !loin)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun attackIfPossibleTot(fight: Fight, caster: Fighter, target: Fighter): Boolean {
        val pa = caster.getCurPa(fight)
        val totSpells = caster.mob!!.spells
        var Mythos: SpellGrade? = null
        var Destinos: SpellGrade? = null
        for (spellid in totSpells.keys) {
            if (spellid == 812) {
                Destinos = totSpells[spellid]
            }
            if (spellid == 813) {
                Mythos = totSpells[spellid]
            }
        }
        for (i in 0..1) {
            if (fight.canCastSpell1(caster, Mythos!!, target.cell!!, -1)) {
                fight.tryCastSpell(caster, Mythos, target.cell!!.id)
            }
        }
        val ennemies = fight.getEnnemiesAroundPlayerCac(caster)
        if (!ennemies.isEmpty()) {
            if (fight.canCastSpell1(caster, Destinos!!, caster.cell!!, -1)) {
                fight.tryCastSpell(caster, Destinos, caster.cell!!.id)
            }
        }
        return true
    }

    fun TPIfPossiblesphinctercell(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null || target == null)
            return false

        var spell: SpellGrade? = null
        for (s in fighter.mob!!.spells.values) {
            if (s.spellID == 1016)
                spell = s
        }

        if (spell != null) {
            val cell = getMaxCellForTP(fight, fighter, target, spell.maxPO)
            if (fight.canCastSpell1(fighter, spell, fight.getMap().getCase(cell)!!, -1)) {
                fight.tryCastSpell(fighter, spell, cell)
                return true
            } else {
                var count: Byte = 0
                val cells = ArrayList<Int>()

                while (count.toInt() != 4) {
                    val nearestCell = PathFinding.getAvailableCellArround(fight, target.cell!!.id, cells)

                    if (nearestCell == 0)
                        break
                    if (fight.canCastSpell1(fighter, spell, fight.getMap().getCase(nearestCell)!!, -1)) {
                        fight.tryCastSpell(fighter, spell, nearestCell)
                        return true
                    } else {
                        cells.add(nearestCell)
                    }
                    count++
                }
            }

        }

        return false
    }

    fun attackIfPossiblesphinctercell(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return -1
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 1017)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun attackIfPossiblePerco(fight: Fight?, fighter: Fighter?, target: Fighter?, spells: List<SpellGrade>?): Int // 0 = Nada
    {
        if (fight == null || fighter == null || target == null) {
            return -1
        }
        val SpellAttack = ArrayList<SpellGrade>()
        val SpellMalus = ArrayList<SpellGrade>()
        for (spell in spells!!) {
            if (spell.spellID == 455 || spell.spellID == 456 || spell.spellID == 457 || spell.spellID == 458) {
                SpellAttack.add(spell)
            } else if (spell.spellID == 462) {
                SpellMalus.add(spell)
            }
        }
        val dist = PathFinding.getDistanceBetweenTwoCase(fight.getMap(), fighter.cell, target.cell)
        var CurPa = fighter.getCurPa(fight)
        for (spell in SpellMalus) {
            if (fight.canCastSpell1(fighter, spell, target.cell!!, -1) and (CurPa >= spell.paCost)) {
                fight.tryCastSpell(fighter, spell, target.cell!!.id)
                CurPa -= spell.paCost
            }
        }
        for (spell in SpellAttack) {
            if (fight.canCastSpell1(fighter, spell, target.cell!!, -1) and (CurPa >= spell.paCost)) {
                fight.tryCastSpell(fighter, spell, target.cell!!.id)
                CurPa -= spell.paCost
            }
        }
        return 0
    }

    fun attackIfPossibleCroca(fight: Fight?, fighter: Fighter?, target: Fighter?): Int // 0 = Rien; -1 = fight ou fighter null; 555 = Sort null; 666 = target null
    {
        if (fight == null || fighter == null)
            return -1
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 971) {
                SS = a
            }
        }
        if (SS == null) {
            return 555
        }
        if (target == null) {
            return 666
        }
        val dir = PathFinding.getDirBetweenTwoCase(fighter.cell!!.id, target.cell!!.id, fight.getMap(), true)
        if (PathFinding.casesAreInSameLine(fight.getMap(), fighter.cell!!.id, target.cell!!.id, dir, 21)) {
            if (PathFinding.getDistanceBetweenTwoCase(fight.getMap(), fighter.cell, target.cell) <= 21) {
                val dist = PathFinding.getDistanceBetweenTwoCase(fight.getMap(), fighter.cell, target.cell)
                if (dist > 10) {
                    val caseToTarget = PathFinding.getCaseIdWithPo(fighter.cell!!.id, dir, dist)
                    if (fight.getMap().getCase(caseToTarget) != null) {
                        val attack = fight.tryCastSpell(fighter, SS, caseToTarget)
                        if (attack != 0) {
                            return attack
                        } else {
                            return 0
                        }
                    }
                } else {
                    val attack = fight.tryCastSpell(fighter, SS, target.cell!!.id)
                    if (attack != 0) {
                        return attack
                    } else {
                        return 0
                    }
                }
            }
        }
        return 777
    }

    fun tryTurtleInvocation(fight: Fight?, fighter: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false

        var spell: SpellGrade? = null
        for (s in fighter.mob!!.spells.values) {
            if (s.spellID == 1018) {
                spell = s
                break
            }
        }

        if (spell != null) {
            for (target in fight.getFighters(3)) {
                if (target.team == fighter.team) continue
                val cells = ArrayList<Int>()
                val nearestCell = PathFinding.getAvailableCellArround(fight, target.cell!!.id, cells)

                if (nearestCell == 0)
                    break
                if (fight.canCastSpell1(fighter, spell, fight.getMap().getCase(nearestCell)!!, -1)) {
                    fight.tryCastSpell(fighter, spell, nearestCell)
                    return true
                } else {
                    cells.add(nearestCell)
                }
            }
        }

        val spells = ArrayList<SpellGrade>()
        spells.add(spell!!)
        return Function.getInstance().invocIfPossible(fight, fighter, spells)
    }

    fun getNearest(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
            if (d < dist) {
                dist = d
                curF = f
            }
        }
        return curF
    }

    fun attackIfPossibleAll(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        val SS = getBestSpellForTarget(fight, fighter, target, fighter.cell!!.id)
        if (target == null)
            return 0
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun moveToAttackIfPossibleAll(fight: Fight?, fighter: Fighter?): Int {
        if (fight == null || fighter == null)
            return -1
        val target = getNearest(fight, fighter)
        val distMin = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, target!!.cell!!.id)
        val sorts = getLaunchableSort(fighter, fight, distMin) ?: return -1
        val cells = PathFinding.getListCaseFromFighter(fight, fighter, fighter.cell!!.id, sorts) ?: return -1
        var CellDest = 0
        var bestSS: SpellGrade? = null
        val bestInvok = intArrayOf(1000, 0, 0, 0, -1)
        val bestFighter = intArrayOf(1000, 0, 0, 0, -1)
        var targetCell = -1
        for (i in cells) {
            for (S in sorts) {
                if (fight.canCastSpell1(fighter, S, target.cell!!, i)) {
                    val dist = PathFinding.getDistanceBetween(fight.getMapOld(), fighter.cell!!.id, target.cell!!.id)
                    if (!PathFinding.isNextTo(fighter.fight!!.getMap(), fighter.cell!!.id, target.cell!!.id)) {
                        if (target.isInvocation) {
                            if (dist < bestInvok[0]) {
                                bestInvok[0] = dist
                                bestInvok[1] = i
                                bestInvok[2] = 1
                                bestInvok[3] = 1
                                bestInvok[4] = target.cell!!.id
                                bestSS = S
                            }

                        } else {
                            if (dist < bestFighter[0]) {
                                bestFighter[0] = dist
                                bestFighter[1] = i
                                bestFighter[2] = 1
                                bestFighter[3] = 0
                                bestFighter[4] = target.cell!!.id
                                bestSS = S
                            }

                        }
                    } else {
                        if (dist < bestFighter[0]) {
                            bestFighter[0] = dist
                            bestFighter[1] = i
                            bestFighter[2] = 1
                            bestFighter[3] = 0
                            bestFighter[4] = target.cell!!.id
                            bestSS = S
                        }
                    }
                }
            }
        }
        if (bestFighter[1] != 0) {
            CellDest = bestFighter[1]
            targetCell = bestFighter[4]
        } else if (bestInvok[1] != 0) {
            CellDest = bestInvok[1]
            targetCell = bestInvok[4]
        } else
            return -1
        if (CellDest == 0)
            return -1
        if (CellDest == fighter.cell!!.id)
            return targetCell + bestSS!!.spellID * 1000
        val path = AstarPathfinding(fight.getMapOld(), fight, fighter.cell!!.id, CellDest).getShortestPath(-1) ?: return -1
        var pathstr = ""
        try {
            var curCaseID = fighter.cell!!.id
            val curDir = 0
            path.add(fight.getMapOld().getCase(CellDest)!!)
            for (c in path) {
                if (curCaseID == c.id)
                    continue // Empche le d == 0
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, fight.getMap(), true)
                if (d.toInt() == 0)
                    return -1 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (path.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id
            }
            if (curCaseID != fighter.cell!!.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveToAttackIfPossibleAll", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        fight.onFighterDeplace(fighter, GA)

        return targetCell + bestSS!!.spellID * 1000
    }

    fun attackIfPossiblesacrifier(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 233)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun IfPossibleRasboulvulner(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 1039)
                SS = a
        }
        if (target == null)
            return 666
        if (fighter.pa < 14)
            return 0
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)

        if (attack != 0) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 1039, target.id.toString() + "", target.id.toString() + ",+" + 1)
            return attack
        }
        return 0
    }

    fun invoctantaIfPossible(fight: Fight?, fighter: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (fighter.nbInvocation() >= 4)
            return false
        val nearest = getNearestEnnemy(fight, fighter)
        var nearestCell: ArrayList<GameCase>? = ArrayList()
        var spell: SpellGrade? = null
        if (fighter.haveState(36)) {
            spell = World.world.getSort(1110)!!.getStatsByLevel(5)
            fighter.setState(36, 0)
        }
        if (fighter.haveState(37)) {
            spell = World.world.getSort(1109)!!.getStatsByLevel(5)
            fighter.setState(37, 0)
        }
        if (fighter.haveState(38)) {
            spell = World.world.getSort(1108)!!.getStatsByLevel(5)
            fighter.setState(38, 0)
        }
        if (fighter.haveState(35)) {
            spell = World.world.getSort(1107)!!.getStatsByLevel(5)
            fighter.setState(35, 0)
        }
        if (nearest == null) {
            for (target in fight.getFighters(fighter.otherTeam)) {
                if (target.team == fighter.team) {
                    continue
                }
                nearestCell = PathFinding.getAvailableCellsTowardCible(fighter.cell!!.id, fight.getMapOld(), target, fight)
                if (nearestCell!!.isEmpty()) {
                    break
                }
                for (cell in nearestCell) {
                    if (fight.canCastSpell1(fighter, spell!!, cell, -1)) {
                        fight.tryCastSpell(fighter, spell, cell.id)
                        return true
                    }
                }
            }
        } else {
            val ennemyforInvo = Function.getInstance().getNearestEnnemynbrcasemax(fight, fighter, 1, 50)
            nearestCell = PathFinding.getAvailableCellsTowardCible(fighter.cell!!.id, fight.getMapOld(), ennemyforInvo!!, fight)
            if (nearestCell!!.isEmpty()) {
                return false
            }
            for (cell in nearestCell) {
                if (fight.canCastSpell1(fighter, spell!!, cell, -1)) {
                    fight.tryCastSpell(fighter, spell, cell.id)
                    return true
                }
            }
        }
        return true
    }

    fun buffIfPossibleKrala(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        var SS: SpellGrade? = null
        if (fighter.haveState(31) && fighter.haveState(32) && fighter.haveState(33) && fighter.haveState(34)) {
            SS = World.world.getSort(1106)!!.getStatsByLevel(5)
        }
        if (SS == null)
            return false
        val buff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (buff != 0)
            return false
        return true
    }

    fun buffIfPossibleKitsou(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        var SS: SpellGrade? = null
        SS = World.world.getSort(521)!!.getStatsByLevel(5)
        if (SS == null)
            return false
        val buff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (buff != 0)
            return false
        return true
    }

    fun buffIfPossibleTortu(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 1019)
                SS = a
        }
        if (SS == null)
            return false
        val buff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (buff != 0)
            return false
        return true
    }

    fun tpIfPossibleTynril(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 1060)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun pmgongon(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 284)
                SS = a
        }
        if (target == null)
            return 0
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun tpIfPossibleRasboul(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 1041)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun HealIfPossiblefriend(fight: Fight?, f: Fighter?, target: Fighter?): Boolean//boolean para elegir entra auto-curación o curación alli
    {
        var target = target
        if (fight == null || f == null || target == null)
            return false
        if (f.isDead)
            return false
        var SS: SpellGrade? = null


        var curF: Fighter? = null
        var PDVPERmin = 100
        var curSS: SpellGrade? = null
        for (F in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (F === f)
                continue
            if (F.isDead)
                continue
            if (F.team == f.team) {
                val PDVPER = F.pdv * 100 / F.pdvMax
                if (PDVPER < PDVPERmin && PDVPER < 95) {
                    var infl = 0
                    if (f.isCollector) {
                        for (ss in World.world.getGuild(f.collector!!.guildId).spells) {
                            if (ss.value == null)
                                continue
                            if (infl < calculInfluenceHeal(ss.value!!)
                                    && calculInfluenceHeal(ss.value!!) != 0
                                    && fight.canCastSpell1(f, ss.value!!, F.cell!!, -1))//Si el hechizo es más interesante
                            {
                                infl = calculInfluenceHeal(ss.value!!)
                                curSS = ss.value!!
                            }
                        }
                    } else {
                        for (ss in f.mob!!.spells) {
                            if (infl < calculInfluenceHeal(ss.value)
                                    && calculInfluenceHeal(ss.value) != 0
                                    && fight.canCastSpell1(f, ss.value, F.cell!!, -1))//Si el hechizo es más interesante
                            {
                                infl = calculInfluenceHeal(ss.value)
                                curSS = ss.value
                            }
                        }
                    }
                    if (curSS !== SS && curSS != null) {
                        curF = F
                        SS = curSS
                        PDVPERmin = PDVPER
                    }
                }
            }
        }
        target = curF
        if (target == null)
            return false
        if (target.isFullPdv)
            return false
        if (SS == null)
            return false
        val heal = fight.tryCastSpell(f, SS, target.cell!!.id)
        if (heal != 0)
            return false

        return true
    }

    fun tpIfPossibleKaskargo(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 445)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun attackIfPossibleKaskargo(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null) return 0

        var spellStat: SpellGrade? = null
        var cell = PathFinding.getCaseBetweenEnemy(fighter.cell!!.id, fight.getMap(), fight)

        for (spellStats in fighter.mob!!.spells.values)
            if (spellStats.spellID == 949) {
                spellStat = spellStats; break }

        var i = 10
        while (i > 0) {
            for (glyph in fight.getAllGlyphs())
                if (glyph != null && glyph.cell.id == cell)
                    cell = PathFinding.getCaseBetweenEnemy(fighter.cell!!.id, fight.getMap(), fight)
            i--
        }

        if (target == null) return 666
        val attack = fight.tryCastSpell(fighter, spellStat!!, cell)
        if (attack != 0) return attack
        return 0
    }

    fun attackIfPossiblePeki(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null || target == null)
            return 0
        var SS: SpellGrade? = null
        var cell = 0
        for (S in fighter.mob!!.spells) {
            val cellID = target.cell!!.id
            if (S.value.spellID == 1280) {
                cell = cellID
                SS = S.value
            }
        }
        val attack = fight.tryCastSpell(fighter, SS!!, cell)

        if (attack != 0)
            return 2000
        return 0
    }

    fun attackIfPossibleRN(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null || target == null)
            return 0
        var SS: SpellGrade? = null
        var cell = 0
        for (S in fighter.mob!!.spells) {
            val cellID = target.cell!!.id
            if (S.value.spellID == 1006) {
                cell = cellID
                SS = S.value
            }
        }
        if (!fight.canCastSpell1(fighter, SS!!, fight.getMap().getCase(cell)!!, -1))
            return 0
        val attack = fight.tryCastSpell(fighter, SS, cell)

        if (attack != 0)
            return 2000
        return 0
    }

    fun attackIfPossibleBuveur(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        var cell = 0
        for (S in fighter.mob!!.spells) {
            val cellID = fighter.cell!!.id
            if (S.value.spellID == 808) {
                cell = cellID
                SS = S.value
            }
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, cell)

        if (attack != 0)
            return 800
        return 0
    }

    fun attackIfPossibleWobot(fight: Fight?, fighter: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        var cell = 0
        for (S in fighter.mob!!.spells) {
            val cellID = PathFinding.getCaseBetweenEnemy(fighter.cell!!.id, fight.getMap(), fight)
            if (S.value.spellID == 335) {
                cell = cellID
                SS = S.value
            }
        }
        val attack = fight.tryCastSpell(fighter, SS!!, cell)

        if (attack != 0)
            return 800
        return 0
    }

    fun attackIfPossibleTynril(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        if (target == null)
            return 666
        if (fighter.mob!!.template.id == 1087) {//ahuri  /debilidad tierra
            if (target.hasBuff(215)) {
                SS = findSpell(fighter, 1059)
            } else {
                SS = findSpell(fighter, 1058)
            }
        } else if (fighter.mob!!.template.id == 1085) {//deconcerter  /debilidad agua
            if (target.hasBuff(216)) {
                SS = findSpell(fighter, 1059)
            } else {
                SS = findSpell(fighter, 1058)
            }
        } else if (fighter.mob!!.template.id == 1072) {//consterner  /debilidad área
            if (target.hasBuff(217)) {
                SS = findSpell(fighter, 1059)
            } else {
                SS = findSpell(fighter, 1058)
            }
        } else if (fighter.mob!!.template.id == 1086) {//perfide  /debilidad fuego
            if (target.hasBuff(218)) {
                SS = findSpell(fighter, 1059)
            } else {
                SS = findSpell(fighter, 1058)
            }
        }

        if (fight.canCastSpell1(fighter, SS!!, target.cell!!, -1)) {
            return fight.tryCastSpell(fighter, SS, target.cell!!.id)
        }
        return 0
    }

    fun findSpell(fighter: Fighter, id: Int): SpellGrade? {
        for (spell in fighter.mob!!.spells.values) {
            if (spell != null && spell.spellID == id)
                return spell
        }
        return null
    }

    fun moveNearIfPossible(fight: Fight?, F: Fighter?, T: Fighter?): Boolean {
        if (fight == null)
            return false
        if (F == null)
            return false
        if (T == null)
            return false
        if (F.getCurPm(fight) <= 0)
            return false
        val map = fight.getMap() ?: return false
        val cell = F.cell ?: return false
        val cell2 = T.cell ?: return false
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return false

        var cellID = PathFinding.getNearestCellAround(map, cell2.id, cell.id, null)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellAround(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cell2.id).getShortestPath(-1)
        if (path == null || path.isEmpty())
            return false
        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return false //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveNearIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        val result = fight.onFighterDeplace(F, GA)

        return result
    }

    fun getMaxCellForTP(fight: Fight?, F: Fighter?, T: Fighter?, dist: Int): Int {
        if (fight == null || F == null || T == null || dist < 1)
            return -1

        val map = fight.getMap()
        val cell = F.cell
        val cell2 = T.cell

        if (map == null || cell == null || cell2 == null || PathFinding.isNextTo(map, cell.id, cell2.id))
            return -1

        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cell2.id).getShortestPath(-1)

        if (path == null || path.isEmpty())
            return -1

        var cellId = -1

        for (a in 0 until dist) {
            if (path.size == a) break
            cellId = path[a].id
        }

        return cellId
    }

    fun attackIfPossibleDiscipleimpair(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null
        for ((_, a) in fighter.mob!!.spells) {
            if (a.spellID == 3501)
                SS = a
        }
        if (target == null)
            return 666
        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)
        if (attack != 0)
            return attack
        return 0
    }

    fun attackBondIfPossible(fight: Fight?, fighter: Fighter?, target: Fighter?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var cell = 0
        var SS2: SpellGrade? = null

        if (target == null)
            return 0
        for (S in fighter.mob!!.spells) {
            val cellID = PathFinding.getCaseBetweenEnemy(target.cell!!.id, fight.getMap(), fight)
            var effet4 = false
            var effet6 = false

            for (f in S.value.effects) {
                if (f.effectID == 4)
                    effet4 = true
                if (f.effectID == 6) {
                    effet6 = true
                    effet4 = true
                }
            }
            if (effet4 == false)
                continue
            if (effet6 == false) {
                cell = cellID
                SS2 = S.value
            } else {
                cell = target.cell!!.id
                SS2 = S.value
            }
        }
        if (cell >= 15 && cell <= 463 && SS2 != null) {
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack != 0)
                return SS2.spell.duration
        } else {
            if (target == null || SS2 == null)
                return 0
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack != 0)
                return SS2.spell.duration
        }
        return 0
    }

    fun attackIfPossibleDisciplepair(fight: Fight?, fighter: Fighter?, target: Fighter?): Int {// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
        if (fight == null || fighter == null) return 0
        var SS: SpellGrade? = null

        for (spellStats in fighter.mob!!.spells.values)
            if (spellStats.spellID == 3500)
                SS = spellStats

        if (target == null) return 666

        val attack = fight.tryCastSpell(fighter, SS!!, target.cell!!.id)

        if (attack != 0) return attack
        return 0
    }

    fun moveFarIfPossible(fight: Fight?, F: Fighter?): Int {
        if (fight == null || F == null)
            return 0
        if (fight.getMap() == null)
            return 0
        var nbrcase = 0
        //Se crer una lista de distancia entra enemigo y de cellid, nosotros permite saber si un enemigo es coll  nosotros
        val dist = intArrayOf(1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000)
        val cell = intArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
        for (i in 0..9)//se repete 10 vez para los 10 jugadores enemigos potentielle
        {
            for (f in fight.getFighters(3)) {

                if (f.isDead)
                    continue
                if (f === F || f.team == F.team)
                    continue
                val cellf = f.cell!!.id
                if (cellf == cell[0] || cellf == cell[1] || cellf == cell[2]
                        || cellf == cell[3] || cellf == cell[4]
                        || cellf == cell[5] || cellf == cell[6]
                        || cellf == cell[7] || cellf == cell[8]
                        || cellf == cell[9])
                    continue
                var d = 0
                d = PathFinding.getDistanceBetween(fight.getMap(), F.cell!!.id, f.cell!!.id)
                if (d < dist[i]) {
                    dist[i] = d
                    cell[i] = cellf
                }
                if (dist[i] == 1000) {
                    dist[i] = 0
                    cell[i] = F.cell!!.id
                }
            }
        }
        //if(dist[0] == 0)return false;//Si ennemi "coll"

        val dist2 = intArrayOf(0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
        val PM = F.getCurPm(fight)
        var caseDepart = F.cell!!.id
        var destCase = F.cell!!.id
        val caseUse = ArrayList<Int>()
        caseUse.add(caseDepart) // No se vuelve a su posición de dpart
        for (i in 0..PM)//Para cada PM se analyse la mejor casilla a tomar. es a decir más liogne de todos.
        {
            if (destCase > 0)
                caseDepart = destCase
            var curCase = caseDepart

            /** En +15 **/
            curCase += 15
            var infl = 0
            var inflF = 0
            for (a in 0..9) {
                if (dist[a] == 0) break
                dist2[a] = PathFinding.getDistanceBetween(fight.getMap(), curCase, cell[a])//para cada enemigo se cálculo la nueva distancia desde esta nueva casilla (curCase)
                if (dist2[a] > dist[a])//Si la celda (curCase) pedir y más distante que la prcedente de el enemigo entonces se dirrige el mouvement hacia ella
                    infl++
            }

            if (infl > inflF
                    && curCase >= 15
                    && curCase <= 463
                    && testCotes(destCase, curCase)
                    && fight.getMap().getCase(curCase)!!.isWalkable(false, true, -1)
                    && fight.getMap().getCase(curCase)!!.fighters.isEmpty()
                    && !caseUse.contains(curCase))//Si el influencia (infl) es más fuerte en comparación con inflF se guarda la casilla si aquella-ci es válido
            {
                inflF = infl
                destCase = curCase
            }
            /** En +15 **/

            /** En +14 **/
            curCase = caseDepart + 14
            infl = 0

            for (a in 0..9) {
                if (dist[a] == 0) break
                dist2[a] = PathFinding.getDistanceBetween(fight.getMap(), curCase, cell[a])
                if (dist2[a] > dist[a])
                    infl++
            }

            if (infl > inflF
                    && curCase >= 15
                    && curCase <= 463
                    && testCotes(destCase, curCase)
                    && fight.getMap().getCase(curCase)!!.isWalkable(false, true, -1)
                    && fight.getMap().getCase(curCase)!!.fighters.isEmpty()
                    && !caseUse.contains(curCase)) {
                inflF = infl
                destCase = curCase
            }
            /** En +14 **/

            /** En -15 **/
            curCase = caseDepart - 15
            infl = 0
            for (a in 0..9) {
                if (dist[a] == 0) break
                dist2[a] = PathFinding.getDistanceBetween(fight.getMap(), curCase, cell[a])
                if (dist2[a] > dist[a])
                    infl++
            }

            if (infl > inflF
                    && curCase >= 15
                    && curCase <= 463
                    && testCotes(destCase, curCase)
                    && fight.getMap().getCase(curCase)!!.isWalkable(false, true, -1)
                    && fight.getMap().getCase(curCase)!!.fighters.isEmpty()
                    && !caseUse.contains(curCase)) {
                inflF = infl
                destCase = curCase
            }
            /** En -15 **/

            /** En -14 **/
            curCase = caseDepart - 14
            infl = 0
            for (a in 0..9) {
                if (dist[a] == 0) break
                dist2[a] = PathFinding.getDistanceBetween(fight.getMap(), curCase, cell[a])
                if (dist2[a] > dist[a])
                    infl++
            }

            if (infl > inflF
                    && curCase >= 15
                    && curCase <= 463
                    && testCotes(destCase, curCase)
                    && fight.getMap().getCase(curCase)!!.isWalkable(false, true, -1)
                    && fight.getMap().getCase(curCase)!!.fighters.isEmpty()
                    && !caseUse.contains(curCase)) {
                inflF = infl
                destCase = curCase
            }
            /** En -14 **/
            caseUse.add(destCase)
        }
        if (destCase < 15
                || destCase > 463
                || destCase == F.cell!!.id
                || !fight.getMap().getCase(destCase)!!.isWalkable(false, true, -1))
            return 0

        if (F.pm <= 0)
            return 0
        val path = AstarPathfinding(fight.getMap(), fight, F.cell!!.id, destCase).getShortestPath(-1) ?: return 0
        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = F.cell!!.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, fight.getMap(), true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != F.cell!!.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveFarIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr

        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun testCotes(cellWeAre: Int, cellWego: Int): Boolean//Nosotros permite prohibir el dplacement del borde hacia de celdas fuera de mapa
    {
        if (cellWeAre == 15 || cellWeAre == 44 || cellWeAre == 73
                || cellWeAre == 102 || cellWeAre == 131 || cellWeAre == 160
                || cellWeAre == 189 || cellWeAre == 218 || cellWeAre == 247
                || cellWeAre == 276 || cellWeAre == 305 || cellWeAre == 334
                || cellWeAre == 363 || cellWeAre == 392 || cellWeAre == 421
                || cellWeAre == 450) {
            if (cellWego == cellWeAre + 14 || cellWego == cellWeAre - 15)
                return false
        }
        if (cellWeAre == 28 || cellWeAre == 57 || cellWeAre == 86
                || cellWeAre == 115 || cellWeAre == 144 || cellWeAre == 173
                || cellWeAre == 202 || cellWeAre == 231 || cellWeAre == 260
                || cellWeAre == 289 || cellWeAre == 318 || cellWeAre == 347
                || cellWeAre == 376 || cellWeAre == 405 || cellWeAre == 434
                || cellWeAre == 463) {
            if (cellWego == cellWeAre + 15 || cellWego == cellWeAre - 14)
                return false
        }

        if (cellWeAre >= 451 && cellWeAre <= 462) {
            if (cellWego == cellWeAre + 15 || cellWego == cellWeAre + 14)
                return false
        }
        if (cellWeAre >= 16 && cellWeAre <= 27) {
            if (cellWego == cellWeAre - 15 || cellWego == cellWeAre - 14)
                return false
        }
        return true
    }

    fun invocIfPossible(fight: Fight?, fighter: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (fighter.nbInvocation() >= fighter.totalStats.getEffect(EffectConstant.STATS_CREATURE))
            return false
        val nearest = getNearestEnnemy(fight, fighter) ?: return false
        var nearestCell = fighter.cell!!.id
        val limit = 30
        var _loc0_ = 0
        var spell: SpellGrade? = null
        while (run { spell = getInvocSpell(fight, fighter, nearestCell); spell } == null
                && _loc0_++ < limit) {
            nearestCell = PathFinding.getCaseBetweenEnemy(fighter.cell!!.id, fight.getMap(), fight)
        }
        if (nearestCell == -1)
            return false
        if (spell == null)
            return false
        val invoc = fight.tryCastSpell(fighter, spell, nearestCell)
        if (invoc != 0)
            return false
        return true
    }

    fun invocIfPossible(fight: Fight?, fighter: Fighter?, Spelllist: List<SpellGrade>?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (fighter.nbInvocation() >= fighter.totalStats.getEffect(EffectConstant.STATS_CREATURE))
            return false
        val nearest = getNearestEnnemy(fight, fighter) ?: return false
        var nearestCell = fighter.cell!!.id
        val limit = 10
        var _loc0_ = 0
        var spell: SpellGrade? = null
        while (run { spell = getInvocSpellDopeul(fight, fighter, nearestCell, Spelllist); spell } == null
                && _loc0_++ < limit) {
            val caseId = PathFinding.getCaseBetweenEnemy(fighter.cell!!.id, fight.getMap(), fight, fighter)
            if (caseId != fighter.cell!!.id) {
                nearestCell = caseId
            }
        }

        if (nearestCell == -1)
            return false
        if (spell == null)
            return false
        if (nearestCell == fighter.cell!!.id) {
            val dir = PathFinding.getDirBetweenTwoCase(fighter.cell!!.id, nearest.cell!!.id, fight.getMap(), true)
            var finish = false
            var po = spell!!.maxPO
            while (!finish) {

                nearestCell = PathFinding.getCaseIdWithPo(fighter.cell!!.id, dir, po)
                if (fight.getMap().getCase(nearestCell) != null) {
                    if (fight.getMap().getCase(nearestCell)!!.isWalkable(false, true, -1)) {
                        finish = true
                    } else {
                        if (po > 1) {
                            po -= 1
                        } else {
                            finish = true
                        }
                    }
                } else {
                    if (po > 1) {
                        po -= 1
                    } else {
                        finish = true
                    }
                }
            }
        }

        val invoc = fight.tryCastSpell(fighter, spell, nearestCell)
        if (invoc != 0)
            return false
        return true
    }

    fun invocIfPossibleloin(fight: Fight?, fighter: Fighter?, Spelllist: List<SpellGrade>?, Cible: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false

        val nbinvoactu = fighter.nbInvocation()
        val nbinvoMax = fighter.totalStats.getEffect(EffectConstant.STATS_CREATURE)
        if (nbinvoactu >= nbinvoMax)
            return false

        val nearest = Cible ?: return false

        var nearestCell = fighter.cell!!.id
        var spell: SpellGrade? = null

        val caseATester = PathFinding.getAvailableCellsTowardCible(nearestCell, fight.getMap(), nearest, fight)
        for (pos in caseATester!!) {
            nearestCell = pos.id
            spell = getInvocSpellDopeul(fight, fighter, nearestCell, Spelllist)
            if (spell != null) {
                break
            }
        }
        var maxPo = 2

        for (spellStats in Spelllist!!) {
            if (spellStats.maxPO > maxPo) {
                // Se toma que los hechizos que tape el queda se se en fou de la PO
                if (spellStats.typeSwitchSpellEffects == 2) {
                    maxPo = spellStats.maxPO
                }
            }
        }

        var minPo = 1
        for (spellStats in Spelllist) {
            if (spellStats.minPO > minPo) {
                // Se toma que los hechizos que tape el queda se se en fou de la PO
                if (spellStats.typeSwitchSpellEffects == 2) {
                    minPo = spellStats.minPO
                }
            }
        }

        if (nearestCell == -1) {
            val casesEnLDV = PathFinding.getAllCellsWithLOS(fighter, fight, maxPo, minPo)
            for (pos in casesEnLDV) {
                nearestCell = pos.id
                spell = getInvocSpellDopeul(fight, fighter, nearestCell, Spelllist)
                if (spell != null) {
                    break
                }
            }
        }

        if (nearestCell == -1)
            return false

        if (spell == null)
            return false

        val invoc = fight.tryCastSpell(fighter, spell, nearestCell)
        if (invoc != 0)
            return false
        return true
    }

    fun getInvocSpell(fight: Fight?, fighter: Fighter?, nearestCell: Int): SpellGrade? {
        if (fight == null || fighter == null)
            return null
        if (fighter.mob == null)
            return null
        if (fight.getMap() == null)
            return null
        if (fight.getMap().getCase(nearestCell) == null)
            return null
        for (SS in fighter.mob!!.spells) {
            if (!fight.canCastSpell1(fighter, SS.value, fight.getMap().getCase(nearestCell)!!, -1))
                continue
            for (SE in SS.value.effects)
                if (SE.effectID == 181)
                    return SS.value
        }
        return null
    }

    fun HealIfPossible(fight: Fight?, f: Fighter?, autoSoin: Boolean, PDVPERmin: Int): Int//boolean para elegir entra auto-curación o curación alli
    {
        var PDVPERmin = PDVPERmin
        if (fight == null || f == null)
            return 0
        if (f.isDead)
            return 0
        if (autoSoin && f.pdv * 100 / f.pdvMax > 95)
            return 0
        var target: Fighter? = null
        var SS: SpellGrade? = null
        if (autoSoin) {
            val PDVPER = f.pdv * 100 / f.pdvMax
            if (PDVPER < PDVPERmin && PDVPER < 95) {
                target = f
                SS = getHealSpell(fight, f, target)
            }
        } else
        //slection jugador habiendo menos de pv
        {
            var curF: Fighter? = null
            //int PDVPERmin = 100;
            var curSS: SpellGrade? = null
            for (F in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (F === f)
                    continue
                if (F.isDead)
                    continue
                if (F.team == f.team) {
                    val PDVPER = F.pdv * 100 / F.pdvMax
                    if (PDVPER < PDVPERmin && PDVPER < 95) {
                        var infl = 0
                        if (f.isCollector) {
                            for (ss in World.world.getGuild(f.collector!!.guildId).spells) {
                                if (ss.value == null)
                                    continue
                                if (infl < calculInfluenceHeal(ss.value!!)
                                        && calculInfluenceHeal(ss.value!!) != 0
                                        && fight.canCastSpell1(f, ss.value!!, F.cell!!, -1))//Si el hechizo es más interesante
                                {
                                    infl = calculInfluenceHeal(ss.value!!)
                                    curSS = ss.value!!
                                }
                            }
                        } else {
                            for (ss in f.mob!!.spells) {
                                if (infl < calculInfluenceHeal(ss.value)
                                        && calculInfluenceHeal(ss.value) != 0
                                        && fight.canCastSpell1(f, ss.value, F.cell!!, -1))//Si el hechizo es más interesante
                                {
                                    infl = calculInfluenceHeal(ss.value)
                                    curSS = ss.value
                                }
                            }
                        }
                        if (curSS !== SS && curSS != null) {
                            curF = F
                            SS = curSS
                            PDVPERmin = PDVPER
                        }
                    }
                }
            }
            target = curF
        }
        if (target == null)
            return 0
        if (target.isFullPdv)
            return 0
        if (SS == null)
            return 0

        val heal = fight.tryCastSpell(f, SS, target.cell!!.id)
        if (heal != 0)
            return SS.spell.duration

        return 0
    }

    fun HealIfPossible(fight: Fight?, f: Fighter?): Int//boolean para elegir entra auto-curación o curación alli
    {
        if (fight == null || f == null)
            return 0
        if (f.isDead)
            return 0
        var target: Fighter? = null
        var SS: SpellGrade? = null
        target = f
        SS = World.world.getSort(587)!!.getStatsByLevel(f.lvl)
        if (SS == null)
            return 0
        val heal = fight.tryCastSpell(f, SS, target.cell!!.id)
        if (heal != 0)
            return SS.spell.duration
        return 0
    }

    fun HealIfPossible(fight: Fight?, f: Fighter?, A: Fighter?, Spell: SpellGrade?): Int //boolean para elegir entra auto-curación o curación alli
    {
        if (fight == null || f == null || A == null)
            return 0
        if (f.isDead)
            return 0
        val SS = Spell ?: return 0
        val heal = fight.tryCastSpell(f, SS, A.cell!!.id)
        if (heal != 0)
            return SS.spell.duration
        return 0
    }

    fun HealIfPossible(fight: Fight?, f: Fighter?, autoSoin: Boolean): Boolean//boolean para elegir entra auto-curación o curación alli
    {
        if (fight == null || f == null)
            return false
        if (f.isDead)
            return false
        if (autoSoin && f.pdv * 100 / f.pdvMax > 95)
            return false
        var target: Fighter? = null
        var SS: SpellGrade? = null
        if (autoSoin) {
            target = f
            SS = getHealSpell(fight, f, target)
        } else
        //slection jugador habiendo menos de pv
        {
            var curF: Fighter? = null
            var PDVPERmin = 100
            var curSS: SpellGrade? = null
            for (F in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (F === f)
                    continue
                if (F.isDead)
                    continue
                if (F.team == f.team) {
                    val PDVPER = F.pdv * 100 / F.pdvMax
                    if (PDVPER < PDVPERmin && PDVPER < 95) {
                        var infl = 0
                        if (f.isCollector) {
                            for (ss in World.world.getGuild(f.collector!!.guildId).spells) {
                                if (ss.value == null)
                                    continue
                                if (infl < calculInfluenceHeal(ss.value!!)
                                        && calculInfluenceHeal(ss.value!!) != 0
                                        && fight.canCastSpell1(f, ss.value!!, F.cell!!, -1))//Si el hechizo es más interesante
                                {
                                    infl = calculInfluenceHeal(ss.value!!)
                                    curSS = ss.value!!
                                }
                            }
                        } else {
                            for (ss in f.mob!!.spells) {
                                if (infl < calculInfluenceHeal(ss.value)
                                        && calculInfluenceHeal(ss.value) != 0
                                        && fight.canCastSpell1(f, ss.value, F.cell!!, -1))//Si el hechizo es más interesante
                                {
                                    infl = calculInfluenceHeal(ss.value)
                                    curSS = ss.value
                                }
                            }
                        }
                        if (curSS !== SS && curSS != null) {
                            curF = F
                            SS = curSS
                            PDVPERmin = PDVPER
                        }
                    }
                }
            }
            target = curF
        }
        if (target == null)
            return false
        if (target.isFullPdv)
            return false
        if (SS == null)
            return false
        val heal = fight.tryCastSpell(f, SS, target.cell!!.id)
        if (heal != 0)
            return false

        return true
    }

    fun buffIfPossible(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        val SS = getBuffSpell(fight, fighter, target) ?: return false
        val buff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (buff != 0)
            return false
        return true
    }

    fun debuffIfPossiblePerco(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        var SS: SpellGrade? = null
        if (target.fightBuff.isEmpty()) {
            return false
        }
        val guild = World.world.getGuild(fighter.collector!!.guildId)
        val guildSpells = guild.spells
        if (guildSpells[460] != null) {
            SS = guildSpells[460]
        }
        if (SS == null)
            return false
        val debuff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (debuff != 0)
            return false
        return true
    }

    fun debuffIfPossible(fight: Fight?, fighter: Fighter?, target: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        var SS: SpellGrade? = null
        if (target.fightBuff.isEmpty()) {
            return false
        }
        for (spell in fighter.mob!!.spells.values) {
            for (spellEffect in spell.effects) {
                if (spellEffect.effectID == 132) {
                    SS = spell
                }
            }
        }
        if (SS == null)
            return false
        val debuff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (debuff != 0)
            return false
        return true
    }

    fun getBuffSpell(fight: Fight?, F: Fighter?, T: Fighter): SpellGrade? {
        if (fight == null || F == null)
            return null
        var infl = -1500000
        var ss: SpellGrade? = null
        if (F.isCollector) {
            for (SS in World.world.getGuild(F.collector!!.guildId).spells) {
                if (SS.value == null)
                    continue
                if (infl < calculInfluence(SS.value!!, F, T)
                        && calculInfluence(SS.value!!, F, T) > 0
                        && fight.canCastSpell1(F, SS.value!!, T.cell!!, -1))//Si el hechizo es más interesante
                {
                    infl = calculInfluence(SS.value!!, F, T)
                    ss = SS.value!!
                }
            }
        } else {
            for (SS in F.mob!!.spells) {
                val inf = calculInfluence(SS.value, F, T)
                if (infl < inf
                        && SS.value.typeSwitchSpellEffects == 1
                        && fight.canCastSpell1(F, SS.value, T.cell!!, -1))//Si el hechizo es más interesante
                {
                    infl = calculInfluence(SS.value, F, T)
                    ss = SS.value
                }
            }
        }
        return ss
    }

    fun buffIfPossible(fight: Fight?, fighter: Fighter?, target: Fighter?, Spelllist: List<SpellGrade>?): Boolean {
        if (fight == null || fighter == null)
            return false
        if (target == null)
            return false
        val SS = getBuffSpellDopeul(fight, fighter, target, Spelllist) ?: return false
        val buff = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (buff == 0)
            return true

        return false
    }

    fun mobilityIfPossible(fight: Fight?, fighter: Fighter?, Cible: Fighter?): Boolean {
        if (fight == null || fighter == null)
            return false
        val nearest = Cible ?: return false
        var nearestCell = fighter.cell!!.id

        var spell: SpellGrade? = null
        val caseATester = PathFinding.getAvailableCellsTowardCible(nearestCell, fight.getMap(), nearest, fight)
        for (pos in caseATester!!) {
            //Cible.getPlayer().send("Gf901|" + pos.getId());
            nearestCell = pos.id
            spell = getTpSpell(fight, fighter, nearestCell)
            if (spell != null) {
                break
            }
        }

        if (nearestCell == -1)
            return false

        if (spell == null)
            return false
        val tp = fight.tryCastSpell(fighter, spell, nearestCell)
        if (tp != 0)
            return false
        return true
    }

    fun getHealSpell(fight: Fight?, F: Fighter?, T: Fighter): SpellGrade? {
        if (fight == null || F == null)
            return null
        var infl = 0
        var ss: SpellGrade? = null
        if (F.isCollector) {
            for (SS in World.world.getGuild(F.collector!!.guildId).spells) {
                if (SS.value == null)
                    continue
                if (infl < calculInfluenceHeal(SS.value!!)
                        && calculInfluenceHeal(SS.value!!) != 0
                        && fight.canCastSpell1(F, SS.value!!, T.cell!!, -1))//Si el hechizo es más interesante
                {
                    infl = calculInfluenceHeal(SS.value!!)
                    ss = SS.value!!
                }
            }
        } else {
            for (SS in F.mob!!.spells) {
                if (SS.value == null)
                    continue
                if (infl < calculInfluenceHeal(SS.value)
                        && calculInfluenceHeal(SS.value) != 0
                        && fight.canCastSpell1(F, SS.value, T.cell!!, -1))//Si el hechizo es más interesante
                {
                    infl = calculInfluenceHeal(SS.value)
                    ss = SS.value
                }
            }
        }
        return ss
    }

    fun moveautourIfPossible(fight: Fight?, F: Fighter?, T: Fighter?): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0

        var cellID = PathFinding.getNearestCellAroundGA(map, cell2.id, cell.id, null)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellAroundGA(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cellID).getShortestPath(-1)
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveautourIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 200
    }

    fun moveIfPossiblecontremur(fight: Fight?, F: Fighter?, T: Fighter?): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0

        var cellID = PathFinding.getNearenemycontremur(map, cell2.id, cell.id, null)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellAroundGA(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cellID).getShortestPath(-1)
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveIfPossiblecontremur", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun movetoAttackwithLOS(fight: Fight?, F: Fighter?, T: Fighter?, dist: Int): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        // Ya en posición para taper en línea de Vista y a la distancia voulue
        if (PathFinding.checkLoSBetween2Cells(fight.getMap(), cell.id, cell2.id) && PathFinding.getDistanceBetween(fight.getMap(), cell.id, cell2.id) <= dist)
            return 0

        var nbrcase = 0


        val CellsWithLos = PathFinding.getAllCellsWithLOS(T, fight, dist)
        var mpToJoin = 30
        var cellvoulu = -1
        var path: ArrayList<GameCase>? = ArrayList()
        for (cellinLos in CellsWithLos) {
            try {
                if (cellinLos.fighters.isEmpty()) {

                    val path2 = AstarPathfinding(fight.getMapOld(), fight, F.cell!!.id, cellinLos.id).getShortestPath(-1)
                    if (path2!!.size < mpToJoin) {
                        mpToJoin = path2.size
                        cellvoulu = cellinLos.id
                        path = path2
                    }
                }
            } catch (e: Exception) {

            }
        }

        var cellID = cellvoulu

        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellDiagGA(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }

        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight) && a < path.size) {
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en movetoAttackwithLOS", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr

        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 250
    }

    fun movediagIfPossible(fight: Fight?, F: Fighter?, T: Fighter?): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0

        var cellID = PathFinding.getNearestCellDiagGA(map, cell2.id, cell.id, null)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellDiagGA(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cellID).getShortestPath(-1)
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en movediagIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun getMaxLaunchableAttaque(fight: Fight?, launcher: Fighter?): Int {
        val CostBySpell = ArrayList<Int>()
        val FighterPa = launcher!!.getCurPa(fight)
        val damageID = Arrays.asList(85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100)
        if (fight == null)
            return 0
        if (launcher == null)
            return 0
        for (s in launcher.mob!!.spells.values) {
            var isAttackSpell = false
            for (spellEffect in s.effects) {
                if (damageID.contains(spellEffect.effectID)) {
                    isAttackSpell = true
                    break
                }
            }
            if (isAttackSpell) {
                CostBySpell.add(s.paCost)
            }
        }
        var count = 0
        var newPa = FighterPa
        for (i in CostBySpell) {
            newPa = newPa - i
            if (newPa >= 0) {
                count++
            }
        }


        return count
    }


    fun moveenfaceIfPossible2(fight: Fight?, F: Fighter?, T: Fighter?, dist: Int): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0

        var cellID = PathFinding.getNearestligneGA(fight, cell2.id, cell.id, null, dist)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestligneGA(fight, target.value.cell!!.id, cell.id, null, dist)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cellID).getShortestPath(0)//0pour en línea
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var ligneok = false
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            if (ligneok == true)
                break
            if (PathFinding.casesAreInSameLine(fight.getMap(), path[a].id, T.cell!!.id, 'z', 70))
                ligneok = true
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveenfaceIfPossible2", e)
        }
        if (nbrcase == 1)
            return 1
        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun moveenfaceIfPossibleWithLOS(fight: Fight?, F: Fighter?, T: Fighter?, dist: Int): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0

        // Ya en posición para taper en línea de Vista y a la distancia voulue
        if (PathFinding.casesAreInSameLine(fight.getMap(), cell2.id, cell.id, 'z', 70) && PathFinding.checkLoSBetween2Cells(fight.getMap(), cell.id, cell2.id) && PathFinding.getDistanceBetweenTwoCase(fight.getMap(), cell, cell2) < dist)
            return 0

        var nbrcase = 0
        val forbiddens = ArrayList<GameCase>()
        val allies = fight.getTeam(F.team)
        for (alier in allies.values) {
            forbiddens.add(alier.cell!!)
        }

        val InLineCells = PathFinding.getInLineCellsWithLOS(T, fight)
        var mpToJoin = 30
        var cellvoulu = -1
        var path: ArrayList<GameCase>? = ArrayList()
        for (cellinline in InLineCells) {
            if (PathFinding.getDistanceBetweenTwoCase(fight.getMap(), cellinline, T.cell) < dist && cellinline.fighters.isEmpty()) {
                //T.getPlayer().send("Gf901|" + cellinline.getId());
                val path2 = AstarPathfinding(fight.getMapOld(), fight, F.cell!!.id, cellinline.id).getShortestPath(-1)
                if (path2!!.size < mpToJoin) {
                    mpToJoin = path2.size
                    cellvoulu = cellinline.id
                    path = path2
                }
            }
        }

        //int cellID = PathFinding.getNearestligneGA(fight, cell2.getId(), cell.getId(), forbiddens, dist);
        var cellID = cellvoulu

        //T.getPlayer().send("Gf901|"+cellID);
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestligneGA(fight, target.value.cell!!.id, cell.id, forbiddens, dist)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }

        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight) && a < path.size) {
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveenfaceIfPossibleWithLOS", e)
        }
        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        //System.out.println(pathstr);

        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 250
    }

    fun moveenfaceIfPossible(fight: Fight?, F: Fighter?, T: Fighter?, dist: Int): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0
        val forbiddens = ArrayList<GameCase>()
        val allies = fight.getTeam(F.team)
        for (alier in allies.values) {
            forbiddens.add(alier.cell!!)
        }

        var cellID = PathFinding.getNearestligneGA(fight, cell2.id, cell.id, forbiddens, dist)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestligneGA(fight, target.value.cell!!.id, cell.id, forbiddens, dist)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cellID).getShortestPath(0)//0pour en línea
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var ligneok = false
        var a = 0
        while (a < F.getCurPm(fight)) {
            //System.out.println(path.get(a).getId());
            var contains1AlliesinLine = false
            if (path.size == a)
                break
            if (ligneok)
                break
            if (PathFinding.casesAreInSameLine(fight.getMap(), path[a].id, T.cell!!.id, 'z', 70)) {
                for (allie in allies.values) {
                    if (allie.team != T.team) {
                        //System.out.println("Curiosamente estoy en los mismos equipos " + path.get(a).getId());
                        if (!PathFinding.casesAreInSameLine(fight.getMap(), T.cell!!.id, allie.cell!!.id, 'z', 70)) {
                            //System.out.println("Bonne ligne" + path.get(a).getId());
                            ligneok = true
                        } else {
                            //System.out.println("Alli dedant + " + path.get(a).getId() + " Alli cell " + allie.getCell().getId());
                            contains1AlliesinLine = true
                        }
                    } else {
                        ligneok = true
                    }
                }
                if (!contains1AlliesinLine) {
                    //System.out.println("soit disant on devrait" + path.get(a).getId());
                    finalPath.add(path[a])
                } else {
                    //finalPath.add(path.get(a));
                    return 2
                }
            }
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveenfaceIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr

        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun movecacIfPossible(fight: Fight?, F: Fighter?, T: Fighter?): Int {
        if (fight == null)
            return 0
        if (F == null)
            return 0
        if (T == null)
            return 0
        if (F.getCurPm(fight) <= 0)
            return 0
        val map = fight.getMap() ?: return 0
        val cell = F.cell ?: return 0
        val cell2 = T.cell ?: return 0
        if (PathFinding.isNextTo(map, cell.id, cell2.id))
            return 0
        var nbrcase = 0

        var cellID = PathFinding.getNearestCellAround(map, cell2.id, cell.id, null)
        //Se pide el camino más corto
        //Pero el camino más corto no toma en cuenta los bordes de mapa.
        if (cellID == -1) {
            val ennemys = getLowHpEnnemyList(fight, F)
            for (target in ennemys!!.entries) {
                val cellID2 = PathFinding.getNearestCellAround(map, target.value.cell!!.id, cell.id, null)
                if (cellID2 != -1) {
                    cellID = cellID2
                    break
                }
            }
        }
        val path = AstarPathfinding(fight.getMapOld(), fight, cell.id, cell2.id).getShortestPath(-1)
        if (path == null || path.isEmpty())
            return 0

        val finalPath = ArrayList<GameCase>()
        var a = 0
        while (a < F.getCurPm(fight)) {
            if (path.size == a)
                break
            finalPath.add(path[a])
            a++
        }
        var pathstr = ""
        try {
            var curCaseID = cell.id
            val curDir = 0
            for (c in finalPath) {
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, map, true)
                if (d.toInt() == 0)
                    return 0 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (finalPath.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id

                nbrcase = nbrcase + 1
            }
            if (curCaseID != cell.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en movecacIfPossible", e)
        }

        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        if (!fight.onFighterDeplace(F, GA))
            return 0

        return nbrcase * 500
    }

    fun getNearestFriendInvoc(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 == fighter.team2 && f.isInvocation)//Si es un amigo y Si es una invocación
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }

    fun getNearestFighterInvo(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 == fighter.team2 && f.isInvocation && f.invocator === fighter)//Si es un amigo y Si es una invocación
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }


    fun getNearestInvoc(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.isInvocation)//Si es un amigo y Si es una invocación
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }

    fun getNearestFriendNoInvok(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 == fighter.team2 && !f.isInvocation)//Si es un amigo y Si es una invocación
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }

    fun getNearestFriend(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team == fighter.team)//Si es un amigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }

    fun getAllFriend(fight: Fight?, fighter: Fighter?): ArrayList<Fighter>? {
        if (fight == null || fighter == null)
            return null
        val curF = ArrayList<Fighter>()
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team == fighter.team)//Si es un amigo
            {
                curF.add(f)
            }
        }
        return curF
    }


    fun getAllyClosestToEnnemy(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team == fighter.team)//Si es un amigo
            {
                val ennemy = Function.getInstance().getNearestEnnemy(fight, f)
                val d = PathFinding.getDistanceBetween(fight.getMap(), ennemy!!.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        return curF
    }


    fun getNearestEnnemy(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        var invoStic: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue

            if (f.mob != null && f.mob!!.template != null) {
                if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, f.mob!!.template.id)) {
                    invoStic = f
                    continue
                }
            }

            if (f.team2 != fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        if (curF == null && invoStic != null) {
            curF = invoStic
        }
        return curF
    }

    fun getNearestEnnemyWithLOS(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        var invoStic: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue

            if (f.mob != null && f.mob!!.template != null) {
                if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, f.mob!!.template.id)) {
                    invoStic = f
                    continue
                }
            }

            if (!PathFinding.checkLoSBetween2Cells(fight.getMap(), fighter.cell!!.id, f.cell!!.id))
                continue

            if (f.team2 != fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        if (curF == null && invoStic != null) {
            curF = invoStic
        }
        return curF
    }


    fun getNearestEnnemyWithExclusion(fight: Fight?, fighter: Fighter?, Exclude: ArrayList<out Fighter?>): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        var invoStic: Fighter? = null

        for (f in fight.getFighters(3)) {
            if (Exclude.contains(f))
                continue

            if (f.isDead)
                continue

            if (f.mob != null && f.mob!!.template != null) {
                if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, f.mob!!.template.id)) {

                    invoStic = f
                    continue
                }
            }

            if (f.team2 != fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        if (curF == null && invoStic != null) {
            curF = invoStic
        }
        return curF
    }


    fun getNearestAlly(fight: Fight?, fighter: Fighter?): Fighter? {
        if (fight == null || fighter == null)
            return null
        var dist = 1000
        var curF: Fighter? = null
        var invoStic: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue

            if (f.mob != null && f.mob!!.template != null) {
                if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, f.mob!!.template.id)) {

                    invoStic = f
                    continue
                }
            }

            if (f.team2 == fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < dist) {
                    dist = d
                    curF = f
                }
            }
        }
        if (curF == null && invoStic != null) {
            curF = invoStic
        }
        return curF
    }

    fun getNearestEnnemynbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        //Fighter invoStic = null;
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue

            if (f.mob != null && f.mob!!.template != null) {
                if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, f.mob!!.template.id)) {
                    continue
                }
            }

            if (f.team2 != fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        distmax = d
                        curF = f
                    }
                }
            }
        }

        return curF
    }

    fun getNearEnnemylignenbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null

        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 != fighter.team2)
                curF = PathFinding.getNearestligneenemy(fight.getMap(), fighter.cell!!.id, f, distmax)


        }
        return curF
    }

    fun getNearestEnnemymurnbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 != fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        if (PathFinding.getNearenemycontremur2(fight.getMap(), f.cell!!.id, fighter.cell!!.id, null, fighter) == -1)
                            continue
                        distmax = d
                        curF = f
                    }
                }
            }
        }
        if (curF == null) {
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f.team2 != fighter.team2)//Si es un enemigo
                {
                    val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                    if (d < distmax) {
                        if (d > distmin) {
                            distmax = d
                            curF = f
                        }
                    }
                }
            }
        }
        return curF
    }

    fun getNearestAllnbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue

            val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
            if (d < distmax) {
                if (d > distmin) {
                    distmax = d
                    curF = f
                }
            }
        }
        return curF
    }

    fun getNearestAminbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 == fighter.team2)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        distmax = d
                        curF = f
                    }
                }
            }
        }
        return curF
    }

    fun getNearestAminoinvocnbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 == fighter.team2 && f.isInvocation == false)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        distmax = d
                        curF = f
                    }
                }
            }
        }
        return curF
    }

    fun getNearestinvocateurnbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 == fighter.team2 && !f.isInvocation && f === fighter.invocator)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        distmax = d
                        curF = f
                    }
                }
            }
        }
        if (curF == null)
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f.team2 == fighter.team2 && !f.isInvocation)//Si es un enemigo
                {
                    val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                    if (d < distmax) {
                        if (d > distmin) {
                            distmax = d
                            curF = f
                        }
                    }
                }
            }
        return curF
    }

    fun getNearestInvocnbrcasemax(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
        var distmax = distmax
        if (fight == null || fighter == null)
            return null
        var curF: Fighter? = null
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f.team2 == fighter.team2 && f.isInvocation)//Si es un enemigo
            {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                if (d < distmax) {
                    if (d > distmin) {
                        distmax = d
                        curF = f
                    }
                }
            }
        }
        return curF
    }

    fun attackIfPossible(fight: Fight?, fighter: Fighter?, Spell: List<SpellGrade>?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return -1

        val ennemyList = getLowHpEnnemyList(fight, fighter)
        var SS: SpellGrade? = null
        var target: Fighter? = null
        for (t in ennemyList!!.entries) {
            SS = getBestSpellForTargetDopeul(fight, fighter, t.value, fighter.cell!!.id, Spell)
            if (SS != null) {
                target = t.value
                break
            }
        }
        var curTarget = 0
        var cell = 0
        var influance = 0
        var SS2: SpellGrade? = null
        for (S in Spell!!) {
            val targetVal = getBestTargetZone(fight, fighter, S, fighter.cell!!.id, false)
            if (targetVal == -1 || targetVal == 0)
                continue
            val nbTarget = targetVal / 1000
            val cellID = targetVal - nbTarget * 1000

            if (nbTarget > curTarget) {
                influance = Function.getInfl(fight, S, fighter)
                curTarget = nbTarget
                cell = cellID
                SS2 = S
            } else {
                val nextInfluance = Function.getInfl(fight, S, fighter)
                if (nextInfluance > influance) {
                    influance = Function.getInfl(fight, S, fighter)
                    cell = cellID
                    SS2 = S
                }

            }
        }

        if (curTarget > 0 && cell >= 15 && cell <= 463 && SS2 != null) {
            //System.out.println("CellID " + cell);
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack == 0)
                return SS2.spell.duration
        } else {
            if (SS == null)
                return -1
            if (target != null) {
                val attack = fight.tryCastSpell(fighter, SS, target.cell!!.id)
                if (attack == 0) {
                    return SS.spell.duration
                }
            } else {
                if (fighter.mob!!.template.id == 1090 || fighter.mob!!.template.id == 1091 || fighter.mob!!.template.id == 1092) {
                    val cellid = getNearestFreeCell(fight, fighter)
                    if (fighter.isMob and (fighter.mob!!.template.id == 1090) and fighter.haveState(EffectConstant.ETAT_ENCRE_PRIMAIRE)) {
                        val attack2 = fight.tryCastSpell(fighter, SS, cellid)
                        if (attack2 == 0)
                            return SS.spell.duration
                    } else if (fighter.isMob and (fighter.mob!!.template.id == 1091) and fighter.haveState(EffectConstant.ETAT_ENCRE_SECONDAIRE)) {
                        val attack2 = fight.tryCastSpell(fighter, SS, cellid)
                        if (attack2 == 0)
                            return SS.spell.duration
                    } else if (fighter.isMob and (fighter.mob!!.template.id == 1092) and fighter.haveState(EffectConstant.ETAT_ENCRE_TERTIDIAIRE)) {
                        val attack2 = fight.tryCastSpell(fighter, SS, cellid)
                        if (attack2 == 0)
                            return SS.spell.duration
                    }
                } else {
                    return 0
                }
            }
        }
        return 0
    }

    fun attackTargetIfPossible(fight: Fight?, fighter: Fighter?, target2: Fighter?, Spell: SpellGrade?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return -1

        val SS = Spell
        val target = target2

        if (SS == null)
            return -1
        if (target != null) {
            val attack = fight.tryCastSpell(fighter, SS, target.cell!!.id)
            if (attack != 0 && attack != 10) {
                return SS.spell.duration
            }
        }

        return 0
    }

    fun attackallpossibletargetTillEnd(fight: Fight?, fighter: Fighter, EnnemiesInRangeNoMove: Map<Int, Fighter>, spellstat: SpellGrade): Int {
        var time = 100
        // La se lanza a todo bout de campos los hechizos restants sobria aquellos a nuestro posición
        for (target in EnnemiesInRangeNoMove.values) {
            for (i in 0..spellstat.getMaxLaunchByTarget()) {
                if (fighter.getCurPa(fight) > 0) {
                    val value = Function.getInstance().attackTargetIfPossible(fight, fighter, target, spellstat)
                    if (value != 0) {
                        time += 200
                    }
                }
            }
        }
        return time
    }


    fun attackIfPossibleglyph(fight: Fight?, fighter: Fighter?, f: Fighter?, Spell: List<SpellGrade>?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null || f == null)
            return 0
        var curTarget = 0
        var cell = 0
        var SS2: SpellGrade? = null
        for (S in Spell!!) {
            if (PathFinding.casesAreInSameLine(fight.getMap(), fighter.cell!!.id, f.cell!!.id, 'z', 70)) {

                cell = PathFinding.newCaseAfterPush(fight, fighter.cell!!, f.cell!!, -1)
                if (fight.canCastSpell1(fighter, S, fight.getMap().getCase(cell)!!, -1)) {
                    SS2 = S
                    curTarget = 100
                }
            }

            if (S.spellID == 2037) {
                cell = PathFinding.getCaseBetweenEnemy(f.cell!!.id, fight.getMap(), fight)
                SS2 = S
                if (fight.canCastSpell1(fighter, SS2, fight.getMap().getCase(cell)!!, -1))
                    curTarget = 100
            }
        }
        if (curTarget > 0 && cell >= 15 && cell <= 463 && SS2 != null) {
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack != 0)
                return SS2.spell.duration
        }
        return 0
    }

    fun attackIfPossibleCMAttirance(fight: Fight, fighter: Fighter, curPa: Int): Int {
        if (curPa == 0) {
            return -1
        }
        val fighterCell = fighter.cell
        val fighters = fight.getFighters(fighter.otherTeam)
        val fighters_sameLine = ArrayList<Fighter>()
        var AttiranceSylvestre: SpellGrade? = null
        for (spell in fighter.mob!!.spells.values) {
            if (spell.spellID == 977) {
                AttiranceSylvestre = fighter.mob!!.spells[977]
            }
        }
        if (!fighters.isEmpty()) {
            for (fighter1 in fighters) {
                if (PathFinding.casesAreInSameLine(fight.getMap(), fighterCell!!.id, fighter1.cell!!.id, 'z', 12)) {
                    fighters_sameLine.add(fighter1)
                }
            }
            if (!fighters_sameLine.isEmpty()) {
                if (fight.canCastSpell1(fighter, AttiranceSylvestre!!, fighterCell!!, -1)) {
                    fight.tryCastSpell(fighter, AttiranceSylvestre, fighterCell.id)
                    return 0
                }
            } else {
                return -1
            }
        } else {
            return -1
        }
        return -1
    }

    fun attackCacIfPossibleCM(fight: Fight, fighter: Fighter, CurPa: Int): Boolean {
        var result = false
        if (CurPa < 1) {
            result = false
        }
        var pa = CurPa
        var TornaBranches: SpellGrade? = null
        var Enracinement: SpellGrade? = null
        for (spell in fighter.mob!!.spells.values) {
            if (spell.spellID == 484) {
                TornaBranches = spell
            } else if (spell.spellID == 1021) {
                Enracinement = spell
            }
        }
        if ((TornaBranches == null) or (Enracinement == null)) {
            result = false
        }
        val ennemies = ArrayList<Fighter>()
        for (ennemie in fight.getFighters(fighter.otherTeam)) {
            if (PathFinding.isCacTo(fight.getMap(), fighter.cell!!.id, ennemie.cell!!.id)) {
                ennemies.add(ennemie)
            }
        }
        if (!ennemies.isEmpty()) {
            if (fight.canCastSpell1(fighter, Enracinement!!, fighter.cell!!, -1)) {
                fight.tryCastSpell(fighter, Enracinement, fighter.cell!!.id)
                pa -= Enracinement.paCost
                result = true
            }
            if (pa >= TornaBranches!!.paCost) {
                if (fight.canCastSpell1(fighter, TornaBranches, fighter.cell!!, -1)) {
                    fight.tryCastSpell(fighter, TornaBranches, fighter.cell!!.id)
                    result = true
                }
            }
        }
        return result
    }

    fun attackIfPossibleCM1(fight: Fight?, fighter: Fighter?, Spell: List<SpellGrade>?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var curTarget = 0
        var cell = 0
        var SS2: SpellGrade? = null
        val ennemyList = getLowHpEnnemyList(fight, fighter)
        for (S in Spell!!) {
            if (S.spellID == 483)
                continue

            if (S.spellID == 977)
                for (f in ennemyList!!.entries)
                    if (f.value != null)
                        if (!f.value.isInvocation)
                            if (PathFinding.casesAreInSameLine(fight.getMap(), fighter.cell!!.id, f.value.cell!!.id, 'z', 12)) {

                                cell = fighter.cell!!.id
                                if (fight.canCastSpell1(fighter, S, fight.getMap().getCase(cell)!!, -1)) {
                                    SS2 = S
                                    curTarget = 100
                                }
                            }
            if (S.spellID == 484)
                for (f in ennemyList!!.entries)
                    if (f.value != null)
                        if (!f.value.isInvocation)
                            if (PathFinding.casesAreInSameLine(fight.getMap(), fighter.cell!!.id, f.value.cell!!.id, 'z', 4)) {

                                cell = fighter.cell!!.id
                                if (fight.canCastSpell1(fighter, S, fight.getMap().getCase(cell)!!, -1)) {
                                    SS2 = S
                                    curTarget = 100
                                }
                            }
        }
        if (curTarget > 0 && cell >= 15 && cell <= 463 && SS2 != null) {
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack != 0)
                return SS2.spell.duration
        }
        return 0
    }

    fun attackIfPossiblevisee(fight: Fight?, fighter: Fighter?, target: Fighter?, Spell: List<SpellGrade>?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        var SS: SpellGrade? = null

        SS = getBestSpellForTargetDopeul(fight, fighter, target, fighter.cell!!.id, Spell)
        if (target == null || SS == null)
            return 0
        val attack = fight.tryCastSpell(fighter, SS, target.cell!!.id)
        if (attack != 0)
            return SS.spell.duration
        return 0
    }

    fun attackAllIfPossible(fight: Fight?, fighter: Fighter?, Spell: List<SpellGrade>?): Int// 0 = Nada, 5 = EC, 666 = NULL, 10 = SpellNull o ActionEnCour o Can'tCastSpell, 0 = AttaqueOK
    {
        if (fight == null || fighter == null)
            return 0
        val ennemy = getNearestAllnbrcasemax(fight, fighter, 0, 2)
        var SS: SpellGrade? = null
        var target: Fighter? = null
        SS = getBestSpellForTargetDopeul(fight, fighter, ennemy, fighter.cell!!.id, Spell)

        if (SS != null) {
            target = ennemy
        }
        var curTarget = 0
        var cell = 0
        var SS2: SpellGrade? = null

        for (S in Spell!!) {
            val targetVal = getBestTargetZone(fight, fighter, S, fighter.cell!!.id, false)
            if (targetVal == -1 || targetVal == 0)
                continue
            val nbTarget = targetVal / 1000
            val cellID = targetVal - nbTarget * 1000
            if (nbTarget > curTarget) {
                curTarget = nbTarget
                cell = cellID
                SS2 = S
            }
        }
        if (curTarget > 0 && cell >= 15 && cell <= 463 && SS2 != null) {
            val attack = fight.tryCastSpell(fighter, SS2, cell)
            if (attack != 0)
                return SS2.spell.duration
        } else {
            if (target == null || SS == null)
                return 0
            val attack = fight.tryCastSpell(fighter, SS, target.cell!!.id)
            if (attack != 0)
                return SS.spell.duration
        }
        return 0
    }

    fun moveToAttackIfPossible(fight: Fight?, fighter: Fighter?): Int {
        if (fight == null || fighter == null)
            return -1
        val m = fight.getMap() ?: return -1

        val _c = fighter.cell ?: return -1

        val ennemy = getNearestEnnemy(fight, fighter) ?: return -1

        val distMin = PathFinding.getDistanceBetween(m, _c.id, ennemy.cell!!.id)
        val sorts = getLaunchableSort(fighter, fight, distMin) ?: return -1
        val cells = PathFinding.getListCaseFromFighter(fight, fighter, fighter.cell!!.id, sorts) ?: return -1
        val targets = getPotentialTarget(fight, fighter, sorts) ?: return -1
        var CellDest = 0
        var bestSS: SpellGrade? = null
        val bestInvok = intArrayOf(1000, 0, 0, 0, -1)
        val bestFighter = intArrayOf(1000, 0, 0, 0, -1)
        var targetCell = -1
        for (i in cells) {
            for (S in sorts) {
                val targetVal = getBestTargetZone(fight, fighter, S, i, false)
                if (targetVal > 0) {
                    val nbTarget = targetVal / 1000
                    val cellID = targetVal - nbTarget * 1000
                    if (fight.getMapOld().getCase(cellID) != null
                            && nbTarget > 0) {
                        if (fight.canCastSpell1(fighter, S, fight.getMapOld().getCase(cellID)!!, i)) {
                            val dist = PathFinding.getDistanceBetween(fight.getMapOld(), fighter.cell!!.id, i)
                            if (dist < bestFighter[0]
                                    || bestFighter[2] < nbTarget) {

                                bestFighter[0] = dist
                                bestFighter[1] = i
                                bestFighter[2] = nbTarget
                                bestFighter[4] = cellID
                                bestSS = S
                            }
                        }
                    }
                } else {
                    for (T in targets) {
                        if (fight.canCastSpell1(fighter, S, T.cell!!, i)) {
                            val dist = PathFinding.getDistanceBetween(fight.getMapOld(), fighter.cell!!.id, T.cell!!.id)
                            if (!PathFinding.isCACwithEnnemy(fighter, targets)) {
                                if (T.isInvocation) {
                                    if (dist < bestInvok[0]) {
                                        bestInvok[0] = dist
                                        bestInvok[1] = i
                                        bestInvok[2] = 1
                                        bestInvok[3] = 1
                                        bestInvok[4] = T.cell!!.id
                                        bestSS = S
                                    }

                                } else {
                                    if (dist < bestFighter[0]) {
                                        bestFighter[0] = dist
                                        bestFighter[1] = i
                                        bestFighter[2] = 1
                                        bestFighter[3] = 0
                                        bestFighter[4] = T.cell!!.id
                                        bestSS = S
                                    }

                                }
                            } else {
                                if (dist < bestFighter[0]) {
                                    bestFighter[0] = dist
                                    bestFighter[1] = i
                                    bestFighter[2] = 1
                                    bestFighter[3] = 0
                                    bestFighter[4] = T.cell!!.id
                                    bestSS = S
                                }
                            }
                        }
                        //}
                    }
                }
            }
        }
        if (bestFighter[1] != 0) {
            CellDest = bestFighter[1]
            targetCell = bestFighter[4]
        } else if (bestInvok[1] != 0) {
            CellDest = bestInvok[1]
            targetCell = bestInvok[4]
        } else
            return -1
        if (CellDest == 0)
            return -1
        if (CellDest == fighter.cell!!.id)
            return targetCell + bestSS!!.spellID * 1000
        val path = AstarPathfinding(fight.getMapOld(), fight, fighter.cell!!.id, CellDest).getShortestPath(-1) ?: return -1
        var pathstr = ""
        try {
            var curCaseID = fighter.cell!!.id
            val curDir = 0
            path.add(fight.getMapOld().getCase(CellDest)!!)
            for (c in path) {
                if (curCaseID == c.id)
                    continue // Empche le d == 0
                val d = PathFinding.getDirBetweenTwoCase(curCaseID, c.id, m, true)
                if (d.toInt() == 0)
                    return -1 //No debería llegar :O
                if (curDir != d.toInt()) {
                    if (path.indexOf(c) != 0)
                        pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr += d
                }
                curCaseID = c.id
            }
            if (curCaseID != fighter.cell!!.id)
                pathstr += World.world.getCryptManager().cellID_To_Code(curCaseID)
        } catch (e: Exception) {
            log.error("Error en moveToAttackIfPossible", e)
        }
        //Creación de una GameAction
        val GA = GameAction(0, 1, "")
        GA.args = pathstr
        fight.onFighterDeplace(fighter, GA)

        return targetCell + bestSS!!.spellID * 1000
    }

    fun getLaunchableSort(fighter: Fighter?, fight: Fight?, distMin: Int): ArrayList<SpellGrade>? {
        if (fight == null || fighter == null)
            return null
        val sorts = ArrayList<SpellGrade>()
        if (fighter.mob == null)
            return null
        if (fighter.collector != null) {
            for (S in World.world.getGuild(fighter.collector!!.guildId).spells) {
                if (S == null)
                    continue
                if (S.value!!.spellID == 479)
                    continue
                if (S.value!!.paCost > fighter.getCurPa(fight))//si PA insuficiente
                    continue
                //if(S.getValue().getMaxPO() + fighter.getCurPM(fight) < distMin && S.getValue().getMaxPO() != 0)// si po max trop petite
                //continue;
                if (!LaunchedSpell.cooldownGood(fighter, S.value!!.spellID))// si cooldown ok
                    continue
                if (S.value!!.maxLaunchbyTurn - LaunchedSpell.getNbLaunch(fighter, S.value!!.spellID) <= 0
                        && S.value!!.maxLaunchbyTurn > 0)// si nb turnos ok
                    continue
                if (S.value!!.typeSwitchSpellEffects != 0)// si hechizo no de ataque
                    continue
                sorts.add(S.value!!)
            }
        } else {
            for (S in fighter.mob!!.spells) {
                if (S.value.spellID == 479)
                    continue
                if (S.value.paCost > fighter.getCurPa(fight))//si PA insuficiente
                    continue
                //if(S.getValue().getMaxPO() + fighter.getCurPM(fight) < distMin && S.getValue().getMaxPO() != 0)// si po max trop petite
                //continue;
                if (!LaunchedSpell.cooldownGood(fighter, S.value.spellID))// si cooldown ok
                    continue
                if (S.value.maxLaunchbyTurn - LaunchedSpell.getNbLaunch(fighter, S.value.spellID) <= 0
                        && S.value.maxLaunchbyTurn > 0)// si nb turnos ok
                    continue
                if (S.value.typeSwitchSpellEffects != 0)// si hechizo no de ataque
                    continue
                sorts.add(S.value)
            }
        }
        val finalS = TriInfluenceSorts(fighter, sorts, fight)

        return finalS
    }

    fun TriInfluenceSorts(fighter: Fighter?, sorts: ArrayList<SpellGrade>?, fight: Fight?): ArrayList<SpellGrade>? {
        if (fight == null || fighter == null)
            return null
        if (sorts == null)
            return null


        // Custom comparator based se return valores of yourFunction
        val comparator = Comparator.comparingInt { a: SpellGrade -> getInfl(fight, a, fighter) }

        // Sorting the lista using the custom comparator
        Collections.sort(sorts, comparator)
        return sorts
    }

    fun getPotentialTarget(fight: Fight?, fighter: Fighter?, sorts: ArrayList<SpellGrade>): ArrayList<Fighter>? {
        if (fight == null || fighter == null)
            return null
        val targets = ArrayList<Fighter>()
        var distMax = 0
        for (S in sorts) {
            if (S.maxPO > distMax)
                distMax = S.maxPO
        }
        distMax += fighter.getCurPm(fight) + 3
        val potentialsT = getLowHpEnnemyList(fight, fighter)
        for (T in potentialsT!!.entries) {
            val dist = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, T.value.cell!!.id)
            if (dist < distMax) {

                targets.add(T.value)
            }
        }
        return targets
    }

    private fun getAllies(fight: Fight, fighter: Fighter): ArrayList<Fighter> {
        val allies = ArrayList<Fighter>()
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 == fighter.team2) {
                allies.add(f)
            }
        }
        return allies
    }

    private fun getEnnemies(fight: Fight, fighter: Fighter): ArrayList<Fighter> {
        val Ennemies = ArrayList<Fighter>()
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 != fighter.team2) {
                Ennemies.add(f)
            }
        }
        return Ennemies
    }

    fun getAlliesToHeal(fight: Fight, fighter: Fighter, PDVPERmin: Int): ArrayList<Fighter> {

        val AlliesNotFullHP = ArrayList<Fighter>()
        for (f in getAllies(fight, fighter)) {
            val PERCENT = f.pdv * 100 / f.pdvMax
            if (PERCENT < PDVPERmin && PERCENT < 95) {
                AlliesNotFullHP.add(f)
            }
        }
        return AlliesNotFullHP
    }

    fun getAllyToBuff(fight: Fight, fighter: Fighter): Fighter? {
        var BestAlly: Fighter? = null
        var lvlTobeat = 1
        for (f in getAllies(fight, fighter)) {
            if (f.lvl < lvlTobeat) {
                BestAlly = f
                lvlTobeat = f.lvl
            }
        }
        return BestAlly
    }


    private fun getBestLvlAllyList(fight: Fight?, fighter: Fighter?): Map<Int, Fighter>? {
        if (fight == null || fighter == null)
            return null
        val list = HashMap<Int, Fighter>()
        val ennemy = HashMap<Int, Fighter>()
        for (f in fight.getFighters(3)) {
            if (f.isDead)
                continue
            if (f === fighter)
                continue
            if (f.team2 == fighter.team2) {
                ennemy[f.id] = f
            }
        }
        var i = 0
        val i2 = ennemy.size
        var curLvl = 1
        var curEnnemy: Fighter? = null

        while (i < i2) {
            for (t in ennemy.entries) {
                if (t.value.lvl < curLvl) {
                    curLvl = t.value.lvl
                    curEnnemy = t.value
                }
            }
            list[curEnnemy!!.id] = curEnnemy
            ennemy.remove(curEnnemy.id)
            i++
        }
        return list
    }


    fun getBestSpellForTarget(fight: Fight?, F: Fighter?, T: Fighter?, launch: Int): SpellGrade? {
        if (fight == null || F == null || T == null)
            return null
        var inflMax = 0
        var ss: SpellGrade? = null
        if (F.isCollector) {
            for (SS in World.world.getGuild(F.collector!!.guildId).spells) {
                if (SS.value == null)
                    continue
                var curInfl = 0
                var Infl1 = 0
                var Infl2 = 0
                val PA = 6
                val usedPA = intArrayOf(0, 0)
                if (!fight.canCastSpell1(F, SS.value!!, F.cell!!, T.cell!!.id))
                    continue
                curInfl = calculInfluence(SS.value!!, F, T)
                if (curInfl == 0)
                    continue
                if (curInfl > inflMax) {
                    ss = SS.value!!
                    usedPA[0] = ss.paCost
                    Infl1 = curInfl
                    inflMax = Infl1
                }



                for (SS2 in World.world.getGuild(F.collector!!.guildId).spells) {
                    if (SS2.value == null)
                        continue
                    if (PA - usedPA[0] < SS2.value!!.paCost)
                        continue
                    if (!fight.canCastSpell1(F, SS2.value!!, F.cell!!, T.cell!!.id))
                        continue
                    curInfl = calculInfluence(SS2.value!!, F, T)
                    if (curInfl == 0)
                        continue
                    if (Infl1 + curInfl > inflMax) {
                        ss = SS.value!!
                        usedPA[1] = SS2.value!!.paCost
                        Infl2 = curInfl
                        inflMax = Infl1 + Infl2
                    }
                    for (SS3 in World.world.getGuild(F.collector!!.guildId).spells) {
                        if (SS3.value == null)
                            continue
                        if (PA - usedPA[0] - usedPA[1] < SS3.value!!.paCost)
                            continue
                        if (!fight.canCastSpell1(F, SS3.value!!, F.cell!!, T.cell!!.id))
                            continue
                        curInfl = calculInfluence(SS3.value!!, F, T)
                        if (curInfl == 0)
                            continue
                        if (curInfl + Infl1 + Infl2 > inflMax) {
                            ss = SS.value!!
                            inflMax = curInfl + Infl1 + Infl2
                        }
                    }
                }
            }
        } else {
            for (SS in F.mob!!.spells) {
                if (SS == null)
                    continue
                if (SS.value.typeSwitchSpellEffects != 0)
                    continue
                var curInfl = 0
                var Infl1 = 0
                var Infl2 = 0
                val PA = F.mob!!.pa
                val usedPA = intArrayOf(0, 0)
                if (!fight.canCastSpell1(F, SS.value, T.cell!!, launch))
                    continue
                curInfl = getInfl(fight, SS.value, F)
                //if(curInfl == 0)continue;
                if (curInfl > inflMax) {
                    ss = SS.value
                    usedPA[0] = ss.paCost
                    Infl1 = curInfl
                    inflMax = Infl1
                }

                for (SS2 in F.mob!!.spells) {
                    if (SS2.value.typeSwitchSpellEffects != 0)
                        continue
                    if (PA - usedPA[0] < SS2.value.paCost)
                        continue
                    if (!fight.canCastSpell1(F, SS2.value, T.cell!!, launch))
                        continue
                    curInfl = getInfl(fight, SS2.value, F)
                    //if(curInfl == 0)continue;
                    if (Infl1 + curInfl > inflMax) {
                        ss = SS.value
                        usedPA[1] = SS2.value.paCost
                        Infl2 = curInfl
                        inflMax = Infl1 + Infl2
                    }
                    for (SS3 in F.mob!!.spells) {
                        if (SS3.value.typeSwitchSpellEffects != 0)
                            continue
                        if (PA - usedPA[0] - usedPA[1] < SS3.value.paCost)
                            continue
                        if (!fight.canCastSpell1(F, SS3.value, T.cell!!, launch))
                            continue

                        curInfl = getInfl(fight, SS3.value, F)
                        //if(curInfl == 0)continue;
                        if (curInfl + Infl1 + Infl2 > inflMax) {
                            ss = SS.value
                            inflMax = curInfl + Infl1 + Infl2
                        }
                    }
                }
            }
        }
        return ss
    }

    fun getBestSpellForTargetDopeulglyph(fight: Fight?, F: Fighter?, T: Fighter, launch: Int, listspell: Map<Int, SpellGrade>): SpellGrade? {
        var launch = launch
        if (fight == null || F == null)
            return null
        var inflMax = 0
        var ss: SpellGrade? = null
        launch = PathFinding.getRandomcelllignepomax(fight.getMap(), F.cell!!.id, T.cell!!.id, null, 5)

        for (SS in listspell.entries) {
            if (SS.value.typeSwitchSpellEffects != 0)
                continue
            var curInfl = 0
            var Infl1 = 0
            var Infl2 = 0
            val PA = F.mob!!.pa
            val usedPA = intArrayOf(0, 0)
            if (!fight.canCastSpell1(F, SS.value, T.cell!!, launch))
                continue
            curInfl = getInfl(fight, SS.value, F)
            if (curInfl == 0) continue
            if (curInfl > inflMax) {
                ss = SS.value
                usedPA[0] = ss.paCost
                Infl1 = curInfl
                inflMax = Infl1
            }

            for (SS2 in listspell.entries) {
                if (SS2.value.typeSwitchSpellEffects != 0)
                    continue
                if (PA - usedPA[0] < SS2.value.paCost)
                    continue
                if (!fight.canCastSpell1(F, SS2.value, T.cell!!, launch))
                    continue
                curInfl = getInfl(fight, SS2.value, F)
                if (curInfl == 0) continue
                if (Infl1 + curInfl > inflMax) {
                    ss = SS.value
                    usedPA[1] = SS2.value.paCost
                    Infl2 = curInfl
                    inflMax = Infl1 + Infl2
                }
                for (SS3 in listspell.entries) {
                    if (SS3.value.typeSwitchSpellEffects != 0)
                        continue
                    if (PA - usedPA[0] - usedPA[1] < SS3.value.paCost)
                        continue
                    if (!fight.canCastSpell1(F, SS3.value, T.cell!!, launch))
                        continue

                    curInfl = getInfl(fight, SS3.value, F)
                    if (curInfl == 0) continue
                    if (curInfl + Infl1 + Infl2 > inflMax) {
                        ss = SS.value
                        inflMax = curInfl + Infl1 + Infl2
                    }
                }
            }
        }
        return ss
    }

    fun calculInfluenceHeal(ss: SpellGrade): Int {

        var inf = 0
        for (SE in ss.effects) {
            if (SE.effectID != 108)
                continue //return 0; // TOTALEMENT DEBILE, SI LE HEAL FAIT PLUSIEURS CHOSE

            inf += 100 * Formulas.getMiddleJet(SE) // AÑADE GESTIÓN CURA FIJO
        }

        return inf
    }

    fun getEnnemyWithBuff(fight: Fight, fighter: Fighter): Fighter? {
        val ennemies = fight.getTeam(fighter.otherTeam)
        val buffNumber = HashMap<Int, Fighter>()
        var nbBuffMax = 0
        var ennemieWithMaxBuff: Fighter? = null
        for (ennemie in ennemies.values) {
            if (ennemie.fightBuff.size > 0) {
                buffNumber[ennemie.fightBuff.size] = ennemie
            }
        }
        for (nbBuff in buffNumber.keys) {
            if (nbBuffMax < nbBuff) {
                nbBuffMax = nbBuff
            }
        }
        ennemieWithMaxBuff = buffNumber[nbBuffMax]
        return ennemieWithMaxBuff
    }


    fun getMaxPoUsableSpell(fighter: Fighter, spells: List<SpellGrade>?): Int {
        var maxPo = 0
        for (S in spells!!) {
            if (S != null && S.maxPO > maxPo) {
                if (S.typeSwitchSpellEffects == 0 && LaunchedSpell.cooldownGood(fighter, S.spellID)) {
                    maxPo = S.maxPO

                    if (S.isModifPO)
                        maxPo = maxPo + fighter.getBuffValue(EffectConstant.STATS_ADD_PO) - fighter.getBuffValue(EffectConstant.STATS_REM_PO)

                }
            }
        }

        return maxPo
    }

    companion object {
        private val instance = Function()

        @JvmStatic
        fun getInstance(): Function = instance

        @JvmStatic
        fun getNearestFreeCell(fight: Fight?, fighter: Fighter?): Int {
            if (fight == null || fighter == null)
                return 0
            if (fighter.isDead)
                return 0
            val Freecell = fight.getMap().getRandomNearFreeCellId(fighter.cell!!.id)
            return Freecell
        }

        @JvmStatic
        fun getNearestEnnemy2(fight: Fight?, fighter: Fighter?): Fighter? {
            if (fight == null || fighter == null)
                return null
            var dist = 1000
            var curF: Fighter? = null
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f.team2 != fighter.team2)//Si es un enemigo
                {
                    val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                    if (d < dist) {
                        dist = d
                        curF = f
                    }
                }
            }
            return curF
        }

        @JvmStatic
        fun getNearestEnnemynbrcasemaxNoHide(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int): Fighter? {
            var distmax = distmax
            if (fight == null || fighter == null)
                return null
            var curF: Fighter? = null
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f.mob != null && f.mob!!.template != null) {
                    var ok = false
                    for (i in Constant.STATIC_INVOCATIONS)
                        if (i == f.mob!!.template.id)
                            ok = true
                    if (ok) continue
                }

                if (f.team2 != fighter.team2)//Si es un enemigo
                {
                    val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, f.cell!!.id)
                    if (d < distmax) {
                        if (d > distmin && !f.isHide()) {
                            distmax = d
                            curF = f
                        }
                    }
                }
            }
            return curF
        }

        @JvmStatic
        fun getXEnnemiesinRange(fight: Fight?, fighter: Fighter?, distmin: Int, distmax: Int, x: Int): Map<Int, Fighter>? {
            if (fight == null || fighter == null)
                return null
            val list = HashMap<Int, Fighter>()
            val ennemy = HashMap<Int, Fighter>()

            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f === fighter)
                    continue
                if (f.team2 != fighter.team2) {
                    ennemy[f.id] = f
                }
            }

            var i = 0
            for (e in ennemy.values) {
                val d = PathFinding.getDistanceBetween(fight.getMap(), fighter.cell!!.id, e.cell!!.id)
                if (d <= distmax) {
                    if (d >= distmin) {
                        list[i] = e
                    }
                }
                i++
            }

            // Se empieza a retir de invocación

            val initnb = list.size

            for (j in 0 until initnb) {
                try {
                    val e = list[j]
                    if (e == null)
                        continue

                    if (e.isInvocation) {
                        list.remove(j)
                        if (list.size <= x)
                            break
                    }
                } catch (e: Exception) {
                    log.info(e.toString())
                }
            }



            val initnb2 = list.size

            for (j in 0 until initnb2) {
                try {
                    val e = getStrongestinList(list)
                    val key = getKey(list, e)
                    list.remove(key)
                } catch (e: Exception) {
                    log.info(e.toString())
                    log.error("Error en getXEnnemiesinRange", e)
                    list.remove(j)
                }
                if (list.size <= x)
                    break
            }

            return list
        }

        @JvmStatic
        fun <K, V> getKey(map: Map<K, V>, value: V): K? {
            for (entry in map.entries) {
                if (entry.value == value) {
                    return entry.key
                }
            }
            return null
        }

        @JvmStatic
        fun getStrongestinList(list: Map<Int, Fighter>): Fighter? {
            var test: Fighter? = null
            var higherhp = 0
            for (e in list.values) {
                val hp = e.pdv
                if (hp > higherhp) {
                    higherhp = hp
                    test = e
                }
            }
            return test
        }

        @JvmStatic
        fun getLowHpEnnemyList(fight: Fight?, fighter: Fighter?): Map<Int, Fighter>? {
            if (fight == null || fighter == null)
                return null
            val list = HashMap<Int, Fighter>()
            val ennemy = HashMap<Int, Fighter>()
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f === fighter)
                    continue
                if (f.team2 != fighter.team2) {
                    ennemy[f.id] = f
                }
            }
            var i = 0
            val i2 = ennemy.size
            var curHP = 10000
            var curEnnemy: Fighter? = null

            while (i < i2) {
                curHP = 200000
                curEnnemy = null
                for (t in ennemy.entries) {
                    if (t.value.pdv < curHP) {
                        curHP = t.value.pdv
                        curEnnemy = t.value
                    }
                }
                list[curEnnemy!!.id] = curEnnemy
                ennemy.remove(curEnnemy.id)
                i++
            }
            return list
        }

        @JvmStatic
        fun getLowHpAllyList(fight: Fight?, fighter: Fighter?): Map<Int, Fighter>? {
            if (fight == null || fighter == null)
                return null
            val list = HashMap<Int, Fighter>()
            val ennemy = HashMap<Int, Fighter>()
            for (f in fight.getFighters(3)) {
                if (f.isDead)
                    continue
                if (f === fighter)
                    continue
                if (f.team2 == fighter.team2) {
                    ennemy[f.id] = f
                }
            }
            var i = 0
            val i2 = ennemy.size
            var curHP = 20000
            var curEnnemy: Fighter? = null

            while (i < i2) {
                for (t in ennemy.entries) {
                    if (t.value.pdv < curHP) {
                        curHP = t.value.pdv
                        curEnnemy = t.value
                    }
                }
                list[curEnnemy!!.id] = curEnnemy
                ennemy.remove(curEnnemy.id)
                i++
            }
            return list
        }

        @JvmStatic
        fun getInvocSpellDopeul(fight: Fight?, fighter: Fighter?, nearestCell: Int, Spelllist: List<SpellGrade>?): SpellGrade? {
            if (fight == null || fighter == null)
                return null
            if (fighter.mob == null)
                return null
            if (fight.getMap() == null)
                return null
            if (nearestCell == -1)
                return null
            if (fight.getMap().getCase(nearestCell) == null)
                return null

            for (SS in Spelllist!!) {
                if (!fight.canCastSpell1(fighter, SS, fight.getMap().getCase(nearestCell)!!, -1))
                    continue

                for (SE in SS.effects) {
                    if (SE.effectID == 181) {
                        return SS
                    }
                }
            }
            return null
        }

        @JvmStatic
        fun getTpSpell(fight: Fight?, fighter: Fighter?, nearestCell: Int): SpellGrade? {
            if (fight == null || fighter == null)
                return null
            if (fighter.mob == null)
                return null
            if (fight.getMap() == null)
                return null
            if (fight.getMap().getCase(nearestCell) == null)
                return null
            for (SS in fighter.mob!!.spells) {
                if (SS.value.typeSwitchSpellEffects != 5)
                    continue
                if (!fight.canCastSpell1(fighter, SS.value, fight.getMap().getCase(nearestCell)!!, -1))
                    continue

                return SS.value
            }
            return null
        }

        @JvmStatic
        fun getBuffSpellDopeul(fight: Fight?, F: Fighter?, T: Fighter, Spelllist: List<SpellGrade>?): SpellGrade? {
            if (fight == null || F == null)
                return null
            var infl = -1500000
            var ss: SpellGrade? = null
            for (SS in Spelllist!!) {
                val inf = calculInfluence(SS, F, T)

                if (infl < inf
                        && SS.typeSwitchSpellEffects == 1
                        && fight.canCastSpell1(F, SS, T.cell!!, -1))//Si el hechizo es más interesante
                {
                    infl = calculInfluence(SS, F, T)
                    ss = SS
                }
            }
            return ss
        }

        @JvmStatic
        fun getInfl(fight: Fight?, SS: SpellGrade, fighter: Fighter): Int {
            if (fight == null)
                return 0
            var inf = 0
            for (SE in SS.effects) {
                var elem = -1
                var statToCheck = -1
                var factor = 0
                when (SE.effectID) {
                    5 -> inf += 1000
                    77, 127, 169 -> inf += 3000 * Formulas.getMiddleJet(SE) // RetPM
                    84, 101, 168 -> inf += 4000 * Formulas.getMiddleJet(SE) // RetPA
                    116, 320 -> inf += 2500 * Formulas.getMiddleJet(SE) // RetPO
                    85, 86, 87, 88, 89 -> {
                        factor = fighter.pdv
                        inf += (factor + 100) * Formulas.getMiddleJet(SE) // Daño en % de vida
                    }
                    82, 91, 92, 93, 94, 95 -> {
                        elem = EffectConstant.getElemSwitchEffect(SE.effectID)
                        statToCheck = EffectConstant.getStatIDSwitchElem(elem)
                        if (statToCheck != -1) {
                            factor = fighter.totalStats.getEffect(statToCheck)
                        }
                        inf += (200 + factor) * Formulas.getMiddleJet(SE) // Vuelo de vida elementaire
                    }
                    96, 97, 98, 99, 100 -> {
                        elem = EffectConstant.getElemSwitchEffect(SE.effectID)
                        statToCheck = EffectConstant.getStatIDSwitchElem(elem)
                        if (statToCheck != -1) {
                            factor = fighter.totalStats.getEffect(statToCheck)
                        }
                        inf += (100 + factor) * Formulas.getMiddleJet(SE) // Daño elementaire
                    }
                    // Los efectos speciaux
                    131 -> inf += 300 * Formulas.getMiddleJet(SE) // Daño elementaire
                    132 -> inf += 5000
                    140 -> inf += 50000
                    141 -> inf += 60000
                    279 -> {
                        // Daño en % de vida quedando
                        factor = fighter.pdvMax - fighter.pdv
                        inf += (factor + 100) * Formulas.getMiddleJet(SE)
                    }
                    else -> inf += Formulas.getMiddleJet(SE)
                }
            }
            return inf
        }

        @JvmStatic
        fun getBestSpellForTargetDopeul(fight: Fight?, F: Fighter?, T: Fighter?, launch: Int, listspell: List<SpellGrade>?): SpellGrade? {
            if (fight == null || F == null)
                return null
            var inflMax = 0
            var ss: SpellGrade? = null


            for (SS in listspell!!) {
                if (SS.typeSwitchSpellEffects != 0)
                    continue

                var curInfl = 0
                var Infl1 = 0
                val Infl2 = 0
                val PA = F.mob!!.pa
                val usedPA = intArrayOf(0, 0)

                if (!fight.canCastSpell1(F, SS, T!!.cell!!, launch))
                    continue

                curInfl = getInfl(fight, SS, F)
                if (curInfl == 0) continue

                if (curInfl > inflMax) {
                    ss = SS
                    usedPA[0] = ss.paCost
                    Infl1 = curInfl
                    inflMax = Infl1
                }
            }
            return ss
        }

        //TODO A RETOMAR
        @JvmStatic
        fun getBestTargetZone(fight: Fight?, fighter: Fighter?, spell: SpellGrade, launchCell: Int, line: Boolean): Int {
            if (fight == null || fighter == null)
                return 0

            if (spell.isLineLaunch && !line) {
                if (!PathFinding.casesAreInSameLine(fight.getMap(), fighter.cell!!.id, launchCell, 'z', 70) && !PathFinding.isNextTo(fight.getMap(), fighter.cell!!.id, launchCell))
                    return 0
            }

            var possibleLaunch = ArrayList<GameCase>()
            var CellF = -1
            if (spell.maxPO != 0) {
                val arg1 = 'C'
                val table = charArrayOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v')
                var arg2 = 'a'
                if (spell.maxPO > 20) {
                    arg2 = 'u'
                } else {
                    arg2 = table[spell.maxPO]
                }
                val args = arg1.toString() + arg2.toString()
                possibleLaunch = PathFinding.getCellListFromAreaString(fight.getMap(), launchCell, launchCell, args)
            } else {
                possibleLaunch.add(fight.getMap().getCase(launchCell)!!)
            }

            if (possibleLaunch == null) {
                return -1
            }
            var nbTarget = 0
            for (cell in possibleLaunch) {
                try {
                    if (!fight.canCastSpell1(fighter, spell, cell, launchCell))
                        continue
                    var curTarget = 0
                    var cellsnb = 0
                    var cells = ArrayList<GameCase>()
                    for (se in spell.effects) {
                        if (ArrayUtils.contains(EffectConstant.IS_DIRECTDAMMAGE_EFFECT, se.effectID)) {
                            val celltemp = PathFinding.getCellListFromAreaString(fight.getMap(), cell.id, launchCell, se.areaEffect!!)
                            if (celltemp.size > cellsnb) {
                                cellsnb = celltemp.size
                                cells = celltemp
                            }
                        }
                    }

                    for (c in cells) {
                        if (c == null)
                            continue
                        if (c.getFirstFighter() == null)
                            continue
                        if (c.getFirstFighter()!!.team2 != fighter.team2)
                            curTarget++
                    }
                    if (curTarget > nbTarget) {
                        nbTarget = curTarget
                        CellF = cell.id
                    }
                } catch (e: Exception) {
                    log.error("Error en getBestTargetZone", e)
                }
            }
            return if (nbTarget > 0 && CellF != -1)
                CellF + nbTarget * 1000
            else
                0
        }

        @JvmStatic
        fun calculInfluence(ss: SpellGrade, C: Fighter, T: Fighter): Int {
            var infTot = 0
            for (SE in ss.effects) {
                var inf = 0
                when (SE.effectID) {
                    5 -> inf = 500 * Formulas.getMiddleJet(SE)
                    89 -> inf = 200 * Formulas.getMiddleJet(SE)
                    91, 95, 94, 93, 92 -> inf = 150 * Formulas.getMiddleJet(SE)
                    96, 98, 97, 99, 100 -> inf = 100 * Formulas.getMiddleJet(SE)
                    101, 127, 169, 168 -> inf = 1000 * Formulas.getMiddleJet(SE)
                    84, 77 -> inf = 1500 * Formulas.getMiddleJet(SE)
                    111, 128 -> inf = -1000 * Formulas.getMiddleJet(SE)
                    121 -> inf = -100 * Formulas.getMiddleJet(SE)
                    131, 215, 216, 217, 218, 219 -> inf = 300 * Formulas.getMiddleJet(SE)
                    132 -> inf = 2000
                    138 -> inf = -50 * Formulas.getMiddleJet(SE)
                    150 -> inf = -2000
                    210, 211, 212, 213, 214 -> inf = -300 * Formulas.getMiddleJet(SE)
                    // Function.java:4903: el case 265 no tiene break y cae en 765; el
                    // -250 * jet se pisa con -1000. Se reproduce el resultado.
                    265 -> inf = -1000
                    765 -> inf = -1000 //Sacrificio
                    786 -> inf = -1000 //Árbol de vida
                    106 -> inf = -900 // Devuelve de hechizo
                }

                if (C.team == T.team)
                    infTot -= inf
                else
                    infTot += inf
            }
            return infTot
        }
    }
}
