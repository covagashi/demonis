/*
Versión: 1.0.80
Author: Demonis contributor
Script/File: GameMap.kt
Descripción: Gestiona las reglas de mapa, el agresión automático y el disparo explicite de combates contre los grupos de monstruos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package area.map

import area.SubArea
import area.map.entity.InteractiveDoor
import area.map.entity.MountPark
import client.Player
import common.ConditionParser
import common.CryptManager
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import entity.Collector
import entity.Prism
import entity.monster.Monster
import entity.mount.Mount
import entity.npc.Npc
import entity.npc.NpcMovable
import entity.npc.NpcTemplate
import fight.Fight
import fight.Fighter
import fight.arena.DeathMatch
import fight.arena.TeamMatch
import game.scheduler.Updatable
import game.world.World
import kernel.*
import `object`.GameObject
import other.Action
import util.TimerWaiter

import java.util.*
import java.util.concurrent.TimeUnit
import java.util.stream.Collectors
import org.slf4j.LoggerFactory
import client.isInAreaNotSubscribe
import client.addObjet
import client.parseToGM
import fight.joinFight

private val LOG = LoggerFactory.getLogger("area.map.GameMap")

class GameMap {

    @JvmField
    var nextObjectId = -1
    @JvmField
    var noMarchand = false
    @JvmField
    var noCollector = false
    @JvmField
    var noPrism = false
    @JvmField
    var noTP = false
    @JvmField
    var noDefie = false
    @JvmField
    var noAgro = false
    @JvmField
    var noCanal = false

    @get:JvmName("getIdProp")
    var id: Short = 0

    @get:JvmName("getDateProp")
    var date: String = ""

    @get:JvmName("getKeyProp")
    var key: String = ""

    @get:JvmName("getPlacesProp")
    @set:JvmName("setPlacesProp")
    var places: String = ""

    @get:JvmName("getWProp")
    @set:JvmName("setWProp")
    var w: Byte = 0
    @get:JvmName("getHProp")
    @set:JvmName("setHProp")
    var h: Byte = 0
    @get:JvmName("getXProp")
    @set:JvmName("setXProp")
    var x: Int = 0
    @get:JvmName("getYProp")
    @set:JvmName("setYProp")
    var y: Int = 0
    @get:JvmName("getMaxGroupNumbProp")
    @set:JvmName("setMaxGroupNumbProp")
    var maxGroupNumb: Int = 3
    @get:JvmName("getMaxSizeProp")
    @set:JvmName("setMaxSizeProp")
    var maxSize: Byte = 0
    @get:JvmName("getMinSizeProp")
    @set:JvmName("setMinSizeProp")
    var minSize: Byte = 0
    @get:JvmName("getFixSizeProp")
    @set:JvmName("setFixSizeProp")
    var fixSize: Byte = 0

    @get:JvmName("getMaxTeamProp")
    var maxTeam = 0

    @get:JvmName("isMuteProp")
    @set:JvmName("setIsMuteProp")
    var isMute = false

    @get:JvmName("getSubAreaProp")
    var subArea: SubArea? = null

    @get:JvmName("getMountParkProp")
    @set:JvmName("setMountParkProp")
    var mountPark: MountPark? = null

    @get:JvmName("getCasesProp")
    @set:JvmName("setCasesProp")
    var cases: MutableList<GameCase> = ArrayList()
        private set

    @get:JvmName("getFightsProp")
    var fights: MutableList<Fight> = ArrayList()
        private set

    @get:JvmName("getMobPossiblesProp")
    @set:JvmName("setMobPossiblesProp")
    var mobPossibles = ArrayList<Monster.MobGrade>()

    @get:JvmName("getMobGroupsProp")
    val mobGroups: MutableMap<Int, Monster.MobGroup> = HashMap()

    private val fixMobGroups: MutableMap<Int, Monster.MobGroup> = HashMap()

    @get:JvmName("getNpcsProp")
    val npcs: MutableMap<Int, Npc> = HashMap()

    private val endFightAction: MutableMap<Int, ArrayList<Action>> = HashMap()
    private val mobExtras: MutableMap<Int, Int> = HashMap()

    @get:JvmName("getMapDataProp")
    var mapData: String? = null
    // Upstream 1.14.8 (GameMap.java:132).
    private var modernTerrainFightCopy: Boolean = false
    fun isModernTerrainFightCopy(): Boolean = modernTerrainFightCopy

    @get:JvmName("getCapabilitiesProp")
    @set:JvmName("setCapabilitiesProp")
    var capabilities: Int = 0
    @get:JvmName("getCapabilitiesCompiledProp")
    @set:JvmName("setCapabilitiesCompiledProp")
    var capabilitiesCompiled: Short = 0
    @get:JvmName("getMusicIDProp")
    @set:JvmName("setMusicIDProp")
    var musicID = 0
    @get:JvmName("getAmbianceIDProp")
    @set:JvmName("setAmbianceIDProp")
    var ambianceID = 0
    @get:JvmName("getBackgroundIDProp")
    @set:JvmName("setBackgroundIDProp")
    var backgroundID = 0
    @get:JvmName("getOutDoorProp")
    @set:JvmName("setOutDoorProp")
    var outDoor = 0
    @get:JvmName("getMaxMerchantProp")
    @set:JvmName("setMaxMerchantProp")
    var maxMerchant = 0

    @JvmField
    var trabajos = ArrayList<Int>()

    constructor(id: Short, date: String, w: Byte, h: Byte, key: String, places: String, dData: String, monsters: String, mapPos: String, maxGroup: Byte, fixSize: Byte, minSize: Byte, maxSize: Byte, forbidden: String, sniffed: Byte, capabilities: Short, musicID: Int, ambianceID: Int, backgroundID: Int, outDoor: Int, maxMerchant: Int) {
        this.id = id
        this.date = date
        this.w = w
        this.h = h
        this.key = key
        this.places = places
        this.maxGroupNumb = maxGroup.toInt()
        this.maxSize = maxSize
        this.minSize = minSize
        this.fixSize = fixSize

        if (key.length > 0) {
            try {
                this.mapData = CryptManager.decryptMapData(dData, key)
            } catch (e: Exception) {
                LOG.info("Imposible descifrar el mapa, clave incorrecta o mapa ya descifrado:" + this.id + " / " + e.message)
                this.mapData = dData
            }
        } else {
            this.mapData = dData
        }
        this.capabilities = capabilities.toInt()
        this.musicID = musicID
        this.ambianceID = ambianceID
        this.backgroundID = backgroundID
        this.outDoor = outDoor
        this.maxMerchant = maxMerchant
        this.cases = World.world.getCryptManager().decompileMapData(this, this.mapData!!, sniffed) as MutableList<GameCase>
        //World.world.getEncryptador().decompilarMapaData(this);

        try {
            if (!places.equals("", ignoreCase = true) && !places.equals("|", ignoreCase = true))
                this.maxTeam = places.javaSplit("|")[1].length / 2
        } catch (e: Exception) {
            LOG.error("Error", e)
        }
        try {
            val mapInfos = mapPos.javaSplit(",")
            this.x = mapInfos[0].toInt()
            this.y = mapInfos[1].toInt()
            val subArea = Integer.parseInt(mapInfos[2])

            if (subArea == 0 && id.toInt() == 32) {
                this.subArea = World.world.getSubArea(subArea)
                if (this.subArea != null) this.subArea!!.addMap(this)
            } else if (subArea != 0) {
                this.subArea = World.world.getSubArea(subArea)
                if (this.subArea != null) this.subArea!!.addMap(this)
            }
        } catch (e: Exception) {
            LOG.error("Error", e)
            Main.INSTANCE.stop("GameMap1")
        }

        try {
            val split = forbidden.javaSplit(";")
            noMarchand = split[0] == "1"
            noCollector = split[1] == "1"
            noPrism = split[2] == "1"
            noTP = split[3] == "1"
            noDefie = split[4] == "1"
            noAgro = split[5] == "1"
            noCanal = split[6] == "1"
        } catch (ignored: Exception) {
        }

        var unique = ""
        var monsters1 = monsters
        if (monsters1.contains("@")) {
            val split = monsters1.javaSplit("@")
            unique = split[0]
            monsters1 = split[1]
        }

        for (mob in monsters1.javaSplit("|")) {
            if (mob == "") continue
            var id1: Int
            val lvl: Int
            try {
                id1 = Integer.parseInt(mob.javaSplit(",")[0])
                lvl = Integer.parseInt(mob.javaSplit(",")[1])
            } catch (e: NumberFormatException) {
                LOG.error("Error", e)
                continue
            }
            if (id1 == 0 || lvl == 0)
                continue
            if (World.world.getMonstre(id1) == null)
                continue
            if (World.world.getMonstre(id1)!!.getGradeByLevel(lvl) == null)
                continue
            if (Config.INSTANCE.HALLOWEEN) {
                when (id1) {
                    98 //Tofu
                    -> {
                        if (World.world.getMonstre(794) != null)
                            if (World.world.getMonstre(794)!!.getGradeByLevel(lvl) != null)
                                id1 = 794
                    }
                    101 //Bouftou
                    -> {
                        if (World.world.getMonstre(793) != null)
                            if (World.world.getMonstre(793)!!.getGradeByLevel(lvl) != null)
                                id1 = 793
                    }
                }
            }

            var pass = false
            for (grade in this.mobPossibles) {
                if (unique.contains(grade.template.getId().toString()) && id1 == grade.template.getId()) {
                    pass = true
                    break
                }
            }
            if (!pass) {
                this.mobPossibles.add(World.world.getMonstre(id1)!!.getGradeByLevel(lvl)!!)
            }
        }
    }

    constructor(id: Short, date: String, w: Byte, h: Byte, key: String, places: String) {
        this.id = id
        this.date = date
        this.w = w
        this.h = h
        this.key = key
        this.places = places
        this.cases = ArrayList()
    }

    constructor(id: Short, date: String, w: Byte, h: Byte, key: String,
                places: String, x: Byte, y: Byte, maxGroup: Byte, fixSize: Byte,
                minSize: Byte, maxSize: Byte) :
        this(id, date, w, h, key, places, x.toInt(), y.toInt(), maxGroup, fixSize, minSize, maxSize)

    // Upstream 1.14.8 (GameMap.java:279): las coordenadas del mundo no caben en un byte con
    // signo (las zonas modernas pasan de 127).
    constructor(id: Short, date: String, w: Byte, h: Byte, key: String,
                places: String, x: Int, y: Int, maxGroup: Byte, fixSize: Byte,
                minSize: Byte, maxSize: Byte) {
        this.id = id
        this.date = date
        this.w = w
        this.h = h
        this.key = key
        this.places = places
        this.x = x
        this.y = y
        this.maxGroupNumb = maxGroup.toInt()
        this.maxSize = maxSize
        this.minSize = minSize
        this.fixSize = fixSize
    }

    companion object {

        @JvmField
        val fixMobGroupObjects: MutableMap<String, ArrayList<GameObject>> = HashMap()

        private val STAR_PROGRESSION_INTERVAL = TimeUnit.MINUTES.toMillis(30)

        @JvmField
        val updatable: Updatable = object : Updatable(30000) {
            private val groups = ArrayList<RespawnGroup>()
            private var lastStarProgression = System.currentTimeMillis()

            override fun update() {
                if (this.groups.isNotEmpty()) {
                    val time = System.currentTimeMillis()
                    val random = Formulas.getRandomValue(120000, 300000).toLong()

                    for (respawnGroup in ArrayList(this.groups)) {
                        if (respawnGroup.cell != -1) {
                            val data = World.world.getGroupFix(respawnGroup.map.id.toInt(), respawnGroup.cell)
                            if (data != null) {
                                if (time - respawnGroup.lastTime > data["timer"]!!.toLong()) {
                                    respawnGroup.map.addStaticGroup(respawnGroup.cell, data["groupData"]!!, true)
                                    this.groups.remove(respawnGroup)
                                }
                            }
                        } else if (time - respawnGroup.lastTime > random) {
                            respawnGroup.map.spawnGroup(-1, 1, true, -1)
                            this.groups.remove(respawnGroup)
                        }
                    }
                }

                if (this.verify()) {
                    if (Config.INSTANCE.AUTO_REBOOT) {
                        if (Reboot.check()) {
                            if (System.currentTimeMillis() - Config.INSTANCE.startTime > 60000) {
                                for (player in World.world.getOnlinePlayers()) player.send(this.toString())
                                try {
                                    Thread.sleep(5000)
                                } catch (ignored: Exception) {
                                }
                                Main.INSTANCE.stop("Automatic restart")
                            }
                        }
                    }

                    val now = System.currentTimeMillis()
                    val updateStars = now - this.lastStarProgression >= STAR_PROGRESSION_INTERVAL
                    if (updateStars)
                        this.lastStarProgression = now

                    TimerWaiter.addNext(Runnable {
                        for (map in World.world.getMaps()) {
                            map.onMapMonsterDeplacement()
                            if (updateStars) map.onMapMonstersSetStarsOnTime()
                            if (map.getMountPark() != null) map.getMountPark()!!.startMoveMounts()
                        }
                        World.world.getCollectors().values.forEach { it.moveOnMap() }
                        if (Config.INSTANCE.DISCORD_BOT) {
                            World.world.bot.refreshActivity()
                        }
                    }, 0, TimeUnit.SECONDS)

                    NpcMovable.moveAll()
                }
            }

            override fun get(): ArrayList<RespawnGroup> {
                return groups
            }
        }

        @JvmStatic
        fun IsInDj(map: GameMap): Boolean {
            val actionsOnMap = map.GetEndFightAction()
            for ((_, actions) in actionsOnMap.entries) {
                for (action in actions) {
                    //player.sendMessage("L'action " + action.getId() + " " + action.getArgs());
                    if (action.id == 0) {
                        return true
                    }
                }
            }
            return false
        }

        @JvmStatic
        fun removeMountPark(guildId: Int) {
            try {
                World.world.getMountPark().values.stream().filter { park -> park.guild != null }.filter { park -> park.guild!!.id == guildId }.forEach { park ->
                    if (park.getListOfRaising().isNotEmpty()) {
                        for (id in ArrayList(park.getListOfRaising())) {
                            if (World.world.getMountById(id) == null) {
                                park.delRaising(id)
                                continue
                            }
                            World.world.removeMount(id.toLong())
                            Database.getStatics().mountData.delete(id)
                        }
                        park.getListOfRaising().clear()
                    }
                    if (park.etable.isNotEmpty()) {
                        for (mount in ArrayList(park.etable)) {
                            if (mount == null) continue
                            World.world.removeMount(mount.getId().toLong())
                            Database.getStatics().mountData.delete(mount.getId())
                        }
                        park.etable.clear()
                    }
                    World.sendWebhookInformationsServeur("El cercado en [" + park.map.getX() + "," + park.map.getY() + "] ha sido puesto de nuevo en venta.")
                    park.owner = 0
                    park.guild = null
                    park.price = 3000000
                    Database.getDynamics().mountParkData.update(park)

                    for (p in park.map.getPlayers())
                        SocketManager.GAME_SEND_Rp_PACKET(p, park)
                }
            } catch (e: Exception) {
                LOG.error("Error en removeMountPark", e)
            }
        }

        @JvmStatic
        fun getObjResist(perso: Player, cellid: Int, itemID: Int): Int {
            val MP = perso.getCurMap().getMountPark()
            var packets = ""
            if (MP == null || MP.breedingObject.size == 0)
                return 0
            for (entry in MP.objDurab.entries) {
                for (entry2 in entry.value.entries) {
                    if (cellid == entry.key)
                        packets += "${entry.key};${entry2.value};${entry2.key}"
                }
            }
            var cell: Int
            var durability: Int
            var durabilityMax: Int
            try {
                val infos = packets.javaSplit(";")
                cell = Integer.parseInt(infos[0])
                durability = if (itemID == 7798 || itemID == 7605 || itemID == 7606 || itemID == 7625 || itemID == 7628 || itemID == 7634) {
                    Integer.parseInt(infos[1])
                } else {
                    Integer.parseInt(infos[1]) - 1
                }
                durabilityMax = Integer.parseInt(infos[2])
            } catch (e: Exception) {
                LOG.error("Error en getObjResist", e)
                return 0
            }

            if (durability <= 0) {
                //if (MP.delObject(cell)) {
                durability = 0
                val InDurab = HashMap<Int, Int>()
                InDurab[durabilityMax] = durability
                MP.objDurab[cell] = InDurab
                SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(perso.getCurMap(), cell.toString() + ";" + itemID + ";1;" + durability + ";" + durabilityMax)
                return 0
                //}
            } else {
                val InDurab = HashMap<Int, Int>()
                InDurab[durabilityMax] = durability
                MP.objDurab[cell] = InDurab
                SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(perso.getCurMap(), cell.toString() + ";" + itemID + ";1;" + durability + ";" + durabilityMax)
            }
            return durabilityMax
        }

        @JvmStatic
        fun getObjResist(MP: MountPark?, cellid: Int, itemID: Int): Int {
            var packets = ""
            if (MP == null || MP.breedingObject.size == 0)
                return 0
            for (entry in MP.objDurab.entries) {
                for (entry2 in entry.value.entries) {
                    if (cellid == entry.key)
                        packets += "${entry.key};${entry2.value};${entry2.key}"
                }
            }
            val infos = packets.javaSplit(";")
            val cell = Integer.parseInt(infos[0])
            var durability: Int
            durability = if (itemID == 7798 || itemID == 7605 || itemID == 7606 || itemID == 7625 || itemID == 7628 || itemID == 7634) {
                Integer.parseInt(infos[1])
            } else {
                Integer.parseInt(infos[1]) - 1
            }
            val durabilityMax = Integer.parseInt(infos[2])

            if (durability <= 0) {
                //if (MP.delObject(cell)) {
                durability = 0
                val InDurab = HashMap<Int, Int>()
                InDurab[durabilityMax] = durability
                MP.objDurab[cell] = InDurab
                SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(MP.map, cell.toString() + ";" + itemID + ";1;" + durability + ";" + durabilityMax)
                return 0
                //}
            } else {
                val InDurab = HashMap<Int, Int>()
                InDurab[durabilityMax] = durability
                MP.objDurab[cell] = InDurab
                SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(MP.map, cell.toString() + ";" + itemID + ";1;" + durability + ";" + durabilityMax)
            }
            return durabilityMax
        }
    }

    fun GetEndFightAction(): Map<Int, ArrayList<Action>> {
        return this.endFightAction
    }

    fun SuppFightCell() {
        setPlaces("|")
    }

    fun deleteMobsOnMap() {
        mobPossibles.clear()
        val idsBorrar = ArrayList<Int>()
        for (gm in getMobGroups().values) {
            if (gm.isFix()) {
                continue
            }
            val id = gm.getId()
            idsBorrar.add(id)
            SocketManager.ENVIAR_GM_BORRAR_GM_A_MAPA(this, id)
        }
        for (id in idsBorrar) {
            getMobGroups().remove(id)
        }
        Database.getDynamics().mapData.updateMobsNormal(this, "")
    }

    fun deleteMobsFixOnMap() {
        val idsBorrar = ArrayList<Int>()
        for (gm in getMobGroups().values) {
            if (!gm.isFix()) {
                continue
            } else {
                val id = gm.getId()
                idsBorrar.add(id)
                SocketManager.ENVIAR_GM_BORRAR_GM_A_MAPA(this, id)
            }
        }
        for (id in idsBorrar) {
            getMobGroups().remove(id)
        }
        Database.getDynamics().mapData.deleteMobGroupFix(this)
    }

    fun setRestriction(forbidden: String) {
        try {
            val split = forbidden.javaSplit(";")
            noMarchand = split[0] == "1"
            noCollector = split[1] == "1"
            noPrism = split[2] == "1"
            noTP = split[3] == "1"
            noDefie = split[4] == "1"
            noAgro = split[5] == "1"
            noCanal = split[6] == "1"
        } catch (e: Exception) {
            LOG.error("Error en setRestriction", e)
        }
    }

    fun setInfos(date: String, monsters: String, mapPos: String,
                 maxGroup: Byte, fixSize: Byte, minSize: Byte, maxSize: Byte,
                 forbidden: String) {
        this.date = date
        this.mobPossibles.clear()

        try {
            val split = forbidden.javaSplit(";")
            noMarchand = split[0] == "1"
            noCollector = split[1] == "1"
            noPrism = split[2] == "1"
            noTP = split[3] == "1"
            noDefie = split[4] == "1"
            noAgro = split[5] == "1"
            noCanal = split[6] == "1"
        } catch (e: Exception) {
            LOG.error("Error en setInfos", e)
        }

        var unique = ""
        var monsters1 = monsters
        if (monsters1.contains("@")) {
            val split = monsters1.javaSplit("@")
            unique = split[0]
            monsters1 = split[1]
        }

        for (mob in monsters1.javaSplit("|")) {
            if (mob == "")
                continue
            val id1: Int
            val lvl: Int
            try {
                id1 = Integer.parseInt(mob.javaSplit(",")[0])
                lvl = Integer.parseInt(mob.javaSplit(",")[1])
            } catch (e: NumberFormatException) {
                LOG.error("Error en setInfos", e)
                continue
            }
            if (id1 == 0 || lvl == 0)
                continue
            if (World.world.getMonstre(id1) == null)
                continue
            if (World.world.getMonstre(id1)!!.getGradeByLevel(lvl) == null)
                continue
            var pass = false
            for (grade in this.mobPossibles) {
                if (unique.contains(grade.template.getId().toString()) && id1 == grade.template.getId()) {
                    pass = true
                    break
                }
            }
            if (!pass) {
                this.mobPossibles.add(World.world.getMonstre(id1)!!.getGradeByLevel(lvl)!!)
            }
        }
        try {
            val mapInfos = mapPos.javaSplit(",")
            this.x = mapInfos[0].toInt()
            this.y = mapInfos[1].toInt()
            val subArea = Integer.parseInt(mapInfos[2])
            if (subArea == 0 && id.toInt() == 32) {
                this.subArea = World.world.getSubArea(subArea)
                if (this.subArea != null)
                    this.subArea!!.addMap(this)
            } else if (subArea != 0) {
                this.subArea = World.world.getSubArea(subArea)
                if (this.subArea != null)
                    this.subArea!!.addMap(this)
            }
        } catch (e: Exception) {
            LOG.error("Error en setInfos", e)
            Main.INSTANCE.stop("GameMap2")
        }
        this.maxGroupNumb = maxGroup.toInt()
        this.maxSize = maxSize
        this.minSize = minSize
        this.fixSize = fixSize
    }

    fun addMobExtra(id: Int, chances: Int) {
        this.mobExtras[id] = chances
    }

    fun setGs(maxGroup: Byte, minSize: Byte, fixSize: Byte, maxSize: Byte) {
        this.maxGroupNumb = maxGroup.toInt()
        this.maxSize = maxSize
        this.minSize = minSize
        this.fixSize = fixSize
    }

    fun getMobPossibles(): ArrayList<Monster.MobGrade> {
        return this.mobPossibles
    }

    fun setMobPossibles(monsters: String?) {
        if (monsters == null || monsters == "")
            return

        this.mobPossibles = ArrayList()

        for (mob in monsters.javaSplit("|")) {
            if (mob == "")
                continue
            var id1: Int
            val lvl: Int
            try {
                id1 = Integer.parseInt(mob.javaSplit(",")[0])
                lvl = Integer.parseInt(mob.javaSplit(",")[1])
            } catch (e: NumberFormatException) {
                LOG.error("Error en setMobPossibles", e)
                continue
            }
            if (id1 == 0 || lvl == 0)
                continue
            if (World.world.getMonstre(id1) == null)
                continue
            if (World.world.getMonstre(id1)!!.getGradeByLevel(lvl) == null)
                continue
            if (Config.INSTANCE.HALLOWEEN) {
                when (id1) {
                    98 //Tofu
                    -> {
                        if (World.world.getMonstre(794) != null)
                            if (World.world.getMonstre(794)!!.getGradeByLevel(lvl) != null)
                                id1 = 794
                    }
                    101 //Bouftou
                    -> {
                        if (World.world.getMonstre(793) != null)
                            if (World.world.getMonstre(793)!!.getGradeByLevel(lvl) != null)
                                id1 = 793
                    }
                }
            }

            this.mobPossibles.add(World.world.getMonstre(id1)!!.getGradeByLevel(lvl)!!)
        }
    }

    fun getMaxSize(): Byte {
        return this.maxSize
    }

    fun getMinSize(): Byte {
        return this.minSize
    }

    fun getFixSize(): Byte {
        return this.fixSize
    }

    fun getId(): Short {
        return id
    }

    fun getDate(): String {
        return date
    }

    fun getW(): Byte {
        return w
    }

    fun getH(): Byte {
        return h
    }

    fun getKey(): String {
        return key
    }

    fun getPlaces(): String {
        return places
    }

    fun setPlaces(place: String) {
        this.places = place
    }

    fun getCases(): MutableList<GameCase> {
        return cases
    }

    private fun setCases(cases: MutableList<GameCase>) {
        this.cases = cases
    }

    fun getCase(id: Int): GameCase? {
        for (gameCase in this.cases)
            if (gameCase.id == id)
                return gameCase
        return null
    }

    fun addCases(cases: GameCase) {
        this.cases.add(cases)
    }

    fun getCase(id: String): GameCase? {
        val id2 = Integer.parseInt(id)
        for (gameCase in this.cases)
            if (gameCase.id == id2)
                return gameCase
        return null
    }

    fun removeCase(id: Int) {
        val iterator = this.cases.iterator()

        while (iterator.hasNext()) {
            val gameCase = iterator.next()
            if (gameCase != null && gameCase.id == id) {
                iterator.remove()
                break
            }
        }
    }

    fun newFight(init1: Player, init2: Player, type: Int): Fight? {
        if (init1.getFight() != null || init2.getFight() != null)
            return World.uncheckedCast(null)

        if (this.places.isEmpty() || this.places == "|") {
            init1.sendMessage("Publica en el foro en la categoría adecuada con el id del mapa (/mapid en el chat) para poder poner las celdas de combate. Gracias.")
            return World.uncheckedCast(null)
        }

        var id = 1
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1

        val f = Fight(type, id, this, init1, init2)

        this.fights.add(f)
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
        return f
    }

    fun removeFight(id: Int) {
        val iterator = this.getFights().iterator()
        while (iterator.hasNext()) {
            val fight = iterator.next()
            if (fight != null && fight.getId() == id) {
                iterator.remove()
                break
            }
        }
        //TODO : Por qué se supprimerai el tabla en verdad? él es vacío
        //if(this.fights.isEmpty()) this.fights = null;
    }

    fun getNbrFight(): Int {
        return this.fights.size
    }

    fun getFight(id: Int): Fight {
        var fight: Fight? = null

        this.fights.stream().filter { all -> all.getId() == id }.forEach { selected -> fight = selected }

        return World.uncheckedCast(fight)
    }

    fun getFights(): MutableList<Fight> {
        return fights
    }

    fun getMobGroups(): MutableMap<Int, Monster.MobGroup> {
        return this.mobGroups
    }

    fun removeNpcOrMobGroup(id: Int) {
        this.npcs.remove(id)
        this.mobGroups.remove(id)
    }

    fun addNpc(npcID: Int, cellID: Int, dir: Int): Npc? {
        val temp = World.world.getNPCTemplate(npcID)
        if (temp == null)
            return World.uncheckedCast(null)
        if (getCase(cellID) == null)
            return World.uncheckedCast(null)
        val npc: Npc
        npc = if (temp.path!!.isEmpty())
            Npc(this.nextObjectId, cellID, dir.toByte(), temp)
        else
            NpcMovable(this.nextObjectId, cellID, dir.toByte(), this.id, temp)
        this.npcs[this.nextObjectId] = npc
        this.nextObjectId--
        return npc
    }

    fun getNpcs(): MutableMap<Int, Npc> {
        return this.npcs
    }

    fun getNpc(id: Int): Npc {
        return World.uncheckedCast(this.npcs[id])
    }

    fun RemoveNpc(id: Int): Npc {
        return World.uncheckedCast(this.npcs.remove(id))
    }

    fun applyEndFightAction(player: Player) {
        if (this.endFightAction[player.needEndFight()] == null)
            return
        if (this.id.toInt() == 8545) {
            if (player.getCurCell()!!.id <= 193 && player.getCurCell()!!.id != 186 && player.getCurCell()!!.id != 187 && player.getCurCell()!!.id != 173 && player.getCurCell()!!.id != 172 && player.getCurCell()!!.id != 144 && player.getCurCell()!!.id != 158) {
                for (A in this.endFightAction[player.needEndFight()]!!) {
                    A.apply(player, null, -1, -1)
                }
            } else {
                for (A in this.endFightAction[player.needEndFight()]!!) {
                    A.args = "8547,214"
                    A.apply(player, null, -1, -1)
                }
            }
        } else {
            for (A in this.endFightAction[player.needEndFight()]!!)
                A.apply(player, null, -1, -1)
        }
        player.setNeededEndFight(-1, null)
    }

    fun hasEndFightAction(type: Int): Boolean {
        return this.endFightAction[type] != null
    }

    fun addEndFightAction(type: Int, A: Action) {
        if (this.endFightAction[type] == null)
            this.endFightAction[type] = ArrayList() // Se quita la acción si ella existía dj
        delEndFightAction(type, A.id)
        this.endFightAction[type]!!.add(A)
    }

    fun delEndFightAction(type: Int, aType: Int) {
        if (this.endFightAction[type] != null)
            ArrayList(this.endFightAction[type]!!).stream().filter { A -> A.id == aType }.forEach { A -> this.endFightAction[type]!!.remove(A) }
    }

    fun delAllEndFightAction() {
        this.endFightAction.clear()
    }

    fun getX(): Int {
        return this.x.toInt()
    }

    fun getY(): Int {
        return this.y.toInt()
    }

    fun getSubArea(): SubArea? {
        return this.subArea
    }

    fun getMountPark(): MountPark? {
        return this.mountPark
    }

    fun setMountPark(mountPark: MountPark) {
        this.mountPark = mountPark
    }

    fun getMaxGroupNumb(): Int {
        return this.maxGroupNumb.toInt()
    }

    fun setMaxGroupNumb(max: Byte) {
        this.maxGroupNumb = max.toInt()
    }

    fun setMaxGroupLimit(max: Byte) {
        this.maxSize = max
    }

    fun getMaxTeam(): Int {
        return this.maxTeam
    }

    fun containsForbiddenCellSpawn(id: Int): Boolean {
        if (this.mountPark != null)
            if (this.mountPark!!.cellAndObject.containsKey(id))
                return true
        return false
    }

    fun getMapCopy(): GameMap {
        val cases = ArrayList<GameCase>()

        val map = GameMap(id, date, w, h, key, places)
        // Upstream 1.14.8 (GameMap.java:893).
        map.modernTerrainFightCopy = ModernTerrainCells.admits(this)

        for (gameCase in this.cases) {
            if (map.getId().toInt() == 8279) {
                when (gameCase.id) {
                    187, 170, 156, 142, 128, 114, 100, 86 -> continue
                }
            }

            cases.add(GameCase(map, gameCase.id, gameCase.isWalkable(true, true, -1), gameCase.isLoS(), gameCase.level, gameCase.slope, gameCase.isActivate(), (if (gameCase.getObject() == null) -1 else gameCase.getObject()!!.id)))
        }
        map.setCases(cases)
        return map
    }

    fun getMapCopyIdentic(): GameMap {
        val map = GameMap(id, date, w, h, key, places, x, y, maxGroupNumb.toByte(), fixSize, minSize, maxSize)
        val cases = this.cases.stream().map { entry -> GameCase(map, entry.id, entry.isWalkable(false), entry.isLoS(), entry.level, entry.slope, entry.isActivate(), (if (entry.getObject() == null) -1 else entry.getObject()!!.id)) }.collect(Collectors.toList())
        map.setCases(cases)
        return map
    }

    fun addPlayer(perso: Player) {
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this, perso)
        if (perso.getCurCell() == null) {
            perso.setCurCell(getRandomFreeCell())
        }
        perso.getCurCell()!!.addPlayer(perso)
        if (perso.getEnergy() > 0) {
            if (perso.getEnergy() >= 10000)
                return
            if (Constant.isTaverne(this) && perso.getTimeTaverne() == 0L) {
                perso.setTimeTaverne(System.currentTimeMillis())
            } else if (perso.getTimeTaverne() != 0L) {
                var gain = ((System.currentTimeMillis() - perso.getTimeTaverne()) / 1000).toInt()
                if (gain >= 10000) gain = 10000 - perso.getEnergy()
                perso.setEnergy(perso.getEnergy() + gain)
                if (perso.getEnergy() >= 10000) perso.setEnergy(10000)
                SocketManager.GAME_SEND_Im_PACKET(perso, "092;$gain")
                SocketManager.GAME_SEND_STATS_PACKET(perso)
                perso.setTimeTaverne(0)
            }
        }
    }

    @get:JvmName("getPlayersProp")
    val players: ArrayList<Player>
        get() {
            val player = ArrayList<Player>()
            for (c in cases)
                player.addAll(c.getPlayers().stream().collect(Collectors.toList()))
            return player
        }

    fun getPlayers(): ArrayList<Player> {
        return players
    }

    fun sendFloorItems(perso: Player) {
        this.cases.stream().filter { c -> c.getDroppedItem(false) != null }.forEach { c -> SocketManager.GAME_SEND_GDO_PACKET(perso, '+', c.id, c.getDroppedItem(false)!!.template.getId(), 0) }
    }

    fun delAllDropItem() {
        for (gameCase in this.cases) {
            SocketManager.GAME_SEND_GDO_PACKET_TO_MAP(this, '-', gameCase.id, 0, 0)
            gameCase.clearDroppedItem()
        }
    }

    fun getStoreCount(): Int {
        if (World.world.getSeller(this.getId()) == null)
            return 0
        return World.world.getSeller(this.getId())!!.size
    }

    fun haveMobFix(): Boolean {
        return this.fixMobGroups.size > 0
    }

    fun isPossibleToPutMonster(): Boolean {
        return this.cases.isNotEmpty() && this.maxGroupNumb > 0 && this.mobPossibles.size > 0
    }

    fun loadExtraMonsterOnMap(idMob: Int): Boolean {
        if (World.world.getMonstre(idMob) == null)
            return false
        val grade = World.world.getMonstre(idMob)!!.getRandomGrade()
        val cell = this.getRandomFreeCellId()

        val group = Monster.MobGroup(this.nextObjectId, Constant.ALIGNEMENT_NEUTRE, this.mobPossibles, this, cell, this.fixSize.toInt(), this.maxSize.toInt(), this.maxSize.toInt(), grade!!)
        if (group.getMobs().isEmpty())
            return false
        this.mobGroups[this.nextObjectId] = group
        this.nextObjectId--
        return true
    }

    fun loadMonsterOnMap() {
        if (maxGroupNumb.toInt() == 0)
            return

        spawnGroup(Constant.ALIGNEMENT_NEUTRE, this.maxGroupNumb.toInt(), false, -1)//Spawn de grupos de alineación neutro
        spawnGroup(Constant.ALIGNEMENT_BONTARIEN, 1, false, -1)//Spawn del grupo de gardes bontarien se hay
        spawnGroup(Constant.ALIGNEMENT_BRAKMARIEN, 1, false, -1)//Spawn del grupo de gardes brakmarien se hay
    }

    fun mute() {
        this.isMute = !this.isMute
    }

    fun isMute(): Boolean {
        return this.isMute
    }

    fun isAggroByMob(perso: Player, cell: Int): Boolean {
        if (places.equals("|", ignoreCase = true) || mapNoAgression())
            return false
        if (perso.getCurMap().getId() != id || !perso.canAggro())
            return false
        for (group in this.mobGroups.values) {
            if (perso.get_align().toInt() == 0 && group.getAlignement() > 0)
                continue
            if (perso.get_align().toInt() == 1 && group.getAlignement() == 1)
                continue
            if (perso.get_align().toInt() == 2 && group.getAlignement() == 2)
                continue

            if (this.subArea != null) {
                group.setSubArea(this.subArea!!.id)
                group.changeAgro()
            }
            if (PathFinding.getDistanceBetween(this, cell, group.getCellId()) <= group.getAggroDistance() && group.getAggroDistance() > 0)//Si y aggro
            {
                if (ConditionParser.validConditions(perso, group.getCondition()))
                    return true
            }
        }
        return false
    }

    fun spawnAfterTimeGroup() {
        (updatable.get() as ArrayList<RespawnGroup>).add(RespawnGroup(this, -1, System.currentTimeMillis()))
    }

    fun spawnAfterTimeGroupFix(cell: Int) {
        (updatable.get() as ArrayList<RespawnGroup>).add(RespawnGroup(this, cell, System.currentTimeMillis()))
    }

    fun getCapabilities(): Int {
        return capabilities.toInt()
    }

    fun setParametros(d: Short) {
        capabilities = d.toInt()
        capabilities = capabilitiesCompiled.toInt()
        /*if (colorCeldasAtacante.isEmpty() && (esDungeon() || esArena())) {
            colorCeldasAtacante = "red"
        }*/
    }

    fun mapNoAgression(): Boolean {
        return (capabilities.toInt() and 1) == 1
    }

    fun isArena(): Boolean {
        return (capabilities.toInt() and 2) == 2
    }

    fun isDungeon(): Boolean {
        return (capabilities.toInt() and 4) == 4
    }

    fun mapNoDefie(): Boolean {
        return (capabilities.toInt() and 8) == 8
    }

    fun mapNoCollector(): Boolean {
        return (capabilities.toInt() and 16) == 16
    }

    fun mapNoMerchant(): Boolean {
        return (capabilities.toInt() and 32) == 32
    }

    fun mapAbo(): Boolean {
        return (capabilities.toInt() and 64) == 64
    }

    fun mapNoPrism(): Boolean {
        return if (isDungeon() || isArena() || World.world.getCasaDentroPorMapa(id) != null || trabajos.isNotEmpty()) {
            true
        } else {
            (capabilities.toInt() and 128) == 128
        }
    }

    fun mapNoSaveTeleport(): Boolean {
        return (capabilities.toInt() and 256) == 256
    }

    fun mapNoTeleport(): Boolean {
        return (capabilities.toInt() and 512) == 512
    }

    fun getCapabilitiesCompiled(): Short {
        var parametros: Short = 0
        if (mapNoAgression()) {
            parametros = (parametros + 1).toShort()
        }
        if (isArena()) {
            parametros = (parametros + 2).toShort()
        }
        if (isDungeon()) {
            parametros = (parametros + 4).toShort()
        }
        if (mapNoDefie()) {
            parametros = (parametros + 8).toShort()
        }
        if (mapNoCollector()) {
            parametros = (parametros + 16).toShort()
        }
        if (mapNoMerchant()) {
            parametros = (parametros + 32).toShort()
        }
        if (mapAbo()) {
            parametros = (parametros + 64).toShort()
        }
        if (mapNoPrism()) {
            parametros = (parametros + 128).toShort()
        }
        if (mapNoSaveTeleport()) {
            parametros = (parametros + 256).toShort()
        }
        if (mapNoTeleport()) {
            parametros = (parametros + 512).toShort()
        }
        return parametros
    }

    fun setCapabilities(capabilities: Short) {
        this.capabilities = capabilities.toInt()
    }

    fun getMusicID(): Int {
        return musicID
    }

    fun setMusicID(musicID: Int) {
        this.musicID = musicID
    }

    fun getAmbianceID(): Int {
        return ambianceID
    }

    fun setAmbianceID(ambianceID: Int) {
        this.ambianceID = ambianceID
    }

    fun getBackgroundID(): Int {
        return backgroundID
    }

    fun setBackgroundID(backgroundID: Int) {
        this.backgroundID = backgroundID
    }

    fun getOutDoor(): Int {
        return outDoor
    }

    fun setOutDoor(outDoor: Int) {
        this.outDoor = outDoor
    }

    fun getMaxMerchant(): Int {
        return maxMerchant
    }

    fun refreshSpawnsWithMaxStars() {
        for (id in this.mobGroups.keys) {
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this, id.toLong())
        }
        this.mobGroups.clear()
        spawnGroupWithStars(Constant.ALIGNEMENT_NEUTRE, this.maxGroupNumb.toInt(), true, -1)//Spawn de grupos de alineación neutro
    }

    fun spawnGroupWithStars(align: Int, nbr: Int, log: Boolean, cellID: Int) {
        if (nbr < 1)
            return
        if (this.mobGroups.size - this.fixMobGroups.size >= this.maxGroupNumb)
            return

        for (a in 1..nbr) {
            // mobExtras
            val mobPoss = ArrayList(this.mobPossibles)
            if (this.mobExtras.isNotEmpty()) {
                for (entry in this.mobExtras.entries) {
                    if (entry.key == 499) // Si es un minotoboule de nowel
                        if (!Config.INSTANCE.NOEL) // Si no es nowel
                            continue
                    var random = Formulas.getRandomValue(0, 99)
                    while (entry.value > random) {
                        val mob = World.world.getMonstre(entry.key)
                        if (mob == null)
                            continue
                        val mobG = mob.getRandomGrade()
                        if (mobG == null)
                            continue
                        mobPoss.add(mobG)
                        if (entry.key == 422 || entry.key == 499) // un único DDV / Minotoboule
                            break
                        random = Formulas.getRandomValue(0, 99)
                    }
                }
            }

            while (this.mobGroups[this.nextObjectId] != null)
                this.nextObjectId--

            val group = Monster.MobGroup(this.nextObjectId, align, mobPoss, this, cellID, this.fixSize.toInt(), this.minSize.toInt(), this.maxSize.toInt(), World.uncheckedCast(null))
            group.setStarBonus(200)

            if (group.getMobs().isEmpty())
                continue
            this.mobGroups[this.nextObjectId] = group
            if (log)
                SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
            this.nextObjectId--
        }
    }

    fun spawnNewGroupWithDifficulty(timer: Boolean, cellID: Int, groupData: String, level: Int) {
        var cellID1 = cellID
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        while (this.containsForbiddenCellSpawn(cellID1))
            cellID1 = this.getRandomFreeCellId()

        val group = Monster.MobGroup(this.nextObjectId, cellID1, groupData, level)
        if (group.getMobs().isEmpty())
            return
        this.mobGroups[this.nextObjectId] = group
        group.setIsFix(true)
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
        this.nextObjectId--
        /*if (temporizador)
            group.startCondTimer();*/
    }

    fun spawnNewGroupWithDifficulty(groupData: String, lvl: Int): Monster.MobGroup? {
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        var cell = this.getRandomFreeCellId()
        while (this.containsForbiddenCellSpawn(cell))
            cell = this.getRandomFreeCellId()

        val group = Monster.MobGroup(this.nextObjectId, cell, groupData, lvl)
        if (group.getMobs().isEmpty())
            return World.uncheckedCast(null)
        this.mobGroups[this.nextObjectId] = group
        group.setIsFix(true)
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
        this.nextObjectId--
        return group
    }

    @Synchronized
    fun spawnGroupGladiatrool(groupData: String): Monster.MobGroup? {
        // Una mapa pública  publie que un grupo completo, mismo durante respawns simultanés.
        if (this.mobGroups.isNotEmpty()) return World.uncheckedCast(null)
        val available = this.cases.stream()
                .filter { c -> c != null && c.isWalkable(true) && c.getPlayers().isEmpty() && !this.containsForbiddenCellSpawn(c.id) }
                .collect(Collectors.toList())
        if (available.isEmpty()) return World.uncheckedCast(null)
        while (this.mobGroups.containsKey(this.nextObjectId)) this.nextObjectId--
        val cell = available[Formulas.getRandomValue(0, available.size - 1)].id
        val group = Monster.MobGroup(this.nextObjectId, cell, groupData, feature.gladiatrool.GladiaRuntime::enemy, true)
        if (group.getMobs().size != 4) return World.uncheckedCast(null)
        this.mobGroups[this.nextObjectId] = group
        group.setIsFix(false)
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)

        this.nextObjectId--
        return group
    }

    private class RespawnGroup(val map: GameMap, val cell: Int, val lastTime: Long)

    fun spawnGroup(align: Int, nbr: Int, log: Boolean, cellID: Int) {
        if (nbr < 1)
            return
        if (this.mobGroups.size + this.fixMobGroups.size >= this.maxGroupNumb)
            return

        for (a in 1..nbr) {
            // mobExtras
            val mobPoss = ArrayList(this.mobPossibles)

            if (this.mobExtras.isNotEmpty()) {
                for (entry in this.mobExtras.entries) {
                    if (entry.key == 499) // Si es un minotoboule de nowel
                        if (!Config.INSTANCE.NOEL) // Si no es nowel
                            continue
                    var random = Formulas.getRandomValue(0, 99)
                    while (entry.value > random) {
                        val mob = World.world.getMonstre(entry.key)
                        if (mob == null)
                            continue
                        val mobG = mob.getRandomGrade()
                        if (mobG == null)
                            continue
                        mobPoss.add(mobG)
                        if (entry.key == 422 || entry.key == 499) // un único DDV / Minotoboule
                            break
                        random = Formulas.getRandomValue(0, 99)
                    }
                }
            }

            while (this.mobGroups[this.nextObjectId] != null)
                this.nextObjectId--

            val group = Monster.MobGroup(this.nextObjectId, align, mobPoss, this, cellID, this.fixSize.toInt(), this.minSize.toInt(), this.maxSize.toInt(), World.uncheckedCast(null))
            if (group.getMobs().isEmpty()) {
                continue
            }
            this.mobGroups[this.nextObjectId] = group
            if (log)
                SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
            this.nextObjectId--
        }
    }

    fun respawnGroup(group: Monster.MobGroup) {
        this.mobGroups[group.getId()] = group
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
    }

    fun spawnGroupWith(m: Monster) {
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        var _m: Monster.MobGrade? = null
        while (_m == null)
            _m = m.getRandomGrade()
        var cell = this.getRandomFreeCellId()
        while (this.containsForbiddenCellSpawn(cell))
            cell = this.getRandomFreeCellId()

        val group = Monster.MobGroup(this.nextObjectId, -1, this.mobPossibles, this, cell, this.fixSize.toInt(), this.minSize.toInt(), this.maxSize.toInt(), _m)
        group.setIsFix(false)
        this.mobGroups[this.nextObjectId] = group
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
        this.nextObjectId--
    }

    fun spawnNewGroup(timer: Boolean, cellID: Int, groupData: String, condition: String) {
        var cellID1 = cellID
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        while (this.containsForbiddenCellSpawn(cellID1))
            cellID1 = this.getRandomFreeCellId()

        val group = Monster.MobGroup(this.nextObjectId, cellID1, groupData)

        if (group.getMobs().isEmpty())
            return

        this.mobGroups[this.nextObjectId] = group
        group.setCondition(condition)
        group.setIsFix(false)
        SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
        this.nextObjectId--
        /*if (temporizador)
            group.startCondTimer();*/
    }

    fun onMapMonstersSetStarsOnTime() {
        if (this.getMobGroups().size == 0) {
            return
        }
        for (group in this.getMobGroups().values) {
            if (group.canGainStarBonus() && group.getStarBonus() <= 180) {
                group.setStarBonus(group.getStarBonus() + 20)
            }
        }
    }

    fun spawnGroupOnCommand(cellID: Int, groupData: String, send: Boolean): Boolean {
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        val group = Monster.MobGroup(this.nextObjectId, cellID, groupData)
        if (group.getMobs().isEmpty())
            return false
        this.mobGroups[this.nextObjectId] = group
        group.setIsFix(false)
        if (send)
            SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)

        this.nextObjectId--
        return true
    }

    fun addStaticGroup(cellID: Int, groupData: String, b: Boolean) {
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        val group = Monster.MobGroup(this.nextObjectId, cellID, groupData)
        if (group.getMobs().isEmpty())
            return
        this.mobGroups[this.nextObjectId] = group
        this.nextObjectId--
        this.fixMobGroups[-1000 + this.nextObjectId] = group
        if (b)
            SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
    }

    fun addStaticGroups(cellID: Int, groupData: String, b: Boolean): Monster.MobGroup? {
        while (this.mobGroups[this.nextObjectId] != null)
            this.nextObjectId--
        val group = Monster.MobGroup(this.nextObjectId, cellID, groupData)
        if (group.getMobs().isEmpty()) {
            return World.uncheckedCast(null)
        }
        this.mobGroups[this.nextObjectId] = group
        this.nextObjectId--
        this.fixMobGroups[-1000 + this.nextObjectId] = group
        if (b) {
            SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, group)
        }
        return group
    }

    fun refreshSpawns() {
        for (id in this.mobGroups.keys) {
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this, id.toLong())
        }
        this.mobGroups.clear()
        this.mobGroups.putAll(this.fixMobGroups)
        for (mg in this.fixMobGroups.values)
            SocketManager.GAME_SEND_MAP_MOBS_GM_PACKET(this, mg)

        spawnGroup(Constant.ALIGNEMENT_NEUTRE, this.maxGroupNumb.toInt(), true, -1)//Spawn de grupos de alineación neutro
        spawnGroup(Constant.ALIGNEMENT_BONTARIEN, 1, true, -1)//Spawn del grupo de gardes bontarien se hay
        spawnGroup(Constant.ALIGNEMENT_BRAKMARIEN, 1, true, -1)//Spawn del grupo de gardes brakmarien se hay
    }

    fun getGMsPackets(): String {
        val packet = StringBuilder()
        cases.stream().filter { cell -> cell != null }.forEach { cell -> cell.getPlayers().stream().filter { player -> player != null }
                .forEach { player -> packet.append("GM|+").append(player.parseToGM()).append('\u0000') } }
        return packet.toString()
    }

    fun getFightersGMsPackets(fight: Fight): String {
        val packet = StringBuilder("GM")
        for (cell in this.cases)
            cell.getFighters().stream().filter { fighter -> fighter.getFight() === fight }
                    .forEach { fighter -> packet.append("|").append(fighter.getGmPacket('+', false)) }
        return packet.toString()
    }

    fun getFighterGMPacket(player: Player): String {
        val target = player.getFight().getFighterByPerso(player)
        for (cell in this.cases)
            for (fighter in cell.getFighters())
                if (fighter.getFight() === player.getFight() && fighter === target)
                    return "GM|" + fighter.getGmPacket('~', false)
        return ""
    }

    fun getFighterGMPacket(fighter: Fighter): String {
        val str = StringBuilder("GM")
        str.append("|").append(fighter.getGmPacket('+', false))
        return str.toString()
    }

    fun getMobGroupGMsPackets(): String {
        if (this.mobGroups.isEmpty())
            return ""

        val packet = StringBuilder()
        packet.append("GM|")
        var isFirst = true
        for (entry in this.mobGroups.values) {
            val GM = entry.parseGM()
            if (GM == "")
                continue

            if (!isFirst)
                packet.append("|")

            packet.append(GM)
            isFirst = false
        }
        return packet.toString()
    }

    fun getPrismeGMPacket(): String {
        var str = ""
        val prisms = World.world.AllPrisme()
        if (prisms != null) {
            for (prism in prisms) {
                if (prism.map == this.id) {
                    str = prism.getGMPrisme()
                    break
                }
            }
        }
        return str
    }

    fun getNpcsGMsPackets(p: Player): String {
        if (this.npcs.isEmpty())
            return ""

        val packet = StringBuilder()
        packet.append("GM|")
        var isFirst = true
        for ((_, value) in this.npcs.entries) {
            val GM = value.parse(false, p)
            if (GM == "")
                continue

            if (!isFirst)
                packet.append("|")

            packet.append(GM)
            isFirst = false
        }
        return packet.toString()
    }

    fun panelPosiciones(perso: Player, mostrar: Boolean) {
        val str = StringBuilder()
        val signo: String
        signo = if (mostrar) {
            "+"
        } else {
            "-"
        }
        val places = getPlaces()
        if (places.indexOf('|') == -1 || places.length < 2) {
            return
        }
        var team0 = ""
        var team1 = ""
        val p = places.javaSplit("|")
        try {
            team0 = p[0]
        } catch (e: Exception) {
            // ok
        }

        try {
            team1 = p[1]
        } catch (e: Exception) {
            // ok
        }
        val casesTeam0 = ArrayList<Int>()
        var a = 0
        while (a <= team0.length - 2) {
            val code = team0.substring(a, a + 2)
            casesTeam0.add(World.world.getCryptManager().cellCode_To_ID(code))
            a += 2
        }
        val casesTeam1 = ArrayList<Int>()
        a = 0
        while (a <= team1.length - 2) {
            val code = team1.substring(a, a + 2)
            casesTeam1.add(World.world.getCryptManager().cellCode_To_ID(code))
            a += 2
        }
        for (s in casesTeam0) {
            str.append("|").append(signo).append(s).append(";0;4")
        }
        for (s in casesTeam1) {
            str.append("|").append(signo).append(s).append(";0;11")
        }
        /*if (cases != null) {

            for (GameCase s : cases) {
                str.append("|").append(signo).append(s.getId()).append(";0;5");
            }
        }*/
        if (str.toString().isEmpty()) {
            return
        }
        SocketManager.send(perso, "GDZ$str")
    }

    fun deleteFightCell(Cellid: Int) {
        val places = getPlaces()
        val p = places.javaSplit("|")
        var team0 = ""
        var team1 = ""
        try {
            team0 = p[0]
        } catch (e: Exception) {
            // ok
        }

        try {
            team1 = p[1]
        } catch (e: Exception) {
            // ok
        }
        val casesTeam0 = ArrayList<Int>()
        var a = 0
        while (a <= team0.length - 2) {
            val code = team0.substring(a, a + 2)
            if (World.world.getCryptManager().cellCode_To_ID(code) != Cellid) {
                casesTeam0.add(World.world.getCryptManager().cellCode_To_ID(code))
            }
            a += 2
        }
        val casesTeam1 = ArrayList<Int>()
        a = 0
        while (a <= team1.length - 2) {
            val code = team1.substring(a, a + 2)
            if (World.world.getCryptManager().cellCode_To_ID(code) != Cellid) {
                casesTeam1.add(World.world.getCryptManager().cellCode_To_ID(code))
            }
            a += 2
        }
        val casesTeam0Crypted = ArrayList<String>()
        for (cell in casesTeam0) {
            casesTeam0Crypted.add(World.world.getCryptManager().cellID_To_Code(cell))
        }
        val casesTeam1Crypted = ArrayList<String>()
        for (cell in casesTeam1) {
            casesTeam1Crypted.add(World.world.getCryptManager().cellID_To_Code(cell))
        }
        var finalString = ""
        for (s in casesTeam0Crypted) {
            finalString += s
        }
        finalString += "|"
        for (s in casesTeam1Crypted) {
            finalString += s
        }
        this.places = finalString
    }

    fun panelTriggers(perso: Player, mostrar: Boolean) {
        val str = StringBuilder()
        for (i in this.cases.indices) {
            val c = this.cases[i]
            if (c.getOnCellStop() != null) {
                for (a in c.getOnCellStop()!!) {
                    if (a.id == 0) {
                        val signe: String
                        signe = if (mostrar) {
                            "+"
                        } else {
                            "-"
                        }
                        str.append("|").append(signe).append(c.id).append(";0;11")
                    }
                }
            }
        }
        if (str.toString().isEmpty()) {
            return
        }
        SocketManager.send(perso, "GDZ$str")
    }

    fun getObjectsGDsPackets(): String {
        val packet = StringBuilder("GDF")
        this.cases.stream().filter { gameCase -> gameCase.getObject() != null }
                .forEach { gameCase -> packet.append("|").append(gameCase.id).append(";").append(gameCase.getObject()!!.state)
                        .append(";").append(if (gameCase.getObject()!!.isInteractive) "1" else "0") }
        return packet.toString()
    }

    fun newDeathmatch(init1: Player, init2: Player, type: DeathMatch): Fight? {
        if (init1.getFight() != null || init2.getFight() != null) {
            return World.uncheckedCast(null)
        }
        var id = 1
        if (this.fights.isNotEmpty()) {
            id = World.uncheckedCast<Int>(this.fights[this.fights.size - 1]) + 1
        }
        val f = Fight(type, id, this, init1, init2)
        this.fights.add(f)
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
        return f
    }

    fun newKolizeum(type: TeamMatch): Fight {
        var id = 1
        if (this.fights.isNotEmpty()) {
            id = World.uncheckedCast<Int>(this.fights[this.fights.size - 1]) + 1
        }
        val f = Fight(type, id, this)
        this.fights.add(f)
        return f
    }

    fun getMobGroupOnCell(cellId: Int): Monster.MobGroup? {
        for (group in this.mobGroups.values) {
            if (group != null && group.getCellId() == cellId)
                return group
        }
        return World.uncheckedCast(null)
    }

    fun tryStartManualFightVersusMonsterGroup(player: Player?, groupId: Int): Boolean {
        if (player == null || player.getFight() != null || player.getCurMap() !== this || player.getCurCell() == null)
            return false

        val group = this.mobGroups[groupId]
        if (group == null)
            return false

        // Una ataque explícitamente pedida nunca depende de la distancia de agresión automático.
        // El combate  arranca que una vez el personaje réellement adyacente al grupo ciblé.
        if (PathFinding.getDistanceBetween(this, player.getCurCell()!!.id, group.getCellId()) > 1)
            return false

        this.startFightVersusMonstres(player, group)
        return player.getFight() != null
    }

    fun tryStartManualFightVersusMonster(player: Player, targetCellId: Int): Boolean {
        val group = this.getMobGroupOnCell(targetCellId)
        return group != null && this.tryStartManualFightVersusMonsterGroup(player, group.getId())
    }

    fun startFightVersusMonstres(player: Player, group: Monster.MobGroup) {
        if (player.getFight() != null)
            return
        if (group.getMobs().size == 0) {
            return
        }
        if (player.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
            return
        }
        if (this.places.isEmpty() || this.places == "|") {
            player.sendMessage("Publica en el foro en la categoría adecuada con el id del mapa (/mapid en el chat) para poder poner las celdas de combate. Gracias.")
            return
        }
        if (Main.INSTANCE.fightAsBlocked)
            return
        if (player.isDead().toInt() == 1)
            return
        if (player.get_align().toInt() == 0 && group.getAlignement() > 0)
            return
        if (player.get_align().toInt() == 1 && group.getAlignement() == 1)
            return
        if (player.get_align().toInt() == 2 && group.getAlignement() == 2)
            return
        if (!player.canAggro())
            return
        if (player.afterFight)
            return
        if (group.getCondition() != "")
            if (!ConditionParser.validConditions(player, group.getCondition())) {
                SocketManager.GAME_SEND_Im_PACKET(player, "119")
                return
            }

        var id = 1
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1
        if (Constant.isInGladiatorDonjon(this.getId().toInt())) {
            if (!feature.gladiatrool.GladiaRuntime.canFight(player)) {
                player.sendMessage("Gladiatrool : partida no lista para el combate.")
                return
            }
            try {
                this.fights.add(Fight(id, this, player, group))
            } catch (refusal: IllegalStateException) {
                player.sendMessage("Gladiatrool : combate no confirmado. Retoma la partida antes de cualquier nueva acción.")
                return
            }
        } else {
            this.fights.add(Fight(id, this, player, player.difficulty, group))
        }
        this.mobGroups.remove(group.getId())

        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)

        var fight: Fight? = null
        fight = player.getFight()
        val guid = player.getId()
        if (player.getSlaves() != null) {
            if (player.getSlaves().size > 0) {
                var ok: Boolean
                ok = true
                if (ok) {
                    for (slave in player.PlayerList1) {
                        //Si el esclavo es null
                        if (slave == null) {
                            continue
                        }
                        //Si el esclavo no es sobria nuestro mapa
                        if (slave.getCurMap() !== player.getCurMap()) {
                            continue
                        }
                        //Si el esclavo es en combate
                        if (slave.getFight() != null) {
                            continue
                        }

                        //Verification recursives
                        if (slave.getAccount() != null) {
                            if (slave.getAccount().gameClient != null) {
                                //Se duplique la game acción del maestro para los slaves
                                // slave.getAccount().getGameClient().gameParseDeplacementPacket(GA);
                                try {
                                    fight.joinFight(slave, guid)
                                } catch (e: Exception) {
                                    LOG.error("Error en startFightVersusMonstres", e)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    fun startFightVersusProtectors(player: Player?, group: Monster.MobGroup) {
        if (Main.INSTANCE.fightAsBlocked || player == null || player.getFight() != null || player.isDead().toInt() == 1 || !player.canAggro())
            return
        if (player.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(player.getGameClient(), 'S')
            return
        }

        var id = 1

        if (this.places.isEmpty() || this.places == "|") {
            player.sendMessage("Publica en el foro en la categoría adecuada con el id del mapa (/mapid en el chat) para poder poner las celdas de combate. Gracias.")
            return
        }
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1
        this.fights.add(Fight(id, this, player, group, Constant.FIGHT_TYPE_PVM))
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
    }

    fun startFigthVersusDopeuls(perso: Player, group: Monster.MobGroup)//RaZoR
    {
        if (perso.getFight() != null)
            return
        if (perso.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(perso.getGameClient(), 'S')
            return
        }
        var id = 1
        if (perso.isDead().toInt() == 1)
            return
        if (!perso.canAggro())
            return
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1
        this.fights.add(Fight(id, this, perso, group, Constant.FIGHT_TYPE_DOPEUL))
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
    }

    fun startFightVersusPercepteur(perso: Player, perco: Collector) {
        if (perso.getFight() != null)
            return
        if (perso.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(perso.getGameClient(), 'S')
            return
        }
        if (Main.INSTANCE.fightAsBlocked)
            return
        if (perso.isDead().toInt() == 1)
            return
        if (!perso.canAggro())
            return
        var id = 1
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1

        this.fights.add(Fight(id, this, perso, perco))
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
    }

    fun startFightVersusPrisme(perso: Player, Prisme: Prism) {
        if (perso.getFight() != null)
            return
        if (perso.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(perso.getGameClient(), 'S')
            return
        }
        if (Main.INSTANCE.fightAsBlocked)
            return
        if (perso.isDead().toInt() == 1)
            return
        if (!perso.canAggro())
            return
        var id = 1
        if (this.fights.isNotEmpty())
            id = (this.fights[this.fights.size - 1] as Fight).getId() + 1
        this.fights.add(Fight(id, this, perso, Prisme))
        SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(this)
    }

    fun getRandomFreeCellId(): Int {
        val freecell = ArrayList<Int>()

        for (entry in cases) {
            if (!entry.isWalkable(true))
                continue
            if (entry.getObject() != null)
                continue
            if (this.id.toInt() == 8279) {
                when (entry.id) {
                    86, 100, 114, 128, 142, 156, 170, 184, 198 -> continue
                }
            }
            if (this.mountPark != null)
                if (this.mountPark!!.cellOfObject.contains(entry.id))
                    continue

            var ok = true
            for (mg in this.mobGroups.values)
                if (mg != null)
                    if (mg.getCellId() == entry.id)
                        ok = false
            for (npc in this.npcs.values)
                if (npc != null)
                    if (npc.cellId == entry.id)
                        ok = false

            if (!ok || entry.getPlayers().isNotEmpty())
                continue
            freecell.add(entry.id)
        }

        if (freecell.isEmpty())
            return -1
        return freecell[Formulas.getRandomValue(0, freecell.size - 1)]
    }

    fun getRandomFreeCell(): GameCase? {
        val freecell = ArrayList<GameCase>()

        for (entry in cases) {
            if (!entry.isWalkable(true))
                continue
            if (entry.getObject() != null)
                continue
            if (this.id.toInt() == 8279) {
                when (entry.id) {
                    86, 100, 114, 128, 142, 156, 170, 184, 198 -> continue
                }
            }
            if (this.mountPark != null)
                if (this.mountPark!!.cellOfObject.contains(entry.id))
                    continue

            var ok = true
            for (mg in this.mobGroups.values)
                if (mg != null)
                    if (mg.getCellId() == entry.id)
                        ok = false
            for (npc in this.npcs.values)
                if (npc != null)
                    if (npc.cellId == entry.id)
                        ok = false

            if (!ok || entry.getPlayers().isNotEmpty())
                continue
            freecell.add(entry)
        }

        if (freecell.isEmpty())
            return World.uncheckedCast(null)
        return freecell[Formulas.getRandomValue(0, freecell.size - 1)]
    }

    fun getRandomNearFreeCellId(cellid: Int)//obtenir una celda aleatorio y proche
            : Int {
        val freecell = ArrayList<Int>()
        val cases = ArrayList<Int>()

        cases.add(cellid + 1)
        cases.add(cellid - 1)
        cases.add(cellid + 2)
        cases.add(cellid - 2)
        cases.add(cellid + 14)
        cases.add(cellid - 14)
        cases.add(cellid + 15)
        cases.add(cellid - 15)
        cases.add(cellid + 16)
        cases.add(cellid - 16)
        cases.add(cellid + 27)
        cases.add(cellid - 27)
        cases.add(cellid + 28)
        cases.add(cellid - 28)
        cases.add(cellid + 29)
        cases.add(cellid - 29)
        cases.add(cellid + 30)
        cases.add(cellid - 30)
        cases.add(cellid + 31)
        cases.add(cellid - 31)
        cases.add(cellid + 42)
        cases.add(cellid - 42)
        cases.add(cellid + 43)
        cases.add(cellid - 43)
        cases.add(cellid + 44)
        cases.add(cellid - 44)
        cases.add(cellid + 45)
        cases.add(cellid - 45)
        cases.add(cellid + 57)
        cases.add(cellid - 57)
        cases.add(cellid + 58)
        cases.add(cellid - 58)
        cases.add(cellid + 59)
        cases.add(cellid - 59)

        for (entry in cases) {
            val gameCase = this.getCase(entry) ?: continue
            if (gameCase.getOnCellStopAction())
                continue
            //Si la casilla no es transitable
            if (!gameCase.isWalkable(true))
                continue
            //Si la casilla es toma por un grupo de monstruo
            var ok = true
            for ((_, value) in this.mobGroups.entries)
                if (value.getCellId() == gameCase.id)
                    ok = false
            if (!ok)
                continue
            //Si la casilla es toma por un npc
            ok = true
            for ((_, value) in this.npcs.entries)
                if (value.cellId == gameCase.id)
                    ok = false
            if (!ok)
                continue
            //Si la casilla es toma por un jugador
            if (gameCase.getPlayers().isNotEmpty())
                continue
            //Si no
            freecell.add(gameCase.id)
        }
        if (freecell.isEmpty())
            return -1
        val rand = Formulas.getRandomValue(0, freecell.size - 1)
        return freecell[rand]
    }

    fun onMapMonsterDeplacement() {
        if (getMobGroups().size == 0)
            return
        val RandNumb = Formulas.getRandomValue(1, getMobGroups().size)
        var i = 0
        for (group in getMobGroups().values) {
            if (group.isFix() && this.id.toInt() != 8279)
                continue
            when (this.id.toInt()) {
                8279// W:15   H:17
                -> {
                    val cell1 = group.getCellId()
                    val cell2 = this.getCase(cell1 - 15)
                    val cell3 = this.getCase(cell1 - 15 + 1)
                    val cell4 = this.getCase(cell1 + 15 - 1)
                    val cell5 = this.getCase(cell1 + 15)
                    val case2 = cell2 != null && cell2.isWalkable(true) && cell2.getPlayers().isEmpty()
                    val case3 = cell3 != null && cell3.isWalkable(true) && cell3.getPlayers().isEmpty()
                    val case4 = cell4 != null && cell4.isWalkable(true) && cell4.getPlayers().isEmpty()
                    val case5 = cell5 != null && cell5.isWalkable(true) && cell5.getPlayers().isEmpty()
                    val array = ArrayList<Boolean>()
                    array.add(case2)
                    array.add(case3)
                    array.add(case4)
                    array.add(case5)

                    var count = 0
                    for (bo in array)
                        if (bo)
                            count++

                    if (count == 0)
                        return
                    if (count == 1) {
                        val newCell = (if (case2) cell2 else if (case3) cell3 else if (case4) cell4 else cell5)
                        var nextCell: GameCase? = null
                        if (newCell == null)
                            return

                        if (newCell == cell2) {
                            if (checkCell(newCell.id - 15)) {
                                nextCell = this.getCase(newCell.id - 15)
                                if (this.checkCell(nextCell!!.id - 15)) {
                                    nextCell = this.getCase(nextCell.id - 15)
                                }
                            }
                        } else if (newCell == cell3) {
                            if (this.checkCell(newCell.id - 15 + 1)) {
                                nextCell = this.getCase(newCell.id - 15 + 1)
                                if (this.getCase(nextCell!!.id - 15 + 1) != null) {
                                    nextCell = this.getCase(nextCell.id - 15 + 1)
                                }
                            }
                        } else if (newCell == cell4) {
                            if (this.checkCell(newCell.id + 15 - 1)) {
                                nextCell = this.getCase(newCell.id + 15 - 1)
                                if (this.checkCell(nextCell!!.id + 15 - 1)) {
                                    nextCell = this.getCase(nextCell.id + 15 - 1)
                                }
                            }
                        } else if (newCell == cell5) {
                            if (this.checkCell(newCell.id + 15)) {
                                nextCell = this.getCase(newCell.id + 15)
                                if (this.checkCell(nextCell!!.id + 15)) {
                                    nextCell = this.getCase(nextCell.id + 15)
                                }
                            }
                        }

                        val pathstr: String?
                        try {
                            pathstr = PathFinding.getShortestStringPathBetween(this, group.getCellId(), nextCell!!.id, 0)
                        } catch (e: Exception) {
                            LOG.error("Error en onMapMonsterDeplacement", e)
                            return
                        }
                        if (pathstr == null)
                            return
                        group.setCellId(nextCell.id)
                        for (z in getPlayers())
                            SocketManager.GAME_SEND_GA_PACKET(z.getGameClient(), "0", "1", group.getId().toString() + "", pathstr)
                    } else {
                        if (group.isFix())
                            continue
                        i++
                        if (i != RandNumb)
                            continue

                        var cell = -1
                        while (cell == -1 || cell == 383 || cell == 384 || cell == 398 || cell == 369)
                            cell = getRandomNearFreeCellId(group.getCellId())
                        val pathstr: String?
                        try {
                            pathstr = PathFinding.getShortestStringPathBetween(this, group.getCellId(), cell, 0)
                        } catch (e: Exception) {
                            LOG.error("Error en onMapMonsterDeplacement", e)
                            return
                        }
                        if (pathstr == null)
                            return
                        group.setCellId(cell)
                        for (z in getPlayers()) {
                            SocketManager.GAME_SEND_GA_PACKET(z.getGameClient(), "0", "1", group.getId().toString() + "", pathstr)
                        }
                    }
                }

                else -> {
                    if (group.isFix())
                        continue
                    i++
                    if (i != RandNumb)
                        continue
                    val cell = getRandomNearFreeCellId(group.getCellId())
                    val pathstr: String?
                    try {
                        pathstr = PathFinding.getShortestStringPathBetween(this, group.getCellId(), cell, 0)
                    } catch (e: Exception) {
                        LOG.error("Error en onMapMonsterDeplacement", e)
                        return
                    }
                    if (pathstr == null)
                        return
                    group.setCellId(cell)
                    for (z in getPlayers()) {
                        SocketManager.GAME_SEND_GA_PACKET(z.getGameClient(), "0", "1", group.getId().toString() + "", pathstr)
                    }
                }
            }

        }
    }

    fun checkCell(id: Int): Boolean {
        return this.getCase(id - 15) != null && this.getCase(id - 15)!!.isWalkable(true)
    }

    fun getObjects(): String {
        if (this.mountPark == null || this.mountPark!!.breedingObject.size == 0)
            return ""
        var packets = "GDO+"
        var first = true
        for (entry in this.mountPark!!.breedingObject.entries) {
            for (entry2 in entry.value.entries) {
                if (!first)
                    packets += "|"
                val cellidDurab = entry.key
                packets += "${entry.key};${entry2.key};1;${getObjDurable(cellidDurab)}"
                first = false
            }
        }
        return packets
    }

    fun getObjDurable(CellID: Int): String {
        var packets = ""
        for (entry in this.mountPark!!.objDurab.entries) {
            for (entry2 in entry.value.entries) {
                if (CellID == entry.key)
                    packets += "${entry2.value};${entry2.key}"
            }
        }
        return packets
    }

    fun cellSideLeft(cell: Int): Boolean {
        var ladoIzq = this.w.toInt()
        for (i in 0 until this.w) {
            if (cell == ladoIzq)
                return true
            ladoIzq = ladoIzq + (this.w * 2) - 1
        }
        return false
    }

    fun cellSideRight(cell: Int): Boolean {
        var ladoDer = 2 * (this.w - 1)
        for (i in 0 until this.w) {
            if (cell == ladoDer)
                return true
            ladoDer = ladoDer + (this.w * 2) - 1
        }
        return false
    }

    fun cellSide(cell1: Int, cell2: Int): Boolean {
        if (cellSideLeft(cell1))
            if (cell2 == cell1 + (this.w - 1) || cell2 == cell1 - this.w)
                return true
        if (cellSideRight(cell1))
            if (cell2 == cell1 + this.w || cell2 == cell1 - (this.w - 1))
                return true
        return false
    }

    fun getGMOfMount(ok: Boolean): String {
        if (this.mountPark == null || this.mountPark!!.getListOfRaising().size == 0)
            return ""

        val mounts = ArrayList<Mount>()

        for (id in this.mountPark!!.getListOfRaising()) {
            val mount = World.world.getMountById(id)

            if (mount != null)
                if (this.getPlayer(mount.getOwner()) != null || this.mountPark!!.guild != null)
                    mounts.add(mount)
        }

        if (ok)
            for (target in this.getPlayers())
                SocketManager.GAME_SEND_GM_MOUNT(target.getGameClient(), this, false)

        return this.getGMOfMount(mounts)
    }

    fun getGMOfMount(mounts: ArrayList<Mount>): String {
        if (this.mountPark == null || this.mountPark!!.getListOfRaising().size == 0)
            return ""
        val packets = StringBuilder()
        packets.append("GM|+")
        var first = true
        for (mount in mounts) {
            val GM = mount.parseToGM()
            if (GM == null || GM == "")
                continue
            if (!first)
                packets.append("|+")
            packets.append(GM)
            first = false
        }

        return packets.toString()
    }

    fun getPlayer(id: Int): Player? {
        for (cell in cases)
            for (player in cell.getPlayers())
                if (player != null)
                    if (player.getId() == id)
                        return player
        return null
    }

    fun getMapData(): String? {
        return mapData
    }

    fun onPlayerArriveOnCell(player: Player, id: Int) {
        val cell = this.getCase(id) ?: return

        val cof = (if (player.isOnMount()) 2 else 1).toByte()
        if (player.getGameClient() != null)
            if (player.getGroupe() == null && player.getGameClient().depla != 0L && System.currentTimeMillis() - player.getGameClient().depla < 300 / cof) {
                //World.sendWebhookMessage(Constant.moderatorWebhook, "El jugador **" + player.getName() + "** acaba de usar el exploit speedHack Walk y ha sido desconectado.");
                //player.getGameClient().disconnect();
                return
            }

        synchronized(cell) {
            val obj = cell.getDroppedItem(true)
            if (obj != null && !Main.INSTANCE.mapAsBlocked) {
                if (Logging.USE_LOG)
                    Logging.getInstance().write("Object", "GetInOnTheFloor : " + player.getName() + " ha recogido [" + obj.getTemplate().getId() + "@" + obj.getGuid() + ";" + obj.getQuantity() + "]")

                if (player.addObjet(obj, true))
                    World.world.addGameObject(obj, true)
                SocketManager.GAME_SEND_GDO_PACKET_TO_MAP(this, '-', id, 0, 0)
                SocketManager.GAME_SEND_Ow_PACKET(player)
            }
            if (obj != null && Main.INSTANCE.mapAsBlocked)
                SocketManager.GAME_SEND_MESSAGE(player, "El Administrador ha bloqueado temporalmente el acceso de recolección de objetos en el suelo.")
        }

        InteractiveDoor.check(player, this)
        this.getCase(id)!!.applyOnCellStopActions(player)
        if (this.places.equals("|", ignoreCase = true) || mapNoAgression())
            return
        if (player.getCurMap().getId() != this.id || !player.canAggro())
            return

        for (group in this.mobGroups.values) {
            val aggroDistance = group.getAggroDistance()
            if (aggroDistance > 0 && PathFinding.getDistanceBetween(this, id, group.getCellId()) <= aggroDistance) {//Si y aggr
                startFightVersusMonstres(player, group)
                return
            }
        }
    }

    fun send(packet: String) {
        this.getPlayers().stream().filter { player -> player != null }.forEach { player -> player.send(packet) }
    }

    // ---------------------------------------------------------------------
    // Synthetic-propiedad facades: Kotlin callers that compiled against the
    // Java class accessed zero-arg getX()/isX() methods as `map.x`. These
    // facades keep that access working while the Java-style métodos remain
    // disponible for Java callers.
    // ---------------------------------------------------------------------

    @get:JvmName("getNbrFightProp")
    val nbrFight: Int
        get() = getNbrFight()

    @get:JvmName("getStoreCountProp")
    val storeCount: Int
        get() = getStoreCount()

    @get:JvmName("getMapCopyProp")
    val mapCopy: GameMap
        get() = getMapCopy()

    @get:JvmName("getMapCopyIdenticProp")
    val mapCopyIdentic: GameMap
        get() = getMapCopyIdentic()

    @get:JvmName("getRandomFreeCellProp")
    val randomFreeCell: GameCase?
        get() = getRandomFreeCell()

    @get:JvmName("getRandomFreeCellIdProp")
    val randomFreeCellId: Int
        get() = getRandomFreeCellId()

    @get:JvmName("isArenaProp")
    val isArena: Boolean
        get() = isArena()

    @get:JvmName("isDungeonProp")
    val isDungeon: Boolean
        get() = isDungeon()

    @get:JvmName("isPossibleToPutMonsterProp")
    val isPossibleToPutMonster: Boolean
        get() = isPossibleToPutMonster()

    @get:JvmName("getObjectsProp")
    val objects: String
        get() = getObjects()

    @get:JvmName("getObjectsGDsPacketsProp")
    val objectsGDsPackets: String
        get() = getObjectsGDsPackets()

    @get:JvmName("getPrismeGMPacketProp")
    val prismeGMPacket: String
        get() = getPrismeGMPacket()

    @get:JvmName("getMobGroupGMsPacketsProp")
    val mobGroupGMsPackets: String
        get() = getMobGroupGMsPackets()

    @get:JvmName("getGMsPacketsProp")
    val GMsPackets: String
        get() = getGMsPackets()
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

