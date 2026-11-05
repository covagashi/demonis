/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: Monster.java
Descripción: Conserva los monstruos ordinarios y permite de grupos Gladiatrool a grados y hechizos privés.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package entity.monster
import area.map.GameCase
import area.map.GameMap
import client.other.Stats
import common.Formulas
import database.Database
import entity.monster.boss.MaitreCorbac
import fight.Fighter
import fight.spells.*
import game.world.World
import game.world.World.Drop
import kernel.Config
import kernel.Constant
import `object`.GameObject
import java.util.*
import java.util.Map.Entry
import java.util.regex.Pattern
import org.slf4j.LoggerFactory
import client.getGrade
import client.getTotalStats

private val log = LoggerFactory.getLogger("entity.monster.Monster")

class Monster {
    @JvmField var id = 0
    @JvmField var name: String? = null
    private var gfxId = 0
    private var align = 0
    private var colors: String? = null
    @JvmField var ia = 27
    private var minKamas = 0
    private var maxKamas = 0
    private val grades: MutableMap<Int, MobGrade> = HashMap()
    @JvmField var drops = ArrayList<Drop>()
    private var isCapturable = false
    private var aggroDistance = 0
    private var type = 0

    constructor(id: Int, name: String, gfxId: Int, align: Int, colors: String, thisGrades: String, thisSpells: String, thisStats: String, thisStatsInfos: String, thisPdvs: String, thisPoints: String, thisInit: String, minKamas: Int, maxKamas: Int, thisXp: String, ia: Int, capturable: Boolean, aggroDistance: Int, type: Int) {
        this.id = id
        this.name = name
        this.gfxId = gfxId
        this.align = align
        this.colors = colors
        this.minKamas = minKamas
        this.maxKamas = maxKamas
        this.ia = ia
        this.isCapturable = capturable
        this.aggroDistance = aggroDistance
        this.type = type
        var G = 1
        val nbGrade = (java.util.regex.Pattern.compile("\\|").split(thisGrades)).size
        val xpList = java.util.regex.Pattern.compile("\\|").split(thisXp)
        for (n in 0 until nbGrade) {
            try {
                //Grados
                val split = java.util.regex.Pattern.compile("\\|").split(thisGrades)
                val grade = split[n]
                val infos = java.util.regex.Pattern.compile("@").split(grade)
                val level = (infos[0]).toInt()
                val resists = infos[1]
                //Stats
                val stats = java.util.regex.Pattern.compile("\\|").split(thisStats)[n]
                //Hechizos
                var spells = ""
                if (!thisSpells.equals("||||", ignoreCase = true)
                        && !thisSpells.equals("", ignoreCase = true)
                        && !thisSpells.equals("-1", ignoreCase = true)) {
                    spells = java.util.regex.Pattern.compile("\\|").split(thisSpells)[n]
                    if (spells.equals("-1"))
                        spells = ""
                }
                //PDVMax//init
                var pdvmax = 1
                var init = 1
                try {
                    pdvmax = Integer.parseInt(java.util.regex.Pattern.compile("\\|").split(thisPdvs)[n])
                    init = Integer.parseInt(java.util.regex.Pattern.compile("\\|").split(thisInit)[n])
                } catch (e: Exception) {
                    log.error("Error", e)
                    World.world.logger.error("#1# Error al cargar el monstruo (template) : " + id)
                }
                //PA / PM
                var PA = 3
                var PM = 3
                var xp = 10
                try {
                    val pts = java.util.regex.Pattern.compile(";").split(java.util.regex.Pattern.compile("\\|").split(thisPoints)[n])
                    try {
                        PA = (pts[0]).toInt()
                        PM = (pts[1]).toInt()
                        val xpIndex = if (xpList.size == 1) 0 else n
                        xp = (xpList[xpIndex]).toInt()
                    } catch (e1: Exception) {
                        World.world.logger.error("#2# Error al cargar el monstruo (template) : " + id)
                        log.error("Error", e1)
                    }
                } catch (e: Exception) {
                    World.world.logger.error("#3# Error al cargar el monstruo (template) : " + id)
                    log.error("Error", e)
                }
                grades.put(G, MobGrade(this, G, level, PA, PM, resists, stats, thisStatsInfos, spells, pdvmax, init, xp, n))
                G++
            } catch (e: Exception) {
                // ok, para los dopeuls ...
                //TODO: Quitar todas los errores
            }
        }

    }

    fun setInfos(id: Int, name: String, gfxId: Int, align: Int, colors: String, thisGrades: String, thisSpells: String, thisStats: String, thisStatsInfos: String, thisPdvs: String, thisPoints: String, thisInit: String, minKamas: Int, maxKamas: Int, thisXp: String, ia: Int, capturable: Boolean, aggroDistance: Int, type: Int) {
        this.id = id
        this.name = name
        this.gfxId = gfxId
        this.align = align
        this.colors = colors
        this.minKamas = minKamas
        this.maxKamas = maxKamas
        this.ia = ia
        this.isCapturable = capturable
        this.aggroDistance = aggroDistance
        this.type = type
        var G = 1
        grades.clear()
        val spellsList = java.util.regex.Pattern.compile("\\|").split(thisSpells)
        val PdvMAXlist = java.util.regex.Pattern.compile("\\|").split(thisPdvs)
        val initlist = java.util.regex.Pattern.compile("\\|").split(thisInit)
        val Pointslist =  java.util.regex.Pattern.compile("\\|").split(thisPoints)
        val XPlist =  java.util.regex.Pattern.compile("\\|").split(thisXp)
        val sizeSpellList = spellsList.size
        val sizePdvMAXList = PdvMAXlist.size
        val sizeinitList = initlist.size
        val sizePointsList = Pointslist.size
        val sizeXPList = XPlist.size
        val nbGrade = (java.util.regex.Pattern.compile("\\|").split(thisGrades)).size
        for (n in 0 until nbGrade) {
            try {
                //Grados
                val grade = java.util.regex.Pattern.compile("\\|").split(thisGrades)[n]
                val infos = java.util.regex.Pattern.compile("@").split(grade)
                if(infos.size > 1){}else{
                    continue
                }
                val level = (infos[0]).toInt()
                val resists = infos[1]
                //Stats
                val stats = java.util.regex.Pattern.compile("\\|").split(thisStats)[n]
                //Hechizos
                var spells = ""
                //PDVMax//init
                var pdvmax = 1
                var init = 1
                //PA / PM
                var PA = 3
                var PM = 3
                var xp = 10
                if(n < sizeSpellList) {
                    spells = spellsList[n]
                    if (spells.equals("-1"))
                        spells = ""
                }

                if(n < sizePdvMAXList) {
                    pdvmax = (PdvMAXlist[n]).toInt()
                }
                if(n < sizeinitList) {
                    init = (initlist[n]).toInt()
                }

                if(n < sizePointsList){
                    val pts = java.util.regex.Pattern.compile(";").split(Pointslist[n])
                    PA = (pts[0]).toInt()
                    PM = (pts[1]).toInt()
                }

                if(sizeXPList == 1 || n < sizeXPList) {
                    xp = (XPlist[if (sizeXPList == 1) 0 else n]).toInt()
                }

                grades.put(G, MobGrade(this, G, level, PA, PM, resists, stats, thisStatsInfos, spells, pdvmax, init, xp, n))
                G++
            } catch (e: Exception) {
                // ok para los dopeuls
                //e.printStackTrace()
                log.info("Error con el monstruo : " + this.id +" - " + e.message)
            }
        }
    }

    fun deleteDrop(id: Int) {
        var remove: Drop? = null
        for (d in drops) {
            if (d.getObjectId() == id) {
                remove = d
            }
        }
        if (remove != null) {
            /*World.world.getObjTemplate(id).delMobQueDropea(this.id)*/
            drops.remove(remove)
        }
    }

    fun getGrade(gradevalue: Int): MobGrade? {
        var graderandom = 1
        for (grade in getGrades().entries) {
            if (graderandom == gradevalue)
                return grade.value
            else
                graderandom++
        }
        return null
    }

    fun getName(): String? {
        return name
    }

    enum class TipoGrupo {
        FIJO, NORMAL, SOLO_UNA_PELEA, HASTA_QUE_MUERA
    }

    fun modifyStats(grade: Byte, packet: String): Boolean {
        try {
            val mob: MobGrade?
            if (grades[grade.toInt()] != null) {
                mob = grades[grade.toInt()]
            } else {
                return false
            }
            val split = packet.split(Pattern.quote("|").toRegex()).toTypedArray()
            val m = World.world.getMonstre(mob!!.template.id)
            mob.changeStats(split[0])
            mob.pdvMax = split[1].toInt()
            mob.baseXp = split[2].toInt()
            m!!.minKamas = split[3].toInt()
            m.maxKamas = split[4].toInt()
            val s = strStats4eachgrade().javaSplit("~").toTypedArray()
            val statsStringBase = s[0]
            val statsInfoBase = s[6]
            val statsAction = s[5]
            val statInit = s[7]
            Database.getDynamics().monsterData.updateMonsterStats(id, statsStringBase, s[1], s[2], split[3], split[4], statsInfoBase, statsAction, statInit)
            return true
        } catch (ignored: Exception) {
        }
        return false
    }

    fun strStats4eachgrade(): String { // Para el panel de el admin
        val strStats = StringBuilder()
        val strStatsAction = StringBuilder()
        val strStatsInfo = StringBuilder()
        val strStatsInit = StringBuilder()
        val strPDV = StringBuilder()
        val strExp = StringBuilder()
        val strMinKamas = StringBuilder()
        val strMaxKamas = StringBuilder()
        var e = false
        for (i in 1 until 6) {
            var mob: MobGrade? = null
            if(grades.get(i) != null) {
                mob = grades.get(i)
            }
            else{
            }
            if(e) {
                strStats.append("|")
                strStatsAction.append("|")
                strPDV.append("|")
                strExp.append("|")
                strStatsInit.append("|")
                strMinKamas.append("|")
                strMaxKamas.append("|")
            }
            else{
                strStatsInfo.append(mob!!.stringStatsInfoMobgrade())
            }
            strStats.append(mob!!.stringStatsMobgradeBase())
            strStatsAction.append(mob.stringStatsActionMobgrade())
            strStatsInit.append(mob.init)
            strPDV.append(mob.pdvMax)
            strExp.append(mob.baseXp)
            strMinKamas.append(mob.template.minKamas)
            strMaxKamas.append(mob.template.maxKamas)
            e = true
            /*
            if (e) {
                strStats.append("|")
                strPDV.append("|")
                strExp.append("|")
                strMinKamas.append("|")
                strMaxKamas.append("|")
            }
            strStats.append(mob!!.stringStatsActualizado())
            strPDV.append(mob!!.pdvMax)
            strExp.append(mob!!.baseXp)
            strMinKamas.append(mob!!.template!!.minKamas)
            strMaxKamas.append(mob!!.template!!.maxKamas)
            e = true;*/
        }

        return (strStats.toString() + "~" + strPDV.toString() + "~" + strExp.toString() + "~" + strMinKamas.toString() + "~" + strMaxKamas.toString() + "~" + strStatsAction.toString()  + "~" + strStatsInfo.toString() + "~" + strStatsInit.toString() )
    }

    fun strStatsTodosMobs(): String { // Para el panel de el admin
        val strStats = StringBuilder()
        val strPDV = StringBuilder()
        val strExp = StringBuilder()
        val strMinKamas = StringBuilder()
        val strMaxKamas = StringBuilder()
        var e = false
        for (i in 1 until 6) {
            var mob: MobGrade? = null
            if(grades.get(i) != null) {
                mob = grades.get(i)
            }
            else{
            }
            if (e) {
                strStats.append("|")
                strPDV.append("|")
                strExp.append("|")
                strMinKamas.append("|")
                strMaxKamas.append("|")
            }
            strStats.append(mob!!.stringStatsActualizado())
            strPDV.append(mob.pdvMax)
            strExp.append(mob.baseXp)
            strMinKamas.append(mob.template.minKamas)
            strMaxKamas.append(mob.template.maxKamas)
            e = true
        }
        return (strStats.toString() + "~" + strPDV.toString() + "~" + strExp.toString() + "~" + strMinKamas.toString() + "~" + strMaxKamas.toString())
    }

    fun getId(): Int {
        return this.id
    }

    fun getType(): Int {
        return this.type
    }

    fun getGfxId(): Int {
        return this.gfxId
    }

    fun getAlign(): Int {
        return this.align
    }

    fun getColors(): String? {
        return this.colors
    }

    fun getIa(): Int {
        return this.ia
    }

    fun setIA(ia: Int) {
        this.ia = ia
    }

    fun getMinKamas(): Int {
        return this.minKamas
    }

    fun getMaxKamas(): Int {
        return this.maxKamas
    }

    fun getGrades(): Map<Int, MobGrade> {
        return this.grades
    }

    fun addDrop(D: Drop) {
        this.drops.add(D)
    }

    fun getDrops(): ArrayList<Drop> {
        return this.drops
    }

    fun isCapturable(): Boolean {
        return this.isCapturable
    }

    fun getAggroDistance(): Int {
        return this.aggroDistance
    }

    fun getGradeByLevel(lvl: Int): MobGrade? {
        if(this.getGrades() == null) return null
        for (grade in this.getGrades().values)
            if (grade != null && grade.getLevel() == lvl)
                return grade
        return null
    }

    fun getRandomGrade(): MobGrade? {
        if(this.getGrades() == null) return null
        val randomgrade = ((Math.random()).toInt() * (6 - 1)) + 1
        var graderandom = 1

        for (grade in this.getGrades().values) {
            if (grade != null && graderandom == randomgrade) return grade
            else graderandom++
        }

        return null
    }

	class MobGroup {
	    companion object {
	        @JvmField
	        val MAITRE_CORBAC = MaitreCorbac()
	    }
	    @JvmField var id = 0
	    @JvmField var cellId = 0
	    @JvmField var orientation = 2
	    @JvmField var align = -1
	    @JvmField var starBonus: Short = 0
	    @JvmField var aggroDistance = 0
	    @JvmField var subarea = -1
	    private var changeAgro = false
	    @JvmField var isFix = false
	    @JvmField var isExtraGroup = false
	    @JvmField var mobs: MutableMap<Int, MobGrade> = HashMap()
	    @JvmField var condition = ""
	    private var condTimer: Timer? = null
	    @JvmField var objects: ArrayList<GameObject>? = null
	    @JvmField var isHotomani = false

	    constructor(Aid: Int, Aalign: Int, possibles: ArrayList<MobGrade>, Map: GameMap, cell: Int, fixSize: Int, minSize: Int, maxSize: Int, extra: MobGrade?) {

	            id = Aid
	            align = Aalign
	            //Determinación del número de mob del grupo
	            var rand = 0
	            var nbr = 0
	            //region Número de monstruo
	            if (fixSize > 0 && fixSize < 9) {
	                nbr = fixSize
	            } else if (minSize != -1 && maxSize != -1 && maxSize != 0
	                    && (minSize < maxSize)) {
	                if (minSize == 3 && maxSize == 8) {
	                    rand = Formulas.getRandomValue(0, 99)
	                    if (rand < 25) //3: 25%
	                    {
	                        nbr = 3
	                    } else if (rand < 48) //4:23%
	                    {
	                        nbr = 4
	                    } else if (rand < 51) //5:20%
	                    {
	                        nbr = 5
	                    } else if (rand < 85) //6:17%
	                    {
	                        nbr = 6
	                    } else if (rand < 95) //7:10%
	                    {
	                        nbr = 7
	                    } else
	                    //8:5%
	                    {
	                        nbr = 8
	                    }
	                } else if (minSize == 1 && maxSize == 3) { // 21 - normalmente todo astrub
	                    rand = Formulas.getRandomValue(0, 99)
	                    if (rand < 40) //1: 40%
	                    {
	                        nbr = 1
	                    } else if (rand < 75)//2: 35%
	                    {
	                        nbr = 2
	                    } else
	                    //3: 25%
	                    {
	                        nbr = 3
	                    }
	                } else if (minSize == 1 && maxSize == 5) {
	                    rand = Formulas.getRandomValue(0, 99)
	                    if (rand < 30) //3: 30%
	                    {
	                        nbr = 1
	                    } else if (rand < 53) //4:23%
	                    {
	                        nbr = 2
	                    } else if (rand < 73) //5:20%
	                    {
	                        nbr = 3
	                    } else if (rand < 90) //6:17%
	                    {
	                        nbr = 4
	                    } else
	                    //8:10%
	                    {
	                        nbr = 5
	                    }
	                } else if (minSize == 1 && maxSize == 4) {
	                    rand = Formulas.getRandomValue(0, 99)
	                    if (rand < 35) //3: 35%
	                    {
	                        nbr = 1
	                    } else if (rand < 61) //4:26%
	                    {
	                        nbr = 2
	                    } else if (rand < 82) //5:21%
	                    {
	                        nbr = 3
	                    } else
	                    //8:18%
	                    {
	                        nbr = 4
	                    }
	                } else {
	                    nbr = Formulas.getRandomValue(minSize, maxSize)
	                }
	            } else if (minSize == -1) {
	                when ((maxSize).toInt()) {
	                    0 -> {
	                        return
	                    }
	                    1 -> {
	                        nbr = 1
	                    }
	                    2 -> {
	                        nbr = Formulas.getRandomValue(1, 2) //1:50%	2:50%
	                    }
	                    3 -> {
	                        nbr = Formulas.getRandomValue(1, 3) //1:33.3334%	2:33.3334%	3:33.3334%
	                    }
	                    4 -> {
	                        rand = Formulas.getRandomValue(0, 99)
	                        if (rand < 22) //1:22%
	                            nbr = 1
	                        else if (rand < 48) //2:26%
	                            nbr = 2
	                        else if (rand < 74) //3:26%
	                            nbr = 3
	                        else
	                            //4:26%
	                            nbr = 4
	                    }
	                    5 -> {
	                        rand = Formulas.getRandomValue(0, 99)
	                        if (rand < 15) //1:15%
	                            nbr = 1
	                        else if (rand < 35) //2:20%
	                            nbr = 2
	                        else if (rand < 60) //3:25%
	                            nbr = 3
	                        else if (rand < 85) //4:25%
	                            nbr = 4
	                        else
	                            //5:15%
	                            nbr = 5
	                    }
	                    6 -> {
	                        rand = Formulas.getRandomValue(0, 99)
	                        if (rand < 10) //1:10%
	                            nbr = 1
	                        else if (rand < 25) //2:15%
	                            nbr = 2
	                        else if (rand < 45) //3:20%
	                            nbr = 3
	                        else if (rand < 65) //4:20%
	                            nbr = 4
	                        else if (rand < 85) //5:20%
	                            nbr = 5
	                        else
	                            //6:15%
	                            nbr = 6
	                    }
	                    7 -> {
	                        rand = Formulas.getRandomValue(0, 99)
	                        if (rand < 9) //1:9%
	                            nbr = 1
	                        else if (rand < 20) //2:11%
	                            nbr = 2
	                        else if (rand < 35) //3:15%
	                            nbr = 3
	                        else if (rand < 55) //4:20%
	                            nbr = 4
	                        else if (rand < 75) //5:20%
	                            nbr = 5
	                        else if (rand < 91) //6:16%
	                            nbr = 6
	                        else
	                            //7:9%
	                            nbr = 7
	                    }
	                    else -> {
	                        rand = Formulas.getRandomValue(0, 99)
	                        if (rand < 9) //1:9%
	                            nbr = 1
	                        else if (rand < 20) //2:11%
	                            nbr = 2
	                        else if (rand < 33) //3:13%
	                            nbr = 3
	                        else if (rand < 50) //4:17%
	                            nbr = 4
	                        else if (rand < 67) //5:17%
	                            nbr = 5
	                        else if (rand < 80) //6:13%
	                            nbr = 6
	                        else if (rand < 91) //7:11%
	                            nbr = 7
	                        else
	                            //8:9%
	                            nbr = 8
	                    }
	                }
	            } else {
	                when ((minSize).toInt()) {
	                    1 -> {
	                        rand = Formulas.getRandomValue(1, 8)
	                        when (rand) {
	                            1 -> {
	                                nbr = 1
	                            }
	                            2 -> {
	                                nbr = 2
	                            }
	                            3 -> {
	                                nbr = 3
	                            }
	                            4 -> {
	                                nbr = 4
	                            }
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    2 -> {
	                        rand = Formulas.getRandomValue(2, 8)
	                        when (rand) {
	                            2 -> {
	                                nbr = 2
	                            }
	                            3 -> {
	                                nbr = 3
	                            }
	                            4 -> {
	                                nbr = 4
	                            }
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    3 -> {
	                        rand = Formulas.getRandomValue(3, 8)
	                        when (rand) {
	                            3 -> {
	                                nbr = 3
	                            }
	                            4 -> {
	                                nbr = 4
	                            }
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    4 -> {
	                        rand = Formulas.getRandomValue(4, 8)
	                        when (rand) {
	                            4 -> {
	                                nbr = 4
	                            }
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    5 -> {
	                        rand = Formulas.getRandomValue(5, 8)
	                        when (rand) {
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    6 -> {
	                        rand = Formulas.getRandomValue(6, 8)
	                        when (rand) {
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    7 -> {
	                        rand = Formulas.getRandomValue(7, 8)
	                        when (rand) {
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                    8 -> {
	                        nbr = 8
	                    }
	                    else -> {
	                        rand = Formulas.getRandomValue(1, 8)
	                        when (rand) {
	                            1 -> {
	                                nbr = 1
	                            }
	                            2 -> {
	                                nbr = 2
	                            }
	                            3 -> {
	                                nbr = 3
	                            }
	                            4 -> {
	                                nbr = 4
	                            }
	                            5 -> {
	                                nbr = 5
	                            }
	                            6 -> {
	                                nbr = 6
	                            }
	                            7 -> {
	                                nbr = 7
	                            }
	                            8 -> {
	                                nbr = 8
	                            }
	                        }
	                    }
	                }
	            }
	            //endregion
	            var guid = -1
	            var haveSameAlign = false
	            if (extra != null) {
	                isExtraGroup = true
	                nbr--
	                this.mobs.put(guid, extra)
	                // El monstruo suplementario participe al cálculo de agresión del grupo al mismo título que los monstruos tirés normalmente.
	                if (extra.template != null && extra.template.getAggroDistance() > this.aggroDistance) {
	                    this.aggroDistance = extra.template.getAggroDistance()
	                }
	                guid--
	            }
	            //Se verifica que él existe de monstruos de el alineación pedido para evitar los bucles infinies
	            for (mob in possibles)
	                if (mob.template.getAlign() == this.align)
	                    haveSameAlign = true
	            if (!haveSameAlign)
	                return //Si no y en no ha
	            for (a in 0 until nbr) {
	                var Mob: MobGrade? = null
	                do {
	                    val random = Formulas.getRandomValue(0, possibles.size - 1) //se toma un mob al azar en el tabla
	                    Mob = possibles[random].getCopy()
	                }
	                while (Mob!!.template.getAlign() != this.align)
	                this.mobs.put(guid, Mob)
	                if (Mob.template.getAggroDistance() > this.aggroDistance)
	                    this.aggroDistance = Mob.template.getAggroDistance()
	                guid--
	            }

	            this.cellId = if (cell == -1) Map.getRandomFreeCellId() else cell
	            while (Map.containsForbiddenCellSpawn(this.cellId))
	                this.cellId = Map.getRandomFreeCellId()
	            if (this.cellId == 0)
	                return
	            this.orientation = (Formulas.getRandomValue(0, 3) * 2) + 1
	            this.isFix = false
	            this.starBonus = 0.toShort()
	        }

	    constructor(id: Int, cellId: Int, groupData: String, objects: String, stars: Short) {
	            this.id = id
	            this.align = Constant.ALIGNEMENT_NEUTRE
	            this.cellId = cellId
	            this.isFix = false
	            this.orientation = (Formulas.getRandomValue(0, 3) * 2) + 1
	            this.starBonus = stars
	            var guid = -1
	            for (data in java.util.regex.Pattern.compile(";").split(groupData)) {
	                if (data.equals("", ignoreCase = true))
	                    continue
	                val infos = java.util.regex.Pattern.compile(",").split(data)
	                try {
	                    val idMonster = (infos[0]).toInt()
	                    val min = (infos[1]).toInt()
	                    val max = (infos[2]).toInt()
	                    val m = World.world.getMonstre(idMonster)
	                    val mgs: MutableList<MobGrade> = ArrayList()
	                    //se añade a la lista los grados possibles

	                    for (MG in m!!.getGrades().values)
	                        if (MG.level >= min && MG.level <= max)
	                            mgs.add(MG)
	                    if (mgs.isEmpty())
	                        continue
	                    //Se toma un grado al azar entra 0 y size -1 parmis los mobs possibles
	                    this.mobs.put(guid, mgs.get(Formulas.getRandomValue(0, mgs.size - 1)))
	                    if (m.getAggroDistance() > this.aggroDistance)
	                        this.aggroDistance = m.getAggroDistance()
	                    guid--
	                } catch (e: Exception) {
	                    log.error("Error en getRandomGrade", e)
	                }
	            }

	            for (mob in this.mobs.entries)// kralamour
	                if(mob.value.template.getId() == 423)
	                    this.orientation = 3
	            if(!objects.isEmpty()) {
	                for (value in java.util.regex.Pattern.compile(",").split(objects)) {
	                    val gameObject = World.world.getGameObject((value).toLong())
	                    if (gameObject != null)
	                        this.objects!!.add(gameObject)
	                }
	            }
	        }

	    constructor(id: Int, cellId: Int, groupData: String) : this(id,cellId,groupData,World.world::getMonstre,false) {}

	    constructor(id: Int, cellId: Int, groupData: String, lookup: java.util.function.IntFunction<Monster>, isolated: Boolean) {
	            this.id = id
	            this.align = Constant.ALIGNEMENT_NEUTRE
	            this.cellId = cellId
	            this.isFix = true
	            var guid = -1
	            var star = false
	            for (data in java.util.regex.Pattern.compile(";").split(groupData)) {
	                if (data == null || data.trim().isEmpty())
	                    continue
	                val infos = java.util.regex.Pattern.compile(",").split(data)
	                if (infos.size < 3) {
	                    log.error("[SPAWN] Definición de monstruo inválida : " + data)
	                    continue
	                }

	                try {
	                    val idMonster = Integer.parseInt(infos[0].trim())
	                    var min = Integer.parseInt(infos[1].trim())
	                    var max = Integer.parseInt(infos[2].trim())
	                    if (max < min) {
	                        val swap = min
	                        min = max
	                        max = swap
	                    }

	                    val monster = lookup.apply(idMonster)
	                    if (monster == null || monster.getGrades() == null || monster.getGrades().isEmpty()) {
	                        log.error("[SPAWN] Monstruo " + idMonster + " no encontrado o sin grado válido.")
	                        continue
	                    }

	                    val candidates: MutableList<MobGrade> = ArrayList()
	                    var highestGrade: MobGrade? = null
	                    for (grade in monster.getGrades().values) {
	                        if (grade == null)
	                            continue
	                        if (grade.getBaseXp() != 0)
	                            star = true
	                        if (highestGrade == null || grade.getLevel() > highestGrade.getLevel())
	                            highestGrade = grade
	                        if (grade.getLevel() >= min && grade.getLevel() <= max)
	                            candidates.add(grade)
	                    }

	                    // El comportement histórico privilégiait el último grado cuando la mojón pedida
	                    // dépassait su playa. El fallback queda conservado sin supposer un grado número 5.
	                    if (candidates.isEmpty() && highestGrade != null && min >= highestGrade.getLevel() && monster.getId() != 394)
	                        candidates.add(highestGrade)
	                    if (candidates.isEmpty()) {
	                        log.error("[SPAWN] Ningún grado de " + idMonster + " en el rango " + min + "-" + max + ".")
	                        continue
	                    }

	                    val selected = candidates.get(Formulas.getRandomValue(0, candidates.size - 1))
	                    this.mobs.put(guid,if (isolated) selected.getCopyWithIndependentSpells() else selected)
	                    if (monster.getAggroDistance() > this.aggroDistance)
	                        this.aggroDistance = monster.getAggroDistance()
	                    guid--
	                } catch (e: NumberFormatException) {
	                    log.error("[SPAWN] Valor numérico inválido : " + data)
	                }
	            }

	            this.orientation = (Formulas.getRandomValue(0, 3) * 2) + 1
	            this.starBonus = (if (star) 0 else -1).toShort()
	        }

	    constructor(id: Int, cellId: Int, groupData: String, lvl: Int) {
	            this.id = id
	            this.align = Constant.ALIGNEMENT_NEUTRE
	            this.cellId = cellId
	            this.isFix = true
	            var guid = -1
	            val star = false
	            for (data in java.util.regex.Pattern.compile(";").split(groupData)) {
	                if (data.equals("", ignoreCase = true))
	                    continue
	                val infos = java.util.regex.Pattern.compile(",").split(data)
	                try {
	                    val idMonster = (infos[0]).toInt()
	                    val m = World.world.getMonstre(idMonster)
	                    val mgs = m!!.getGrade(5)
	                    //se añade a la lista los grados possibles
	                    val mg2 = mgs!!.getCopy()
	                    mg2.modifStatbyLvl(lvl,0)
	                    mg2.baseXp = mgs.baseXp
	                    this.isHotomani = true
	                    //Se toma un grado al azar entra 0 y size -1 parmis los mobs possibles
	                    this.mobs.put(guid, mg2)
	                    if (m.getAggroDistance() > this.aggroDistance)
	                        this.aggroDistance = m.getAggroDistance()
	                    guid--
	                } catch (e: Exception) {
	                    log.error("Error en getRandomGrade", e)
	                }
	            }
	            this.orientation = (Formulas.getRandomValue(0, 3) * 2) + 1
	            this.starBonus = (if (star) 0 else -1).toShort()
	        }

	    fun setSubArea(sa: Int) {
	            this.subarea = sa
	        }

	    fun changeAgro() {
	            if (!changeAgro) {
	                if (this.haveMineur()) {
	                    // 29 : bajo-terrain
	                    // 96 : explotación miniére de astrub
	                    // 31 : pasaje hacia brakmar
	                    if (this.subarea != 29 && this.subarea != 96
	                            && this.subarea != 31) {
	                        this.removeAgro(118)
	                    }
	                }
	            }
	            changeAgro = true
	        }

	    fun removeAgro(id: Int) {
	            this.aggroDistance = 0
	            for (e in this.mobs.entries) {
	                val mb = e.value
	                if (mb.template.getId() != id) {
	                    if (mb.template.getAggroDistance() > this.aggroDistance) {
	                        this.aggroDistance = mb.template.getAggroDistance()
	                    }
	                }
	            }
	        }

	    fun haveMineur(): Boolean {
	            for (e in this.mobs.entries) {
	                val mb = e.value
	                if (mb.template.getId() == 118) {
	                    return true
	                }
	            }
	            return false
	        }

	    fun getId(): Int {
	            return this.id
	        }

	    fun getCellId(): Int {
	            return this.cellId
	        }

	    fun setCellId(cellId: Int) {
	            this.cellId = cellId
	        }

	    fun getOrientation(): Int {
	            return this.orientation
	        }

	    fun setOrientation(orientation: Int) {
	            this.orientation = orientation
	        }

	    fun getAlignement(): Int {
	            return this.align
	        }

	    fun addStarBonus() {
	            if(this.getStarBonus() >= 200) {
	                this.starBonus = 200.toShort()
	            } else {
	                this.starBonus = (this.starBonus + 15).toShort()
	            }
	        }

	    fun getStarBonus(): Int {
	            return if (this.starBonus.toInt() == -1) 0 else this.starBonus.toInt()
	        }

	    fun canGainStarBonus(): Boolean {
	            return this.starBonus >= 0
	        }

	    fun getAggroDistance(): Int {
	            // La base de dadas queda la fuente de vérité : una distancia nula désactive el agresión para este grupo.
	            // Sprint 40: con `options.monsterAggro` apagada ningún grupo ataca solo.
	            return feature.aggression.Aggression.aggroDistance(Config.INSTANCE.MONSTER_AGGRESSION_ENABLED, this.aggroDistance)
	        }

	    fun isFix(): Boolean {
	            return this.isFix
	        }

	    fun setIsFix(isFix: Boolean) {
	            this.isFix = isFix
	        }

	    fun getIsExtraGroup(): Boolean {
	            return this.isExtraGroup
	        }

	    fun getMobs(): Map<Int, MobGrade> {
	            return this.mobs
	        }

	    fun getMobGradeById(id: Int): MobGrade? {
	            return this.mobs.get(id)
	        }

	    fun getCondition(): String {
	            return this.condition
	        }

	    fun setCondition(condition: String) {
	            this.condition = condition
	        }

	    fun startCondTimer() {
	            this.condTimer = Timer()
	            condTimer!!.schedule(object : TimerTask() {
	                override fun run() {
	                    condition = ""
	                }
	            }, 60000 * 10L)
	        }

	    fun stopConditionTimer() {
	            try {
	                this.condTimer!!.cancel()
	            } catch (e: Exception) {
	                log.error("Error en stopConditionTimer", e)
	            }
	        }

	    fun getObjects(): ArrayList<GameObject> {
	            if(this.objects == null && Config.INSTANCE.HEROIC)
	                this.objects = ArrayList()
	            else if(!Config.INSTANCE.HEROIC)
	                return ArrayList()
	            return objects!!
	        }

	    fun parseGM(): String {
	            // Format 1.43.7 (vérifié dans le parser AS2 source, dofus.aks.extend.GameIn.onMovement) :
	            //   +{cell};{dir};{starBonus};{groupId};{mobIDs};-3;{mobGFX};{mobLevels};{c1};{a1};{c2};{a2};...
	            // Para cada mob i : colors a _loc10_[8 + 2i], accessories a _loc10_[9 + 2i].
	            // Cartelería de TODOS los mobs si opción "ViewAllMonsterInGroup" activée lado cliente.
	            // NO de totalExp a la posición 8 (es lo que cassait antes).
	            val mobIDs = StringBuilder()
	            val mobGFX = StringBuilder()
	            val mobLevels = StringBuilder()
	            val colorsAndAccessories = StringBuilder()
	            if (this.mobs.isEmpty())
	                return ""
	            var isFirst = true
	            for (entry in this.mobs.entries) {
	                if (!isFirst) {
	                    mobIDs.append(",")
	                    mobGFX.append(",")
	                    mobLevels.append(",")
	                    colorsAndAccessories.append(";")
	                }
	                val mob = entry.value
	                val templateId = mob.template.getId()
	                mobIDs.append(templateId)
	                mobGFX.append(mob.template.getGfxId()).append("^").append(mob.getSize())
	                mobLevels.append(mob.getLevel())
	                var mobColors = mob.template.getColors()
	                if (mobColors == null || mobColors.isEmpty()) mobColors = "-1,-1,-1"
	                var mobAccessories: String? = null
	                if (templateId == 534 || templateId == 547) mobAccessories = "0,1C3C,1C40,0"
	                else if (templateId == 1213) mobAccessories = "0,2BA,847,0"
	                else mobAccessories = "0,0,0,0"
	                colorsAndAccessories.append(mobColors).append(";").append(mobAccessories)
	                isFirst = false
	            }

	            val toreturn = StringBuilder()
	            toreturn.append("+").append(this.cellId)
	                    .append(";").append(this.orientation)
	                    .append(";").append(getStarBonus())
	                    .append(";").append(this.id)
	                    .append(";").append(mobIDs)
	                    .append(";-3;").append(mobGFX)
	                    .append(";").append(mobLevels)
	                    .append(";").append(colorsAndAccessories)
	            return toreturn.toString()
	        }

	    fun setStarBonus(i: Int) {
	            this.starBonus = (i).toShort()
	        }
	}

	class MobGrade {
	    companion object {
	    private var pSize = 2
	    }

	    lateinit var template: Monster

	    fun hasTemplate(): Boolean = ::template.isInitialized
	    @JvmField var grade = 0
	    @JvmField var level = 0
	    @JvmField var pdv = 0
	    @JvmField var pdvMax = 0
	    @JvmField var inFightId = 0
	    @JvmField var init = 0
	    @JvmField var pa = 0
	    @JvmField var pm = 0
	    @JvmField var size = 0
	    @JvmField var baseXp = 10
	    @JvmField var fightCell: GameCase? = null
	    @JvmField var fightBuffs = ArrayList<Effect>()
	    @JvmField var stats: MutableMap<Int, Int> = HashMap()
	    @JvmField var spells: MutableMap<Int, SpellGrade> = HashMap()
	    @JvmField var statsInfos = ArrayList<Int>()

	    constructor(template: Monster, grade: Int, level: Int, pa: Int, pm: Int, resists: String, stats: String, statsInfos: String, allSpells: String, pdvMax: Int, aInit: Int, xp: Int, n: Int) {
	            this.size = 100 + n * pSize
	            this.template = template
	            this.grade = grade
	            this.level = level
	            this.pdvMax = pdvMax
	            this.pdv = pdvMax
	            this.pa = pa
	            this.pm = pm
	            this.baseXp = xp
	            this.init = aInit
	            this.stats.clear()
	            this.spells.clear()
	            val resist = java.util.regex.Pattern.compile(";").split(resists)
	            val stat = java.util.regex.Pattern.compile(",").split(stats)
	            val statInfos = java.util.regex.Pattern.compile(";").split(statsInfos)

	            for (str in statInfos)
	                this.statsInfos.add((str).toInt())
	            try {
	                if(resist.size > 3) {
	                    this.stats.put(EffectConstant.STATS_ADD_RP_NEU, (resist[0]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_RP_TER, (resist[1]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_RP_FEU, (resist[2]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_RP_EAU, (resist[3]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_RP_AIR, (resist[4]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_AFLEE, (resist[5]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_MFLEE, (resist[6]).toInt())
	                } else {
	                    val split = java.util.regex.Pattern.compile(",").split(resist[0])
	                    this.stats.put(-1, (split[0]).toInt())
	                    this.stats.put(-100, (split[1]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_AFLEE, (resist[1]).toInt())
	                    this.stats.put(EffectConstant.STATS_ADD_MFLEE, (resist[2]).toInt())
	                }

	                this.stats.put(EffectConstant.STATS_ADD_FORC, (stat[0]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_SAGE, (stat[1]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_INTE, (stat[2]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_CHAN, (stat[3]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_AGIL, (stat[4]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_DOMA, (statInfos[0]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_PERDOM, (statInfos[1]).toInt())
	                this.stats.put(EffectConstant.STATS_ADD_SOIN, (statInfos[2]).toInt())
	                this.stats.put(EffectConstant.STATS_CREATURE, (statInfos[3]).toInt())
	            } catch (e: Exception) {
	                World.world.logger.error("#1# Error al cargar el grado del monstruo (template) : " + template.getId())
	                log.error("Error en hasTemplate", e)
	            }

	            if (!allSpells.equals("", ignoreCase = true)) {
	                val spells = java.util.regex.Pattern.compile(";").split(allSpells)
	                for (str in spells) {
	                    if (str.equals("")) continue
	                    val spellInfo = java.util.regex.Pattern.compile("@").split(str)
	                    var id: Int = 0
	                    var lvl: Int = 0

	                    try {
	                        id = (spellInfo[0]).toInt()
	                        lvl = (spellInfo[1]).toInt()
	                    } catch (e: Exception) {
	                        log.info("#1# Error al cargar el grado del monstruo (template) : " + template.getId())
	                        log.error("Error en hasTemplate", e)
	                        continue
	                    }

	                    if (id == 0 || lvl == 0) continue
	                    val spell = World.world.getSort(id)
	                    if (spell == null) continue
	                    val spellStats = spell.getStatsByLevel(lvl)
	                    if (spellStats == null) continue
	                    this.spells.put(id, spellStats)
	                }
	            }
	        }

	    constructor(template: Monster, grade: Int, level: Int, pdv: Int, pdvMax: Int, pa: Int, pm: Int, stats: MutableMap<Int, Int>, statsInfos: ArrayList<Int>, spells: MutableMap<Int, SpellGrade>, xp: Int, n: Int, init: Int) {
	            this.size = 100 + n * pSize
	            this.template = template
	            this.grade = grade
	            this.level = level
	            this.pdv = pdv
	            this.pdvMax = pdvMax
	            this.pa = pa
	            this.pm = pm
	            this.stats = stats
	            this.statsInfos = statsInfos
	            this.spells = spells
	            this.inFightId = -1
	            this.baseXp =xp
	            this.init = init
	            //this.baseXp = level*1000
	        }

	    fun changeStats(statInfos: String) {
	            //this.stats.clear()
	            val stats = java.util.regex.Pattern.compile(",").split(statInfos)
	            for (s in stats) {
	                val details = java.util.regex.Pattern.compile(":").split(s)
	                if((details[0]).toInt() == 111){
	                    this.pa = (details[1]).toInt()
	                }
	                else if((details[0]).toInt() == 128){
	                    this.pm = (details[1]).toInt()
	                }
	                else if((details[0]).toInt() == 174){
	                    this.init = (details[1]).toInt()
	                }
	                else{
	                    this.stats.put((details[0]).toInt(), (details[1]).toInt())
	                }
	            }

	            /*String[] stats = java.util.regex.Pattern.compile(",").split(statInfos)
	            for (s in stats) {
	                var details = java.util.regex.Pattern.compile(":").split(s)
	                this.stats.put((details[0]).toInt(), (details[1]).toInt())
	            }*/
	        }

	    fun getCopy(): MobGrade {
	            val newStats: MutableMap<Int, Int> = HashMap()
	            newStats.putAll(this.stats)
	            val n = (this.size - 100) / pSize
	            return MobGrade(this.template, this.grade, this.level, this.pdv, this.pdvMax, this.pa, this.pm, newStats, this.statsInfos, this.spells, this.baseXp, n, this.init)
	        }

	    /** Modern factories replace their spell loadout; never mutate the shared template. */
	    fun getCopyWithIndependentSpells(): MobGrade {
	            val copy = getCopy()
	            copy.spells = HashMap(this.spells)
	            return copy
	        }

	    fun GrowMGByDiff(fightDiff: Int) {
	            val MG5 = this.template.getGrade(5)
	            val MG4 = this.template.getGrade(4)
	            val MG1 = this.template.getGrade(1)
	            when ((fightDiff).toInt()) {
	                1 -> {
	                    val lvlMin = MG4!!.level
	                    val lvlMax = MG5!!.level
	                    val lvlmoypergrade = (lvlMax - lvlMin)
	                    var LvlMG6 = 0
	                    if(lvlmoypergrade != 0) {
	                        // Se genera el nivel
	                        LvlMG6 = lvlMax + (lvlmoypergrade * 4)
	                    }
	                    else {
	                        LvlMG6 = lvlMax
	                    }
	                    this.level = LvlMG6
	                    this.size = 115
	                    // XP
	                    val XPMG6 = MG5.baseXp + (MG5.baseXp - MG1!!.baseXp)
	                    // INIT
	                    val INITMG6 = MG5.init + (MG5.init - MG1.init)
	                    this.init = INITMG6
	                    this.baseXp = XPMG6
	                }
	                2, 3, 4 -> {
	                    this.level = MG5!!.level + fightDiff*50 
	                    this.size = 100 + fightDiff*15 
	                    val XPMG7 = MG5.baseXp + (MG5.baseXp - MG1!!.baseXp) + (fightDiff*50 * 100)
	                    this.baseXp = XPMG7
	                }
	            }
	        }

	    fun replaceStatsInfos(s: Int) {
	            statsInfos.clear()
	            statsInfos.add(s)
	        }

	    fun refresh() {
	            if (this.spells.isEmpty())
	                return
	            var spells = ""
	            for (entry in this.spells.entries) {
	                spells += (if (spells.isEmpty()) entry.key.toString() + "," + entry.value.level else ";" + entry.key + "," + entry.value.level)
	            }

	            this.spells.clear()
	            if (!spells.equals("", ignoreCase = true)) {
	                for (split in java.util.regex.Pattern.compile("\\;").split(spells)) {
	                    val id = Integer.parseInt(java.util.regex.Pattern.compile("\\,").split(split)[0])
	                    this.spells.put(id, World.world.getSort(id)!!.getStatsByLevel(Integer.parseInt(java.util.regex.Pattern.compile("\\,").split(split)[1]))!!)
	                }
	            }
	        }

	    fun getSize(): Int {
	            return this.size
	        }

	    fun getGrade(): Int {
	            return this.grade
	        }

	    fun getLevel(): Int {
	            return this.level
	        }

	    fun setLevel(lvl: Int) {
	            this.level = lvl
	        }

	    fun getPdv(): Int {
	            return this.pdv
	        }

	    fun setPdv(pdv: Int) {
	            this.pdv = pdv
	        }

	    fun getPdvMax(): Int {
	            return this.pdvMax
	        }

	    fun getInFightID(): Int {
	            return this.inFightId
	        }

	    fun setInFightID(i: Int) {
	            this.inFightId = i
	        }

	    fun getInit(): Int {
	            return this.init
	        }

	    fun getPa(): Int {
	            return this.pa
	        }

	    fun getPm(): Int {
	            return this.pm
	        }

	    fun getBaseXp(): Int {
	            return this.baseXp
	        }

	    fun getFightCell(): GameCase? {
	            return this.fightCell
	        }

	    fun setFightCell(cell: GameCase) {
	            this.fightCell = cell
	        }

	    fun getBuffs(): ArrayList<Effect> {
	            return this.fightBuffs
	        }

	    fun getStats(): Stats {
	            if(this.template.getId() == 42 && !stats.containsKey(EffectConstant.STATS_CREATURE))
	                stats.put(EffectConstant.STATS_CREATURE, 5)
	            if(this.stats.get(-1) != null) {
	                val LinkedHashMap: Map<Int, Int> = LinkedHashMap()
	                stats.putAll(this.stats)
	                stats.remove(-1); stats.remove(-100)
	                val random = Formulas.getRandomValue(210, 214)
	                val one = this.stats.get(-1)!!
	                val all = this.stats.get(-100)!!

	                stats.put(EffectConstant.STATS_ADD_RP_NEU, if (random == EffectConstant.STATS_ADD_RP_NEU) one else all)
	                stats.put(EffectConstant.STATS_ADD_RP_TER, if (random == EffectConstant.STATS_ADD_RP_TER) one else all)
	                stats.put(EffectConstant.STATS_ADD_RP_FEU, if (random == EffectConstant.STATS_ADD_RP_FEU) one else all)
	                stats.put(EffectConstant.STATS_ADD_RP_EAU, if (random == EffectConstant.STATS_ADD_RP_EAU) one else all)
	                stats.put(EffectConstant.STATS_ADD_RP_AIR, if (random == EffectConstant.STATS_ADD_RP_AIR) one else all)
	                return Stats(stats)
	            }
	            return Stats(this.stats)
	        }

	    fun getSpells(): Map<Int, SpellGrade> {
	            return this.spells
	        }

	    fun modifStatByInvocator(caster: Fighter) {
	            val tauxlvl = (1.0F + (caster.getLvl()) / 100.0F)
	            val tauxstat = 0.25F
	            val tauxhp = 0.1F
	            val boostlife = caster.getPdvMax() * tauxhp
	            val casterboost = caster.getTotalStats()
	            val force2 = casterboost.get(EffectConstant.STATS_ADD_FORC) * tauxstat
	            val intel2 = casterboost.get(EffectConstant.STATS_ADD_INTE) * tauxstat
	            val agili2 = casterboost.get(EffectConstant.STATS_ADD_AGIL) * tauxstat
	            val sages2 = casterboost.get(EffectConstant.STATS_ADD_SAGE) * tauxstat
	            val chanc2 = casterboost.get(EffectConstant.STATS_ADD_CHAN) * tauxstat
	            val force3 = (this.stats.get(EffectConstant.STATS_ADD_FORC)!! * tauxlvl) 
	            val intel3 =  (this.stats.get(EffectConstant.STATS_ADD_INTE)!! * tauxlvl) 
	            val agili3 = (this.stats.get(EffectConstant.STATS_ADD_AGIL)!! * tauxlvl) 
	            val sages3 =  (this.stats.get(EffectConstant.STATS_ADD_SAGE)!! * tauxlvl) 
	            val chanc3 =  (this.stats.get(EffectConstant.STATS_ADD_CHAN)!! * tauxlvl) 
	            val life = Math.round(this.pdvMax * tauxlvl) + Math.round(boostlife) 
	            this.pdv = life
	            this.pdvMax = life
	            val force = Math.round( force3 + force2 )
	            val intel = Math.round( intel3 + intel2 )
	            val agili = Math.round( agili3 + agili2 )
	            val sages = Math.round( sages3 + sages2 )
	            val chanc = Math.round( chanc3 + chanc2 )
	            this.stats.put(EffectConstant.STATS_ADD_FORC, force)
	            this.stats.put(EffectConstant.STATS_ADD_INTE, intel)
	            this.stats.put(EffectConstant.STATS_ADD_AGIL, agili)
	            this.stats.put(EffectConstant.STATS_ADD_SAGE, sages)
	            this.stats.put(EffectConstant.STATS_ADD_CHAN, chanc)
	        }

	    fun modifStatbyLvl(newlvl: Int, avgLvlBoost: Int) {

	            val leveldepartMonstre = this.level
	            this.level = leveldepartMonstre + newlvl
	            this.size = 100 + 4 * 15
	        }

	    fun getRatioStatifExist(stat: Int, taux: Double): Double {
	            var ratio = 0.0
	            if(this.getStats().getEffect(stat) != 0) {
	                ratio = (this.stats.get(stat)!!.toFloat() / this.getLevel()).toDouble()
	            }
	            else{
	                ratio = taux
	            }
	            if(ratio <1 ){
	                ratio = 1.0
	            }
	            return ratio
	        }

	    fun getRatioPoidifExist(stat: Int, ratio2: Double): Double {
	            var ratio = 0.0
	            if(this.getStats().getEffect(stat) != 0) {
	                 ratio = (this.stats.get(stat)!!.toFloat() / this.getLevel()).toDouble()
	                 if(ratio == 0.0 ){
	                     ratio = ratio2
	                 }
	            }
	            else{
	                 ratio = ratio2
	            }
	            return ratio
	        }

	    fun stringStatsMobgradeBase(): String {
	            val strStats = StringBuilder()
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_FORC)).append(",")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_SAGE)).append(",")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_INTE)).append(",")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_CHAN)).append(",")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_AGIL))
	            return strStats.toString()
	        }

	    fun stringStatsInfoMobgrade(): String {
	            val strStats = StringBuilder()
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_DOMA)).append(";")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_PERDOM)).append(";")
	            strStats.append(this.stats.get(EffectConstant.STATS_ADD_SOIN)).append(";")
	            strStats.append(this.stats.get(EffectConstant.STATS_CREATURE))
	            return strStats.toString()
	        }

	    fun stringStatsActionMobgrade(): String {
	            val strStats = StringBuilder()
	            strStats.append(this.pa).append(";")
	            strStats.append(this.pm)
	            return strStats.toString()
	        }

	    /*public String stringStatsResiGradeMobgrade() {
	            StringBuilder strStats = new StringBuilder();

	            strStats.append(this.getLevel()).append("@");
	            strStats.append(this.stats.get(Constant.STATS_ADD_RP_NEU)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_RP_TER)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_RP_FEU)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_RP_EAU)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_RP_AIR)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_AFLEE)).append(";");
	            strStats.append(this.stats.get(Constant.STATS_ADD_MFLEE));
	            return strStats.toString();
	        }*/
	    fun stringStatsActualizado(): String {
	            val strStats = StringBuilder()
	            strStats.append(EffectConstant.STATS_ADD_PA).append(":").append(getPa()).append(",")
	            strStats.append(EffectConstant.STATS_ADD_PM).append(":").append(getPm()).append(",")
	            for ((key, value) in stats) {
	                when (key) {
	                    EffectConstant.STATS_ADD_PA, EffectConstant.STATS_ADD_PM, EffectConstant.STATS_ADD_DOMA, EffectConstant.STATS_ADD_PERDOM, EffectConstant.STATS_CREATURE, EffectConstant.STATS_ADD_SAGE, EffectConstant.STATS_ADD_RP_NEU, EffectConstant.STATS_ADD_RP_TER, EffectConstant.STATS_ADD_RP_FEU, EffectConstant.STATS_ADD_RP_EAU, EffectConstant.STATS_ADD_RP_AIR, EffectConstant.STATS_ADD_MFLEE, EffectConstant.STATS_ADD_AFLEE, EffectConstant.STATS_ADD_CHAN, EffectConstant.STATS_ADD_AGIL, EffectConstant.STATS_ADD_FORC, EffectConstant.STATS_ADD_INTE, EffectConstant.STATS_ADD_INIT -> {
	                        if (!strStats.toString().isEmpty()) {
	                            strStats.append(",")
	                        }
	                        strStats.append(key).append(":").append(value)
	                    }
	                }
	            }
	            strStats.append(",").append(EffectConstant.STATS_ADD_INIT).append(":").append(getInit())
	            return strStats.toString()
	        }

	    fun getStringResi(): String {
	            var Resi =""
	            Resi = this.stats.get(EffectConstant.STATS_ADD_RP_NEU).toString() + "," + this.stats.get(EffectConstant.STATS_ADD_RP_TER) + "," + this.stats.get(EffectConstant.STATS_ADD_RP_FEU) + "," + this.stats.get(EffectConstant.STATS_ADD_RP_EAU) + "," +this.stats.get(EffectConstant.STATS_ADD_RP_AIR)
	            return Resi
	        }

	    fun getResiString(): String {
	            val Neutre = this.stats.get(EffectConstant.STATS_ADD_RP_NEU).toString()+";" 
	            val Terre = this.stats.get(EffectConstant.STATS_ADD_RP_TER).toString()+";" 
	            val Feu =this.stats.get(EffectConstant.STATS_ADD_RP_FEU).toString()+";" 
	            val Eau =this.stats.get(EffectConstant.STATS_ADD_RP_EAU).toString()+";" 
	            val Agi =this.stats.get(EffectConstant.STATS_ADD_RP_AIR).toString()+";" 
	            val EsquiPA =this.stats.get(EffectConstant.STATS_ADD_AFLEE).toString()+";" 
	            val EsquiPM =this.stats.get(EffectConstant.STATS_ADD_MFLEE).toString() +""
	            return Neutre+Terre+Feu+Eau+Agi+EsquiPA+EsquiPM
	        }

	    fun getTacle(): String {
	            val Tacle = this.stats.get(EffectConstant.STATS_ADD_AGIL)!! / 10
	            val TacleString = Tacle.toString()  
	            return TacleString
	        }

	    fun getFuite(): String {
	            val Tacle = this.stats.get(EffectConstant.STATS_ADD_AGIL)!! / 10
	            val TacleString = Tacle.toString()  
	            return TacleString
	        }	}
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

