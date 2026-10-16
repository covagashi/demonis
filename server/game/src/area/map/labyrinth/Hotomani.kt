package area.map.labyrinth

import game.world.World
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils

import java.util.Random
import client.getGrade

object Hotomani {

    private var mapid: Short = -1

    @JvmStatic
    fun initialize() {
        initializeBoss()
    }

    private fun initializeBoss() {
        spawnGroupe1()
        spawnGroupe2()
        spawnGroupe3()
        spawnGroupe4()
        spawnGroupe5()
        spawnBoss1()
        spawnBoss2()
        spawnBossBoth()
        spawnGroups()
    }

    @JvmStatic
    fun spawnGroupe1() {
        mapid = 12010
        val groupData = "181,53,53;182,80,80;180,200,200;99,43,43"
        // Boss Posible :
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 238, groupData, 200)
    }

    @JvmStatic
    fun spawnGroupe2() {
        mapid = 12017
        val groupData = "251,200,200;263,77,77;261,40,40;112,19,19"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 238, groupData, 200)

    }

    @JvmStatic
    fun spawnGroupe3() {
        mapid = 12000
        val groupData = "612,240,240;295,140,140;929,198,198;233,125,125"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 238, groupData, 200)
    }

    @JvmStatic
    fun spawnGroupe4() {
        mapid = 12015
        val groupData = "230,94,94;226,200,200;216,88,88;450,165,165"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 238, groupData, 200)

    }

    @JvmStatic
    fun spawnGroupe5() {
        mapid = 12014
        val groupData = "854,480,480;2685,220,220;2680,220,220;404,145,145"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 100, groupData, 200)

    }

    @JvmStatic
    fun spawnBoss2() {
        mapid = 12028
        val groupData = "866,890,890;2786,150,150;373,160,160"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 122, groupData, 200)
    }

    @JvmStatic
    fun spawnBoss1() {
        mapid = 12028
        val groupData = "865,890,890;2786,150,150;373,160,160"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 121, groupData, 200)
    }

    @JvmStatic
    fun spawnBossBoth() {
        mapid = 12028
        val groupData = "866,890,890;865,890,890;2786,150,150;373,160,160"
        World.world.getMap(mapid)!!.spawnNewGroupWithDifficulty(false, 123, groupData, 200)
    }

    private fun spawnGroups() {
        for (mapid in Constant.HOTOMANI_MAPID) {
            do {
                spawnGroupHotomani(mapid.toShort())
            } while (World.world.getMap(mapid.toShort())!!.maxGroupNumb > World.world.getMap(mapid.toShort())!!.mobGroups.size)
        }
    }

    @JvmStatic
    fun spawnGroupHotomani(Mapid: Short) {
        var nbMob = 0
        var hasBoss = false
        var hasArchi = false
        var groupData = ""

        if (!ArrayUtils.contains(Constant.HOTOMANI_MAPID, Mapid.toInt()))
            return

        val random2 = Random()
        val randomIndex2 = random2.nextInt(100)
        if (randomIndex2 <= 5) {
            hasBoss = true
        }

        if (randomIndex2 <= 25) {
            hasArchi = true
        }

        val arraypossiblemob = World.world.getMobgradeBetweenLvl(1, 400)

        if (hasBoss) {
            val arraypossibleBoss = World.world.getBossMobgradeBetweenLvl(50, 800)
            val random = Random()
            val randomIndex = random.nextInt(arraypossibleBoss.size)
            val randomInt = arraypossibleBoss[randomIndex]
            groupData += "" + randomInt.template.id + "," + randomInt.level + "," + randomInt.level + ";"
            nbMob++

            World.world.sendMessageToAll("(<b>Infos</b>) : Le WorldBoss '<b>" + randomInt.template.name + "</b>' ¡acaba de aparecer en Hotomani! ¿Estarás a la altura para vencerle?")
        }

        if (hasArchi) {
            val arraypossibleArchi = World.world.getArchiMobgradeBetweenLvl(1, 400)
            val random = Random()
            val randomIndex = random.nextInt(arraypossibleArchi.size)
            val randomInt = arraypossibleArchi[randomIndex]
            groupData += "" + randomInt.template.id + "," + randomInt.level + "," + randomInt.level + ";"
            nbMob++
        }

        while (nbMob < 4) {
            val random = Random()
            val randomIndex = random.nextInt(arraypossiblemob.size)
            val randomInt = arraypossiblemob[randomIndex]
            groupData += "" + randomInt.template.id + "," + randomInt.level + "," + randomInt.level + ";"
            arraypossiblemob.removeAt(randomIndex)
            nbMob++
        }

        if (World.world.getMap(Mapid)!!.mobGroups.size < 3) {
            World.world.getMap(Mapid)!!.spawnNewGroupWithDifficulty(groupData, 200)
        }
    }

    @JvmStatic
    fun spawnOldGroupHotomani(Mapid: Short, MobList: entity.monster.Monster.MobGroup) {
        if (!ArrayUtils.contains(Constant.HOTOMANI_MAPID, Mapid.toInt()))
            return

        var groupData = ""
        if (MobList.mobs.size > 3) {
            for (mob in MobList.mobs.values) {
                val grade = mob.grade
                val level = mob.template.getGrade(grade)!!.level
                groupData += "" + mob.template.id + "," + level + "," + level + ";"
            }
            if (World.world.getMap(Mapid)!!.mobGroups.size < 3) {
                World.world.getMap(Mapid)!!.spawnNewGroupWithDifficulty(groupData, 200)
            }
        } else {
            spawnGroupHotomani(Mapid)
        }
    }
}
