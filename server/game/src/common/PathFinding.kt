package common;

import area.map.GameCase;
import area.map.GameMap;
import client.Player;
import fight.Fight;
import fight.Fighter;
import fight.ia.util.AstarPathfinding;
import fight.spells.SpellGrade;
import fight.traps.Glyph;
import fight.traps.Trap;
import game.GameServer;
import game.world.World;
import kernel.Constant;

import java.util.ArrayList;
import java.util.Random;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.LoggerFactory
import fight.getFighterByOrdreJeu

private val log = LoggerFactory.getLogger("common.PathFinding")

class PathFinding {

    companion object {

        private var nSteps = 0
        private val nStepsLock = Any()

        @JvmStatic
        fun isValidPath(map: GameMap, cellID: Int,
                        pathRef: AtomicReference<String>, fight: Fight?, perso: Player?,
                        targetCell: Int): Int {
            synchronized(nStepsLock) {
                nSteps = 0
                var newPos = cellID
                var Steps = 0
                val path = pathRef.get()
                var newPath = ""
                for (i in 0 until path.length step 3) {
                    val SmallPath = path.substring(i, i + 3)
                    val dir = SmallPath[0]
                    val dirCaseID = World.world.getCryptManager().cellCode_To_ID(SmallPath.substring(1))
                    nSteps = 0
                    //Si en combate y Si No inicio del ruta, se verifica tacle
                    if (fight != null && i != 0 && getEnemyFighterArround(newPos, map, fight) != null) {
                        pathRef.set(newPath)
                        return Steps
                    }
                    //Si en combate, y no al principio del ruta
                    if (fight != null && i != 0) {
                        for (p in fight.getAllTraps()) {
                            val dist = getDistanceBetween(map, p.cell.id, newPos)
                            if (dist <= p.size.toInt()) {
                                //se para el déplacement sobria la 1ere casilla del piege
                                pathRef.set(newPath)
                                return Steps
                            }
                        }
                    }

                    val aPathInfos = ValidSinglePath(newPos, SmallPath, map, fight, perso, targetCell).javaSplit(":")
                    if (aPathInfos[0].equals("stop", ignoreCase = true)) {
                        newPos = aPathInfos[1].toInt()
                        Steps += nSteps
                        newPath += dir.toString() + World.world.getCryptManager().cellID_To_Code(newPos)
                        pathRef.set(newPath)
                        return -Steps
                    } else if (aPathInfos[0].equals("ok", ignoreCase = true)) {
                        newPos = dirCaseID
                        Steps += nSteps
                    } else if (aPathInfos[0].equals("stoptp", ignoreCase = true)) {
                        newPos = aPathInfos[1].toInt()
                        Steps += nSteps
                        newPath += dir.toString() + World.world.getCryptManager().cellID_To_Code(newPos)
                        pathRef.set(newPath)
                        return -Steps - 10000
                    } else {
                        pathRef.set(newPath)
                        return -1000
                    }
                    newPath += dir.toString() + World.world.getCryptManager().cellID_To_Code(newPos)
                }
                pathRef.set(newPath)
                return Steps
            }
        }

        @JvmStatic
        fun getcasebetwenenemie(cellId: Int, map: GameMap, fight: Fight, F: Fighter): Boolean {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            for (dir in dirs) {
                val cell = map.getCase(GetCaseIDFromDirrection(cellId, dir, map, false)) ?: continue
                val f = cell.getFirstFighter()

                if (f != null && f.getTeam2() != F.getTeam2())
                    return true
            }
            return false
        }

        @JvmStatic
        fun isCellInCircle(cellID: Int, centerX: Int, centerY: Int, rayon: Int, map: GameMap): Boolean {
            val coord = GameCase.getCaseCoordonnee(map, cellID)
            val cellX = coord.x
            val cellY = coord.y
            val distance = Math.abs(cellX - centerX) + Math.abs(cellY - centerY)
            return distance <= rayon
        }

        // Dev By Arwase
        @JvmStatic
        // Upstream 1.14.8 (PathFinding.java:126): mandan las celdas reales del mapa, también en
        // los modernos de 595; la envolvente teórica de antes recortaba celdas válidas del borde.
        fun isValidCoordinate(map: GameMap?, X: Int, Y: Int): Boolean {
            if (map == null || map.getW() <= 0) return false
            val w = map.getW().toLong()
            val id = X.toLong() * w + Y.toLong() * (w - 1)
            if (id < 0 || id > Int.MAX_VALUE || map.getCase(id.toInt()) == null) return false
            // Una coordenada que da la vuelta sobre otra celda con el mismo id no vale.
            val coord = GameCase.getCaseCoordonnee(map, id.toInt())
            return coord.x == X && coord.y == Y
        }


        // Dev By Arwase
        @JvmStatic
        fun drawCircleBorder(rayonduCercle: Int, cellIDstart: Int, map: GameMap): MutableList<GameCase> {
            val CircleBorderCase: MutableList<GameCase> = ArrayList()

            if (rayonduCercle == 0) {
                CircleBorderCase.add(map.getCase(cellIDstart)!!)
                return CircleBorderCase
            }
            // Ningún sin que el radio supera el número de casilla máximo en diagonal
            if (rayonduCercle < map.getH() + map.getW()) {
                // De Alto a izquierda hacia alto a derecha
                val coord = GameCase.getCaseCoordonnee(map, cellIDstart)
                var XcircleStart = coord.x - rayonduCercle
                var YcircleStart = coord.y
                for (i in 0 until rayonduCercle) {
                    XcircleStart += 1
                    YcircleStart -= 1

                    if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                        val CaseIDToAdd = getCaseByPos(map, XcircleStart, YcircleStart) // You need to implement this método
                        val CaseToAdd = map.getCase(CaseIDToAdd)
                        if (CaseToAdd != null) {
                            CircleBorderCase.add(CaseToAdd)
                        }
                    }
                }

                // De Alto a derecha hacia bajo a derecha
                for (i in 0 until rayonduCercle) {
                    XcircleStart += 1
                    YcircleStart += 1

                    if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                        val CaseIDToAdd = getCaseByPos(map, XcircleStart, YcircleStart) // You need to implement this método
                        val CaseToAdd = map.getCase(CaseIDToAdd)
                        if (CaseToAdd != null) {
                            CircleBorderCase.add(CaseToAdd)
                        }
                    }
                }

                // De bajo a derecha hacia bajo a izquierda
                for (i in 0 until rayonduCercle) {
                    XcircleStart -= 1
                    YcircleStart += 1

                    if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                        val CaseIDToAdd = getCaseByPos(map, XcircleStart, YcircleStart) // You need to implement this método
                        val CaseToAdd = map.getCase(CaseIDToAdd)
                        if (CaseToAdd != null) {
                            CircleBorderCase.add(CaseToAdd)
                            //SocketManager.send("Arwase", "Gf901|" + CaseIDToAdd);
                        }
                    }
                }

                // De bajo a izquierda hacia alto a izquierda
                for (i in 0 until rayonduCercle) {
                    XcircleStart -= 1
                    YcircleStart -= 1

                    if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                        val CaseIDToAdd = getCaseByPos(map, XcircleStart, YcircleStart) // You need to implement this método
                        val CaseToAdd = map.getCase(CaseIDToAdd)
                        if (CaseToAdd != null) {
                            CircleBorderCase.add(CaseToAdd)
                        }
                    }
                }

            }
            // La bucle es bouclé
            return CircleBorderCase
        }


        @JvmStatic
        fun drawRectangleBorder(var2: Int, var3: Int, var5: Int, map: GameMap): MutableList<GameCase> {
            val correctedCases: MutableList<GameCase> = ArrayList()
            val var7 = map.getW() * 2 - 1
            var var8 = var5

            var var9 = 0
            while (var9 < var2) {
                if (var9 != 0) {
                    var8 = var8 + 1
                }
                val var11 = map.getCase(var8) // You need to implement this método
                correctedCases.add(var11!!)
                var9 = var9 + 1
            }

            var9 = var9 - 1
            var var10 = 0
            while (var10 < var3 - 1) {
                var8 = var8 + var7
                val var11 = map.getCase(var8) // You need to implement this método
                correctedCases.add(var11!!)
                var10 = var10 + 1
            }

            var9 = var2 - 1
            while (var9 >= 0) {
                if (var9 != var2 - 1) {
                    var8 = var8 - 1
                }
                val var11 = map.getCase(var8) // You need to implement this método
                correctedCases.add(var11!!)
                var9 = var9 - 1
            }

            var9 = var9 + 1
            var var15 = var3 - 2
            while (var15 >= 0) {
                var8 = var8 - var7
                val var11 = map.getCase(var8) // You need to implement this método
                correctedCases.add(var11!!)
                var15 = var15 - 1
            }

            return correctedCases
        }


        @JvmStatic
        fun getCaseIdWithPo(cellIdFighter: Int, dir: Char, dist: Int): Int {
            var result = cellIdFighter
            var dire = 'z'
            if (dir == 'z') {
                val random = Random()
                val rand = random.nextInt(4 - 1 + 1)
                when (rand) {
                    1 -> dire = 'b'
                    2 -> dire = 'd'
                    3 -> dire = 'f'
                    4 -> dire = 'h'
                }
            } else {
                dire = dir
            }
            when (dire) {
                'b' -> for (i in 0 until dist) {
                    result += 15
                }

                'd' -> for (i in 0 until dist) {
                    result += 14
                }

                'f' -> for (i in 0 until dist) {
                    result -= 15
                }

                'h' -> for (i in 0 until dist) {
                    result -= 14
                }
            }
            return result
        }

        @JvmStatic
        fun getValidCaseIdWithPo(cellIdFighter: Int, dir: Char, dist: Int): Int {
            var result = cellIdFighter
            var dire = 'z'
            if (dir == 'z') {
                val random = Random()
                val rand = random.nextInt(4 - 1 + 1)
                when (rand) {
                    1 -> dire = 'b'
                    2 -> dire = 'd'
                    3 -> dire = 'f'
                    4 -> dire = 'h'
                }
            } else {
                dire = dir
            }
            when (dire) {
                'b' -> for (i in 0 until dist) {
                    result += 15
                }

                'd' -> for (i in 0 until dist) {
                    result += 14
                }

                'f' -> for (i in 0 until dist) {
                    result -= 15
                }

                'h' -> for (i in 0 until dist) {
                    result -= 14
                }
            }
            return result
        }

        @JvmStatic
        fun getAvailableCellsTowardCible(cellId: Int, map: GameMap, F: Fighter, fight: Fight): ArrayList<GameCase>? {
            val path = AstarPathfinding(fight.getMapOld(), fight, F.cell!!.id, cellId).getShortestPath(-1)
            return path
        }

        @JvmStatic
        fun getInLineCellsWithLOS(F: Fighter, fight: Fight): ArrayList<GameCase> {
            val casesinLine = ArrayList<GameCase>()
            val casesb = getAllCasesFromDir(fight, F, 'b')
            val casesd = getAllCasesFromDir(fight, F, 'd')
            val casesf = getAllCasesFromDir(fight, F, 'f')
            val casesh = getAllCasesFromDir(fight, F, 'h')
            for (Cell in casesb!!) {
                if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {
                    casesinLine.add(Cell)
                }
            }
            for (Cell in casesd!!) {
                if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {
                    casesinLine.add(Cell)
                }
            }
            for (Cell in casesf!!) {
                if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {
                    casesinLine.add(Cell)
                }
            }
            for (Cell in casesh!!) {
                if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {
                    casesinLine.add(Cell)
                }
            }

            return casesinLine
        }

        @JvmStatic
        fun getAllCellsWithLOS(F: Fighter, fight: Fight, distance: Int): ArrayList<GameCase> {
            val casesinLOS = ArrayList<GameCase>()
            val cases = getAllCases(fight)
            for (Cell in cases) {
                if (Cell.isWalkable(false)) {
                    if (getDistanceBetween(fight.getMap(), F.cell!!.id, Cell.getId()) <= distance) {
                        if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {

                            casesinLOS.add(Cell)
                        }
                    }
                }
            }

            return casesinLOS
        }

        @JvmStatic
        fun getAllCellsWithLOS(F: Fighter, fight: Fight, distance: Int, distmin: Int): ArrayList<GameCase> {
            val casesinLOS = ArrayList<GameCase>()
            val cases = getAllCases(fight)
            for (Cell in cases) {
                if (Cell.isWalkable(false)) {
                    if (getDistanceBetween(fight.getMap(), F.cell!!.id, Cell.getId()) <= distance && getDistanceBetween(fight.getMap(), F.cell!!.id, Cell.getId()) >= distmin) {
                        if (checkLoSBetween2Cells(fight.getMap(), Cell.getId(), F.cell!!.id)) {

                            casesinLOS.add(Cell)
                        }
                    }
                }
            }

            return casesinLOS
        }

        @JvmStatic
        fun isCACwithEnnemy(fighter: Fighter,
                            Ennemys: ArrayList<Fighter>): Boolean {
            for (f in Ennemys)
                if (isNextTo(fighter.getFight()!!.getMap(), fighter.cell!!.id, f.cell!!.id))
                    return true
            return false
        }

        @JvmStatic
        fun getEnemyFighterArround(cellID: Int,
                                   map: GameMap, fight: Fight): ArrayList<Fighter>? {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val enemy = ArrayList<Fighter>()

            for (dir in dirs) {
                val cell = map.getCase(GetCaseIDFromDirrection(cellID, dir, map, false).toShort().toInt())
                if (cell != null) {
                    val f = cell.getFirstFighter()
                    if (f != null) {
                        if (f.getFight() !== fight)
                            continue
                        if (f.getTeam() != fight.getFighterByOrdreJeu()!!.getTeam())
                            enemy.add(f)
                    }
                }
            }
            if (enemy.size == 0 || enemy.size == 4)
                return null

            return enemy
        }

        @JvmStatic
        fun isCacTo(map: GameMap, cellLanceur: Int, cellTarget: Int): Boolean {
            var result = false
            val caseHaut = cellLanceur - 15
            val caseDroite = caseHaut + 1
            val caseBas = cellLanceur + 15
            val caseGauche = caseBas - 1
            val casesID = intArrayOf(caseBas, caseGauche, caseDroite, caseHaut)
            for (caseId in casesID) {
                if ((caseId == cellTarget) and (map.getCase(cellTarget) != null)) {
                    result = true
                }
            }
            return result
        }

        @JvmStatic
        fun isNextTo(map: GameMap, cell1: Int, cell2: Int): Boolean {
            var result = false
            if (cell1 + 14 == cell2)
                result = true
            else if (cell1 + 15 == cell2)
                result = true
            else
                result = cell1 - 14 == cell2 || cell1 - 15 == cell2
            return result
        }

        @JvmStatic
        fun ValidSinglePath(CurrentPos: Int, Path: String, map: GameMap,
                            fight: Fight?, perso: Player?, targetCell: Int): String {
            nSteps = 0
            val dir = Path[0]
            val dirCaseID = World.world.getCryptManager().cellCode_To_ID(Path.substring(1))
            var check = if ("353;339;325;311;297;283;269;255;241;227;213;228;368;354;340;326;312;298;284;270;256;242;243;257;271;285;299;313;327;341;355;369;383".contains(targetCell.toString())) 1 else 0

            if (fight != null && fight.isOccuped(dirCaseID))
                return "no:"

            if (perso != null) {
                if (perso.getCases)
                    if (!perso.thisCases.contains(CurrentPos))
                        perso.thisCases.add(CurrentPos)
            }
            // int oldPos = CurrentPos;
            var lastPos = CurrentPos
            var oldPos = CurrentPos

            nSteps = 1
            while (nSteps <= 64) {
                if (GetCaseIDFromDirrection(lastPos, dir, map, fight != null) == dirCaseID) {
                    if (fight != null && fight.isOccuped(dirCaseID))
                        return "stop:$lastPos"
                    val cell = map.getCase(dirCaseID)
                    if (map.getId().toInt() == 2019) {
                        if (cell!!.getId() == 297 && ((cell.getPlayers() != null && cell.getPlayers().size > 0) || perso!!.getSexe() == 0))
                            return "stop:$oldPos"
                        if (cell.getId() == 282 && ((cell.getPlayers() != null && cell.getPlayers().size > 0) || perso!!.getSexe() == 1))
                            return "stop:$oldPos"
                    }
                    if (cell!!.isWalkable(true, fight != null, targetCell)) {
                        return "ok:"
                    } else {
                        nSteps--
                        return ("stop:$lastPos")
                    }
                } else {
                    lastPos = GetCaseIDFromDirrection(lastPos, dir, map, fight != null)
                }

                if (fight == null) {
                    if (perso!!.getCurMap().getId().toInt() == 9588) {/*
                    String cell = "353;339;325;311;297;283;269;255;241;227;213;228;368;354;340;326;312;298;284;270;256;242;243;257;271;285;299;313;327;341;355;369;383";
                    if (cell.contains(String.valueOf(lastPos)))
                        check++;
                    if (verificación > 1)
                        return "stoptp:" + lastPos;
                */
                    }
                    try {
                        if (perso.getCases)
                            if (!perso.thisCases.contains(lastPos))
                                perso.thisCases.add(lastPos)
                    } catch (e: Exception) {
                        log.error("Error en ValidSinglePath", e)
                    }

                    if (lastPos < 0)
                        continue
                    val _case = map.getCase(lastPos) ?: continue
                    if (map.getId().toInt() == 2019) {
                        if (_case.getId() == 297 && ((_case.getPlayers() != null && _case.getPlayers().size > 0) || perso.getSexe() == 0))
                            return "stop:$oldPos"
                        if (_case.getId() == 282 && ((_case.getPlayers() != null && _case.getPlayers().size > 0) || perso.getSexe() == 1))
                            return "stop:$oldPos"
                    }
                    if (_case.getOnCellStopAction())
                        return "stop:$lastPos"
                    if (map.isAggroByMob(perso, lastPos))
                        return "stop:$lastPos"
                    if (!map.getCase(lastPos)!!.isWalkable(true, false, targetCell))
                        return "stop:$oldPos"
                    oldPos = lastPos
                } else {
                    if (fight.isOccuped(lastPos))
                        return "no:"
                    if (getEnemyFighterArround(lastPos, map, fight) != null)//Si ennemie proche
                        return "stop:$lastPos"
                    for (p in fight.getAllTraps()) {
                        if (getDistanceBetween(map, p.cell.id, lastPos) <= p.size.toInt()) {//se para el déplacement sobria la 1ere casilla del piege
                            return "stop:$lastPos"
                        }
                    }
                }
                nSteps++
            }
            return "no:"
        }

        @JvmStatic
        fun getListCaseFromFighter(fight: Fight,
                                   fighter: Fighter, cellStart: Int, SS: ArrayList<SpellGrade>?): ArrayList<Int> {
            var bestPo = 0
            if (SS != null) {
                for (sort in SS) {
                    if (sort.maxPO > bestPo)
                        bestPo = sort.maxPO
                }
            }
            val pmNumber = fighter.getCurPm(fight)
            /*
             * if(fighter != fight.getCurFighter()) pmNumber = fighter.getPm();
             */
            val cellNumber = Formulas.countCell(pmNumber + 1)
            var _loc1_ = 0
            var _loc3_ = 0
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val cellT = ArrayList<Int>()
            val cellY = ArrayList<Int>()
            cellT.add(cellStart)
            if (fighter.getCurPm(fight) <= 0)
                return cellT
            val cell = ArrayList<Int>()
            //int distanceMin = bestPo + 4;
            while (_loc1_ < cellNumber) {
                _loc1_++
                var _loc2_: Int
                if (cellT.size <= _loc3_ || cellT.isEmpty()) {
                    //Finito de todo bouclé
                    cell.addAll(cellT)
                    cellT.clear()
                    cellT.addAll(cellY)
                    cellY.clear()
                    _loc3_ = 0
                }

                if (cellT.isEmpty() && cellY.isEmpty())
                    return cell

                _loc2_ = cellT[_loc3_]
                for (dir in dirs) {
                    val _loc4_ = getCaseIDFromDirrection(_loc2_, dir, fight.getMapOld())
                    if (fight.getMap() == null) continue
                    if (_loc4_ < 0 || fight.getMap().getCase(_loc4_) == null
                            || cell.contains(_loc4_) || cellT.contains(_loc4_)
                            || cellY.contains(_loc4_))
                        continue
                    if (haveFighterOnThisCell(_loc4_, fight)
                            || !fight.getMapOld().getCase(_loc4_)!!.isWalkable(true, true, -1))
                        continue
                    cellY.add(_loc4_)
                }
                _loc3_++
            }
            return cell
        }

        @JvmStatic
        fun getListCaseFromFighter(fight: Fight,
                                   fighter: Fighter, SS: ArrayList<SpellGrade>, nearest: Fighter): ArrayList<Int> {
            var bestPo = 0
            for (sort in SS) {
                if (sort.maxPO > bestPo)
                    bestPo = sort.maxPO
            }
            val cellNumber = Formulas.countCell(fighter.getCurPm(fight) + 1)
            var _loc1_ = 0
            var _loc3_ = 0
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val cellT = ArrayList<Int>()
            val cellY = ArrayList<Int>()
            cellT.add(fighter.cell!!.id)
            val cell = ArrayList<Int>()
            while (_loc1_ < cellNumber) {
                _loc1_++
                var _loc2_: Int
                if (cellT.size <= _loc3_ || cellT.isEmpty()) {
                    //Finito de todo bouclé
                    cell.addAll(cellT)
                    cellT.clear()
                    cellT.addAll(cellY)
                    cellY.clear()
                    _loc3_ = 0
                }
                if (cellT.isEmpty() && cellY.isEmpty())
                    return cell
                _loc2_ = cellT[_loc3_]
                for (dir in dirs) {
                    val _loc4_ = getCaseIDFromDirrection(_loc2_, dir, fight.getMapOld()).toShort().toInt()
                    if (_loc4_ < 0 || fight.getMap().getCase(_loc4_) == null
                            || cell.contains(_loc4_) || cellT.contains(_loc4_)
                            || cellY.contains(_loc4_)) {
                        continue
                    }
                    if (haveFighterOnThisCell(_loc4_, fight)
                            || !fight.getMapOld().getCase(_loc4_)!!.isWalkable(true, true, -1))
                        continue

                    cellY.add(_loc4_)
                }
                _loc3_++
            }
            return cell
        }

        @JvmStatic
        fun getAllCaseIdAllDirrection(caseId: Int, map: GameMap): ArrayList<Int> {
            val list = ArrayList<Int>()
            val dir = charArrayOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h')
            var _c: Int
            for (d in dir) {
                _c = GetCaseIDFromDirrection(caseId, d, map, false)
                if (_c > 0)
                    list.add(_c)
            }
            return list
        }

        @JvmStatic
        fun GetCaseIDFromDirrection(CaseID: Int, Direction: Char,
                                    map: GameMap?, Combat: Boolean): Int {
            if (map == null)
                return -1
            when (Direction) {
                'a' -> return if (Combat) -1 else CaseID + 1
                'b' -> return CaseID + map.getW()
                'c' -> return if (Combat) -1 else CaseID + (map.getW() * 2 - 1)
                'd' -> return CaseID + (map.getW() - 1)
                'e' -> return if (Combat) -1 else CaseID - 1
                'f' -> return CaseID - map.getW()
                'g' -> return if (Combat) -1 else CaseID - (map.getW() * 2 - 1)
                'h' -> return CaseID - map.getW() + 1
            }
            return -1
        }


        @JvmStatic
        fun getDistanceBetween(map: GameMap?, id1: Int, id2: Int): Int {
            if (id1 == id2)
                return 0
            if (map == null)
                return 0

            val diffX = Math.abs(getCellXCoord(map, id1) - getCellXCoord(map, id2))
            val diffY = Math.abs(getCellYCoord(map, id1) - getCellYCoord(map, id2))
            return (diffX + diffY)
        }

        @JvmStatic
        fun getEnemyAround(cellId: Int, map: GameMap, fight: Fight): Fighter? {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            for (dir in dirs) {
                val cell = map.getCase(GetCaseIDFromDirrection(cellId, dir, map, false)) ?: continue
                val f = cell.getFirstFighter()

                if (f != null)
                    if (f.getFight() === fight)
                        if (f.getTeam() != fight.getFighterByOrdreJeu()!!.getTeam())
                            return f
            }
            return null
        }

        @JvmStatic
        fun newCaseAfterPush(fight: Fight, CCase: GameCase, TCase: GameCase, value: Int): Int {
            var value = value
            val map = fight.getMap() ?: return 0

            if (CCase.getId() == TCase.getId())
                return 0

            var c = getDirBetweenTwoCase(CCase.getId(), TCase.getId(), map, true)
            var id = TCase.getId()

            if (value < 0) {
                c = getOpositeDirection(c)
                value = -value
            }
            var b = false
            for (a in 0 until value) {
                val nextCase = GetCaseIDFromDirrection(id, c, map, true)
                for (trap in fight.getAllTraps()) {
                    val nextCell = map.getCase(nextCase)
                    if (getDistanceBetween(fight.getMap(), trap.cell.id, nextCell!!.getId()) <= trap.size.toInt())
                        b = true
                }
                if (map.getCase(nextCase) != null && map.getCase(nextCase)!!.isWalkable(true) && map.getCase(nextCase)!!.getFirstFighter() == null) {
                    id = nextCase
                    if (b) break
                } else return -(value - a)
            }

            if (id == TCase.getId()) id = 0
            return id
        }


        /*public static int newCaseAfterPush(Fight fight, GameCase currentCell, GameCase targetCell, int value, boolean piege) {
            GameMap map = fight.getMap();

            if (currentCell.getId() == targetCell.getId())
                return 0;
            char dir = getDirBetweenTwoCase(currentCell.getId(), targetCell.getId(), map, true);
            int id = targetCell.getId();

            if (value < 0) {
                dir = getOpositeDirection(dir);
                value = -value;
            }

            boolean b = false;
            for (int a = 0; a < value; a++) {
                int nextCase = GetCaseIDFromDirrection(id, dir, map, true);

                for (Trap trap : fight.getAllTraps()) {
                    int val = getDistanceBetweenTwoCase(map, trap.getCell(), map.getCase(nextCase));
                    if (getDistanceBetweenTwoCase(map, trap.getCell(), map.getCase(nextCase)) >= trap.size.toInt()) {
                        id = nextCase;
                        b = true;
                    }
                }

                if (b) break;

                if (map.getCase(nextCase) != null && map.getCase(nextCase).isWalkable(false) && map.getCase(nextCase).getFighters().isEmpty())
                    id = nextCase;
                else
                    return -(value - a);
            }

            if (id == targetCell.getId())
                return 0;
            return id;
        }*/

        @JvmStatic
        fun getDistanceBetweenTwoCase(map: GameMap, c1: GameCase?, c2: GameCase?): Int {
            var dist = 0
            if (c1 == null || c2 == null) {
                return dist
            }
            if (c1.getId() == c2.getId())
                return dist
            var id = c1.getId()
            val c = getDirBetweenTwoCase(c1.getId(), c2.getId(), map, true)

            while (c2 !== map.getCase(id)) {
                id = GetCaseIDFromDirrection(id, c, map, true)
                if (map.getCase(id) == null) {
                    return dist
                }
                dist++
            }
            return dist
        }

        @JvmStatic
        fun getOpositeDirection(c: Char): Char {
            when (c) {
                'a' -> return 'e'
                'b' -> return 'f'
                'c' -> return 'g'
                'd' -> return 'h'
                'e' -> return 'a'
                'f' -> return 'b'
                'g' -> return 'c'
                'h' -> return 'd'
            }
            return '\u0000'
        }

        @JvmStatic
        fun getNearenemycontremur(map: GameMap, startCell: Int,
                                  endCell: Int, forbidens: ArrayList<GameCase>?): Int {
            var forbidens = forbidens
            //Se toma la celda alrededor del objetivo, la más cercana
            var dist = 1000
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            var hd: GameCase? = null
            var bg: GameCase? = null
            var hg: GameCase? = null
            var bd: GameCase? = null
            for (d in dirs) {
                if (d == 'b')//Arriba a la derecha.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    hd = map.getCase(c)
                } else if (d == 'f')//Abajo a la izquierda.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    bg = map.getCase(c)
                } else if (d == 'd')//Arriba a la izquierda.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    hg = map.getCase(c)
                } else if (d == 'h')//Abajo a la derecha.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    bd = map.getCase(c)
                }
            }

            val tab = arrayOf(hd, bg, hg, bd)
            for (c in tab) {
                if (c == null)
                    continue
                if (c === hd) {
                    if (!c.isWalkable(false) && bg != null || c.getFirstFighter() != null && bg != null) {
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, bg.getId())
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && !forbidens.contains(bg)) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = bg.getId()
                        }
                    }
                } else if (c === bg) {
                    if (!c.isWalkable(false) && hd != null || c.getFirstFighter() != null && hd != null) {
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, hd.getId())
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && !forbidens.contains(hd)) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = hd.getId()
                        }
                    }
                } else if (c === bd) {
                    if (!c.isWalkable(false) && hg != null || c.getFirstFighter() != null && hg != null) {
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, hg.getId())
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && !forbidens.contains(hg)) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = hg.getId()
                        }
                    }
                } else if (c === hg) {
                    if (!c.isWalkable(false) && bd != null || c.getFirstFighter() != null && bd != null) {
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, bd.getId())
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && !forbidens.contains(bd)) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = bd.getId()
                        }
                    }
                }
            }

            //Se devuelve -1 si no encontrado
            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getCaseBetweenEnemy(cellId: Int, map: GameMap, fight: Fight): Int {
            if (map == null) return 0
            val dirs = charArrayOf('f', 'd', 'b', 'h')
            for (dir in dirs) {
                val id = GetCaseIDFromDirrection(cellId, dir, map, false)
                val cell = map.getCase(id) ?: continue
                val f = cell.getFirstFighter()

                if (f == null && cell.isWalkable(false))
                    return cell.getId()
            }
            return 0
        }

        @JvmStatic
        fun getCaseBetweenEnemy(cellId: Int, map: GameMap, fight: Fight, caster: Fighter): Int {
            if (map == null) return 0
            val dirs = charArrayOf('f', 'd', 'b', 'h')
            for (dir in dirs) {
                val id = GetCaseIDFromDirrection(cellId, dir, map, false)
                val cell = map.getCase(id) ?: continue
                val f = cell.getFirstFighter()

                if (f == null && caster.getCell() !== cell && cell.isWalkable(false))
                    return cell.getId()
            }
            return 0
        }

        @JvmStatic
        fun getAvailableCellArround(fight: Fight?, cellId: Int, cellsUnavailable: List<Int>?): Int {
            if (fight == null) return 0
            val dirs = charArrayOf('f', 'd', 'b', 'h')

            for (dir in dirs) {
                val id = GetCaseIDFromDirrection(cellId, dir, fight.getMap(), false)
                val cell = fight.getMap().getCase(id)

                if (cell != null) {
                    val fighter = cell.getFirstFighter()
                    if (fighter == null && cell.isWalkable(false)) {
                        if (cellsUnavailable != null && cellsUnavailable.contains(cell.getId()))
                            continue
                        return cell.getId()
                    }
                }
            }
            return 0
        }

        @JvmStatic
        fun getAvailableCellNearPlayer(fight: Fight, cellId: Int): ArrayList<GameCase> {
            val cellAroundPlayer = ArrayList<GameCase>()
            val cellHaut = cellId - 19
            val cellBas = cellId + 19
            val cellDroite = cellHaut + 1
            val cellGauche = cellBas - 1
            val map = fight.getMap()
            val cellDuHaut = map.getCase(cellHaut)
            val cellDuBas = map.getCase(cellBas)
            val cellDuDroite = map.getCase(cellDroite)
            val cellDuGauche = map.getCase(cellGauche)
            if (cellDuHaut != null) {
                if (cellDuHaut.isWalkable(false) and (cellDuHaut.getFirstFighter() == null)) {
                    cellAroundPlayer.add(cellDuHaut)
                }
            }
            if (cellDuBas != null) {
                if (cellDuBas.isWalkable(false) and (cellDuBas.getFirstFighter() == null)) {
                    cellAroundPlayer.add(cellDuBas)
                }
            }
            if (cellDuDroite != null) {
                if (cellDuDroite.isWalkable(false) and (cellDuDroite.getFirstFighter() == null)) {
                    cellAroundPlayer.add(cellDuDroite)
                }
            }
            if (cellDuGauche != null) {
                if (cellDuGauche.isWalkable(false) and (cellDuGauche.getFirstFighter() == null)) {
                    cellAroundPlayer.add(cellDuGauche)
                }
            }
            return cellAroundPlayer
        }

        @JvmStatic
        fun getNearestligneGA(fight: Fight, startCell: Int,
                              endCell: Int, forbidens: ArrayList<GameCase>?, distmin: Int): Int {
            var forbidens = forbidens

            val map = fight.getMap()
            val glyphs = ArrayList<Glyph>()//Copia del tabla
            glyphs.addAll(fight.getAllGlyphs())
            var dist = 1000
            var j = 0
            //Se toma la celda alrededor del objetivo, la más cercana
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            for (d in dirs) {

                var c = GetCaseIDFromDirrection(startCell, d, map, true)
                if (map.getCase(c) == null)
                    continue
                var dis = getDistanceBetween(map, endCell, c)
                var dis2 = getDistanceBetween(map, startCell, c)
                // Si la distancia es estrictamente inferior a 1000 y la casilla
                // es transitable y que nadie
                // se encuentra encima y que la casilla no es prohibida
                if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                        && map.getCase(c)!!.getFirstFighter() == null
                        && !forbidens.contains(map.getCase(c))) {
                    var ok1 = true
                    for (g in glyphs) {
                        if (getDistanceBetween(map, c, g.cell.id) <= g.size.toInt() && g.spell != 476)
                            ok1 = false
                    }

                    if (!ok1)
                        continue
                    // Se crea la distancia
                    dist = dis
                    // Se modifica la celda
                    cellID = c
                } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                        && map.getCase(c)!!.getFirstFighter() == null
                        && !forbidens.contains(map.getCase(c))) {
                    var ok1 = true
                    for (g in glyphs) {
                        if (getDistanceBetween(map, c, g.cell.id) <= g.size.toInt() && g.spell != 476)
                            ok1 = false
                    }

                    if (!ok1)
                        continue
                    // Se crea la distancia
                    dist = dis
                    // Se modifica la celda
                    cellID = c
                }
                var ok = false
                while (!ok && j < 500) {
                    j++

                    val h = GetCaseIDFromDirrection(c, d, map, true)
                    if (map.getCase(h) == null)
                        ok = true

                    dis = getDistanceBetween(map, endCell, c)
                    dis2 = getDistanceBetween(map, startCell, c)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        var ok1 = true
                        for (g in glyphs) {
                            if (getDistanceBetween(map, c, g.cell.id) <= g.size.toInt() && g.spell != 476)
                                ok1 = false
                        }

                        if (!ok1)
                            continue
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        var ok1 = true
                        for (g in glyphs) {
                            if (getDistanceBetween(map, c, g.cell.id) <= g.size.toInt() && g.spell != 476)
                                ok1 = false
                        }

                        if (!ok1)
                            continue
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    }
                    c = h
                }


            }

            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getNearestligneenemy(map: GameMap, startCell: Int,
                                 f: Fighter, dist: Int): Fighter? {
            //Se toma la celda alrededor del objetivo, la más cercana
            var E: Fighter? = null
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val endCell = f.cell!!.id
            for (d in dirs) {
                var c = GetCaseIDFromDirrection(startCell, d, map, true)
                if (map.getCase(c) == null)
                    continue
                var dis = getDistanceBetween(map, endCell, c)
                // Si la distancia es estrictamente inferior a 1000 y la casilla
                // es transitable y que nadie
                // se encuentra encima y que la casilla no es prohibida
                if (dis < dist && map.getCase(c)!!.getFirstFighter() != null) {
                    if (map.getCase(c)!!.getFirstFighter()!!.getTeam2() != f.getTeam2())
                        E = map.getCase(c)!!.getFirstFighter()!!
                }
                var ok = false
                while (!ok) {
                    val h = GetCaseIDFromDirrection(c, d, map, true)
                    if (map.getCase(h) != null) {
                        dis = getDistanceBetween(map, endCell, h)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && map.getCase(c)!!.getFirstFighter() != null) {
                            if (map.getCase(c)!!.getFirstFighter()!!.getTeam2() != f.getTeam2())
                                E = map.getCase(c)!!.getFirstFighter()!!
                        }
                    } else
                        ok = true
                    c = h
                }


            }
            //Se devuelve null si no encontrado
            return E
        }

        @JvmStatic
        fun getNearenemycontremur2(map: GameMap, startCell: Int, endCell: Int, forbidens: ArrayList<GameCase>?, F: Fighter): Int {
            var forbidens = forbidens
            //Se toma la celda alrededor del objetivo, la más cercana
            var dist = 1000
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            var perso = ' '
            for (d in dirs) {
                val c = GetCaseIDFromDirrection(startCell, d, map, true)
                if (map.getCase(c) == null)
                    continue
                if (map.getCase(c) === F.getCell())
                    perso = d
            }

            for (d in dirs) {
                if (getOpositeDirection(perso) == d) {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null) continue
                    if (!map.getCase(c)!!.isWalkable(false) || map.getCase(c)!!.getFirstFighter() != null) {
                        val dis = getDistanceBetween(map, endCell, map.getCase(c)!!.getId())
                        if (dis < dist && !forbidens.contains(map.getCase(c)) && F.getCell() !== map.getCase(c)) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = map.getCase(c)!!.getId()
                        }
                    }
                }
            }

            //Se devuelve -1 si no encontrado
            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getRandomcelllignepomax(map: GameMap, startCell: Int,
                                    endCell: Int, forbidens: ArrayList<GameCase>?, distmin: Int): Int {
            var forbidens = forbidens
            var dist = 1000
            //Se toma la celda alrededor del objetivo, la más cercana
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            for (d in dirs) {
                if (d == 'b')//Arriba a la derecha.
                {

                    var c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    var dis = getDistanceBetween(map, endCell, c)
                    var dis2 = getDistanceBetween(map, startCell, c)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    }
                    var ok = false
                    while (!ok) {
                        val h = GetCaseIDFromDirrection(c, d, map, true)
                        if (map.getCase(h) == null)
                            ok = true
                        dis = getDistanceBetween(map, endCell, c)
                        dis2 = getDistanceBetween(map, startCell, c)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        }
                        c = h
                    }

                } else if (d == 'f')//Abajo a la izquierda.
                {
                    var c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    var dis = getDistanceBetween(map, endCell, c)
                    var dis2 = getDistanceBetween(map, startCell, c)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    }
                    var ok = false
                    while (!ok) {
                        val h = GetCaseIDFromDirrection(c, d, map, true)
                        if (map.getCase(h) == null)
                            ok = true
                        dis = getDistanceBetween(map, endCell, c)
                        dis2 = getDistanceBetween(map, startCell, c)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        }
                        c = h
                    }
                } else if (d == 'd')//Arriba a la izquierda.
                {
                    var c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    var dis = getDistanceBetween(map, endCell, c)
                    var dis2 = getDistanceBetween(map, startCell, c)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    }
                    var ok = false
                    while (!ok) {
                        val h = GetCaseIDFromDirrection(c, d, map, true)
                        if (map.getCase(h) == null)
                            ok = true
                        dis = getDistanceBetween(map, endCell, c)
                        dis2 = getDistanceBetween(map, startCell, c)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        }
                        c = h
                    }
                } else if (d == 'h')//Abajo a la derecha.
                {
                    var c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    var dis = getDistanceBetween(map, endCell, c)
                    var dis2 = getDistanceBetween(map, startCell, c)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                            && map.getCase(c)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(c))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = c
                    }
                    var ok = false
                    while (!ok) {
                        val h = GetCaseIDFromDirrection(c, d, map, true)
                        if (map.getCase(h) == null)
                            ok = true
                        dis = getDistanceBetween(map, endCell, c)
                        dis2 = getDistanceBetween(map, startCell, c)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && dis2 <= distmin && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        } else if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                                && map.getCase(c)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(c))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = c
                        }
                        c = h
                    }
                }
            }

            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getNearestCellDiagGA(map: GameMap, startCell: Int,
                                 endCell: Int, forbidens: ArrayList<GameCase>?): Int {
            var forbidens = forbidens
            //Se toma la celda alrededor del objetivo, la más cercana
            var dist = 1000
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            var hd: GameCase? = null
            var bg: GameCase? = null
            var hg: GameCase? = null
            var bd: GameCase? = null
            for (d in dirs) {
                if (d == 'b')//Arriba a la derecha.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    hd = map.getCase(c)
                } else if (d == 'f')//Abajo a la izquierda.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    bg = map.getCase(c)
                } else if (d == 'd')//Arriba a la izquierda.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    hg = map.getCase(c)
                } else if (d == 'h')//Abajo a la derecha.
                {
                    val c = GetCaseIDFromDirrection(startCell, d, map, true)
                    if (map.getCase(c) == null)
                        continue
                    bd = map.getCase(c)
                }
            }

            val tab = arrayOf(hd, bg, hg, bd)
            for (c in tab) {
                if (c == null)
                    continue
                if (c === hd)//Arriba a la derecha.
                {
                    if (hd.getFirstFighter() == null && hd.blockLoS() == true) {
                        val p = GetCaseIDFromDirrection(c.getId(), 'b', map, true)
                        if (map.getCase(p) == null)
                            continue
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, p)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                                && map.getCase(p)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(p))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = p
                        }
                    }
                    val p = GetCaseIDFromDirrection(c.getId(), 'h', map, true)
                    if (map.getCase(p) == null)
                        continue
                    // Se busca la distancia entra
                    var dis = getDistanceBetween(map, endCell, p)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                            && map.getCase(p)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(p))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = p
                    }

                    val m = GetCaseIDFromDirrection(c.getId(), 'd', map, true)
                    if (map.getCase(m) == null)
                        continue
                    // Se busca la distancia entra
                    dis = getDistanceBetween(map, endCell, m)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && map.getCase(m)!!.isWalkable(true, true, -1)
                            && map.getCase(m)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(m))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = m
                    }
                } else if (c === bg)//Abajo a la izquierda.
                {
                    if (bg.getFirstFighter() == null && bg.blockLoS() == true) {
                        val p = GetCaseIDFromDirrection(c.getId(), 'f', map, true)
                        if (map.getCase(p) == null)
                            continue
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, p)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                                && map.getCase(p)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(p))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = p
                        }
                    }
                    val p = GetCaseIDFromDirrection(c.getId(), 'h', map, true)
                    if (map.getCase(p) == null)
                        continue
                    // Se busca la distancia entra
                    var dis = getDistanceBetween(map, endCell, p)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                            && map.getCase(p)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(p))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = p
                    }

                    val m = GetCaseIDFromDirrection(c.getId(), 'd', map, true)
                    if (map.getCase(m) == null)
                        continue
                    // Se busca la distancia entra
                    dis = getDistanceBetween(map, endCell, m)
                    // Si la distancia es estrictamente inferior a 1000 y la casilla
                    // es transitable y que nadie
                    // se encuentra encima y que la casilla no es prohibida
                    if (dis < dist && map.getCase(m)!!.isWalkable(true, true, -1)
                            && map.getCase(m)!!.getFirstFighter() == null
                            && !forbidens.contains(map.getCase(m))) {
                        // Se crea la distancia
                        dist = dis
                        // Se modifica la celda
                        cellID = m
                    }
                } else if (c === hg)//Arriba a la izquierda.
                {
                    if (hg.getFirstFighter() == null && hg.blockLoS() == true) {
                        val p = GetCaseIDFromDirrection(c.getId(), 'd', map, true)
                        if (map.getCase(p) == null)
                            continue
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, p)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                                && map.getCase(p)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(p))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = p
                        }
                    }
                } else if (c === bd)//Arriba a la izquierda.
                {
                    if (bd.getFirstFighter() == null && bd.blockLoS() == true) {
                        val p = GetCaseIDFromDirrection(c.getId(), 'h', map, true)
                        if (map.getCase(p) == null)
                            continue
                        // Se busca la distancia entra
                        val dis = getDistanceBetween(map, endCell, p)
                        // Si la distancia es estrictamente inferior a 1000 y la casilla
                        // es transitable y que nadie
                        // se encuentra encima y que la casilla no es prohibida
                        if (dis < dist && map.getCase(p)!!.isWalkable(true, true, -1)
                                && map.getCase(p)!!.getFirstFighter() == null
                                && !forbidens.contains(map.getCase(p))) {
                            // Se crea la distancia
                            dist = dis
                            // Se modifica la celda
                            cellID = p
                        }
                    }
                }
            }
            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun casesAreInSameLine(map: GameMap, c1: Int, c2: Int, dir: Char, max: Int): Boolean {
            var c1 = c1
            if (c1 == c2)
                return true

            if (dir != 'z')//Si la dirección es definida
            {
                for (a in 0 until max) {
                    if (GetCaseIDFromDirrection(c1, dir, map, true) == c2)
                        return true
                    if (GetCaseIDFromDirrection(c1, dir, map, true) == -1)
                        break
                    c1 = GetCaseIDFromDirrection(c1, dir, map, true)
                }
            } else
            //Si se debe buscar en todas las direcciones
            {
                val dirs = charArrayOf('b', 'd', 'f', 'h')
                for (d in dirs) {
                    var c = c1
                    for (a in 0 until max) {
                        if (GetCaseIDFromDirrection(c, d, map, true) == c2)
                            return true
                        c = GetCaseIDFromDirrection(c, d, map, true)
                    }
                }
            }
            return false
        }

        @JvmStatic
        fun getAllCasesFromDir(fight: Fight?, caster: Fighter?, dir: Char): ArrayList<GameCase>? {
            val cases = ArrayList<GameCase>()
            if ((fight == null) or (caster == null)) {
                return null
            }
            val map = fight!!.getMap()
            var finish = false
            var cellId = caster!!.cell!!.id
            when (dir) {
                'b' -> while (!finish) {
                    cellId += 15
                    if ((map.getCase(cellId) != null) and (map.getCase(cellId)!!.isWalkable(false))) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'd' -> while (!finish) {
                    cellId += 14
                    if ((map.getCase(cellId) != null) and (map.getCase(cellId)!!.isWalkable(false))) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'f' -> while (!finish) {
                    cellId -= 15
                    if ((map.getCase(cellId) != null) and (map.getCase(cellId)!!.isWalkable(false))) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'h' -> while (!finish) {
                    cellId -= 14
                    if ((map.getCase(cellId) != null) and (map.getCase(cellId)!!.isWalkable(false))) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }
            }
            return cases
        }

        @JvmStatic
        fun getAllCases(fight: Fight): MutableList<GameCase> {
            val map = fight.getMap()
            val cases = map.getCases()
            return cases
        }

        @JvmStatic
        fun getAllCasesFromDir(fight: Fight, cellId: Int, dir: Char): ArrayList<GameCase> {
            var cellId = cellId
            val cases = ArrayList<GameCase>()
            val map = fight.getMap()
            var finish = false

            when (dir) {
                'b' -> while (!finish) {
                    cellId += 15
                    if (map.getCase(cellId) != null) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'd' -> while (!finish) {
                    cellId += 14
                    if (map.getCase(cellId) != null) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'f' -> while (!finish) {
                    cellId -= 15
                    if (map.getCase(cellId) != null) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }

                'h' -> while (!finish) {
                    cellId -= 14
                    if (map.getCase(cellId) != null) {
                        cases.add(map.getCase(cellId)!!)
                    } else {
                        finish = true
                    }
                }
            }
            return cases
        }


        @JvmStatic
        fun getCiblesByZoneByWeapon(fight: Fight,
                                    type: Int, cell: GameCase, castCellID: Int): ArrayList<Fighter> {
            val cibles = ArrayList<Fighter>()
            val c = getDirBetweenTwoCase(castCellID, cell.getId(), fight.getMap(), true)
            if (c == '\u0000') {
                //Se objetivo cuando mismo el luchador sobria la casilla
                if (cell.getFirstFighter() != null)
                    cibles.add(cell.getFirstFighter()!!)
                return cibles
            }

            when (type) {
                //Casillas delante aquella o el se vise
                Constant.ITEM_TYPE_MARTEAU -> {
                    val f = getFighter2CellBefore(castCellID, c, fight.getMap())
                    if (f != null)
                        cibles.add(f)
                    val g = get1StFighterOnCellFromDirection(fight.getMap(), castCellID, c - 1)
                    if (g != null)
                        cibles.add(g)//Añade casilla a izquierda
                    val h = get1StFighterOnCellFromDirection(fight.getMap(), castCellID, c + 1)
                    if (h != null)
                        cibles.add(h)//Añade casilla a derecha
                    val i = cell.getFirstFighter()
                    if (i != null)
                        cibles.add(i)
                }

                Constant.ITEM_TYPE_BATON -> { // TODO : a retomar no funciona con los batons distancias (RAMBOTON)
                    val dist = getDistanceBetween(fight.getMap(), cell.getId(), castCellID)
                    val newCell = getCaseIDFromDirrection(castCellID, c, fight.getMap())

                    val j = get1StFighterOnCellFromDirection(fight.getMap(), (if (dist > 1) newCell else castCellID), c - 1)
                    if (j != null)
                        cibles.add(j)//Añade casilla a izquierda
                    val k = get1StFighterOnCellFromDirection(fight.getMap(), (if (dist > 1) newCell else castCellID), c + 1)
                    if (k != null)
                        cibles.add(k)//Añade casilla a derecha
                    val l = cell.getFirstFighter()
                    if (l != null)
                        cibles.add(l)//Añade casilla objetivo
                }

                Constant.ITEM_TYPE_PIOCHE,
                Constant.ITEM_TYPE_EPEE,
                Constant.ITEM_TYPE_FAUX,
                Constant.ITEM_TYPE_DAGUES,
                Constant.ITEM_TYPE_BAGUETTE,
                Constant.ITEM_TYPE_PELLE,
                Constant.ITEM_TYPE_ARC,
                Constant.ITEM_TYPE_HACHE,
                Constant.ITEM_TYPE_OUTIL -> {
                    val m = cell.getFirstFighter()
                    if (m != null)
                        cibles.add(m)
                }
            }
            return cibles
        }

        private fun get1StFighterOnCellFromDirection(map: GameMap, id: Int,
                                                     c: Char): Fighter? {
            var c = c
            if (c == ('a' - 1))
                c = 'h'
            if (c == ('h' + 1))
                c = 'a'
            return map.getCase(GetCaseIDFromDirrection(id, c, map, false))!!.getFirstFighter()
        }

        private fun getFighter2CellBefore(CellID: Int, c: Char, map: GameMap): Fighter? {
            val new2CellID = GetCaseIDFromDirrection(GetCaseIDFromDirrection(CellID, c, map, false), c, map, false)
            return map.getCase(new2CellID)!!.getFirstFighter()
        }

        @JvmStatic
        fun getDirBetweenTwoCase(cell1ID: Int, cell2ID: Int, map: GameMap,
                                 Combat: Boolean): Char {
            val dirs = ArrayList<Char>()
            dirs.add('b')
            dirs.add('d')
            dirs.add('f')
            dirs.add('h')
            if (!Combat) {
                dirs.add('a')
                dirs.add('b')
                dirs.add('c')
                dirs.add('d')
            }
            for (c in dirs) {
                var cell = cell1ID
                for (i in 0..64) {
                    if (GetCaseIDFromDirrection(cell, c, map, Combat) == cell2ID)
                        return c
                    cell = GetCaseIDFromDirrection(cell, c, map, Combat)
                }
            }
            return '\u0000'
        }

        @JvmStatic
        fun getCoordByDir(c: Char): ByteArray? {
            val f = arrayOf(byteArrayOf(1, -1), byteArrayOf(1, 0), byteArrayOf(1, 1), byteArrayOf(0, 1), byteArrayOf(-1, 1), byteArrayOf(-1, 0), byteArrayOf(-1, -1), byteArrayOf(0, -1))
            var i: Byte = 0
            val allDirs = charArrayOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h')
            for (a in allDirs) {
                if (c == a)
                    return f[i.toInt()]
                i++
            }
            return null
        }

        private fun casesByLines(caseI: GameCase, mapI: GameMap, distance: Int, dir: Char): ArrayList<Short> {
            val allCases = ArrayList<Short>()
            if (dir.code == 0) {
                return allCases
            }
            val x = getCellXCoord(mapI, caseI.getId())
            val y = getCellYCoord(mapI, caseI.getId())

            val b = getCoordByDir(dir)
            for (x2 in distance downTo 0) {
                val CellId = getCaseByPos(mapI, (x + (b!![0] * x2)), (y + (b[1] * x2)))
                val cell = mapI.getCase(CellId)
                if (cell != null) {
                    // Java: ArrayList<Short>.contains(int) autoboxed Integer → always false → duplicates kept
                    if (!allCases.any { it.equals(cell.getId()) })
                        allCases.add(cell.getId().toShort())
                }
            }
            return allCases
        }

        @JvmStatic
        fun getCellListFromAreaString(map: GameMap,
                                      cellID: Int, castCellID: Int, zoneStr: String): ArrayList<GameCase> {
            var cellID = cellID
            val cases = ArrayList<GameCase>()

            if (map.getCase(cellID) == null)
                return cases

            val taille = World.world.getCryptManager().getIntByHashedValue(zoneStr[1])
            when (zoneStr[0]) {
                'C' -> {// Círculo
                    var i = 0
                    while (i <= taille) {
                        cases.addAll(drawCircleBorder(i, cellID, map))
                        i += 1
                    }
                }

                'X' -> {// Cruz
                    cases.add(map.getCase(cellID)!!)
                    val dirs = charArrayOf('b', 'd', 'f', 'h')
                    for (d in dirs) {
                        var cID = cellID
                        for (a in 0 until taille) {
                            cases.add(map.getCase(GetCaseIDFromDirrection(cID, d, map, true))!!)
                            cID = GetCaseIDFromDirrection(cID, d, map, true)
                        }
                    }
                }

                'R' -> { //Supposed to be Rectangle, is broken
                    val casesID = drawRectangleBorder(taille, taille, cellID, map)

                    val dirs3 = charArrayOf('h', 'd')
                    for (d in dirs3) {
                        var cID = cellID
                        for (a in 0 until taille) {
                            if (!cases.contains(map.getCase(GetCaseIDFromDirrection(cID, d, map, true))))
                                cases.add(map.getCase(GetCaseIDFromDirrection(cID, d, map, true))!!)
                            cID = GetCaseIDFromDirrection(cID, d, map, true)
                        }
                    }

                    val dirss = charArrayOf('b', 'f')
                    for (d in dirss) {
                        var cID = cellID
                        for (a in 0 until taille) {
                            if (!cases.contains(map.getCase(GetCaseIDFromDirrection(cID, d, map, true))))
                                cases.add(map.getCase(GetCaseIDFromDirrection(cID, d, map, true))!!)
                            val tempcID = map.getCase(GetCaseIDFromDirrection(cID, d, map, true))!!.getId()
                            cID = map.getCase(GetCaseIDFromDirrection(cID, d, map, true))!!.getId()
                            val dirs2 = charArrayOf('h', 'd')
                            for (ch in dirs2) {
                                var cID2 = cID
                                for (a2 in 0 until taille) {
                                    if (!cases.contains(map.getCase(GetCaseIDFromDirrection(cID2, d, map, true))))
                                        cases.add(map.getCase(GetCaseIDFromDirrection(cID2, ch, map, true))!!)
                                    cID2 = map.getCase(GetCaseIDFromDirrection(cID2, ch, map, true))!!.getId()
                                }
                            }
                            cID = tempcID
                        }
                    }
                }

                'D' -> {// Damero
                    var pair = if (taille % 2 == 0) 0 else 1
                    while (pair < taille) {
                        cases.addAll(drawCircleBorder(pair, cellID, map))
                        pair += 2
                    }
                }

                'O' -> {
                    cases.add(map.getCase(cellID)!!)
                    for (celda2 in casesByDistances(map.getCase(cellID)!!, map, taille)) {
                        val celda = map.getCase(celda2.toInt())
                        if (!cases.contains(celda)) {
                            cases.add(celda!!)
                        }
                    }
                }

                'A' -> {// Cruz
                    cases.add(map.getCase(cellID)!!)
                    for (a in taille downTo 0) {
                        for (caseII in casesByCroix(map.getCase(castCellID)!!, map, a)) {
                            val caseI = map.getCase(caseII)
                            if (!cases.contains(caseI)) {
                                cases.add(caseI!!)
                            }
                        }
                    }
                }

                'T' -> {
                    cases.add(map.getCase(cellID)!!)
                    val dir2 = getDirBetweenTwoCase(castCellID.toShort().toInt(), cellID.toShort().toInt(), map, true)
                    for (caseII in casesByLines(map.getCase(cellID)!!, map, taille,
                            correctDir(dir2 - 2))) {
                        val caseI = map.getCase(caseII.toInt())
                        if (!cases.contains(caseI)) {
                            cases.add(caseI!!)
                        }
                    }
                    for (celda2 in casesByLines(map.getCase(cellID)!!, map, taille,
                            correctDir(dir2 + 2))) {
                        val caseI = map.getCase(celda2.toInt())
                        if (!cases.contains(caseI)) {
                            cases.add(caseI!!)
                        }
                    }
                    if (!cases.contains(map.getCase(cellID))) {
                        cases.add(map.getCase(cellID)!!)
                    }
                }

                'L' -> {// Línea
                    cases.add(map.getCase(cellID)!!)
                    val dir = getDirBetweenTwoCase(castCellID, cellID, map, true)
                    for (a in 0 until taille) {
                        cases.add(map.getCase(GetCaseIDFromDirrection(cellID, dir, map, true))!!)
                        cellID = GetCaseIDFromDirrection(cellID, dir, map, true)
                    }
                }

                'P' -> {// Pointer
                    cases.add(map.getCase(cellID)!!)
                }

                else -> {
                    cases.add(map.getCase(cellID)!!)
                    log.info("¡Zona de efecto desconocida! $zoneStr")
                    GameServer.a("Zona de efecto desconocida " + zoneStr[0] + " - " + map.getId())
                }
            }

            /*for(GameCase cells : cases){
                SocketManager.send("Arwase","Gf901|"+cells.getId());
            }*/
            return cases
        }

        private fun correctDir(dir: Char): Char {
            when (dir) {
                'h' - 8 -> return 'h'
                'g' - 8 -> return 'g'
                'f' - 8 -> return 'f'
                'e' - 8 -> return 'e'
                'd' - 8 -> return 'd'
                'c' - 8 -> return 'c'
                'b' - 8 -> return 'b'
                'a' - 8 -> return 'a'
                'h' + 8 -> return 'h'
                'g' + 8 -> return 'g'
                'f' + 8 -> return 'f'
                'e' + 8 -> return 'e'
                'd' + 8 -> return 'd'
                'c' + 8 -> return 'c'
                'b' + 8 -> return 'b'
                'a' + 8 -> return 'a'
            }
            return dir
        }

        private fun casesByCroix(caseI: GameCase, mapI: GameMap, disatnce: Int): ArrayList<Int> {
            val allCases = ArrayList<Int>()
            val x = caseI.getCoordX().toInt()
            val y = caseI.getCoordY().toInt()
            val coordArround = arrayOf(byteArrayOf(1, 0), byteArrayOf(0, 1), byteArrayOf(-1, 0), byteArrayOf(0, -1))
            for (b in coordArround) {
                val CellId = getCaseByPos(mapI, (x + (b[0] * disatnce)), (y + (b[1] * disatnce)))
                val cell = mapI.getCase(CellId)
                if (cell != null) {
                    if (!allCases.contains(cell.getId()))
                        allCases.add(cell.getId())
                }
            }
            return allCases
        }


        @JvmStatic
        fun casesByDistances(caseI: GameCase, mapI: GameMap, distance: Int): ArrayList<Short> {
            val allCases = ArrayList<Short>()

            val coord = GameCase.getCaseCoordonnee(mapI, caseI.getId())
            val x = coord.x
            val y = coord.y

            val f = arrayOf(byteArrayOf(1, 1), byteArrayOf(1, -1), byteArrayOf(-1, 1), byteArrayOf(-1, -1))
            for (x2 in 0..distance) {
                val y2 = distance - x2
                for (b in f) {
                    val CellId = getCaseByPos(mapI, (x + (b[0] * x2)), (y + (b[1] * y2)))
                    val cell = mapI.getCase(CellId)
                    if (cell != null) {
                        // Java: ArrayList<Short>.contains(int) autoboxed Integer → always false → duplicates kept
                        if (!allCases.any { it.equals(cell.getId()) })
                            allCases.add(cell.getId().toShort())
                    }

                }
            }
            return allCases
        }

        @JvmStatic
        fun getCellXCoord(map: GameMap?, cellID: Int): Int {
            if (map == null)
                return 0
            val w = map.getW()
            return ((cellID - (w - 1) * getCellYCoord(map, cellID)) / w)
        }

        @JvmStatic
        fun getCellYCoord(map: GameMap, cellID: Int): Int {
            val w = map.getW()
            val loc5 = cellID / ((w * 2) - 1)
            val loc6 = cellID - loc5 * ((w * 2) - 1)
            val loc7 = loc6 % w
            return (loc5 - loc7)
        }

        @JvmStatic
        fun getNearestCellAround(map: GameMap?, startCell: Int, endCell: Int,
                                 forbidens: ArrayList<GameCase>?): Int {
            var forbidens = forbidens
            if (map == null)
                return -1
            // Se toma la celda alrededor del objetivo, la más cercana
            var dist = 1000
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            for (d in dirs) {

                // Se busca la celluleID correspondiente é la dirección asociado
                val c = GetCaseIDFromDirrection(startCell, d, map, true)
                if (map.getCase(c) == null)
                    continue
                // Se busca la distancia entra
                val dis = getDistanceBetween(map, endCell, c)
                // Si la distancia es strictement inferior é 1000 y que la casilla
                // es transitable y que nadie
                // se encuentra encima y que la casilla no es prohibida
                if (dis < dist && map.getCase(c)!!.isWalkable(true, true, -1)
                        && map.getCase(c)!!.getFirstFighter() == null
                        && !forbidens.contains(map.getCase(c))) {
                    // Se crea la distancia
                    dist = dis
                    // Se modifica la celda
                    cellID = c
                }
            }
            // Se devuelve -1 si no encontrado
            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getNearestCellAroundGA(map: GameMap, startCell: Int,
                                   endCell: Int, forbidens: ArrayList<GameCase>?): Int {
            var forbidens = forbidens
            //Se toma la celda alrededor del objetivo, la más cercana
            var dist = 1000
            var cellID = startCell
            if (forbidens == null)
                forbidens = ArrayList()
            val dirs = charArrayOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h')
            for (d in dirs) {
                val c = GetCaseIDFromDirrection(startCell, d, map, true)
                val dis = getDistanceBetween(map, endCell, c)
                if (map.getCase(c) == null)
                    continue
                if (dis < dist && map.getCase(c)!!.isWalkable(true)
                        && map.getCase(c)!!.getFirstFighter() == null
                        && !forbidens.contains(map.getCase(c))) {
                    dist = dis
                    cellID = c
                }
            }

            //Se devuelve -1 si no encontrado
            return if (cellID == startCell) -1 else cellID
        }

        @JvmStatic
        fun getShortestPathBetween(map: GameMap, start: Int,
                                   dest: Int, distMax: Int): ArrayList<GameCase>? {
            var curPath = ArrayList<GameCase>()
            val curPath2 = ArrayList<GameCase>()
            val closeCells = ArrayList<GameCase>()
            val limit = 1000
            //int oldCaseID = start;
            var curCase = map.getCase(start)
            var stepNum = 0
            val stop = false


            while (!stop && stepNum <= limit) {
                stepNum++
                val nearestCell = getNearestCellAround(map, curCase!!.getId(), dest, closeCells)
                if (nearestCell == -1) {
                    closeCells.add(curCase)
                    if (curPath.size > 0) {
                        curPath.removeAt(curPath.size - 1)
                        if (curPath.size > 0)
                            curCase = curPath[curPath.size - 1]
                        else
                            curCase = map.getCase(start)
                    } else {
                        curCase = map.getCase(start)
                    }
                } else if (distMax == 0 && nearestCell == dest) {
                    curPath.add(map.getCase(dest)!!)
                    break
                } else if (distMax > getDistanceBetween(map, nearestCell, dest)) {
                    curPath.add(map.getCase(dest)!!)
                    break
                } else
                //se continúa
                {
                    curCase = map.getCase(nearestCell)
                    closeCells.add(curCase!!)
                    curPath.add(curCase)
                }
            }

            curCase = map.getCase(start)
            closeCells.clear()
            if (!curPath.isEmpty()) {
                closeCells.add(curPath[0])
            }

            while (!stop && stepNum <= limit) {
                stepNum++
                val nearestCell = getNearestCellAround(map, curCase!!.getId(), dest, closeCells)
                if (nearestCell == -1) {
                    closeCells.add(curCase)
                    if (curPath2.size > 0) {
                        curPath2.removeAt(curPath2.size - 1)
                        if (curPath2.size > 0)
                            curCase = curPath2[curPath2.size - 1]
                        else
                            curCase = map.getCase(start)
                    } else
                    //Si regreso a zero
                    {
                        curCase = map.getCase(start)
                    }
                } else if (distMax == 0 && nearestCell == dest) {
                    curPath2.add(map.getCase(dest)!!)
                    break
                } else if (distMax > getDistanceBetween(map, nearestCell, dest)) {
                    curPath2.add(map.getCase(dest)!!)
                    break
                } else
                //se continúa
                {
                    curCase = map.getCase(nearestCell)
                    closeCells.add(curCase!!)
                    curPath2.add(curCase)
                }
            }

            if ((curPath2.size < curPath.size && curPath2.size > 0)
                    || curPath.isEmpty())
                curPath = curPath2
            return curPath
        }

        @JvmStatic
        fun getShortestStringPathBetween(map: GameMap, start: Int,
                                         dest: Int, distMax: Int): String? {
            if (start == dest)
                return null
            val path = getShortestPathBetween(map, start, dest, distMax) ?: return null
            var pathstr = ""
            var curCaseID = start
            var curDir = '\u0000'
            for (c in path) {
                val d = getDirBetweenTwoCase(curCaseID, c.getId(), map, true)
                if (d == '\u0000')
                    return null
                if (curDir != d) {
                    if (path.indexOf(c) != 0)
                        pathstr = pathstr + World.world.getCryptManager().cellID_To_Code(curCaseID)
                    pathstr = pathstr + d
                    curDir = d
                }
                curCaseID = c.getId()
            }
            if (curCaseID != start) {
                pathstr = pathstr + World.world.getCryptManager().cellID_To_Code(curCaseID)
            }
            if (pathstr.isEmpty())
                return null
            return "a" + World.world.getCryptManager().cellID_To_Code(start) + pathstr
        }

        @JvmStatic
        fun isBord1(id: Int): Boolean {
            val bords = intArrayOf(1, 30, 59, 88, 117, 146, 175, 204, 233, 262, 291, 320, 349, 378, 407, 436, 465, 15, 44, 73, 102, 131, 160, 189, 218, 247, 276, 305, 334, 363, 392, 421, 450, 479)
            val test = ArrayList<Int>()
            for (i in bords) {
                test.add(i)
            }

            return test.contains(id)
        }

        @JvmStatic
        fun isBord2(id: Int): Boolean {
            val bords = intArrayOf(16, 45, 74, 103, 132, 161, 190, 219, 248, 277, 306, 335, 364, 393, 422, 451, 29, 58, 87, 116, 145, 174, 203, 232, 261, 290, 319, 348, 377, 406, 435, 464)
            val test = ArrayList<Int>()
            for (i in bords) {
                test.add(i)
            }

            return test.contains(id)
        }

        @JvmStatic
        fun getXFromCellID(cellID: Int, mapWidth: Int): Int {
            return cellID % mapWidth
        }

        @JvmStatic
        fun getYFromCellID(cellID: Int, mapWidth: Int): Int {
            return (cellID - getXFromCellID(cellID, mapWidth)) / mapWidth
        }

        @JvmStatic
        fun getCellIDFromXY(x: Int, y: Int, mapWidth: Int): Int {
            return y * mapWidth + x
        }

        @JvmStatic
        fun checkView(mapHandler: GameMap, cellId1: Int, cellId2: Int): Boolean {
            val startCoord = GameCase.getCaseCoordonnee(mapHandler, cellId1)
            val endCoord = GameCase.getCaseCoordonnee(mapHandler, cellId2)
            val startCellData = mapHandler.getCase(cellId1)
            val endCellData = mapHandler.getCase(cellId2)
            /*if(startCellData.getId() == endCellData.getId()){
                return true;
            }*/

            var startHeightModifier = if (startCellData!!.isLoS()) 1.5 else 0.0
            var endHeightModifier = if (endCellData!!.isLoS()) 1.5 else 0.0
            startHeightModifier += if (startCellData.blockLoS()) 1.5 else 0.0
            endHeightModifier += if (endCellData.blockLoS()) 1.5 else 0.0
            startCoord.z = (startCellData.getHeight() + startHeightModifier).toInt()
            endCoord.z = (endCellData.getHeight() + endHeightModifier).toInt()

            val heightDifference = (endCoord.z - startCoord.z).toDouble()
            val maxDistance = Math.max(Math.abs(startCoord.y - endCoord.y), Math.abs(startCoord.x - endCoord.x))
            val slope = (startCoord.y - endCoord.y).toDouble() / (startCoord.x - endCoord.x)
            val intercept = startCoord.y - slope * startCoord.x
            val xDirection = if (endCoord.x - startCoord.x >= 0) 1 else -1
            val yDirection = if (endCoord.y - startCoord.y >= 0) 1 else -1
            var currentY = startCoord.y.toDouble()
            var currentX = startCoord.x.toDouble()
            val endX = endCoord.x * xDirection
            val endY = endCoord.y * yDirection
            var currentXWithOffset = startCoord.x + 0.5 * xDirection

            while (currentXWithOffset * xDirection <= endX) {
                val currentYOnSlope = slope * currentXWithOffset + intercept
                val roundUpY: Double
                val roundDownY: Double
                if (yDirection > 0) {
                    roundUpY = Math.round(currentYOnSlope).toDouble()
                    roundDownY = Math.ceil(currentYOnSlope - 0.5)
                } else {
                    roundUpY = Math.ceil(currentYOnSlope - 0.5)
                    roundDownY = Math.round(currentYOnSlope).toDouble()
                }
                var currentYToCheck = currentY

                while (currentYToCheck * yDirection <= roundDownY * yDirection) {

                    if (!checkCellView(mapHandler, currentXWithOffset - (xDirection.toDouble() / 2.0), currentYToCheck, false, startCoord, endCoord, heightDifference, maxDistance)) {
                        return false
                    }
                    currentYToCheck += yDirection
                }

                currentY = roundUpY
                currentXWithOffset += xDirection
            }

            var currentYToCheck = currentY
            while (currentYToCheck * yDirection <= endCoord.y * yDirection) {
                if (!checkCellView(mapHandler, currentXWithOffset - (0.5 * xDirection.toDouble()), currentYToCheck, false, startCoord, endCoord, heightDifference, maxDistance)) {
                    return false
                }
                currentYToCheck += yDirection
            }

            if (!checkCellView(mapHandler, currentXWithOffset - (0.5 * xDirection.toDouble()), (currentYToCheck - yDirection.toDouble()), true, startCoord, endCoord, heightDifference, maxDistance)) {
                return false
            }

            return true
        }

        @JvmStatic
        fun getCaseByPos(mapHandler: GameMap, x: Int, y: Int): Int {
            val width = mapHandler.getW()
            return x * width + y * (width - 1)
        }


        @JvmStatic
        fun checkCellView(mapHandler: GameMap, x: Double, y: Double, hasSpriteOnId: Boolean, startCoord: GameCase.Coord, endCoord: GameCase.Coord, heightDifference: Double, maxDistance: Int): Boolean {
            val cellNum = getCaseByPos(mapHandler, x.toInt(), y.toInt())
            val cellData = mapHandler.getCase(cellNum)
            val maxCoordDifference = Math.max(Math.abs(startCoord.y - y.toInt()), Math.abs(startCoord.x - x.toInt()))
            var coordRatio = 0.0
            try {
                if (maxDistance != 0 && heightDifference != 0.0) {
                    coordRatio = (maxCoordDifference / maxDistance.toDouble() * heightDifference) + startCoord.z
                } else
                    coordRatio = startCoord.z.toDouble()
            } catch (ignored: Exception) {
                log.error("Error en checkCellView", ignored)
                coordRatio = 0.0
            }
            val cellHeight = cellData!!.getHeight()

            val isBlocked = !(cellData.isEmpty() == null || (maxCoordDifference == 0 || (hasSpriteOnId || endCoord.x == x.toInt() && endCoord.y == y.toInt())))
            if (cellData.isLoS() && cellData.isActivate() && (cellHeight <= coordRatio && !isBlocked)) {
                return true
            }

            if (hasSpriteOnId) {
                return true
            }

            return false
        }


        @JvmStatic
        fun checkLoS(map: GameMap, cell1: Int, cell2: Int,
                     fighter: Fighter?, isPeur: Boolean): Boolean {

            if (fighter == null) // no se revérifie (además del cliente) para los jugadores
                return false

            /*
            if (fighter.getPlayer() != null) // on ne revérifie pas (en plus du client) pour les joueurs
                return true;
                */

            val CellsToConsider = getLoSBotheringIDCases(map, cell1, cell2, true) ?: return true

            for (cellID in CellsToConsider) {
                if (map.getCase(cellID) != null)
                    if (!map.getCase(cellID)!!.blockLoS()
                            || (!map.getCase(cellID)!!.isWalkable(false) && isPeur)) {
                        return false
                    }
            }
            return true
        }

        @JvmStatic
        fun checkLoSBetween2Cells(map: GameMap, cell1: Int, cell2: Int): Boolean {
            return checkView(map, cell1, cell2)
        }

        private fun getLoSBotheringIDCases(map: GameMap,
                                           cellID1: Int, cellID2: Int, Combat: Boolean): ArrayList<Int>? {
            val toReturn = ArrayList<Int>()
            var consideredCell1 = cellID1
            var consideredCell2 = cellID2
            var dir = 'b'
            var diffX = 0
            var diffY = 0
            var compteur = 0
            val dirs = ArrayList<Char>()
            dirs.add('b')
            dirs.add('d')
            dirs.add('f')
            dirs.add('h')

            while (getDistanceBetween(map, consideredCell1, consideredCell2) > 2
                    && compteur < 600) {
                diffX = getCellXCoord(map, consideredCell1) -
                        getCellXCoord(map, consideredCell2)
                diffY = getCellYCoord(map, consideredCell1) -
                        getCellYCoord(map, consideredCell2)
                if (Math.abs(diffX) > Math.abs(diffY)) { // si él ya una más gran différence para la premiére coordonnée
                    if (diffX > 0)
                        dir = 'f'
                    else
                        dir = 'b'
                    consideredCell1 = GetCaseIDFromDirrection(consideredCell1, dir, map, Combat) // se avanza el camino de obstáculos possibles
                    consideredCell2 = GetCaseIDFromDirrection(consideredCell2, getOpositeDirection(dir), map, Combat) // de dos cétés
                    toReturn.add(consideredCell1) // la lista de casillas potencialmente obstáculos
                    toReturn.add(consideredCell2) // la lista de casillas potencialmente obstáculos
                } else if (Math.abs(diffX) < Math.abs(diffY)) { // si hay una más gran différence para la segundo
                    if (diffY > 0) // détermine en qué sens
                        dir = 'h'
                    else
                        dir = 'd'
                    consideredCell1 = GetCaseIDFromDirrection(consideredCell1, dir, map, Combat) // se avanza el camino de obstáculos possibles
                    consideredCell2 = GetCaseIDFromDirrection(consideredCell2, getOpositeDirection(dir), map, Combat) // de dos cétés
                    toReturn.add(consideredCell1) // la lista de casillas potencialmente obstáculos
                    toReturn.add(consideredCell2) // la lista de casillas potencialmente obstáculos
                } else {
                    if (compteur == 0) { // si se es en diagonal parfaite
                        return getLoSBotheringCasesInDiagonal(map, cellID1, cellID2, diffX, diffY)
                    }
                    if (dir == 'f' || dir == 'b') // se cambio la dirección en el caso oé se se reencuentra en diagonal
                        if (diffY > 0)
                            dir = 'h'
                        else
                            dir = 'd'
                    else if (dir == 'h' || dir == 'd')
                        if (diffX > 0)
                            dir = 'f'
                        else
                            dir = 'b'
                    consideredCell1 = GetCaseIDFromDirrection(consideredCell1, dir, map, Combat) // se avanza el camino de obstáculos possibles
                    consideredCell2 = GetCaseIDFromDirrection(consideredCell2, getOpositeDirection(dir), map, Combat) // de dos cétés
                    toReturn.add(consideredCell1) // la lista de casillas potencialmente obstáculos
                    toReturn.add(consideredCell2) // la lista de casillas potencialmente obstáculos
                }
                compteur++
            }
            if (getDistanceBetween(map, consideredCell1, consideredCell2) == 2) {
                dir = '\u0000'
                diffX = getCellXCoord(map, consideredCell1) -
                        getCellXCoord(map, consideredCell2)
                diffY = getCellYCoord(map, consideredCell1) -
                        getCellYCoord(map, consideredCell2)
                if (diffX == 0)
                    if (diffY > 0)
                        dir = 'h'
                    else
                        dir = 'd'
                if (diffY == 0)
                    if (diffX > 0)
                        dir = 'f'
                    else
                        dir = 'b'
                if (dir != '\u0000')
                    toReturn.add(GetCaseIDFromDirrection(consideredCell1, dir, map, Combat))
            }
            return toReturn
        }


        private fun getLoSBotheringCasesInDiagonal(map: GameMap,
                                                   cellID1: Int, cellID2: Int, diffX: Int, diffY: Int): ArrayList<Int> {

            val toReturn = ArrayList<Int>()
            var dir = 'a'
            if (diffX > 0 && diffY > 0)
                dir = 'g'
            if (diffX > 0 && diffY < 0)
                dir = 'e'
            if (diffX < 0 && diffY > 0)
                dir = 'a'
            if (diffX < 0 && diffY < 0)
                dir = 'c'

            var consideredCell = cellID1
            var compteur = 0
            while (consideredCell != -1 && compteur < 300) {
                consideredCell = GetCaseIDFromDirrection(consideredCell, dir, map, false)

                if (consideredCell == cellID2)
                    return toReturn
                toReturn.add(consideredCell)
                compteur++
            }
            return toReturn
        }

        @JvmStatic
        fun getFightersAround(cellID: Int, map: GameMap,
                              fight: Fight): ArrayList<Fighter> {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val fighters = ArrayList<Fighter>()

            for (dir in dirs) {
                val gameCase = map.getCase(GetCaseIDFromDirrection(cellID, dir, map, false)) ?: continue
                val f = gameCase.getFirstFighter()
                if (f != null)
                    fighters.add(f)
            }
            return fighters
        }

        @JvmStatic
        fun getDirBetweenCells(map: GameMap?, id1: Int, id2: Int): Char {
            if (id1 == id2)
                return '\u0000'
            if (map == null)
                return '\u0000'
            val difX = (getCellXCoord(map, id1) - getCellXCoord(map, id2))
            val difY = (getCellYCoord(map, id1) - getCellYCoord(map, id2))
            val difXabs = Math.abs(difX)
            val difYabs = Math.abs(difY)
            if (difXabs > difYabs) {
                if (difX > 0)
                    return 'f'
                else
                    return 'b'
            } else {
                if (difY > 0)
                    return 'h'
                else
                    return 'd'
            }
        }

        @JvmStatic
        fun getCellArroundByDir(cellId: Int, dir: Char,
                                map: GameMap?): Int {
            if (map == null)
                return -1

            when (dir) {
                'b' -> return cellId + map.getW()//Arriba é Derecha.
                'd' -> return cellId + (map.getW() - 1)//Arriba é Izquierda.
                'f' -> return cellId - map.getW()//Abajo é Izquierda.
                'h' -> return cellId - map.getW() + 1//Abajo é Derecha.
            }
            return -1
        }

        @JvmStatic
        fun checkIfCanPushEntity(fight: Fight, startCell: Int,
                                 endCell: Int, direction: Char): GameCase? {
            val map = fight.getMap()
            val cell = map.getCase(getCellArroundByDir(startCell, direction, map))
            var oldCell = cell
            var actualCell = cell

            while (actualCell!!.getId() != endCell) {
                actualCell = map.getCase(getCellArroundByDir(actualCell.getId(), direction, map))
                if (!actualCell!!.getFighters().isEmpty()
                        || !actualCell.isWalkable(true))
                    return oldCell

                for (trap in fight.getAllTraps()) {

                    if (getDistanceBetween(fight.getMap(), trap.cell.id, actualCell.getId()) <= trap.size.toInt())
                        return actualCell
                }

                oldCell = actualCell
            }

            return null
        }

        @JvmStatic
        fun haveFighterOnThisCell(cell: Int, fight: Fight): Boolean {
            for (f in fight.getFighters(3)) {
                if (f.cell!!.id == cell && !f.isDead())
                    return true
            }
            return false
        }

        @JvmStatic
        fun getCaseIDFromDirrection(CaseID: Int, Direccion: Char,
                                    map: GameMap): Int {
            when (Direccion) {// mag.get_w() = te da el ancho del mapa
                'b' -> return CaseID + map.getW() // diagonal derecha hacia el bajo
                'd' -> return CaseID + (map.getW() - 1) // diagonal izquierda hacia el bajo
                'f' -> return CaseID - map.getW() // diagonal izquierda hacia el alto
                'h' -> return CaseID - map.getW() + 1// diagonal derecha hacia el alto
            }
            return -1
        }

        @JvmStatic
        fun cellArroundCaseIDisOccuped(fight: Fight, cell: Int): Boolean {
            val dirs = charArrayOf('b', 'd', 'f', 'h')
            val Cases = ArrayList<Int>()

            for (dir in dirs) {
                val caseID = GetCaseIDFromDirrection(cell, dir, fight.getMap(), true)
                Cases.add(caseID)
            }
            var ha = 0
            for (o in 0 until Cases.size) {
                if (fight.getMap().getCase(Cases[o])!!.getFirstFighter() != null)
                    ha++
            }
            return ha != 4
        }
    }

    fun checkAlign(map: GameMap, cellid1: Int, cellid2: Int): Boolean {
        val cellcoord1 = GameCase.getCaseCoordonnee(map, cellid1)
        val cellcoord2 = GameCase.getCaseCoordonnee(map, cellid2)
        if (cellcoord1.x == cellcoord2.x) {
            return true
        }
        if (cellcoord1.y == cellcoord2.y) {
            return true
        }
        return false
    }

    private fun listaDirEntreDosCeldas(mapa: GameMap?, celdaInicio: Int, celdaDestino: Int): ArrayList<Char>? {
        if (celdaInicio == celdaDestino || mapa == null) {
            return null
        }
        val abc = ArrayList<Char>(4)
        val b = listaDirEntreDosCeldas2(mapa, celdaInicio, celdaDestino, (-1))
        for (i in 0 until 4) {
            when (b!![i].toInt()) {
                0 -> abc.add(i, 'b')
                1 -> abc.add(i, 'd')
                2 -> abc.add(i, 'f')
                3 -> abc.add(i, 'h')
            }
        }
        return abc
    }

    private fun listaDirEntreDosCeldas2(mapa: GameMap?, celdaInicio: Int, celdaDestino: Int, celdaAnterior: Int): ArrayList<Byte>? {
        if (celdaInicio == celdaDestino || mapa == null) {
            return null
        }
        val cInicio = mapa.getCase(celdaInicio)
        val cDestino = mapa.getCase(celdaDestino)
        val difX = cDestino!!.getCoordX() - cInicio!!.getCoordX()
        val difY = cDestino.getCoordY() - cInicio.getCoordY()
        if (Math.abs(difY) == Math.abs(difX) && celdaAnterior > 0) {
            return listaDirEntreDosCeldas2(mapa, celdaAnterior, celdaDestino, -1)
        } else if (Math.abs(difY) > Math.abs(difX)) {
            val c1 = arrayOf(difX, 0, 2)
            val c2 = arrayOf(difY, 1, 3)
            val c = ArrayList<Array<Int>>()
            c.add(c1)
            c.add(c2)
            return formulaDireccion(c)
        } else {
            val c1 = arrayOf(difY, 1, 3)
            val c2 = arrayOf(difX, 0, 2)
            val c = ArrayList<Array<Int>>()
            c.add(c1)
            c.add(c2)
            return formulaDireccion(c)
        }
    }

    private fun formulaDireccion(c: ArrayList<Array<Int>>): ArrayList<Byte> {
        val abc = ArrayList<Byte>(4)
        for (i in 0 until 2) {
            val dif = c[i][0]
            var p = i
            if (dif < 0) {
                p = Math.abs(3 - i)
            }
            abc.add(p, c[i][1].toString().toByte())
            abc.add(Math.abs(3 - p), c[i][2].toString().toByte())
        }
        return abc
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

