/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: Fight.java
Descripción: Orquesta el combate, restaura el control de invocaciones y limpia los estados modernos al final del combate.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight
import area.SubArea
import area.map.GameCase
import area.map.GameMap
import area.map.labyrinth.Gladiatrool
import area.map.labyrinth.Hotomani
import area.map.labyrinth.Minotoror
import ch.qos.logback.classic.Logger
import client.Player
import client.other.Party
import client.other.Stalk
import common.ConditionParser
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import dynamic.FormuleOfficiel
import entity.Collector
import entity.Prism
import entity.monster.Monster
import entity.monster.boss.Bandit
import entity.mount.Mount
import entity.pet.PetEntry
import fight.arena.DeathMatch
import fight.arena.FightManager
import fight.arena.TeamMatch
import fight.ia.IAHandler
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.LaunchedSpell
import fight.spells.SpellGrade
import feature.frigost.FrigostRuntime
import feature.frigost.FrigostSpellConditionRegistry
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernSpellRegistry
import feature.modernclass.ModernSpellVisualRegistry
import feature.modernclass.ModernSpellVisualRegistry.SpellVisual
import feature.modernclass.ModernSpellVisualRegistry.VisualEvent
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.RoublardRuntimeCatalog
import feature.modernclass.combat.ZobalMaskManager
import feature.modernclass.combat.ZobalRuntimeCatalog
import feature.modernclass.combat.SteamerTurretManager
import feature.modernclass.combat.PortalModernRuntimeCatalog
import feature.modernclass.combat.PortalMechanicStateManager
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.HuppermageRuntimeCatalog
import fight.traps.Glyph
import fight.traps.Trap
import fight.turn.Turn
import game.GameClient
import game.action.GameAction
import game.world.World
import game.world.SmartLootEngine
import game.world.World.Couple
import game.world.World.Drop
import guild.Guild
import kernel.Config
import kernel.Constant
import kernel.GameplayOptions
import kernel.Logging
import `object`.GameObject
import `object`.ObjectTemplate
import `object`.entity.SoulStone
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import other.Action
import quest.Quest
import quest.QuestPlayer
import util.TimerWaiter
import java.text.DecimalFormat
import java.text.NumberFormat
import java.util.*
import java.util.Map.Entry
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import java.util.stream.Collectors
import feature.modernclass.combat.ModernInvocationControl
import client.getMetierByID
import client.addHonor
import client.getGrade
import client.remHonor
import client.toggleWings
import client.refreshMapAfterFight
import client.teleport
import client.teleportFaction
import client.teleportLaby
import client.getValueOfClassObject
import client.refreshObjectsClass
import client.setFullMorph
import client.unsetFullMorph
import client.unsetMorph
import client.addKamas
import client.addObjet
import client.deleteItem
import client.getMaxPod
import client.getNbItemTemplate
import client.getObjetByPos
import client.hasItemTemplate
import client.removeByTemplateID
import client.removeItem
import client.addXp
import client.addXpIncarnations
import client.calculTurnCandy
import client.getInitiative
import client.getTotalStats
import client.refreshLife
import client.setMalediction
import client.setMascotte
import client.xpString
import client.die
import client.disconnectInFight
import client.setFuneral
import client.getQuestPersoByQuest

private val log = LoggerFactory.getLogger("fight.Fight")

class Fight {
    companion object {
    @JvmStatic
    fun FightStateAddFlag(map: GameMap, player: Player) {
        map.getFights().stream().filter { fight -> fight.state == Constant.FIGHT_STATE_PLACE }.forEach { fight -> 
            if (fight.type == Constant.FIGHT_TYPE_CHALLENGE) {
                SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), 0, fight.init0!!.getId(), fight!!.init1!!.getId(), fight.init0!!.getPlayer()!!.getCurCell()!!.getId(), "0;-1", fight.init1!!.getPlayer()!!.getCurCell()!!.getId(), "0;-1")
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), fight.init0!!.getId(), fight.init0!!)
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init1!!.getPlayer()!!.getCurMap(), fight.init1!!.getId(), fight.init1!!)
            } else if (fight.type == Constant.FIGHT_TYPE_AGRESSION) {
                SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), 0, fight.init0!!.getId(), fight!!.init1!!.getId(), fight.init0!!.getPlayer()!!.getCurCell()!!.getId(), "0;" + fight.init0!!.getPlayer()!!.get_align().toInt(), fight.init1!!.getPlayer()!!.getCurCell()!!.getId(), "0;" + fight.init1!!.getPlayer()!!.get_align().toInt())
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), fight.init0!!.getId(), fight.init0!!)
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init1!!.getPlayer()!!.getCurMap(), fight.init1!!.getId(), fight.init1!!)
            } else if (fight.type == Constant.FIGHT_TYPE_PVM) {
                SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), 4, fight.init0!!.getId(), fight!!.mobGroup!!.getId(), (fight.init0!!.getPlayer()!!.getCurCell()!!.getId() + 1), "0;-1", fight.mobGroup!!.getCellId(), "1;-1")
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), fight.init0!!.getId(), fight.init0!!)
                for (F in fight.team1.entries)
                    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.map!!, fight.getMobGroup().getId(), F.value)
            } else if (fight.type == Constant.FIGHT_TYPE_PVT) {
                SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), 5, fight.init0!!.getId(), fight.collector!!.id, (fight.init0!!.getPlayer()!!.getCurCell()!!.getId() + 1), "0;-1", fight.collector!!.cell, "3;-1")
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), fight.init0!!.getId(), fight.init0!!)
                for (F in fight.team1.entries)
                    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.map!!, fight.getCollector()!!.id, F.value)
            } else if (fight.type == Constant.FIGHT_TYPE_CONQUETE) {
                SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), 0, fight.init0!!.getId(), fight.prism!!.id, fight.init0!!.getPlayer()!!.getCurCell()!!.getId(), "0;" + fight!!.init0!!.getPlayer()!!.get_align().toInt(), fight.prism!!.cell, "0;" + fight.prism!!.alignement)
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.init0!!.getPlayer()!!.getCurMap(), fight.init0!!.getId(), fight.init0!!)
                for (F in fight.team1.entries)
                    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.map!!, fight.getPrism()!!.id, F.value)
            }
         }
    }

    private fun buildSpellVisualPacket(spell: SpellGrade, targetCell: Int, visual: SpellVisual?): String {
        val legacy = if (spell.spriteInfos == null) arrayOfNulls<String>(0) else java.util.regex.Pattern.compile(",").split(spell.spriteInfos,  -1)
        var gfxId = spell.spriteID
        var displayType = parseVisualInt(legacy, 0, 0)
        var animationId = parseVisualInt(legacy, 1, -1)
        val inFront = parseVisualInt(legacy, 2, 0)
        if (visual != null) {
            if (visual.primaryGfxId > 0) {
                gfxId = visual.primaryGfxId
                displayType = visual.primaryDisplayType
            }
            if (visual.animationId >= 0) animationId = visual.animationId
            // El VFX centrado en el lanzador es enviado por separado. GA300 conserva la verdadera casilla objetivo
            // para el seguimiento de hechizos lanzados, pero no juega dos veces el efecto.
            if (visual.isPrimaryOnCaster && visual.primaryGfxId > 0) animationId = -1
        }
        return spell.getSpellID().toString() + "," + targetCell + "," + gfxId + "," + spell.level + "," + displayType + "," + animationId + "," + inFront
    }

    private fun parseVisualInt(values: Array<String?>, index: Int, fallback: Int): Int {
        if (index < 0 || index >= values.size) return fallback
        try {
            return (values[index])!!.toInt()
        } catch (ignored: NumberFormatException) {
            return fallback
        }
    }

    @JvmStatic
    fun give(objects: ArrayList<GameObject>, winners: ArrayList<Fighter>): MutableMap<Player, String> {
        val list: MutableMap<Player, String> = HashMap()
        if(Config.INSTANCE.HEROIC) {
            val players: ArrayList<Player> = ArrayList()
            ArrayList(winners).stream().filter { fighter -> fighter != null }.forEach { fighter -> 
                val player = fighter.getPlayer()
                if (player != null) {
                    players.add(player)
                    list.put(player, "")
                }
             }
            if (players.size > 0 && objects != null && !objects.isEmpty()) {
                var count = -1
                var `object`: GameObject? = null
                val iterator = objects.iterator()
                while (iterator.hasNext()) {
                    `object` = objects.iterator().next()
                    if (`object` == null) {
                        iterator.remove()
                        continue
                    }

                    count++
                    val player = players.get(count)
                    if (player != null) {
                        `object`.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                        player.addObjet(`object`, true)
                        var value = list.get(player)
                        value += (if (value!!.isEmpty()) "" else ",") + `object`.getTemplate().getId().toString() + "~" + `object`.getQuantity()
                        list.remove(player)
                        list.put(player, value)
                        objects.remove(`object`)
                    }
                    if (count >= players.size - 1)
                        count = -1
                }
            }
        }
        return list
    }
    }

    @JvmField var logger = LoggerFactory.getLogger(Fight::class.java) as Logger
    private var id = 0
    private var state = 0
    private var guildId = -1
    private var type = -1
    /** tipo/estado -> byte **/
    private var st1 = 0
    /** tipo/estado -> byte **/
    private var st2 = 0
    private var curPlayer = 0
    private var captWinner = -1
    private var curFighterPa = 0
    private var curFighterPm = 0
    private var curFighterUsedPa = 0
    private var curFighterUsedPm = 0
    private var curRemovedPa = 0
    private var curRemovedPm = 0
    private val team0: MutableMap<Int, Fighter> = HashMap()
    private val team1: MutableMap<Int, Fighter> = HashMap()
    private val deadList: LinkedHashMap<Int, Fighter> = LinkedHashMap()
    private val viewer: MutableMap<Int, Player> = HashMap()
    private var start0: ArrayList<GameCase>? = null
    private var start1: ArrayList<GameCase>? = null
    private val allChallenges: MutableMap<Int, Challenge> = HashMap()
    private val rholBack: MutableMap<Int, GameCase> = HashMap()
    private val allGlyphs: MutableList<Glyph> = ArrayList()
    private val allTraps: MutableList<Trap> = ArrayList()
    private var orderPlaying: MutableList<Fighter>? = ArrayList()
    private val capturer: ArrayList<Fighter> = ArrayList(8)
    private val trainer: ArrayList<Fighter> = ArrayList(8)
    private var launchTime = 0L
    private var startTime = 0L
    private var locked0 = false
    private var locked1 = false
    private var onlyGroup0 = false
    private var onlyGroup1 = false
    private var help0 = false
    private var help1 = false
    private var viewerOk = true
    private var haveKnight = false
    private var beginField = false
    private var checkTimer = false
    private var finish = false
    private var collectorProtect = false
    private var curAction = ""
    private var mobGroup: Monster.MobGroup? = null
    private var deathMatch: DeathMatch? = null
    private var kolizeum: TeamMatch? = null
    private var collector: Collector? = null
    private var prism: Prism? = null
    private var map: GameMap? = null
    private var mapOld: GameMap? = null
    private var init0: Fighter? = null
    private var init1: Fighter? = null
    private var fullSoul: SoulStone? = null
    private var turn: Turn? = null
    private var defenders = ""
    private var trainerWinner = -1
    private var nextId = -100
    private var turnTotal = 0
    private var sigIDFighter = 0
    private var ultimaInvoID = 0
    private var fightdifficulty = 0
    private var walkingPacket = ""
    private var traped = false
    private var maxplayer = 8
    private var maxclasse = 8
    @JvmField var isCopyFight = false
    @JvmField var startedTimerPass = false
    @JvmField var boucle = 0
    private val gladiatroolStartLock = Object()

    constructor(type: Int, id: Int, map: GameMap, perso: Player, init2: Player) {
        launchTime = System.currentTimeMillis()
        setType(type) // 0: Desafía (4: Pvm) 1:PVP (5:Recaudador)
        setId(id)
        setMap(map.getMapCopy())
        setMapOld(map)
        setInit0(Fighter(this, perso))
        setInit1(Fighter(this, init2))
        getTeam0().put(perso.getId(), getInit0())
        getTeam1().put(init2.getId(), getInit1())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        // se desactiva el temporizador de regen lado cliente
        if (getType() != Constant.FIGHT_TYPE_CHALLENGE)
            scheduleTimer(45)
        val cancelBtn = if (getType() == Constant.FIGHT_TYPE_CHALLENGE) 1 else 0
        val time = if (getType() == Constant.FIGHT_TYPE_CHALLENGE) 0 else Constant.TIME_START_FIGHT
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 7, 2, cancelBtn, 1, 0, time, getType())
        if (init2.get_align().toInt().toInt() == 0 || !init2.is_showWings() )
            setHaveKnight()
        val morph = perso.getGfxId()
        if (morph == 1109 || morph == 1046 || morph == 9001) {
            perso.unsetFullMorph()
            SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
        }

        this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 2, getMap().getPlaces(), 1)
        setSt1(0)
        setSt2(1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (init2.getId()).toString() + "", (init2.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (init2.getId()).toString() + "", (init2.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        getInit0().setCell(getRandomCell(this.start0!!))
        getInit1().setCell(getRandomCell(this.start1!!))
        getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit1().getPlayer()!!.getCurCell()!!.removePlayer(getInit1().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit1().getCell()!!.addFighter(getInit1())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        getInit1().getPlayer()!!.setFight(this)
        getInit1().setTeam(1)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit1().getPlayer()!!.getCurMap(), getInit1().getId().toLong())
        if (getType() == 1) {
            SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 0, getInit0().getId(), getInit1().getId(), getInit0().getPlayer()!!.getCurCell()!!.getId(), "0;" + getInit0().getPlayer()!!.get_align().toInt(), getInit1().getPlayer()!!.getCurCell()!!.getId(), "0;" + getInit1().getPlayer()!!.get_align().toInt())
        } else {
            SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 0, getInit0().getId(), getInit1().getId(), getInit0().getPlayer()!!.getCurCell()!!.getId(), "0;-1", getInit1().getPlayer()!!.getCurCell()!!.getId(), "0;-1")
        }
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit1().getId(), getInit1())
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
       // println("GMS packet send")
        setState(Constant.FIGHT_STATE_PLACE)
    }

    constructor(match: TeamMatch, id: Int, map: GameMap) {
        this.kolizeum = match
        this.launchTime = System.currentTimeMillis()
        this.setType(Constant.FIGHT_TYPE_CHALLENGE)
        this.setId(id)
        this.setMap(map.getMapCopy())
        this.setMapOld(map)
        for (player in match.getTeam(true)) {
            player.setOldPosition()
            val fighter = Fighter(this, player)
            this.getTeam0().put(player.getId(), fighter)
            SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())
            if (this.getInit0() == null) {
                this.setInit0(fighter)
            }
        }

        for (player in match.getTeam(false)) {
            player.setOldPosition()
            this.getTeam1().put(player.getId(), Fighter(this, player))
            SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())
        }

        this.scheduleTimer(45)
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 7, 2, 0, 1, 0, 45000, this.getType())
        this.start0 = World.world.getCryptManager().parseStartCell(this.getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(this.getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, this.getMap().getPlaces(), 0)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 2, this.getMap().getPlaces(), 1)
        this.setSt1(0)
        this.setSt2(1)
        for (player in match.allPlayers) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(player.getId()), java.lang.String.valueOf(player.getId()) + "," + 8 + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(player.getId()), java.lang.String.valueOf(player.getId()) + "," + 3 + ",0")
        }

        for (fighter in getTeam0().values) {
            fighter.setCell(this.getRandomCell(this.start0!!))
            fighter.getPlayer()!!.getCurCell()!!.removePlayer(fighter.getPlayer())
            fighter.getCell()!!.addFighter(fighter)
            fighter.getPlayer()!!.setFight(this)
            fighter.setTeam(0)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(fighter.getPlayer()!!.getCurMap(), fighter.getId().toLong())
        }

        for (fighter in getTeam1().values) {
            fighter.setCell(this.getRandomCell(this.start1!!))
            fighter.getPlayer()!!.getCurCell()!!.removePlayer(fighter.getPlayer())
            fighter.getCell()!!.addFighter(fighter)
            fighter.getPlayer()!!.setFight(this)
            fighter.setTeam(1)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(fighter.getPlayer()!!.getCurMap(), fighter.getId().toLong())
        }

        for (fighter in getTeam0().values) {
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(fighter.getPlayer()!!.getCurMap(), fighter.getId(),
                    fighter)
        }

        for (fighter in getTeam1().values) {
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(fighter.getPlayer()!!.getCurMap(), fighter.getId(),
                    fighter)
        }

        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, this.getMap())
        this.setState(2)
    }

    constructor(match: DeathMatch, id: Int, map: GameMap, perso: Player, init2: Player) {
        this.deathMatch = match
        this.launchTime = System.currentTimeMillis()
        this.setType(Constant.FIGHT_TYPE_CHALLENGE)
        this.setId(id)
        this.setMap(map.getMapCopy())
        this.setMapOld(map)
        this.setInit0(Fighter(this, perso))
        this.setInit1(Fighter(this, init2))
        this.getTeam0().put(perso.getId(), this.getInit0())
        this.getTeam1().put(init2.getId(), this.getInit1())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        this.scheduleTimer(45)
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 7, 2, 0, 1, 0, 45000, this.getType())
        this.start0 = World.world.getCryptManager().parseStartCell(this.getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(this.getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, this.getMap().getPlaces(), 0)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 2, this.getMap().getPlaces(), 1)
        this.setSt1(0)
        this.setSt2(1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(perso.getId()), java.lang.String.valueOf(perso.getId()) + "," + 8 + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(perso.getId()), java.lang.String.valueOf(perso.getId()) + "," + 3 + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(init2.getId()), java.lang.String.valueOf(init2.getId()) + "," + 8 + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, java.lang.String.valueOf(init2.getId()), java.lang.String.valueOf(init2.getId()) + "," + 3 + ",0")
        this.getInit0().setCell(this.getRandomCell(this.start0!!))
        this.getInit1().setCell(this.getRandomCell(this.start1!!))
        this.getInit0().getPlayer()!!.getCurCell()!!.removePlayer(this.getInit0().getPlayer())
        this.getInit1().getPlayer()!!.getCurCell()!!.removePlayer(this.getInit1().getPlayer())
        this.getInit0().getCell()!!.addFighter(this.getInit0())
        this.getInit1().getCell()!!.addFighter(this.getInit1())
        this.getInit0().getPlayer()!!.setFight(this)
        this.getInit0().setTeam(0)
        this.getInit1().getPlayer()!!.setFight(this)
        this.getInit1().setTeam(1)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getInit0().getPlayer()!!.getCurMap(),
                this.getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getInit1().getPlayer()!!.getCurMap(),
                this.getInit1().getId().toLong())
        if (this.getType() == 1) {
            SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(this.getInit0().getPlayer()!!.getCurMap(), 0,
                    this.getInit0().getId(), this.getInit1().getId(),
                    this.getInit0().getPlayer()!!.getCurCell()!!.getId(),
                    "0;" + this.getInit0().getPlayer()!!.get_align().toInt(),
                    this.getInit1().getPlayer()!!.getCurCell()!!.getId(),
                    "0;" + this.getInit1().getPlayer()!!.get_align().toInt())
        } else {
            SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(this.getInit0().getPlayer()!!.getCurMap(), 0,
                    this.getInit0().getId(), this.getInit1().getId(),
                    this.getInit0().getPlayer()!!.getCurCell()!!.getId(), "0;-1",
                    this.getInit1().getPlayer()!!.getCurCell()!!.getId(), "0;-1")
        }
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(this.getInit0().getPlayer()!!.getCurMap(),
                this.getInit0().getId(), this.getInit0())
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(this.getInit0().getPlayer()!!.getCurMap(),
                this.getInit1().getId(), this.getInit1())
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, this.getMap())
        this.setState(2)
    }

    constructor(id: Int, map: GameMap, perso: Player, difficulty: Int, group: Monster.MobGroup) {
        launchTime = System.currentTimeMillis()
        setCheckTimer(true)
        setMobGroup(group)
        demorph(perso)
        setType(Constant.FIGHT_TYPE_PVM) // (0: Desafía) 4: Pvm (1:PVP) (5:Recaudador)
        setId(id)
        setDifficulty(difficulty)
        setMap(map.getMapCopy())
        setMapOld(map)
        setInit0(Fighter(this, perso))
        getTeam0().put(perso.getId(), getInit0())
        this.isCopyFight = true
        var hasGrasme = false
        var hasGrozil = false
        for (entry in group.getMobs().entries) {

            var MG = entry.value
            if(MG.template.getId() == 866)
                hasGrasme = true
            if(MG.template.getId() == 865)
                hasGrozil = true
            if(this.getMobGroup().isHotomani){
                MG = entry.value.getCopy()
                fightdifficulty = 4
            }

           if(fightdifficulty > 0 && fightdifficulty <= 4) {
               MG = entry.value.template.getGrade(5)!!.getCopy()
               MG.GrowMGByDiff(fightdifficulty)
           }
            MG.setInFightID(entry.key)
            when (fightdifficulty){
                1 -> {
                    this.maxplayer =8
                    this.maxclasse =3
                }
                2 -> {
                    this.maxplayer =6
                    this.maxclasse =2
                }
                3, 4 -> {
                    this.maxplayer =4
                    this.maxclasse =1
                }
            }

            val mob = Fighter(this, MG)
            getTeam1().put(entry.key, mob)
            /*if (entry.value.template.getId() == 832) // Déminoboule
                Minotoror.demi()
            else if (entry.value.template.getId() == 831) // Mominotoror
                Minotoror.momi();*/

        }

        if (map.getId().toInt() == 12010) // Hotomani grupos salle1
            Hotomani.spawnGroupe1()
        else if (map.getId().toInt() == 12017 ) // Hotomani grupos salle2
            Hotomani.spawnGroupe2()
        else if (map.getId().toInt() == 12000 ) // Hotomani grupos salle3
            Hotomani.spawnGroupe3()
        else if (map.getId().toInt() == 12015 ) // Hotomani grupos salle4
            Hotomani.spawnGroupe4()
        else if (map.getId().toInt() == 12014 ) // Hotomani grupos salle5
            Hotomani.spawnGroupe5()
        else if (map.getId().toInt() == 12028 ) { // Hotomani boss
            if(hasGrasme && hasGrozil)
                Hotomani.spawnBossBoth()
            else if(hasGrasme && !hasGrozil)
                Hotomani.spawnBoss2()
            else if(!hasGrasme && hasGrozil)
                Hotomani.spawnBoss1()
        }

        //if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, map!!.getId().toInt())) {
         //   Hotomani.spawnGroupHotomani(map!!.getId())
        //}

        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 1, 2, 0, 1, 0, 45000, getType())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        // se desactiva el temporizador de regen lado cliente

        scheduleTimer(45)
        this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
        setSt1(0)
        setSt2(1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        //posicionamiento de mosntres
        for (entry in e) {
            val f = entry.value
            val cell = getRandomCell(getStart1())
            if (cell == null) {
                getTeam1().remove(f.getId())
                continue
            }
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            f.fullPdv()
        }

        //Posicionamiento del jugador
        val cell = getRandomCell(getStart0())
        //getInit0().getCell().getFighters().clear()
        //SI MISMO MAPA SE GUARDA LOS POS (para el farm)
        if(getInit0().getPlayer()!!.lastfightmap == getInit0().getPlayer()!!.getCurMap().getId().toInt().toInt() && getMap().getCase(getInit0().getPlayer()!!.lastfightcell!!.getId())!!.getFighters().isEmpty() ){
            if(getInit0().getCell() != getInit0().getPlayer()!!.lastfightcell ){
                getInit0().setCell(getMap().getCase(getInit0().getPlayer()!!.lastfightcell!!.getId()))
            }
            else{
                getInit0().setCell(cell)
            }
        }
        else{
            getInit0().setCell(cell)
        }

        if(getInit0().getPlayer()!!.getCurCell() != null)
            getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId().toLong())
        var c = PathFinding.getNearestCellAround(getInit0().getPlayer()!!.getCurMap(), getInit0().getPlayer()!!.getCurCell()!!.getId(), group.getCellId(), ArrayList())
        if (c < 0)
            c = getInit0().getPlayer()!!.getCurCell()!!.getId()
        SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 4, getInit0().getId(), group.getId(), c, "0;-1", group.getCellId(), "1;-1")
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        for (f in getTeam1().values)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId(), f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
        setState(Constant.FIGHT_STATE_PLACE)
    }

    constructor(id: Int, map: GameMap, perso: Player, group: Monster.MobGroup) {
        setType(Constant.FIGHT_TYPE_GLADIATROOL);setId(id);setMap(map.getMapCopy());setMapOld(map)
        if(!feature.gladiatrool.GladiaRuntime.begin(this,perso))throw IllegalStateException("Inicio de combate Gladiatrool no confirmado")
        launchTime = System.currentTimeMillis()
        setCheckTimer(true)
        setMobGroup(group)
        demorph(perso)
        setDifficulty(0)
        if(Constant.isInGladiatorDonjon(map.getId().toInt())) {
            Gladiatrool.respawn(map.getId())
        }
        setType(Constant.FIGHT_TYPE_GLADIATROOL) // (0: Dfie) 4: Pvm (1:PVP) (5:Recaudador) (8: Gladiatrool)
        setId(id)
        this.maxplayer =2
        setMap(map.getMapCopy())
        setMapOld(map)
        setInit0(Fighter(this, perso))
        getTeam0().put(perso.getId(), getInit0())
        for (entry in group.getMobs().entries) {
            entry.value.setInFightID(entry.key)
            val mob = Fighter(this, entry.value)
            getTeam1().put(entry.key, mob)
            if (entry.value.template.getId() == 832) // Dminoboule
                Minotoror.demi()
            else if (entry.value.template.getId() == 831) // Mominotoror
                Minotoror.momi()
        }

        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 1, 2, 0, 1, 0, 45000, getType())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        // se desactive el temporizador de regen cot cliente

        scheduleTimer(45)
        this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
        setSt1(0)
        setSt2(1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        //posicionamiento de mosntres
        for (entry in e) {
            val f = entry.value
            val cell = getRandomCell(getStart1())
            if (cell == null) {
                getTeam1().remove(f.getId())
                continue
            }
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            f.fullPdv()
        }

        //Posicionamiento del jugador
        val cell = getRandomCell(getStart0())
        //getInit0().getCell().getFighters().clear()
        //SI MISMO MAPA SE GUARDA LOS POS (para el farm)
        if(getInit0().getPlayer()!!.lastfightmap == getInit0().getPlayer()!!.getCurMap().getId().toInt().toInt() && getMap().getCase(getInit0().getPlayer()!!.lastfightcell!!.getId())!!.getFighters().isEmpty() ){
            if(getInit0().getCell() != getInit0().getPlayer()!!.lastfightcell ){
                getInit0().setCell(getMap().getCase(getInit0().getPlayer()!!.lastfightcell!!.getId()))
            }
            else{
                getInit0().setCell(cell)
            }
        }
        else{
            getInit0().setCell(cell)
        }

        if(getInit0().getPlayer()!!.getCurCell() != null)
            getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId().toLong())
        var c = PathFinding.getNearestCellAround(getInit0().getPlayer()!!.getCurMap(), getInit0().getPlayer()!!.getCurCell()!!.getId(), group.getCellId(), ArrayList())
        if (c < 0)
            c = getInit0().getPlayer()!!.getCurCell()!!.getId()
        SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 4, getInit0().getId(), group.getId(), c, "0;-1", group.getCellId(), "1;-1")
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        for (f in getTeam1().values)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId(), f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
        setState(Constant.FIGHT_STATE_PLACE)
    }

    constructor(id: Int, map: GameMap, perso: Player, group: Monster.MobGroup, type: Int) {
        launchTime = System.currentTimeMillis()
        setMobGroup(group)
        setType(type) // (0: Desafía) 4: Pvm (1:PVP) (5:Recaudador)
        setId(id)
        setMap(map.getMapCopy())
        setMapOld(map);demorph(perso)
        setInit0(Fighter(this, perso))
        getTeam0().put(perso.getId(), getInit0())
        for (entry in group.getMobs().entries) {
            entry.value.setInFightID(entry.key)
            val mob = Fighter(this, entry.value)
            getTeam1().put(entry.key, mob)
            /*
            if (entry.value.template.getId() == 832) // Déminoboule
                Minotoror.demi()
            else if (entry.value.template.getId() == 831) // Mominotoror
                Minotoror.momi();*/
        }

        if (perso.getCurPdv() >= perso.getMaxPdv()) {
            val pdvMax = perso.getMaxPdv()
            perso.setPdv(pdvMax)
        }

        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 1, 2, 0, 1, 0, 45000, getType())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        // se desactiva el temporizador de regen lado cliente

        scheduleTimer(45)
        this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
        setSt1(0)
        setSt2(1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        for (entry in e) {
            val f = entry.value
            val cell = getRandomCell(getStart1())
            if (cell == null) {
                getTeam1().remove(f.getId())
                continue
            }

            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            f.fullPdv()
        }
        getInit0().setCell(getRandomCell(getStart0()))
        getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId().toLong())
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        for (f in getTeam1().values)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), group.getId(), f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
        setState(Constant.FIGHT_STATE_PLACE)
    }

    constructor(id: Int, map: GameMap, perso: Player, perco: Collector) {
        if (perso.getFight() != null)
            return
        launchTime = System.currentTimeMillis()
        setGuildId(perco.guildId)
        perco.inFight = 1
        perco.inFightId = id.toByte().toInt()
        demorph(perso)
        setType(Constant.FIGHT_TYPE_PVT) // (0: Desafía) (4: Pvm) (1:PVP) 5:Recaudador
        setId(id)
        setMap(map.getMapCopy())
        setMapOld(map)
        setInit0(Fighter(this, perso))
        setCollector(perco)
        // se desactiva el temporizador de regen lado cliente

        getTeam0().put(perso.getId(), getInit0())
        val percoF = Fighter(this, perco)
        getTeam1().put(-1, percoF)
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 1, 2, 0, 1, 0, 45000, getType()) // temporizador de combate
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        scheduleTimer(45)
        if (Formulas.random.nextBoolean()) {
            this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
            this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
            setSt1(0)
            setSt2(1)
        } else {
            this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 1)
            this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 0)
            setSt1(1)
            setSt2(0)
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 1)
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        for (entry in e) {
            val f = entry.value
            val cell = getRandomCell(this.start1!!)
            if (cell == null) {
                getTeam1().remove(f.getId())
                continue
            }

            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            f.fullPdv()
        }
        getInit0().setCell(getRandomCell(this.start0!!))
        getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), perco.id.toLong())
        var c = PathFinding.getNearestCellAround(getInit0().getPlayer()!!.getCurMap(), getInit0().getPlayer()!!.getCurCell()!!.getId(), perco.cell, ArrayList())
        if (c < 0)
            c = getInit0().getPlayer()!!.getCurCell()!!.getId()
        SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 5, getInit0().getId(), perco.id, c, "0;-1", perco.cell, "3;-1")
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        for (f in getTeam1().values)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), perco.id, f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
        setState(Constant.FIGHT_STATE_PLACE)
        var str = ""
        if (this.getCollector() != null)
            str = "A" + this.getCollector()!!.getFullName().toString() + "|.|" + World.world.getMap(getCollector()!!.map)!!.getX().toString() + "|" + World.world.getMap(getCollector()!!.map)!!.getY()
        for (z in World.world.getGuild(getGuildId()).getPlayers()) {
            if (z == null)
                continue
            if (z.isOnline()) {
                SocketManager.GAME_SEND_gITM_PACKET(z, Collector.parseToGuild(z.getGuild()!!.id))
                Collector.parseAttaque(z, getGuildId())
                Collector.parseDefense(z, getGuildId())
                SocketManager.SEND_gA_PERCEPTEUR(z, str)
            }
        }
    }

    constructor(id: Int, Map: GameMap, perso: Player, Prisme: Prism) {
        launchTime = System.currentTimeMillis()
        Prisme.inFight = 0
        Prisme.fight = this
        Prisme.fightId = id
        demorph(perso)
        setType(Constant.FIGHT_TYPE_CONQUETE) // (0: Desafio) (4: Pvm) (1:PVP)
        // 5:Recaudador
        setId(id)
        setMap(Map.getMapCopy())
        setMapOld(Map)
        setInit0(Fighter(this, perso))
        setPrism(Prisme)
        getTeam0().put(perso.getId(), getInit0())
        val lPrisme = Fighter(this, Prisme)
        setInit1(lPrisme)
        getTeam1().put(-1, lPrisme)
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 1, 2, 0, 1, 0, 60000, getType())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        scheduleTimer(60)
        if (Formulas.random.nextBoolean()) {
            this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 0)
            this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 1)
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 0)
            setSt1(0)
            setSt2(1)
        } else {
            this.start0 = World.world.getCryptManager().parseStartCell(getMap(), 1)
            this.start1 = World.world.getCryptManager().parseStartCell(getMap(), 0)
            setSt1(1)
            setSt2(0)
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, getMap().getPlaces(), 1)
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        for (entry in e) {
            val f = entry.value
            val cell = getRandomCell(getStart1())
            if (cell == null) {
                getTeam1().remove(f.getId())
                continue
            }
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (f.getId()).toString() + "", (f.getId()).toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
            f.setTeam(1)
            f.fullPdv()
        }
        getInit0().setCell(getRandomCell(getStart0()))
        getInit0().getPlayer()!!.getCurCell()!!.removePlayer(getInit0().getPlayer())
        getInit0().getCell()!!.addFighter(getInit0())
        getInit0().getPlayer()!!.setFight(this)
        getInit0().setTeam(0)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId().toLong())
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getInit0().getPlayer()!!.getCurMap(), Prisme.id.toLong())
        var c = PathFinding.getNearestCellAround(getInit0().getPlayer()!!.getCurMap(), getInit0().getPlayer()!!.getCurCell()!!.getId(), Prisme.cell, ArrayList())
        if (c < 0)
            c = getInit0().getPlayer()!!.getCurCell()!!.getId()
        SocketManager.GAME_SEND_GAME_ADDFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), 0, getInit0().getId(), Prisme.id, c, "0;" + getInit0().getPlayer()!!.get_align().toInt(), Prisme.cell, "0;" + Prisme.alignement)
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId(), getInit0())
        for (f in getTeam1().values)
            SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), Prisme.id, f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
        setState(Constant.FIGHT_STATE_PLACE)
        var str = ""
        if (getPrism() != null)
            str = Prisme.map.toString() + "|" + Prisme.getX().toString() + "|" + Prisme.getY()
        for (z in World.world.getOnlinePlayers()) {
            if (z == null)
                continue
            if (z.get_align().toInt() != Prisme.alignement)
                continue
            SocketManager.SEND_CA_ATTAQUE_MESSAGE_PRISME(z, str)
        }
    }

    private fun setDifficulty(difficulty: Int) { this.fightdifficulty = difficulty; }

    fun getSigIDFighter(): Int {
        return --ultimaInvoID
    }

    fun getId(): Int {
        return id
    }

    fun setId(id: Int) {
        this.id = id
    }

    fun getState(): Int {
        return state
    }

    fun setState(state: Int) {
        this.state = state
    }

    private fun getGuildId(): Int {
        return guildId
    }

    private fun setGuildId(guildId: Int) {
        this.guildId = guildId
    }

    fun getType(): Int {
        return type
    }

    fun setType(type: Int) {
        this.type = type
    }

    private fun getSt1(): Int {
        return st1
    }

    private fun setSt1(st1: Int) {
        this.st1 = st1
    }

    private fun getSt2(): Int {
        return st2
    }

    private fun setSt2(st2: Int) {
        this.st2 = st2
    }

    fun getCurPlayer(): Int {
        return curPlayer
    }

    private fun setCurPlayer(curPlayer: Int) {
        this.curPlayer = curPlayer
    }

    private fun getCaptWinner(): Int {
        return captWinner
    }

    private fun setCaptWinner(captWinner: Int) {
        this.captWinner = captWinner
    }

    fun getCurFighterPa(): Int {
        return curFighterPa
    }

    fun setCurFighterPa(curFighterPa: Int) {
        this.curFighterPa = curFighterPa
    }

    fun getCurFighterPm(): Int {
        return curFighterPm
    }

    fun setCurFighterPm(curFighterPm: Int) {
        this.curFighterPm = curFighterPm
    }

    fun getCurFighterUsedPa(): Int {
        return curFighterUsedPa
    }

    private fun setCurFighterUsedPa() {
        this.curFighterUsedPa = 0
    }

    fun getCurFighterUsedPm(): Int {
        return curFighterUsedPm
    }

    private fun setCurFighterUsedPm() {
        this.curFighterUsedPm = 0
    }

    fun cancelFight() {


    }

    fun getTeam(team: Int): MutableMap<Int, Fighter> {
        when ((team).toInt()) {
            1 -> {
                return team0
            }
            2 -> {
                return team1
            }
        }
        return team0
    }

    fun getTeam0(): MutableMap<Int, Fighter> {
        return team0
    }

    fun getTeam1(): MutableMap<Int, Fighter> {
        return team1
    }

    fun getDeadList(): MutableMap<Int, Fighter> {
        return deadList
    }

    fun removeDead(target: Fighter): Boolean {
        return deadList.remove(target.getId(), target)
    }

    fun getViewer(): MutableMap<Int, Player> {
        return viewer
    }

    fun getStart0(): ArrayList<GameCase> {
        return start0!!
    }

    fun getStart1(): ArrayList<GameCase> {
        return start1!!
    }

    fun getAllChallenges(): MutableMap<Int, Challenge> {
        return allChallenges
    }

    fun getRholBack(): MutableMap<Int, GameCase> {
        return rholBack
    }

    fun getAllGlyphs(): MutableList<Glyph> {
        return allGlyphs
    }

    fun getAllTraps(): MutableList<Trap> {
        return allTraps
    }

    fun getAllTrapsinAera(cellid: Int, area: String): MutableList<Trap> {
        val traptoShow: MutableList<Trap> = ArrayList()
        val cells = PathFinding.getCellListFromAreaString(this.getMap(), cellid, cellid, area)
        for (trap in allTraps) {
            if(cells.contains(trap.cell))
                traptoShow.add(trap)
        }
        return traptoShow
    }

    fun getCapturer(): ArrayList<Fighter> {
        return capturer
    }

    fun getTrainer(): ArrayList<Fighter> {
        return trainer
    }

    fun getStartTime(): Long {
        return startTime
    }

    fun setStartTime(startTime: Long) {
        this.startTime = startTime
    }

    fun getLaunchTime(): Long {
        return launchTime
    }

    fun isLocked0(): Boolean {
        return locked0
    }

    fun setLocked0(locked0: Boolean) {
        this.locked0 = locked0
    }

    fun isLocked1(): Boolean {
        return locked1
    }

    fun setLocked1(locked1: Boolean) {
        this.locked1 = locked1
    }

    fun isOnlyGroup0(): Boolean {
        return onlyGroup0
    }

    fun setOnlyGroup0(onlyGroup0: Boolean) {
        this.onlyGroup0 = onlyGroup0
    }

    fun isOnlyGroup1(): Boolean {
        return onlyGroup1
    }

    fun setOnlyGroup1(onlyGroup1: Boolean) {
        this.onlyGroup1 = onlyGroup1
    }

    fun isHelp0(): Boolean {
        return help0
    }

    fun setHelp0(help0: Boolean) {
        this.help0 = help0
    }

    fun isHelp1(): Boolean {
        return help1
    }

    fun setHelp1(help1: Boolean) {
        this.help1 = help1
    }

    fun isViewerOk(): Boolean {
        return viewerOk
    }

    fun setViewerOk(viewerOk: Boolean) {
        this.viewerOk = viewerOk
    }

    fun isHaveKnight(): Boolean {
        return haveKnight
    }

    fun setHaveKnight() {
        this.haveKnight = true
    }

    fun isBegin(): Boolean {
        return beginField
    }

    fun setBegin() {
        this.beginField = true
    }

    fun isCheckTimer(): Boolean {
        return checkTimer && !feature.frigost.quests.QuestCombats.ephemeral(this.getMobGroup())
    }

    private fun setCheckTimer(checkTimer: Boolean) {
        this.checkTimer = checkTimer
    }

    fun getCurAction(): String {
        return curAction
    }

    fun setCurAction(curAction: String) {
        this.curAction = curAction
    }

    fun getFrigostEncounterId(): Int {return feature.frigost.quests.QuestCombats.identity(this.getMobGroup());}

    fun getMobGroup(): Monster.MobGroup {
        return mobGroup!!
    }

    fun setMobGroup(mobGroup: Monster.MobGroup) {
        this.mobGroup = mobGroup
    }

    fun getCollector(): Collector? {
        return game.world.World.uncheckedCast(collector)
    }

    fun setCollector(collector: Collector) {
        this.collector = collector
    }

    fun getPrism(): Prism? {
        return game.world.World.uncheckedCast(prism)
    }

    fun setPrism(prism: Prism) {
        this.prism = prism
    }

    fun getMap(): GameMap {
        return game.world.World.uncheckedCast(map)
    }

    fun setMap(map: GameMap?) {
        this.map = map
    }

    fun getMapOld(): GameMap {
        return game.world.World.uncheckedCast(mapOld)
    }

    fun setMapOld(mapOld: GameMap) {
        this.mapOld = mapOld
    }

    fun getInit0(): Fighter {
        return game.world.World.uncheckedCast(init0)
    }

    fun setInit0(init0: Fighter) {
        this.init0 = init0
    }

    fun getInit1(): Fighter {
        return game.world.World.uncheckedCast(init1)
    }

    fun setInit1(init1: Fighter) {
        this.init1 = init1
    }

    fun getFullSoul(): SoulStone {
        return fullSoul!!
    }

    fun setFullSoul(fullSoul: SoulStone) {
        this.fullSoul = fullSoul
    }

    fun getDefenders(): String {
        return defenders
    }

    fun setDefenders(defenders: String) {
        this.defenders = defenders
    }

    fun getTrainerWinner(): Int {
        return trainerWinner
    }

    fun setTrainerWinner(trainerWinner: Int) {
        this.trainerWinner = trainerWinner
    }

    fun isFinish(): Boolean {
        return finish
    }

    fun getTeamId(guid: Int): Int {
        if (getTeam0().containsKey(guid))
            return 1
        if (getTeam1().containsKey(guid))
            return 2
        if (getViewer().containsKey(guid))
            return 4
        return -1
    }

    fun getOtherTeamId(guid: Int): Int {
        if (getTeam0().containsKey(guid))
            return 2
        if (getTeam1().containsKey(guid))
            return 1
        return -1
    }

    fun scheduleTimer(time: Int) {
        TimerWaiter.addNext( {
            if(!this.beginField) {
                if (this.getState() != Constant.FIGHT_STATE_ACTIVE)
                    this.startFight()
            }
        }, time.toLong(), TimeUnit.SECONDS)
    }

    private fun demorph(p: Player) {
        if(p.isGladiaRun())return
        if (!p.getMorphMode() && p.isMorph() && (p.getGroupe() == null) && (p.getMorphId() != 8006 && p.getMorphId() != 8007 && p.getMorphId() != 8009))
            p.unsetMorph()
    }

    fun startFight() {
        if(getType()==Constant.FIGHT_TYPE_GLADIATROOL){synchronized(gladiatroolStartLock){startFightOnce();}}
        else startFightOnce()
    }

    private fun startFightOnce() {
        if(getState()>=Constant.FIGHT_STATE_ACTIVE)return
        // Los recibidos de participantes deben ser confirmados antes ACTIVA,
        // eliminación de la bandera o todo paquete anunciando el inicio del combate.
        if(!feature.gladiatrool.GladiaRuntime.prepareCombat(this))return
        this.launchTime = -1
        this.startTime = System.currentTimeMillis()
        if (this.collector != null && !this.collectorProtect) {
            val protectors: ArrayList<Player> = ArrayList(collector!!.defenserId.values)
            for (player in protectors) {
                if (player.getFight() == null && !player.isAway()) {
                    player.setOldPosition()
                    if (player.getCurMap().getId() != this.getMapOld().getId()) {
                        player.teleport(this.getMapOld().getId(), this.collector!!.cell)
                    }

                    TimerWaiter.addNext({ this.joinCollectorFight(player, collector!!.id) }, 1000, TimeUnit.MILLISECONDS)
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, "No has podido unirte al combate del recaudador debido a tu indisponibilidad.")
                    collector!!.delDefenseFight(player)
                }
                player.send("gITP-" + collector!!.id + "|" + java.lang.Integer.toString(player.getId(), 36))
            }

            this.collectorProtect = true
            this.scheduleTimer(15)
            return
        }

        for (f in getFighters(3)) {
            if (f.getId() < ultimaInvoID) {
                ultimaInvoID = f.getId()
            }
        }

        if (getState() >= Constant.FIGHT_STATE_ACTIVE)
            return

        if (this.getType() == Constant.FIGHT_TYPE_PVM) {
            if (this.getMobGroup().isFix() && isCheckTimer() && this.getMapOld().getId().toInt() != 6826 && this.getMapOld().getId().toInt() != 10332 && this.getMapOld().getId().toInt() != 7388 && !ArrayUtils.contains(Constant.HOTOMANI_MAPID,this.getMapOld().getId().toInt()) )
                this.getMapOld().spawnAfterTimeGroupFix(this.getMobGroup().getCellId()) // Respawn de un grupo arregla
            if(!Config.INSTANCE.HEROIC)
                if (!this.getMobGroup().isFix() && this.isCheckTimer())
                    this.getMapOld().spawnAfterTimeGroup() // Respawn de un grupo
        }

        if (getType() == Constant.FIGHT_TYPE_CONQUETE) {
            getPrism()!!.inFight = -2
            for (z in World.world.getOnlinePlayers()) {
                if (z == null)
                    continue
                if (z.get_align().toInt() == getPrism()!!.alignement) {
                    Prism.parseAttack(z)
                    Prism.parseDefense(z)
                }
            }
        }

        if (getType() == Constant.FIGHT_TYPE_PVT && getCollector() != null)
            getCollector()!!.inFight = 2
        setState(Constant.FIGHT_STATE_ACTIVE)
        setStartTime(System.currentTimeMillis())
        SocketManager.GAME_SEND_GAME_REMFLAG_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getInit0().getId())
        for (fighter in this.getFighters(3)) {
            val player = fighter.getPlayer()
            if(player != null) {
                player.refreshObjectsClass()
            }
        }

        for (fighter in this.team0.values) {
            if(fighter.getPlayer() != null) {
                SocketManager.send(fighter.getPlayer(), "FC")
            }
        }
        for (fighter in this.team1.values) {
            if(fighter.getPlayer() != null) {
                SocketManager.send(fighter.getPlayer(), "FC")
            }
        }

        if (isHaveKnight() && getType() == Constant.FIGHT_TYPE_AGRESSION)
            addChevalier()
        setCheckTimer(false)
        SocketManager.GAME_SEND_GIC_PACKETS_TO_FIGHT(this, 7)
        SocketManager.GAME_SEND_GS_PACKET_TO_FIGHT(this, 7)
        // El Zobal empieza el combate en posture Intrépide de base, sin los bonus del hechizo de máscara.
        for (fighter in this.getFighters(3)) {
            ZobalMaskManager.INSTANCE.initializeCombatMask(this, fighter)
        }

        initOrderPlaying()
        setCurPlayer(-1)
        SocketManager.GAME_SEND_GTL_PACKET_TO_FIGHT(this, 7)
        SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
       // SocketManager.GAME_SEND_GTU_PACKET_TO_FIGHT(this,7)
        /** Challenges **/
        if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_GLADIATROOL && feature.gladiatrool.GladiaRuntime.ready() || getType() == Constant.FIGHT_TYPE_DOPEUL)) {
            var hasMale = false
            var hasFemale = false
            var hasDisciple = false
            var hasCawotte = false
            var hasChafer = false
            var hasRoulette = false
            var hasArakne = false
            var hasArround = false
            var severalEnnemies: Boolean = false
            var severalAllies: Boolean = false
            var bothSexes: Boolean = false
            var EvenEnnemies: Boolean = false
            var MoreEnnemies: Boolean = false
            var ecartLvlPlayer = false
            var hasBoss = -1
            if (this.getTeam0().size > 1) {
                var lowLvl1 = 201
                var lowLvl2 = 201

                for (fighter in getTeam0().values)
                    if (fighter.getLvl() < lowLvl1)
                        lowLvl1 = fighter.getLvl()
                for (fighter in getTeam0().values)
                    if (fighter.getLvl() < lowLvl2 && fighter.getLvl() > lowLvl1)
                        lowLvl2 = fighter.getLvl()
                if (lowLvl2 - lowLvl1 > 10)
                    ecartLvlPlayer = true
            }

            for (f in getTeam0().values) {
                val player = f.getPlayer()
                if (f.getPlayer() != null) {
                    when (if (player!!.isGladiaRun()) player.getGladiaRun().incarnation else player.getClasse()) {
                        Constant.CLASS_OSAMODAS, Constant.CLASS_FECA, Constant.CLASS_SADIDA, Constant.CLASS_XELOR, Constant.CLASS_SRAM -> {
                            hasDisciple = true
                        }
                    }

                    player.setOldPosition()
                    if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,367))
                        hasCawotte = true
                    if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,373))
                        hasChafer = true
                    if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,101))
                        hasRoulette = true
                    if (feature.gladiatrool.GladiaRuntime.hasChallengeSpell(player,370))
                        hasArakne = true
                    if (player.getSexe() == 0)
                        hasMale = true
                    if (player.getSexe() == 1)
                        hasFemale = true
                }
            }

            val boss = "58 85 86 107 113 121 147 173 180 225 226 230 232 251 252 257 289 295 374 375 377 382 404 423 430 457 478 568 605 612 669 670" + " 673 675 677 681 780 792 797 799 800 827 854 926 939 940 943 1015 1027 1045 1051 1071 1072 1085 1086 1087 1159 1184 1185 1186 1187 1188"
            for (fighter in getTeam1().values) {
                if (fighter.getMob() != null) {
                    if (fighter.getMob()!!.hasTemplate()) {
                        if (boss.contains(java.lang.String.valueOf(fighter.getMob()!!.template.getId())))
                            hasBoss = fighter.getMob()!!.template.getId()
                        for (fighter2 in getTeam0().values)
                            if (PathFinding.getDistanceBetween(this.getMap(), fighter2.getCell()!!.getId(), fighter.getCell()!!.getId()) >= 5)
                                hasArround = true
                    }
                }
            }

            for (fighter in getTeam1().values) {
                if (fighter.getMob() != null) {
                    if (fighter.getMob()!!.hasTemplate()) {
                        when ((fighter.getMob()!!.template.getId()).toInt()) {
                            98, 111, 120, 382, 473, 794, 796, 800, 801, 803, 805, 806, 807, 808, 841, 847, 868, 970, 171, 200, 666, 582 -> {
                                hasArround = false
                            }
                        }


                    }
                }
            }

            severalEnnemies = (getTeam1().size >= 2)
            severalAllies = (getTeam0().size >= 2)
            bothSexes = (!(!hasMale || !hasFemale))
            EvenEnnemies = (getTeam1().size % 2 == 0)
            MoreEnnemies = (getTeam1().size >= getTeam0().size)
            val challenges = World.world.getChallengeFromConditions(severalEnnemies, severalAllies, bothSexes, EvenEnnemies, MoreEnnemies, hasCawotte, hasChafer, hasRoulette, hasArakne, hasBoss, ecartLvlPlayer, hasArround, hasDisciple, (this.getTeam0().size != 1))
            var chalInfo: Array<String>? = null
            var challengeID: Int = 0
            var challengeXP: Int = 0
            var challengeDP: Int = 0
            var bonusGroupe: Int = 0
            val challengeNumber = (if ((this.getMapOld().hasEndFightAction(this.getType()) || this.getMapOld().isArena() || this.getMapOld().isDungeon() || SoulStone.isInArenaMap(this.getMapOld().getId().toInt()))) 2 else 1)
            for (chalInfos in World.world.getRandomChallenge(challengeNumber, challenges)) {
                chalInfo = java.util.regex.Pattern.compile(",").split(chalInfos)
                challengeID = (chalInfo[0]).toInt()
                challengeXP = (chalInfo[1]).toInt()
                challengeDP = (chalInfo[2]).toInt()
                bonusGroupe = (chalInfo[3]).toInt()
                bonusGroupe *= getTeam1().size
                getAllChallenges().put(challengeID, Challenge(this, challengeID, challengeXP + bonusGroupe, challengeDP + bonusGroupe))
            }

            for (c in getAllChallenges().entries) {
                if (c.value == null)
                    continue
                c.value.fightStart()
                SocketManager.GAME_SEND_CHALLENGE_FIGHT(this, 1, c.value.parseToPacket())
            }
        }
        /** Challenges **/

        for (F in getFighters(3)) {
            val player = F.getPlayer()
            if (player != null) {
                //player.checkDoubleStuff()
                if (player.isOnMount())
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_CHEVAUCHANT + ",1")
            }
        }

        for (F in getFighters(2)) {
            val mobgrade = F.getMob()
            if (mobgrade != null) {
                // Ya no hace falta AHORA QUE EL HECHIZO ES BIEN DEV
                /*if (mobgrade.template.getId() == 423) {
                    F.setState(Constant.ETAT_ENRACINE, -1)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, F.getId().toString() + "", F.getId().toString() + "," + Constant.ETAT_ENRACINE + ",1", Constant.ETAT_ENRACINE)
                }*/

                if (fightdifficulty > 0 && fightdifficulty <= 4)
                    F.buffMobByDiff(fightdifficulty)
            }
        }
        if (fightdifficulty > 0 && fightdifficulty <= 4)
            SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
        FrigostRuntime.INSTANCE.onFightStart(this)
        feature.frigost.quests.FrigostQuestRuntime.onFightStart(this)
        feature.gladiatrool.GladiaRuntime.combatStart(this)
        this.startTurn()
        this.getFighters(3).stream().filter { F -> F != null }.forEach { F -> getRholBack().put(F.getId(), F.getCell()!!) }
        this.setBegin()
    }

    fun leftFight(playerCaster: Player?, playerTarget: Player?) {
        if (playerCaster == null)
            return

        val caster = this.getFighterByPerso(playerCaster)
        val target = (if (playerTarget != null) this.getFighterByPerso(playerTarget) else null)
        val gladiatroolParticipants: MutableList<Player> = ArrayList()
        if(getType()==Constant.FIGHT_TYPE_GLADIATROOL&&feature.gladiatrool.GladiaRuntime.ready())
            for (f in getTeam0().values)if(f.getPlayer()!=null&&!f.isInvocation())gladiatroolParticipants.add(f.getPlayer()!!)
        if (caster != null) {

            when (getType()) {
                Constant.FIGHT_TYPE_CHALLENGE, Constant.FIGHT_TYPE_AGRESSION, Constant.FIGHT_TYPE_PVM, Constant.FIGHT_TYPE_PVT, Constant.FIGHT_TYPE_CONQUETE, Constant.FIGHT_TYPE_DOPEUL, Constant.FIGHT_TYPE_GLADIATROOL -> {
                    if (this.getState() >= Constant.FIGHT_STATE_ACTIVE) {
                        if(!this.beginField && target == null) return
                        if(  !(caster.getPlayer()!!.PlayerList1.isEmpty()) && caster.getPlayer()!!.oneWindows ) {
                            ResetOneWindow(caster,playerCaster,true)
                        }

                        if(  caster.getPlayer()!!.controleinvo ) {
                            ResetOneWindow(caster,playerCaster,true)
                        }


                        this.onFighterDie(caster, caster)
                        caster.setLeft(true)
                        if (this.getFighterByOrdreJeu() != null && this.getFighterByOrdreJeu()!!.getId() == caster.getId())
                            endTurn(false, caster)
                        val player = caster.getPlayer()
                        //initOneWindow(false)
                        player!!.setDuelId(-1)
                        player.setReady(false)
                        player.fight = null
                        player.setAway(false)
                        this.verifIfTeamAllDead()
                        if(!this.finish) {
                            this.onPlayerLoose(caster)
                            SocketManager.GAME_SEND_GV_PACKET(caster.getPlayer()!!)
                        }
                    } else if (getState() == Constant.FIGHT_STATE_PLACE) {
                        var isValid = false
                        if (target != null) {
                            if (getInit0() != null && getInit0().getPlayer() != null && caster.getPlayer()!!.getId() == getInit0().getPlayer()!!.getId())
                                isValid = true
                            if (getInit1() != null && getInit1().getPlayer() != null && caster.getPlayer()!!.getId() == getInit1().getPlayer()!!.getId())
                                isValid = true
                        }

                        if (isValid) {// Aquel que hace la acción a lanzar el combate y leave un otro personaje
                            if ((target!!.getTeam() == caster.getTeam()) && (target.getId() != caster.getId())) {
                                SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, target.getPlayer()!!.getId(), getTeamId(target.getId()))
                                if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE || getType() == Constant.FIGHT_TYPE_DOPEUL)
                                    SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, target.getPlayer()!!.getId(), getOtherTeamId(target.getId()))
                                val player = target.getPlayer()
                                player!!.setDuelId(-1)
                                player.setReady(false)
                                player.fight = null
                                player.setAway(false)
                                if (player.isOnline())
                                    SocketManager.GAME_SEND_GV_PACKET(player)
                                // Se el elimina de la equipo
                                if (this.getTeam0().containsKey(target.getId())) {
                                    target.getCell()!!.removeFighter(target)
                                    this.getTeam0().remove(target.getId())
                                } else if (this.getTeam1().containsKey(target.getId())) {
                                    target.getCell()!!.removeFighter(target)
                                    this.getTeam1().remove(target.getId())
                                }

                                for (player1 in this.getMapOld().getPlayers())
                                    FightStateAddFlag(getMapOld(), player1)
                            }
                        } else if (target == null) {// Él leave de su lleno gré así que (target = null)
                            var isValid2 = false
                            if (this.getInit0() != null && this.getInit0().getPlayer() != null && caster.getPlayer()!!.getId() == this.getInit0().getPlayer()!!.getId())
                                isValid2 = true
                            if (this.getInit1() != null && this.getInit1().getPlayer() != null && caster.getPlayer()!!.getId() == this.getInit1().getPlayer()!!.getId())
                                isValid2 = true
                            if (isValid2) {// Sea él a lanzar el combate => anulación del combate
                                for (fighter in this.getFighters(caster.getTeam2())) {
                                    val player = fighter.getPlayer()
                                    player!!.setDuelId(-1)
                                    player.setReady(false)
                                    player.fight = null
                                    player.setAway(false)
                                    fighter.setLeft(true)
                                    if (caster.getPlayer()!!.getId() != fighter.getPlayer()!!.getId()) {// Aquel que a join el pelea vuelve en el mapa
                                        if (player.isOnline())
                                            SocketManager.GAME_SEND_GV_PACKET(player)
                                    } else {// Aquel que a hace el pelea muere + pérdida honor
                                        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                            val looseEnergy = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
                                            var totalEnergy = player.getEnergy() - looseEnergy
                                            if (totalEnergy < 0) totalEnergy = 0
                                            player.setEnergy(totalEnergy)
                                            player.setMascotte(0)
                                            if (player.isOnline())
                                                SocketManager.GAME_SEND_Im_PACKET(player, "034;" + looseEnergy)
                                            if (caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null) {
                                                val obj = caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                                                if (obj != null) {
                                                    val pets = World.world.getPetsEntry(obj.getGuid())
                                                    if (pets != null)
                                                        pets.looseFight(caster.getPlayer()!!)
                                                }
                                            }

                                            if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                                var honor = player.get_honor() - 500
                                                if (honor < 0) honor = 0
                                                player.set_honor(honor)
                                                if (player.isOnline())
                                                    SocketManager.GAME_SEND_Im_PACKET(player, "076;" + honor)
                                            }

                                            val energy = totalEnergy
                                            if (energy == 0) {
                                                if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                                    for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                        if (enemy.getPlayer() != null) {
                                                            if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                                player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                                break
                                                            }
                                                        }
                                                    }
                                                    player.setFuneral()
                                                } else {
                                                    player.setFuneral()
                                                }
                                            } else {
                                                if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                                    for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                        if (enemy.getPlayer() != null) {
                                                            if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                                player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                                break
                                                            }
                                                        }
                                                    }
                                                } else {
                                                    if (player.isOnline()) {
                                                        val split = java.util.regex.Pattern.compile(",").split(player.getSavePosition())
                                                        player.teleport((split[0]).toShort(), (split[1]).toInt())
                                                    } else {
                                                        player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                                    }
                                                }
                                                player.setPdv(1)
                                            }
                                        }

                                        if (player.isOnline())
                                            SocketManager.GAME_SEND_GV_PACKET(player)
                                    }
                                }

                                if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                    for (f in this.getFighters(caster.getOtherTeam())) {
                                        if (f.getPlayer() == null)
                                            continue
                                        val player = f.getPlayer()
                                        player!!.setDuelId(-1)
                                        player.setReady(false)
                                        player.fight = null
                                        player.setAway(false)
                                        if (player.isOnline())
                                            SocketManager.GAME_SEND_GV_PACKET(player)
                                    }
                                }

                                this.setState(4) // Nosotros asegura de no e arrancar el combate
                                World.world.getMap(this.getMap().getId())!!.removeFight(this.getId())
                                SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(World.world.getMap(this.getMap().getId())!!)
                                SocketManager.GAME_SEND_GAME_REMFLAG_PACKET_TO_MAP(this.getMapOld(), this.getInit0().getId())
                                if (getType() == Constant.FIGHT_TYPE_PVT) {
                                    // FIXME
                                    World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null && player.isOnline() }.forEach { player -> 
                                        SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                                        SocketManager.GAME_SEND_MESSAGE(player, "Tu recaudador gana la victoria.") }
                                    this.getCollector()!!.inFight = 0
                                    this.getCollector()!!.inFightId = -1
                                    World.world.getMap(this.getCollector()!!.map)!!.getPlayers().stream().filter { player -> player != null }
                                            .forEach { player -> SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(player.getGameClient(), player.getCurMap()) }
                                }
                                setMap(null)
                                this.orderPlaying = null
                            } else {// Sea él a rejoin el combate => Left de lui único
                                SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, caster.getPlayer()!!.getId(), getTeamId(caster.getId()))
                                if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE)
                                    SocketManager.GAME_SEND_ON_FIGHTER_KICK(this, caster.getPlayer()!!.getId(), getOtherTeamId(caster.getId()))
                                val player = caster.getPlayer()
                                player!!.setDuelId(-1)
                                player.setReady(false)
                                player.fight = null
                                player.setAway(false)
                                caster.setLeft(true)
                                caster.hasLeft()
                                if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_CONQUETE || getType() == Constant.FIGHT_TYPE_DOPEUL) {
                                    val loosEnergy = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
                                    var totalEnergy = player.getEnergy() - loosEnergy
                                    if (totalEnergy < 0) totalEnergy = 0
                                    player.setEnergy(totalEnergy)
                                    player.setMascotte(0)
                                    if (player.isOnline())
                                        SocketManager.GAME_SEND_Im_PACKET(player, "034;" + loosEnergy)
                                    if (caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null) {
                                        val obj = caster.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                                        if (obj != null) {
                                            val pets = World.world.getPetsEntry(obj.getGuid())
                                            if (pets != null)
                                                pets.looseFight(caster.getPlayer()!!)
                                        }
                                    }

                                    if (getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE) {
                                        var honor = player.get_honor() - 500
                                        if (honor < 0)
                                            honor = 0
                                        player.set_honor(honor)
                                        if (player.isOnline())
                                            SocketManager.GAME_SEND_Im_PACKET(player, "076;" + honor)
                                    }

                                    val energy = totalEnergy
                                    if (energy == 0) {
                                        if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                            for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                if (enemy.getPlayer() != null) {
                                                    if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                        player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                        break
                                                    }
                                                }
                                            }
                                            player.setFuneral()
                                        } else {
                                            player.setFuneral()
                                        }
                                    } else {
                                        if (getType() == Constant.FIGHT_TYPE_AGRESSION) {
                                            for (enemy in (if (this.getTeam1().containsValue(caster)) this.getTeam0() else this.getTeam1()).values) {
                                                if (enemy.getPlayer() != null) {
                                                    if (enemy.getPlayer()!!.get_traque()!!.getTraque() == caster.getPlayer()) {
                                                        player.teleportFaction(enemy.getPlayer()!!.get_align().toInt())
                                                        break
                                                    }
                                                }
                                            }
                                        } else {
                                            if (getType() != Constant.FIGHT_TYPE_PVT)
                                                player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                            else if (!player.getCurMap().hasEndFightAction(0))
                                                player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                                        }
                                        player.setPdv(1)
                                    }
                                }

                                if (player.isOnline())
                                    SocketManager.GAME_SEND_GV_PACKET(player)
                                // Se el elimina de la equipo
                                if (this.getTeam0().containsKey(caster.getId())) {
                                    caster.getCell()!!.removeFighter(caster)
                                    this.getTeam0().remove(caster.getId())
                                } else if (getTeam1().containsKey(caster.getId())) {
                                    caster.getCell()!!.removeFighter(caster)
                                    this.getTeam1().remove(caster.getId())
                                }
                                for (player1 in this.getMapOld().getPlayers())
                                    FightStateAddFlag(getMapOld(), player1)
                            }
                        }
                    }
                }
            }
            if (target == null) {
                if (!caster.getPlayer()!!.isGladiaRun() && caster.getPlayer()!!.getMorphMode())
                    if (caster.getPlayer()!!.donjon)
                        caster.getPlayer()!!.unsetFullMorph()
                if (this.getTeam0().containsKey(caster.getId())) {
                    caster.getCell()!!.removeFighter(caster)
                    this.getTeam0().remove(caster.getId())
                } else if (getTeam1().containsKey(caster.getId())) {
                    caster.getCell()!!.removeFighter(caster)
                    this.getTeam1().remove(caster.getId())
                }
            }
            if (target != null) {
                if (this.getTeam0().containsKey(target.getId())) {
                    target.getCell()!!.removeFighter(target)
                    this.getTeam0().remove(target.getId())
                } else if (getTeam1().containsKey(target.getId())) {
                    target.getCell()!!.removeFighter(target)
                    this.getTeam1().remove(target.getId())
                }
            }
        } else {
            SocketManager.GAME_SEND_GV_PACKET(playerCaster)
            this.getViewer().remove(playerCaster.getId())
            playerCaster.fight = null
            playerCaster.setAway(false)
        }
        for (participant in gladiatroolParticipants)if(participant.getFight()!=this)feature.gladiatrool.GladiaRuntime.playerLeft(participant)
    }

    fun endFight(b: Boolean) {

        if (this.launchTime > 1)
            return
        if (b) {
            for (caster in getTeam1().values) {
                try {
                    if (caster == null)
                        continue
                    caster.setIsDead(true)
                } catch (e: Exception) {
                    log.error("Error en endFight", e)
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("Error", "EndFight error" + e.message)
                }
            }
            verifIfTeamAllDead()
        } else {
            for (caster in getTeam0().values) {
                try {
                    if (caster == null)
                        continue
                    caster.setIsDead(true)
                } catch (e: Exception) {
                    log.error("Error en endFight", e)
                    if (Logging.USE_LOG)
                        Logging.getInstance().write("Error", "EndFight error" + e.message)
                }
            }
            verifIfTeamAllDead()
        }
    }

    private fun initOneWindow() {
        val current = getFighterByOrdreJeu()
        if (current == null || current.isInvocation() || current.getPlayer() == null || current.isDead() || current.hasLeft()) return
        val master = current.getPlayer()!!.getSlaveLeader()
        val masterFighter = if (master == null) null else getFighterByPerso(master)
        // isInFight  cubre historiquement que el equipo 0 : este control es
        // voluntariamente local a OneWindows para no e modificar las invocaciones.
        if(master != null && master != current.getPlayer() && master.getFight() == this && current.getPlayer()!!.getFight() == this && masterFighter != null && !masterFighter.hasLeft() && masterFighter.getTeam() == current.getTeam() && master.PlayerList1.contains(current.getPlayer())) {
            if(master.oneWindows) {
                if (master.getCurrentCompagnon() != null) {
                    master.deleteCurrentCompagnon()
                }
                master.setCurrentCompagnon(current)
                SocketManager.send(master, "SC")
                SocketManager.SEND_AB_LEADER_OPTI(current.getPlayer()!!, master)
                SocketManager.ENVIAR_AI_CAMBIAR_ID(master, current.getId())
                SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(current.getPlayer()!!, master)
                SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, current)
                SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(current.getPlayer()!!, master)
                SocketManager.GAME_SEND_Aa_TURN_LIDER(master, current.getPlayer()!!)
                SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(current, master)
                SocketManager.GAME_SEND_XC_PACKET(current, master)
            }
        }
    }

    private fun ResetOneWindow(current: Fighter?, player: Player, fullinventory: Boolean) {
            if(current == null)
                return

            if (player.getCurrentCompagnon() != null) {
                player.deleteCurrentCompagnon()
            }
            SocketManager.send(player, "SC")
            if(fullinventory) {
                SocketManager.GAME_SEND_ASK(player.getGameClient(), player)
                //SocketManager.ENVIAR_AB_PERSONAJE_A_LIDER(player, player)
            }
            else{
                SocketManager.SEND_AB_LEADER_OPTI(player, player)
            }
            SocketManager.GAME_SEND_STATS_PACKET(player)
            SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, current)
            SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(player, player)
            SocketManager.ENVIAR_AI_CAMBIAR_ID(player, current.getId())
            SocketManager.GAME_SEND_SL_LISTE(current)
            SocketManager.GAME_SEND_Aa_TURN_LIDER(player, player)
            SocketManager.GAME_SEND_XC_PACKET(current, player)
    }

    private fun initControlInvoc() {
        val invocation = getFighterByOrdreJeu()
        if (!invocation!!.isControllable() || invocation.getInvocator() == null){
            return
        }

        val invocator = invocation.getInvocator()!!.getPlayer()
        if (invocator == null) {
            return
        }

        val master = invocator.getSlaveLeader()
        var controller: Player? = if (master != null && isInFight(master)) master else invocator
        val mandatory = ModernInvocationControl.isMandatory(invocation)
        if (mandatory) controller = ModernInvocationControl.controllerFor(this, invocation)
        if (controller == null || (!mandatory && !isInFight(controller))) {
            return
        }

        // El cliente Retro debe recibir el mismo juego de paquetes que el pipeline OneWindow
        // a fin de bascula réellement la barra de hechizos y las acciones sobria el invocación.
        if (controller.getCurrentCompagnon() != null) {
            controller.deleteCurrentCompagnon()
        }
        controller.setCurrentCompagnon(invocation)
        SocketManager.send(controller, "SC")
        SocketManager.SEND_AB_LEADER_OPTI(invocation.getPlayer()!!, controller)
        // The old GM helper targets the cuenta-less proxy and silently drops the paquete.
        // Register the modern sprite se the real connection before HE/Aa cambios identity.
        if (mandatory) SocketManager.send(controller, this.map!!.getFighterGMPacket(invocation))
        SocketManager.ENVIAR_AI_CAMBIAR_ID(controller, invocation.getId())
        SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(invocation.getPlayer()!!, controller)
        if (!mandatory) SocketManager.ENVIAR_GM_LUCHADORES_A_PERSO2(this.map!!, invocation)
        SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(invocation.getPlayer()!!, controller)
        SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(invocation, controller)
        // Aa designa explícitamente el entité jugada por el cliente 1.43.7.
        // Sin este paquete, la lista de hechizos del Roublabot es recibida pero el cliente
        // sigue pilotar el Roublard y ya pasar el turno de el invocación.
        SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, invocation.getPlayer()!!)
        // Réémettre la lista después del cambio de identité evita que el cliente
        // conserva el provider de hechizos del propietario.
        SocketManager.GAME_SEND_SL_LISTE_FROM_INVO(invocation, controller)
        SocketManager.GAME_SEND_XC_PACKET(invocation, controller)
    }

    fun startTurn() {
        //println("Estamos en startTurn")
        try {
            if(turnTotal > Constant.FIGHT_MAXIMAL_TURN) {
                log.info("El combate ha sido terminado en el turno 666")
                this.endFight(false)
            }

            //if (verifyStillInFight()) {
                verifIfTeamAllDead()
            //}

            if (getState() >= Constant.FIGHT_STATE_FINISHED)
                return

            if (this.getCurPlayer() != -1){
                ResetControl(this.getOrderPlaying().get(this.getCurPlayer()))
            }

            setCurPlayer(getCurPlayer() + 1)
            setCurAction("")
            if (getCurPlayer() >= this.getOrderPlayingSize())
                setCurPlayer(0)
            val current = this.getFighterByOrdreJeu()
            for (torebuf in this.getFighters(3)) {
                if (torebuf.toRebuff) {
                    torebuf.rebuff()
                    torebuf.toRebuff = false
                }
            }

            if (current == this.getOrderPlaying().get(0) && !current.isControllable()) {
                turnTotal++
            }

            // Gestión de glifos
            if(!current!!.isDead()) {
                val glyphs: ArrayList<Glyph> = ArrayList(this.getAllGlyphs()) // Copia del tabla
                for (glyph in glyphs) {
                    if (glyph.caster.getId() == current.getId()) {
                        if (glyph.decrementDuration() == 0) {
                            getAllGlyphs().remove(glyph)
                            glyph.disappear()
                            continue
                        }
                    }

                    if (ArrayUtils.contains(glyph.cellsZone?.toTypedArray(), current.getCell()))
                        glyph.onTrapped(current)
                }
            }

            if(!current.isDead()) {
                setCurFighterPa(current.getPa())
                setCurFighterPm(current.getPm())
                setCurFighterUsedPa()
                setCurFighterUsedPm()
                current.setCurRemovedPa(0)
                current.setCurRemovedPm(0)
                RoublardBombManager.INSTANCE.onTurnStart(this, current)
                SteamerTurretManager.INSTANCE.onTurnStart(this, current)
                PortalModernRuntimeCatalog.onTurnStart(this, current)
                EliotropeRuntimeCatalog.onTurnStart(this, current)
                feature.modernclass.combat.HuppermagePortalRuntime.onTurnStart(this,current)
                FrigostRuntime.INSTANCE.onTurnStart(this, current)
                feature.gladiatrool.GladiaFightRules.turnStart(this,current)
            }

            if(!current.isDead())
                current.applyBeginningTurnBuff(this)
            if (current.hasLeft() || current.isDead() && !(current.isInvocation()) ) {
                this.endTurn(false, current)
                return
            }

            if (current.isDead()) {
                endTurn(false, current)
                return
            }

            if (getState() == Constant.FIGHT_STATE_FINISHED)
                return

            if (current.getPdv() <= 0) {
                onFighterDie(current, getInit0())
                return
            }

            // resetea de Máx de Chatis
            current.chatiValue.clear()
            if (current.hasBuff(Constant.EFFECT_PASS_TURN)) {
                endTurn(false, current)
                return
            }

            // SI .pass
            if (current.getPlayer() != null) {
                if (current.getPlayer()!!.passturn) {
                    endTurn(false, current)
                    return
                }
            }



            if (current.getPlayer() != null && !(current.hasLeft() || current.isDead() || current.getPlayer()!!.passturn || current.hasBuff(Constant.EFFECT_PASS_TURN) )) {
                if (current.isInvocation()) {// Control de invocación
                    initControlInvoc()
                }
                else if (current.getPlayer()!!.getSlaveLeader() != null) {  //OneWindow
                    initOneWindow()
                }
            }


            current.refreshLaunchedSort()
            feature.frigost.quests.QuestCompanionSupport.turnStart(current)
            // La duree es relue a cada nuevo turno. Una modificación de
            // gameplay.combat.turnSeconds s'applique donc sans recharger Constant.
            val turnDuration = GameplayOptions.getTurnDurationMillis()
            SocketManager.GAME_SEND_GAMETURNSTART_PACKET_TO_FIGHT(this, 7, current.getId(), turnDuration, turnTotal)
            current.setCanPlay(true)
            // El temporizador servidor usa exactement la mismo duree que aquella annoncee al cliente.
            this.turn = Turn(this, current, turnDuration)
            if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() || getType() == Constant.FIGHT_TYPE_DOPEUL && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector())
                for (challenge in this.getAllChallenges().values)
                    if (challenge != null)
                        challenge.onPlayerStartTurn(current)
            if (current.isDeconnected()) {
                current.setTurnRemaining()
                if (current.getTurnRemaining() <= 0) {
                    if (current.getPlayer() != null) {
                        leftFight(current.getPlayer(), null)
                        current.getPlayer()!!.disconnectInFight()
                    } else {
                        onFighterDie(current, current)
                        current.setLeft(true)
                    }
                } else {
                    SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "0162;" + current.getPacketsName().toString() + "~" + current.getTurnRemaining())
                    this.endTurn(false, current)
                    return
                }
            }

            if (SteamerTurretManager.INSTANCE.isTurret(current) && !current.isControllable()) {
                feature.modernclass.combat.SteamerTurretSpellGrade.runAutonomousTurn(this,current)
                this.endTurn(false,current)
                return
            }
            if (current.getPlayer() == null || current.getDouble() != null || current.getCollector() != null)
                IAHandler.select(this, current)
        }
        catch (e: Exception){
            log.error("Error en startTurn", e)
            log.info("Error con el turno : " +  e.message)
            val current = this.getFighterByOrdreJeu()
            this.endTurn(false, current!!)
        }
    }

    @Synchronized
        fun endTurn(onAction: Boolean, f: Fighter) {
        try {
            val current = this.getFighterByOrdreJeu()
            if (current != null) {
                if (f == current) {
                    this.endTurn(onAction)
                }
                else{
                   // this.endTurn(false,current!!)
                }
            }
        }
        catch (e: Exception){
            log.error("Error en endTurn", e)
            log.info("Error con el turno")
            val current = this.getFighterByOrdreJeu()
            this.endTurn(onAction)
        }
    }

    fun isInFight(player: Player): Boolean {

        val players = this.getTeam0()
        for (entry in players.entries) {
            //println(player.getName() +"  et ca "+ entry.value.getPlayer().getName())
            if(player == entry.value.getPlayer()){
                return true
            }

        }

        return false
    }

    @Synchronized
        fun endTurn(onAction: Boolean) {
        val current = this.getFighterByOrdreJeu()
        try {
            if (getState() >= Constant.FIGHT_STATE_FINISHED)
                return
            if (this.turn != null)
                this.turn!!.stop()
            if(current == null){
                startTurn()
                return
            }

            if (current.hasLeft() || current.isDead()) {
                startTurn()
                return
            }

            if (!this.getCurAction().equals("")) {
                this.boucle++
                if(this.boucle > 4){
                    this.setCurAction("")
                    if(current.getPlayer() != null){
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, (current.getId()).toString() + "", (current.getId()).toString() + ",-0")
                        if (Logging.USE_LOG) {
                            Logging.getInstance().write("Error", "Action de " + current.getPlayer()!!.getName().toString() + " desbloqueado " + this.getMap().getId())
                        }
                    }
                    boucle = 0
                }

                TimerWaiter.addNext({ this.endTurn(onAction, current) }, 200, TimeUnit.MILLISECONDS)
                return
            }

            if(current.getState(EffectConstant.ETAT_PORTEUR) == 0)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, (current.getId()).toString() + "", (current.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GAMETURNSTOP_PACKET_TO_FIGHT(this, 7, current.getId())
            current.setCanPlay(false)
            setCurAction("")
            if(onAction)
                TimerWaiter.addNext({ this.newTurn(current) }, 2100, TimeUnit.MILLISECONDS)
            else
                this.newTurn(current)
        } catch (e: NullPointerException) {
            log.error("Error en endTurn", e)
            if (Logging.USE_LOG) {
                Logging.getInstance().write("Error", "endTurn error " + e.message + " " + e.localizedMessage)
            }
            this.endTurn(false)
        }
    }

    fun resetRoublabotControl(invocation: Fighter) {
        if (ModernInvocationControl.isMandatory(invocation)) {
            resetMandatoryInvocationControl(invocation)
            return
        }
        if (invocation == null || invocation.getInvocator() == null) return
        val owner = invocation.getInvocator()
        val ownerPlayer = owner!!.getPlayer()
        if (ownerPlayer == null || ownerPlayer.getFight() == null) return
        val master = ownerPlayer.getSlaveLeader()
        val controller = if (master != null && isInFight(master)) master else ownerPlayer
        val controllerFighter = if (master != null && isInFight(master)) getFighterByPerso(master) else getFighterByPerso(ownerPlayer)
        if (controllerFighter == null || !isInFight(controller)) return
        ResetOneWindow(controllerFighter, controller, false)
        // ResetOneWindow restaura ya el personaje actif y la lista de hechizos.
        // El paquete Aa final fuerza el cliente 1.43.7 a reconstruire la barra de hechizos
        // después de la disparition de una invocación contrôlable efímero.
        SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, controller)
        // La lista jugador directe es renvoyée después Aa a fin de reconstruire la barra
        // de hechizos aunque el cliente tenía conservado el provider de el invocación.
        SocketManager.GAME_SEND_SL_LISTE_SORTS(controller)
        SocketManager.GAME_SEND_SL_LISTE(controllerFighter)
    }

    /** Release only the actual controlled entity; another summon's death must not steal its UI. */
    private fun resetMandatoryInvocationControl(invocation: Fighter) {
        val controller = ModernInvocationControl.controllerFor(this, invocation)
        if (controller == null || controller.getCurrentCompagnon() != invocation) return
        val controllerFighter = getFighterByPerso(controller)
        if (controllerFighter == null) return
        ResetOneWindow(controllerFighter, controller, false)
        restoreControllableInvocationOwner(controller, controllerFighter)
    }

    fun removeRoublabotAfterTurn(robot: Fighter, owner: Fighter) {
        if (robot == null || robot.isDead()) return
        val orderIndex = this.getOrderPlaying().indexOf(robot)
        val wasCurrent = orderIndex >= 0 && orderIndex == this.getCurPlayer()
        // El Roublabot es quitado después de la clôture normal de su turno a fin de evitar una récursion endTurn/onFighterDie.
        robot.setCanPlay(false)
        robot.setPdv(0)
        this.onFighterDie(robot,if (owner == null) robot else owner)
        if (orderIndex >= 0 && orderIndex < this.getOrderPlaying().size && this.getOrderPlaying().get(orderIndex).getId() == robot.getId()) {
            this.getOrderPlaying().removeAt(orderIndex)
        } else {
            this.getOrderPlaying().remove(robot)
        }
        this.getTeam0().remove(robot.getId())
        this.getTeam1().remove(robot.getId())
        if (owner != null && owner.getPlayer() != null && robot.getPlayer() != null) {
            owner.getPlayer()!!.getAllCompagnons().remove(robot.getPlayer())
        }

        // Después eliminación del combatiente corriente, el índice es replacé justo antes el próximo combatiente real.
        if (wasCurrent) {
            this.setCurPlayer(orderIndex - 1)
        } else if (orderIndex >= 0 && this.getCurPlayer() > orderIndex) {
            this.setCurPlayer(this.getCurPlayer() - 1)
        }

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, (robot.getId()).toString() + "", this.getGTL())
    }

    private fun ResetControl(current: Fighter) {
        if (ModernInvocationControl.isMandatory(current)) {
            resetMandatoryInvocationControl(current)
            return
        }
        if (current != null ) {
            var MasterFighter: Fighter? = null
            if (current.getPlayer() != null) {
                val ToEndTrun = current.getPlayer()
                // Si el aquel que juega actualmente es una invo
                if (current.isInvocation()) {
                    // Se recupera su invocateur
                    val Invocateur = current.getInvocator()!!.getPlayer()
                    // Si el invocateur es lui mismo controllé por un maestro
                    if (Invocateur!!.getSlaveLeader() != null) {
                        if ((current.isControllable() || Invocateur.getSlaveLeader()!!.controleinvo || Invocateur.controleinvo) && Invocateur.getSlaveLeader()!!.getFight() != null) {
                            //RAF porque por el control
                            MasterFighter = this.getFighterByPerso(Invocateur.getSlaveLeader()!!)
                            if(MasterFighter!= null) {
                                ResetOneWindow(MasterFighter, Invocateur.getSlaveLeader()!!, false)
                                restoreControllableInvocationOwner(Invocateur.getSlaveLeader(), MasterFighter)
                            }
                        }
                    } else {
                        // Si no Se procède a el envía de stats de el invocateur
                        if ((current.isControllable() || Invocateur.controleinvo) && Invocateur.getFight() != null) {
                            //RAF porque por el control
                            MasterFighter = this.getFighterByPerso(Invocateur)
                            if(MasterFighter!= null) {
                                ResetOneWindow(MasterFighter, Invocateur, false)
                                restoreControllableInvocationOwner(Invocateur, MasterFighter)
                            }
                        }
                    }

                } else {
                    // Se resetea un jugador controllé por un maestro
                    if (ToEndTrun!!.getSlaveLeader() != null) {
                        if (ToEndTrun.getSlaveLeader()!!.oneWindows && ToEndTrun.getSlaveLeader()!!.getFight() != null) {
                            //RAF porque por el control
                            MasterFighter = this.getFighterByPerso(ToEndTrun.getSlaveLeader()!!)
                            if(MasterFighter!= null) {
                                ResetOneWindow(MasterFighter, ToEndTrun.getSlaveLeader()!!, false)
                                restoreControllableInvocationOwner(ToEndTrun.getSlaveLeader(), MasterFighter)
                            }
                        }
                    }
                }
            }
        }
    }

    /**
     * Restaura explícitamente el identité local y la barra de hechizos después del turno
     * de una invocación contrôlable persistante (Grimace, Roquet, compañero).
     */
    private fun restoreControllableInvocationOwner(controller: Player?, controllerFighter: Fighter?) {
        if (controller == null || controllerFighter == null) return
        SocketManager.GAME_SEND_Aa_TURN_LIDER(controller, controller)
        SocketManager.GAME_SEND_SL_LISTE_SORTS(controller)
        SocketManager.GAME_SEND_SL_LISTE(controllerFighter)
    }

    private fun newTurn(current: Fighter?) {
        var current = current
        // Si envenenado (Crear una función applyEndTurnbuff si de otros efectos existen)
        if(current == null){
            current = getFighterByOrdreJeu()
        }

        if (current != null) {
            RoublardBombManager.INSTANCE.onTurnEnd(this, current)
            EliotropeRuntimeCatalog.onTurnEnd(this,current)
            feature.modernclass.combat.HuppermagePortalRuntime.onTurnEnd(this,current)
            FrigostRuntime.INSTANCE.onTurnEnd(this, current)
        }

        try {

            // Entonces sí pero no a gestionado en una función a parte (Veneno PA a la fin del turno)
            // Faudrait hacer una lista de EndTurnBuff mismo si je no sé si y'en a de otro
            for (SE in current!!.getBuffsByEffectID(131)) {
                SE.applyEffect_EndingTurnBuff(this,current)
            }

            // De mismo los Glyph deberé ser gestionado en una función (además los glyph no es al inicio de turno ? ah salvo la blyphe de mierda de blops)
            val glyphs: ArrayList<Glyph> = ArrayList() // Copia del tabla
            glyphs.addAll(getAllGlyphs())
            for (g in glyphs) {
                if (getState() >= Constant.FIGHT_STATE_FINISHED)
                    return
                // Si en el glifo
                if(current == null)
                    break
                val dist = PathFinding.getDistanceBetween(getMap(), current.getCell()!!.getId(), g.cell.getId())
                if (dist <= g.size && g.spell == 476)// 476 a efecto al final de turno, entonces el jugador es en el glifo
                    g.onTrapped(current)
            }

            if(current != null) {
                /*if (current.getPdv() <= 0)
                    onFighterDie(current, getInit0());*/


                if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() && current.getTeam() == 0 || getType() == Constant.FIGHT_TYPE_DOPEUL && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() && current.getTeam() == 0) {
                    for (c in getAllChallenges().entries) {
                        if (c.value == null)
                            continue
                        c.value.onPlayerEndTurn(current)
                    }
                }
                setCurFighterUsedPa()
                setCurFighterUsedPm()
                setCurFighterPa(current.getTotalStats().getEffect(EffectConstant.STATS_ADD_PA))
                setCurFighterPm(current.getTotalStats().getEffect(EffectConstant.STATS_ADD_PM))
                current.refreshEndTurnBuff()
                SteamerTurretManager.INSTANCE.onTurnEnd(this,current)
                if (current.getPlayer() != null) {
                    if (current.getPlayer()!!.isOnline()) {
                        SocketManager.GAME_SEND_STATS_PACKET(current.getPlayer()!!)
                    }
                }
                SocketManager.GAME_SEND_GTR_PACKET_TO_FIGHT(this, 7, current.getId())
            }
            SocketManager.GAME_SEND_GTM_PACKET_TO_FIGHT(this, 7)
            //SocketManager.GAME_SEND_GTU_PACKET_TO_FIGHT(this,7)
            //SocketManager.GAME_SEND_GTR_PACKET_TO_FIGHT(this, 7, current.getId())
            // Las invocaciones temporaires contrôlables su quitadas solo después de la clôture red de su turno.
            RoublardBombManager.INSTANCE.onTurnFinalized(this, current)
            // Temporizador de una segundo é la fin del turno
            this.startTurn()
        }
        catch (e: Exception) {
            log.error("Error en newTurn", e)
            log.info("{}", e.message)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "newTurn error " + e.message + " " + e.localizedMessage)
            this.startTurn()
        }

    }

    fun playerPass(player: Player) {
        val fighter = getFighterByPerso(player)
        if (fighter != null)
            if (fighter.canPlay() && this.getCurAction().isEmpty())
                this.endTurn(false, fighter)
    }

    fun joinFight(perso: Player, guid: Int) {
        val timeRestant = Constant.TIME_START_FIGHT
                - (System.currentTimeMillis() - launchTime)
        var currentJoin: Fighter? = null

        if (perso.isDead().toInt() == 1)
            return
        if (isBegin())
            return
        if (perso.getFight() != null)
            return

        if (getTeam0().containsKey(guid)) {
            val cell = getRandomCell(getStart0())
            if (cell == null)
                return
            if (getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_PVT) {
                var multiIp = false
                for (f in getTeam0().values)
                    if (perso.getAccount().currentIp.compareTo(f.getPlayer()!!.getAccount().currentIp) == 0)
                        multiIp = true
                if (multiIp) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                    return
                }
            }
            if (isOnlyGroup0()) {
                val g = getInit0().getPlayer()!!.getParty()
                if (g != null) {
                    if (!g.getPlayers().contains(perso)) {
                        SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                        return
                    }
                }
            }
            if (getType().toInt() == Constant.FIGHT_TYPE_AGRESSION) {
                if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
                if (getInit0().getPlayer()!!.get_align().toInt() != perso.get_align().toInt()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
            if (getType().toInt() == Constant.FIGHT_TYPE_CONQUETE) {
                if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                    return
                }
                if (getInit0().getPrism()!!.alignement != perso.get_align().toInt().toInt()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                    return
                }
                perso.toggleWings('+')
            }
            if (getGuildId() > -1 && perso.getGuild() != null) {
                if (getGuildId() == perso.getGuild()!!.id) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
            if (isLocked0()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
            if (this.getTeam0().size >= maxplayer || this.start0!!.size == this.getTeam0().size) {
                SocketManager.GAME_SEND_MESSAGE(perso, "Equipe pleine")
                return
            }

            if(this.fightdifficulty >= 1){
                if (this.getTeam0().size >= maxplayer || this.start0!!.size == this.getTeam0().size) {
                    perso.sendMessage("Este combate de dificultad " + fightdifficulty + " no permite más de "+ maxplayer)
                    return
                }
                val tablefighter = this.getTeam0()
                var testclass = 1
                for (fighter in tablefighter.values) {
                    val player = fighter.getPlayer()
                    if(player != null){
                        if(player.getClasse() == perso.getClasse()){
                             testclass++
                        }
                    }
                }
                if(testclass > maxclasse){
                    perso.sendMessage("Este combate de dificultad "+ fightdifficulty + " no permite más de "+ maxclasse+ " veces la misma clase")
                    return
                }
            }

            if (getType() == Constant.FIGHT_TYPE_GLADIATROOL) {
                if (this.getTeam0().size >= maxplayer) {
                    perso.sendMessage("Este combate de gladiatrool no permite más de " + maxplayer + " jugadores")
                    return
                }
                if(!feature.gladiatrool.GladiaRuntime.begin(this,perso)){perso.sendMessage("Gladiatrool : duo ou reprise de salle incompatible.");return;}
            }

            if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
                SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 1, 1, 0, timeRestant, getType())
            else
                SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 0, 1, 0, timeRestant, getType())
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(perso.getGameClient(), getMap().getPlaces(), getSt1())
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, perso.getId().toLong().toString() + "", perso.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
            SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
            val f = Fighter(this, perso)
            currentJoin = f
            f.setTeam(0)
            getTeam0().put(perso.getId(), f)
            perso.setFight(this)
            if(perso != null && perso.lastfightmap == perso.getCurMap().getId().toInt().toInt() && getMap().getCase(perso.lastfightcell!!.getId())!!.getFighters().isEmpty()){
                if(cell != perso.lastfightcell ){
                   f.setCell(getMap().getCase(perso.lastfightcell!!.getId()))
                }
                else{
                    f.setCell(cell)
                }
            }
            else{
                f.setCell(cell)
            }

            f.getCell()!!.addFighter(f)
        } else if (getTeam1().containsKey(guid)) {
            val cell = getRandomCell(getStart1())
            if (cell == null)
                return
            if (getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_PVT) {
                var multiIp = false
                for (f in getTeam1().values)
                    if (perso.getAccount().currentIp.compareTo(f.getPlayer()!!.getAccount().currentIp) == 0)
                        multiIp = true
                if (multiIp) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Imposible unirse a este combate, ¡ya estás en el combate con la misma IP!")
                    return
                }
            }
            if (isOnlyGroup1()) {
                val g = getInit1().getPlayer()!!.getParty()
                if (g != null) {
                    if (!g.getPlayers().contains(perso)) {
                        SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                        return
                    }
                }
            }
            if (getType().toInt() == Constant.FIGHT_TYPE_AGRESSION) {
                if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
                if (getInit1().getPlayer()!!.get_align().toInt() != perso.get_align().toInt()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
            if (getType().toInt() == Constant.FIGHT_TYPE_CONQUETE) {
                if (perso.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                    return
                }
                if (getInit1().getPrism()!!.alignement != perso.get_align().toInt().toInt()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'a', guid)
                    return
                }
                perso.toggleWings('+')
            }
            if (getGuildId() > -1 && perso.getGuild() != null) {
                if (getGuildId() == perso.getGuild()!!.id) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                    return
                }
            }
            if (isLocked1()) {
                SocketManager.GAME_SEND_GA903_ERROR_PACKET(perso.getGameClient(), 'f', guid)
                return
            }
            if (this.getTeam1().size >= maxplayer || this.start1!!.size == this.getTeam0().size)
                return
            if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
                SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 1, 1, 0, 0, getType())
            else
                SocketManager.GAME_SEND_GJK_PACKET(perso, 2, 0, 1, 0, 0, getType())
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(perso.getGameClient(), getMap().getPlaces(), getSt2())
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (perso.getId()).toString() + "", (perso.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, perso.getId().toLong().toString() + "", perso.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(perso.getCurMap(), perso.getId().toLong())
            val f = Fighter(this, perso)
            currentJoin = f
            f.setTeam(1)
            getTeam1().put(perso.getId(), f)
            perso.setFight(this)
            f.setCell(cell)
            f.getCell()!!.addFighter(f)
        }

        demorph(perso)
        if(currentJoin == null) return
        perso.getCurCell()!!.removePlayer(perso)
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(perso.getCurMap(), (if (currentJoin.getTeam() == 0) getInit0() else getInit1()).getId(), currentJoin)
        SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, currentJoin)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), perso)
        if (getCollector() != null) {
            World.world.getGuild(getGuildId()).getPlayers().stream().filter { z -> z.isOnline() }.forEach { z -> 
                Collector.parseAttaque(z, getGuildId())
                Collector.parseDefense(z, getGuildId()) }
        }
        if (getPrism() != null)
            World.world.getOnlinePlayers().stream().filter { z -> z != null }.filter { z -> z.get_align().toInt() == getPrism()!!.alignement }.forEach { z -> Prism.parseAttack(perso) }
    }

    @Synchronized
        private fun joinCollectorFight(player: Player, collector: Int) {
        val cell = getRandomCell(getStart1())
        if (cell == null)
            return

        SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt2())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toLong().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong())
        val f = Fighter(this, player)
        f.setTeam(1)
        getTeam1().put(player.getId(), f)
        player.setFight(this)
        f.setCell(cell)
        f.getCell()!!.addFighter(f)
        player.getCurCell()!!.removePlayer(player)
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(player.getCurMap(), collector, f)
        SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())
    }

    fun joinPrismFight(player: Player, team: Int) {
        val cell = getRandomCell((if (team == 1) this.start1!! else this.start0!!))
        if (cell == null)
            return

        val prismTeam = (if (this.getTeam0().containsKey(this.getPrism()!!.id)) 0 else 1)
        if (prismTeam == team) {
            if (player.get_align().toInt() != this.getPrism()!!.alignement)
                return
        } else {
            if (player.get_align().toInt() == this.getPrism()!!.alignement)
                return
        }

        SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt2())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, (player.getId()).toString() + "", (player.getId()).toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toLong().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), player.getId().toLong())
        val f = Fighter(this, player)
        f.setTeam(team)
        this.getTeam(team + 1).put(player.getId(), f)
        player.setFight(this)
        f.setCell(cell)
        demorph(player)
        f.getCell()!!.addFighter(f)
        player.getCurCell()!!.removePlayer(player)
        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(player.getCurMap(), this.getTeam(team + 1).values.toTypedArray()[0].getId(), f)
        SocketManager.GAME_SEND_FIGHT_PLAYER_JOIN(this, 7, f)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(player, this.getMap().getCases())
    }

    fun setStartedTimerPass(test: Boolean) {
        this.startedTimerPass = test
    }

    fun joinAsSpectator(p: Player) {
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return

        if (!isBegin() || p.getFight() != null) {
            SocketManager.GAME_SEND_Im_PACKET(p, "157")
            return
        }
        if (p.getGroupe() == null) {
            if (!isViewerOk() || getState() != Constant.FIGHT_STATE_ACTIVE) {
                SocketManager.GAME_SEND_Im_PACKET(p, "157")
                return
            }
        }
        demorph(p)
        p.getCurCell()!!.removePlayer(p)
        SocketManager.GAME_SEND_GJK_PACKET(p, getState(), 0, 0, 1, 0, getType())
        SocketManager.GAME_SEND_GS_PACKET(p)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(p.getCurMap(), p.getId().toLong())
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), p)
        SocketManager.GAME_SEND_GAMETURNSTART_PACKET(p, current.getId(), GameplayOptions.getTurnDurationMillis())
        SocketManager.GAME_SEND_GTL_PACKET(p, this)
        getViewer().put(p.getId(), p)
        p.setSpec(true)
        p.setFight(this)
        val all: ArrayList<Fighter> = ArrayList()
        all.addAll(this.getTeam0().values)
        all.addAll(this.getTeam1().values)
        all.stream().filter { f -> f.isHide() }.forEach { f -> SocketManager.GAME_SEND_GA_PACKET(this, p, 150, f.getId().toString() + "", f.getId().toString() + ",4") }
        if (p.getGroupe() == null)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "036;" + p.getName())
        if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_DOPEUL || getType() == Constant.FIGHT_TYPE_GLADIATROOL) && !getAllChallenges().isEmpty()) {
            for (c in getAllChallenges().entries) {
                if (c.value == null)
                    continue
                SocketManager.GAME_SEND_CHALLENGE_PERSO(p, c.value.parseToPacket())
                if (!c.value.loose())
                    c.value.challengeSpecLoose(p)
            }
        }
    }

    fun toggleLockTeam(guid: Int) {
        if (getInit0() != null && getInit0().getId() == guid) {
            setLocked0(!isLocked0())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isLocked0()) '+' else '-', 'A', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isLocked0()) "095" else "096")
        } else if (getInit1() != null && getInit1().getId() == guid) {
            setLocked1(!isLocked1())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isLocked1()) '+' else '-', 'A', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isLocked1()) "095" else "096")
        }
    }

    @Synchronized
        fun toggleLockSpec(player: Player) {
        //If the jugador is one of the initiator
        if (getInit0() != null && getInit0().getId() == player.getId() || getInit1() != null && getInit1().getId() == player.getId()) {
            setViewerOk(!isViewerOk())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isViewerOk()) '+' else '-', 'S', getInit0().getId())
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7,if (isViewerOk()) "039" else "040")
        }

        //Elimina all guys actually spectating
        getViewer().values.forEach { spectator -> 
            if(spectator != null && spectator.getGroupe() == null) {
                SocketManager.GAME_SEND_GV_PACKET(spectator)
                getViewer().remove(spectator.getId())
                spectator.fight = null
                spectator.setSpec(false)
                spectator.setAway(false)
            }
         }
    }

    fun toggleOnlyGroup(guid: Int) {
        if (getInit0() != null && getInit0().getId() == guid) {
            setOnlyGroup0(!isOnlyGroup0())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isOnlyGroup0()) '+' else '-', 'P', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isOnlyGroup0()) "093" else "094")
        } else if (getInit1() != null && getInit1().getId() == guid) {
            setOnlyGroup1(!isOnlyGroup1())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isOnlyGroup1()) '+' else '-', 'P', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isOnlyGroup1()) "095" else "096")
        }
    }

    fun toggleHelp(guid: Int) {
        if (getInit0() != null && getInit0().getId() == guid) {
            setHelp0(!isHelp0())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(),if (isHelp0()) '+' else '-', 'H', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 1,if (isHelp0()) "0103" else "0104")
        } else if (getInit1() != null && getInit1().getId() == guid) {
            setHelp1(!isHelp1())
            SocketManager.GAME_SEND_FIGHT_CHANGE_OPTION_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(),if (isHelp1()) '+' else '-', 'H', guid)
            SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 2,if (isHelp1()) "0103" else "0104")
        }
    }

    fun showCaseToTeam(guid: Int, cellID: Int) {
        val teams = getTeamId(guid) - 1
        if (teams == 4)// Los espectadores no muestran.
            return
        val PWs: ArrayList<GameClient> = ArrayList()
        if (teams == 0) {
            PWs.addAll(getTeam0().entries.stream().filter { e -> e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null }.map { e -> e.value.getPlayer()!!.getGameClient() }.collect(Collectors.toList()))
        } else if (teams == 1) {
            PWs.addAll(getTeam1().entries.stream().filter { e -> e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null }.map { e -> e.value.getPlayer()!!.getGameClient() }.collect(Collectors.toList()))
        }
        SocketManager.GAME_SEND_FIGHT_SHOW_CASE(PWs, guid, cellID)
    }

    private fun showCaseToAll(guid: Int, cellID: Int) {
        val PWs: ArrayList<GameClient> = ArrayList()
        for (e in getTeam0().entries) {
            if (e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null)
                PWs.add(e.value.getPlayer()!!.getGameClient())
        }
        for (e in getTeam1().entries) {
            if (e.value.getPlayer() != null && e.value.getPlayer()!!.getGameClient() != null)
                PWs.add(e.value.getPlayer()!!.getGameClient())
        }
        for (e in getViewer().entries) {
            PWs.add(e.value.getGameClient())
        }
        SocketManager.GAME_SEND_FIGHT_SHOW_CASE(PWs, guid, cellID)
    }

    private fun initOrderPlaying() {
        var j = 0
        var k = 0
        var start0 = 0
        var start1 = 0
        var curMaxIni0 = 0
        var curMaxIni1 = 0
        var curMax0: Fighter? = null
        var curMax1: Fighter? = null
        var team1_ready = false
        var team2_ready = false
        do {
            if (!team1_ready) {
                team1_ready = true
                val team = getTeam0()
                for (entry in team.entries) {
                    if (this.haveFighterInOrdreJeu(entry.value))
                        continue
                    team1_ready = false
                    if (entry.value.getInitiative() >= curMaxIni0) {

                        curMaxIni0 = entry.value.getInitiative()
                        curMax0 = entry.value
                    }
                    if (curMaxIni0 > start0)
                        start0 = curMaxIni0
                }
            }
            if (!team2_ready) {
                team2_ready = true
                for (entry in getTeam1().entries) {
                    if (this.haveFighterInOrdreJeu(entry.value))
                        continue
                    team2_ready = false
                    if (entry.value.getInitiative() >= curMaxIni1) {
                        curMaxIni1 = entry.value.getInitiative()
                        curMax1 = entry.value
                    }
                    if (curMaxIni1 > start1)
                        start1 = curMaxIni1
                }
            }
            if (curMax1 == null && curMax0 == null) {
                return
            }
            if (start0 > start1) {
                if (getFighters(1).size > j) {
                    this.orderPlaying!!.add(curMax0!!)
                    j++
                }
                if (getFighters(2).size > k) {
                    this.orderPlaying!!.add(curMax1!!)
                    k++
                }
            } else {
                if (getFighters(2).size > j) {
                    this.orderPlaying!!.add(curMax1!!)
                    j++
                }
                if (getFighters(1).size > k) {
                    this.orderPlaying!!.add(curMax0!!)
                    k++
                }
            }

            curMaxIni0 = 0
            curMaxIni1 = 0
            curMax0 = null
            curMax1 = null
        }
        while (this.getOrderPlayingSize() != getFighters(3).size)
    }

    fun tryCaC(perso: Player, cellID: Int) {
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return

        val caster = getFighterByPerso(perso)
        if (caster == null)
            return
        if (current.getId() != caster.getId())// Si no es a lui de jugar
            return

        if (current.isInvocation()) {
            try {
                if (current.getPlayer() != null) {
                    val lol = current.getInvocator()
                    if(lol != null) {
                        SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                        lol.getPlayer()!!.sendMessage("Una invocación no puede usar el Cuerpo a Cuerpo")
                    }
                    else {
                        SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                        current.getPlayer()!!.sendMessage("Una invocación no puede usar el Cuerpo a Cuerpo")
                    }
                }
                this.setCurAction("")
            }
            catch (e: Exception){
                log.info("{}", e.message)
            }
            return
        }


        if (!perso.canCac()) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
            endTurn(false, current)
            return
        }
        if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) || getType() == Constant.FIGHT_TYPE_DOPEUL && getAllChallenges().size > 0) {
            for (c in getAllChallenges().entries) {
                if (c.value == null)
                    continue
                c.value.onPlayerCac(current)
            }
        }
        if(!feature.gladiatrool.GladiaRuntime.weaponAllowed(this,caster,cellID)) {
            SocketManager.GAME_SEND_Im_PACKET(perso,"1174");return
        }
        val arenaOrNormalWeapon =feature.gladiatrool.GladiaRuntime.weapon(perso)
        if (arenaOrNormalWeapon == null) {
            tryCastSpell(caster, World.world.getSort(0)!!.getStatsByLevel(1)!!, cellID)
        } else {
            val arme = arenaOrNormalWeapon
            // Piedra de émes = EC
            if (arme.getTemplate().getType() == 83) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
                this.endTurn(false, current)
                return
            }

            val PACost = arme.getTemplate().getPACost()
            if (getCurFighterPa() < PACost) {
                if (current.getPlayer() != null) {
                    val lol = current.getInvocator()
                    if(lol != null) {
                        SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                    }
                    else {
                        SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                    }
                }
                SocketManager.GAME_SEND_Im_PACKET(perso, "1170;" + getCurFighterPa() + "~" + PACost)
                return
            }

            val dist = PathFinding.getDistanceBetween(getMap(), caster.getCell()!!.getId(), cellID)
            val MaxPO = arme.getTemplate().getPOmax()
            val MinPO = arme.getTemplate().getPOmin()
            if (dist < MinPO || dist > MaxPO) {
                if (current.getPlayer() != null) {
                    val lol = current.getInvocator()
                    if(lol != null) {
                        SocketManager.GAME_SEND_GA_PACKET(lol.getPlayer()!!.getGameClient(), "", "0", "", "")
                    }
                    else {
                        SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getGameClient(), "", "0", "", "")
                    }
                }
                SocketManager.GAME_SEND_Im_PACKET(perso, "1171;" + MinPO + "~" + MaxPO + "~" + dist)
                return
            }

            val isEc = arme.getTemplate().getTauxEC() != 0 && Formulas.getRandomValue(1, arme.getTemplate().getTauxEC()) == arme.getTemplate().getTauxEC()
            if (isEc) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 305, perso.getId().toString() + "", "") // Fallo Critique Cac
                if(perso.isGladiaRun()) {
                    setCurFighterPa(getCurFighterPa()-PACost);this.curFighterUsedPa+=PACost
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this,7,102,perso.getId().toString()+"",perso.getId().toString()+",-"+PACost)
                }
                feature.gladiatrool.GladiaFightRules.action(this,caster,null,false,true)
                TimerWaiter.addNext({ this.endTurn(false, current) }, 200, TimeUnit.MILLISECONDS)
            } else {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 303, perso.getId().toString().toString() + "", cellID.toString() + "")
                val isCC = caster.testIfCC(arme.getTemplate().getTauxCC())
                if (isCC) {
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 301, perso.getId().toString() + "", "0")
                }

                // Si el jugador es invisible
                if (caster.isHide())
                    caster.unHide(-1)
                var effets: ArrayList<Effect> = ArrayList()
                if (isCC)
                    effets = arme.getCritEffects()
                else
                    effets = arme.getEffects()
                //ArrayList<Fighter> cibles = PathFinding.getCiblesByZoneByWeapon(this, arme.getTemplate().getType(), getMap().getCase(cellID), caster.getCell().getId())
                val effets2: MutableList<Effect> = ArrayList()
                effets2.addAll(effets)
                val weaponTarget = if (getMap().getCase(cellID) == null)
                        null else getMap().getCase(cellID)!!.getFirstFighter()
                Effect.applyAllEffectFromList(this,effets2,isCC,caster,getMap().getCase(cellID)!!)
                FrigostRuntime.INSTANCE.onWeaponHitResolved(this, caster, weaponTarget!!, cellID)
                feature.gladiatrool.GladiaFightRules.action(this,caster,weaponTarget,isCC,false)
                /* Los armas Cura ya no su gestionadas aquí * 7172 Varita Rhon * 7156 Martillo Ronton * 1355 Arco Hidsad * 7182 Raíz Hécouanone * 7040 Arco de Kuri * 6539 Pala Gicque * 6519 Varita de Kouartz * 8118 Varita del Scarabosse Dorado
                 */
                /*int idArme = arme.getTemplate().getId(), basePdvSoin = 1, pdvSoin
                if (idArme == 7172 || idArme == 7156 || idArme == 1355 || idArme == 7182 || idArme == 7040 || idArme == 6539 || idArme == 6519 || idArme == 8118) {
                    pdvSoin = Constant.getArmeSoin(idArme)
                    if (pdvSoin != -1) {
                        if (isCC) {
                            basePdvSoin = basePdvSoin + arme.getTemplate().getBonusCC()
                            pdvSoin = pdvSoin + arme.getTemplate().getBonusCC()
                        }
                        var intel = perso.getStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getStuffStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getDonsStats().getEffect(EffectConstant.STATS_ADD_INTE) + perso.getBuffsStats().getEffect(EffectConstant.STATS_ADD_INTE)
                        var soins = perso.getStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getStuffStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getDonsStats().getEffect(EffectConstant.STATS_ADD_SOIN) + perso.getBuffsStats().getEffect(EffectConstant.STATS_ADD_SOIN)
                        var minSoin = basePdvSoin * (100 + intel) / 100 + curaciones
                        var maxSoin = pdvSoin * (100 + intel) / 100 + curaciones
                        for (target in cibles) {
                            if (target == null) continue
                            var finalSoin = Formulas.getRandomValue(minSoin, maxSoin)
                            if ((finalSoin + target.getPdv()) > target.getPdvMax())
                                finalSoin = target.getPdvMax() - target.getPdv() // Target

                            target.removePdv(target, -finalSoin)
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 100, target.getId().toString() + "", target.getId().toString() + ",+" + finalSoin)
                        }
                    }
                }*/
                setCurFighterPa(getCurFighterPa() - PACost)
                if(perso.isGladiaRun())this.curFighterUsedPa+=PACost
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, perso.getId().toString() + "", perso.getId().toString() + ",-" + PACost)
                verifIfTeamAllDead()
            }
        }
    }

    @Synchronized
        fun tryCastSpell(fighter: Fighter, spell: SpellGrade, cell: Int): Int {
        val current = this.getFighterByOrdreJeu()
        if (current == null || spell == null  || current != fighter)
            return 10
        val player = fighter.getPlayer()
        val Cell = getMap().getCase(cell)
        // A modern displacement can vacío or reemplaza the clicked celda. Quotas
        // must still identify the entity that was targeted before the efectos.
        val originalResolvedCell = if (Cell==null) null else feature.modernclass.combat.EliotropeSpellProjection.effective(this,fighter,spell,Cell)
        val modernTargetTracking =ModernSpellRegistry.isModernSpell(spell.getSpellID())
                ||spell is feature.modernclass.combat.SteamerTurretSpellGrade
                ||spell is feature.modernclass.combat.RoublabotSpellGrade||originalResolvedCell!=Cell
        val modernOriginalTarget = if (modernTargetTracking && originalResolvedCell != null) originalResolvedCell.getFirstFighter() else null
        val steamerTideSwitch =feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(fighter,spell,Cell)
        if (this.canCastSpell1(fighter, spell, Cell!!, -1)) {
            if (fighter.getPlayer() != null) {

                if(System.currentTimeMillis() - player!!.getGameClient().readyDup < 400){
                    World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"KICK : Tentative de SpeedHack LaunchSpell.",fighter.getPlayer()!! )
                    fighter.getPlayer()!!.kick()
                    return 10
                }

                if (fighter.getInvocator() != null) {
                    SocketManager.GAME_SEND_STATS_PACKET_TO_LEADER(fighter.getPlayer()!!, fighter.getInvocator()!!.getPlayer()!!) // envío de stats del lanzador
                } else {
                    SocketManager.GAME_SEND_STATS_PACKET(fighter.getPlayer()!!) // envío de stats del lanzador
                }
            }

            var valuePA = spell.getPACost()
            // Si se a de stuff que réduise el PA
            if (fighter.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
                val value = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_REM_PA)
                valuePA -= value
            }

            // Si se a de buffs que réduisent los no
            if(fighter.hasBuff(EffectConstant.STATS_SPELL_REM_PA)){
                if(spell.getSpellID() == fighter.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.fixvalue) {
                    val value = fighter.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.args3
                    valuePA -= value
                }
            }

            if(valuePA <= 1)
                valuePA = 1
            // Los poses successives de una mismo bomba aumentan su coste sin modificar el coste de base del hechizo.
            valuePA += RoublardRuntimeCatalog.additionalBombApCost(fighter, spell.getSpellID())
            var paidPA = RoublardRuntimeCatalog.effectivePaidApCost(spell.getSpellID(), valuePA)
            if(steamerTideSwitch){paidPA=0;valuePA=0;}
            this.setCurFighterPa(getCurFighterPa() - paidPA)
            // Le coût nominal reste comptabilisé comme action utilisée ; seul le solde courant bénéficie du remboursement immédiat.
            this.curFighterUsedPa += valuePA
            val isEc = spell.tauxEC != 0 && Formulas.getRandomValue(1, spell.tauxEC) == spell.tauxEC
            if (isEc) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 302, fighter.getId().toString() + "", spell.getSpellID().toString() + "") // envío de  el EC
                feature.gladiatrool.GladiaFightRules.action(this,fighter,null,false,true)
            } else {
                if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE && this.getAllChallenges().size > 0 && !current.isInvocation() && !current.isDouble() && !current.isCollector()) {
                    this.getAllChallenges().values.stream().filter { challenge -> challenge != null }
                            .forEach { challenge -> 
                                challenge.onPlayerAction(current, spell.getSpellID())
                                if (spell.spell.spellID != 0)
                                    challenge.onPlayerSpell(current, spell) }
                }


                val isCC = fighter.testIfCC(spell.tauxCC, spell)
                val modernVisual = ModernSpellVisualRegistry.get(spell.getSpellID())
                val sort = buildSpellVisualPacket(spell, cell, modernVisual)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 300, fighter.getId().toString() + "", sort) // xx lanza el hechizo
                sendSupplementalSpellVisuals(fighter, cell, spell.level, modernVisual)
                if (isCC)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 301, fighter.getId().toString() + "", sort) // CC !
                if (fighter.isHide()) // Si el jugador es invi, se muestra la casilla
                {
                    if (spell.getSpellID() == 0)// Si el coup es Coup de Puño entonces se rehecho apparaitre el personaje
                        fighter.unHide(cell)
                    else
                        showCaseToAll(fighter.getId(), fighter.getCell()!!.getId())
                }
                spell.applySpellEffectToFight(this, fighter, Cell, isCC, false) // se aplica los efectos del hechizo
                val spellTarget = if (Cell == null) null else Cell.getFirstFighter()
                FrigostRuntime.INSTANCE.onSpellHitResolved(this, fighter, spellTarget)
                feature.gladiatrool.GladiaFightRules.action(this,fighter,spellTarget,isCC,false)
            }
            // el cliente  puede continuar sin el envío de este paquete que anuncio el coét en PA
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, fighter.getId().toString() + "", fighter.getId().toString() + ",-" + paidPA)
            if (!isEc && !steamerTideSwitch)
                fighter.addLaunchedSort(if (modernTargetTracking) modernOriginalTarget else Cell.getFirstFighter(), spell, fighter)
            if ((isEc && spell.isEcEndTurn)) {
                TimerWaiter.addNext({ this.setCurAction("") }, 300, TimeUnit.MILLISECONDS)
                if (fighter.getMob() != null || (fighter.isInvocation() && fighter.getPlayer() == null) ) {
                    return 5
                } else {
                    endTurn(false, current)
                    return 5
                }
            }
        } else if (fighter.getMob() != null || (fighter.isInvocation() && fighter.getPlayer() == null) ) {
            TimerWaiter.addNext({ this.setCurAction("") }, 300, TimeUnit.MILLISECONDS)
            return 10
        }

        this.verifIfTeamAllDead()
        TimerWaiter.addNext( {
            this.setCurAction("")
            if (fighter.getPlayer() != null) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 102, fighter.getId().toString() + "", fighter.getId().toString() + ",-0")
            }
        }, 800, TimeUnit.MILLISECONDS)
        return 0
    }

    private fun sendSupplementalSpellVisuals(caster: Fighter, targetCell: Int, spellLevel: Int, visual: SpellVisual?) {
        if (caster == null || caster.getCell() == null || visual == null) return
        val casterCell = caster.getCell()!!.getId()
        if (visual.isPrimaryOnCaster && visual.primaryGfxId > 0) {
            sendSpellVisualEffect(caster.getId(), casterCell, visual.primaryGfxId,
                    visual.primaryDisplayType, visual.animationId, spellLevel)
        }
        for (event in visual.getSupplemental()) {
            if (event == null || event.gfxId <= 0) continue
            sendSpellVisualEffect(caster.getId(),if (event.isCasterCell) casterCell else targetCell,
                    event.gfxId, event.displayType, -1, spellLevel)
        }
    }

    private fun sendSpellVisualEffect(casterId: Int, cellId: Int, gfxId: Int, displayType: Int, animationId: Int, spellLevel: Int) {
        val data = cellId.toString() + "," + gfxId + "," + displayType + "," + animationId + "," + Math.max(1, spellLevel)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 228, java.lang.String.valueOf(casterId), data)
    }

    fun canCastSpell1(caster: Fighter, spell: SpellGrade, cell: GameCase, targetCell: Int): Boolean {
        if(!feature.frigost.quests.QuestCompanionSpells.castAllowed(this,caster,spell,cell))return false
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return false
        val casterCell = if (targetCell <= -1) caster.getCell()!!.getId() else targetCell
        val player = caster.getPlayer()
        if (spell == null) {
            if (player != null) {
                SocketManager.GAME_SEND_GA_CLEAR_PACKET_TO_FIGHT(this, 7)
                SocketManager.GAME_SEND_Im_PACKET(player, "1169")
                SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 0, player.getId())
            }
            return false
        }

         if (current.getId() != caster.getId()) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1175")
            return false
        }
        var usedPA: Int = 0
        if (caster.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
            val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_REM_PA)
            usedPA = spell.getPACost() - modi
        } else {
            usedPA = spell.getPACost()
        }

        if(caster.hasBuff(EffectConstant.STATS_SPELL_REM_PA)){
            if(spell.getSpellID() == caster.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.fixvalue) {
                val value = caster.getBuff(EffectConstant.STATS_SPELL_REM_PA)!!.args3
                usedPA -= value
            }
        }

        if (usedPA <= 1)
            usedPA = 1
        // El control de disponibilité debe usar exactement el mismo coste progressif que el débit real.
        usedPA += RoublardRuntimeCatalog.additionalBombApCost(caster, spell.getSpellID())
        if(feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(caster,spell,cell))usedPA=0
        if (getCurFighterPa() < usedPA) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1175;" + getCurFighterPa() + "~" + usedPA)
            return false
        }

        if(!feature.gladiatrool.GladiaSpells.requiredStates(spell,caster))return false
        if(spell.stateRequire != -1) {
            if (!caster.haveState(spell.stateRequire)) {
                if (player != null)
                    SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
                return false
            }
        }

        if (!FrigostSpellConditionRegistry.hasRequiredStates(caster, spell)) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
            return false
        }

        for (stateId in spell.statesForbidden!!) {
            if (caster.haveState(stateId)) {
                if (player != null)
                    SocketManager.GAME_SEND_Im_PACKET(player, "1175;")
                return false
            }
        }

        if (cell == null) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1172")
            return false
        }

        if(spell is feature.modernclass.combat.SteamerTurretSpellGrade && !(spell as feature.modernclass.combat.SteamerTurretSpellGrade).canTarget(this,caster,cell))return false
        if(spell is feature.modernclass.combat.RoublabotSpellGrade && !(spell as feature.modernclass.combat.RoublabotSpellGrade).canTarget(this,caster,cell))return false
        if(!feature.modernclass.combat.EliotropeSpellProjection.allowed(this,caster,spell,cell))return false
        val resolvedTargetCell =feature.modernclass.combat.EliotropeSpellProjection.effective(this,caster,spell,cell)
        if (ModernSpellRegistry.isModernSpell(spell.getSpellID()) && !ModernSpellRegistry.canCast(caster, spell.getSpellID(), resolvedTargetCell)) {
            if (player != null) {
                player.sendMessage("<b>Clase moderna :</b> las condiciones específicas de este hechizo no se cumplen.")
            }
            return false
        }

        if(!feature.modernclass.ModernCastPolicy.allows(this,caster,spell,cell,casterCell))return false
        if (caster.getType() == 1 && player!!.getObjectsClassSpell().containsKey(spell.getSpellID())) {
            val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_LINE_LAUNCH)
            val modif = modi >= 1
            if (spell.isLineLaunch && !modif && !feature.modernclass.ModernCastPolicy.acceptsNativeLine(spell,getMap().getCase(casterCell),cell) && !PathFinding.casesAreInSameLine(getMap(), casterCell, cell.getId(), 'z', 70)) {
                SocketManager.GAME_SEND_Im_PACKET(player, "1173")
                return false
            }


        } else if (spell.isLineLaunch && !feature.modernclass.ModernCastPolicy.acceptsNativeLine(spell,getMap().getCase(casterCell),cell) && !PathFinding.casesAreInSameLine(getMap(), casterCell, cell.getId(), 'z', 70)) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1173")
            return false
        }

        val dir = PathFinding.getDirBetweenTwoCase(casterCell, cell.getId(), getMap(), true)
        if (spell.getSpellID() == 67) {
            if (PathFinding.checkLoS(getMap(), PathFinding.GetCaseIDFromDirrection(casterCell, dir, getMap(), true), cell.getId(), null, true)) {
                if (player != null) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                }
                return false
            }
        }

        if (caster.getType() == 1 && player != null) {
            if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
                val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_LOS)
                val modif = modi >= 1
                if ( feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !modif && !PathFinding.checkView(getMap(), casterCell, cell.getId()) ) {
                //if ( spell.hasLDV() && !modif && !PathFinding.checkLoS(getMap(), casterCell, cell.getId(), caster, false)) {
                    if(caster.isInvocation()){
                        if(caster.getInvocator()!!.getPlayer()!!.getSlaveLeader() != null){
                            SocketManager.GAME_SEND_Im_PACKET(caster.getInvocator()!!.getPlayer()!!.getSlaveLeader()!!, "1174")
                        }
                        SocketManager.GAME_SEND_Im_PACKET(caster.getInvocator()!!.getPlayer()!!, "1174")
                    }
                    else{
                        if(player.getSlaveLeader() != null){
                            SocketManager.GAME_SEND_Im_PACKET(player.getSlaveLeader()!!, "1174")
                        }
                        SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                    }
                    SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                    return false
                }
            }
            else{
                if (feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !PathFinding.checkView(getMap(), casterCell, cell.getId())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "1174")
                    return false
                }
            }
        }
        else if (feature.modernclass.ModernCastPolicy.requiresLOS(caster,spell,resolvedTargetCell!!) && !PathFinding.checkView(getMap(), casterCell, cell.getId())) {
            if (player != null) {
                SocketManager.GAME_SEND_Im_PACKET(player, "1174")
            }
            return false
        }

        var dist = PathFinding.getDistanceBetween(getMap(), casterCell, cell.getId())
        dist=feature.modernclass.ModernCastPolicy.distance(spell,getMap().getCase(casterCell)!!,cell,dist)
        var maxAlc = feature.modernclass.ModernCastPolicy.maximum(caster,spell,resolvedTargetCell)
        val minAlc = spell.minPO
        // + llevado
        if (caster.getType() == 1 && player != null) {
            if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
                val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_ADD_PO)
                maxAlc = maxAlc + modi
            }
        }

        // llevado modificable
        if (caster.getType() == 1 && player != null) {
            if(player.getObjectsClassSpell().containsKey(spell.getSpellID())) {
                val modi = player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_PO_MODIF)
                val modif = modi == 1
                if (spell.isModifPO || modif) {
                    maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
                    if (maxAlc <= minAlc)
                        maxAlc = minAlc + 1
                }
            }
            else{
                    if (spell.isModifPO) {
                        maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
                        if (maxAlc <= minAlc)
                            maxAlc = minAlc + 1
                    }
            }
        } else if (spell.isModifPO) {
            maxAlc += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PO)
            if (maxAlc <= minAlc)
                maxAlc = minAlc + 1
        }

        // A cast through the placed Lanza uses a fixed mapwide fuente branch,
        // not the normal alcance modified by equipment or alcance-derrota efectos.
        if (feature.modernclass.ModernCastPolicy.isFixedRemoteRange(caster,spell,resolvedTargetCell)) maxAlc=63
        if (maxAlc < minAlc)
            maxAlc = minAlc
        if (dist < minAlc || dist > maxAlc) {
            if (player != null)
                SocketManager.GAME_SEND_Im_PACKET(player, "1171;" + minAlc + "~" + maxAlc + "~" + dist)
            return false
        }

        if (!LaunchedSpell.cooldownGood(caster, spell.getSpellID())) {
            return false
        }
        if(feature.modernclass.combat.SteamerPortalSupport.isTideSwitch(caster,spell,cell))return true
        var numLunch = spell.maxLaunchbyTurn
        numLunch += ModernSpellRegistry.additionalCasts(caster, spell.getSpellID())
        if (caster.getType() == 1 && player != null)
            if(player.getObjectsClassSpell().containsKey(spell.getSpellID()))
                numLunch += player.getValueOfClassObject(spell.getSpellID(), 290)
        if(caster.hasBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)){
            if(spell.getSpellID() == caster.getBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)!!.fixvalue) {
                val value = caster.getBuff(EffectConstant.STATS_SPELL_ADD_LAUNCH)!!.args3
                numLunch += value
            }
        }

        if (!LaunchedSpell.hasRemainingLaunches(numLunch, LaunchedSpell.getNbLaunch(caster, spell.getSpellID()))) {
            return false
        }
        val t = resolvedTargetCell.getFirstFighter()
        var numLunchT = spell.getMaxLaunchByTarget()
        if (caster.getType() == 1 && player != null)
            if(player.getObjectsClassSpell().containsKey(spell.getSpellID()))
                numLunchT += player.getValueOfClassObject(spell.getSpellID(), EffectConstant.STATS_SPELL_ADD_PER_TARGET)
        return LaunchedSpell.hasRemainingLaunches(numLunchT,
                LaunchedSpell.getNbLaunchTarget(caster, t, spell.getSpellID()))
    }

    fun getEnnemiesAroundPlayerCac(fighter: Fighter): ArrayList<Fighter> {
        val ennemiesAround: ArrayList<Fighter> = ArrayList()
        val ennemies = this.getTeam(fighter.getOtherTeam())
        for (ennemie in ennemies.values) {
            if(PathFinding.isCacTo(this.getMap(), fighter.getCell()!!.getId(), ennemie.getCell()!!.getId()))
            {
                ennemiesAround.add(ennemie)
            }
        }
        return ennemiesAround
    }

    fun onFighterDeplace(fighter: Fighter, GA: GameAction): Boolean {
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return false
        val path = GA.args
        if (path.equals(""))
            return false
        if (this.getOrderPlayingSize() <= getCurPlayer())
            return false
        if (current.getId() != fighter.getId() || this.getState() != Constant.FIGHT_STATE_ACTIVE)
            return false
        val targetTacle = PathFinding.getEnemyAround(fighter.getCell()!!.getId(), getMap(), this)
        this.setCurAction("deplace")
        if (targetTacle != null && !fighter.haveState(6) && !fighter.haveState(8) && !fighter.haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNTACKLABLE)) {
            val esquive = Formulas.getTacleChance(fighter, targetTacle)
            val rand = Formulas.getRandomValue(0, 99)
            if (rand > esquive) {
                // El hook Zobal es disparado uniquement cuando el motor histórico a réellement constaté el fallo de tacle.
                ZobalRuntimeCatalog.onTackleFailure(this, fighter, targetTacle)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "104", fighter.getId().toString() + ";", "")
                var pierdePA = getCurFighterPa() * esquive / 100
                if (pierdePA < 0)
                    pierdePA = -pierdePA
                if (getCurFighterPm() < 0)
                    setCurFighterPm(0)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "129", (fighter.getId()).toString() + "", (fighter.getId()).toString() + ",-" + getCurFighterPm())
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "102", fighter.getId().toString() + "", fighter.getId().toString() + ",-" + pierdePA)
                setCurFighterPm(0)
                setCurFighterPa(getCurFighterPa() - pierdePA)
                this.setCurAction("")
                return false
            }
        }
        val pathRef: AtomicReference<String> = AtomicReference(path)
        var nStep = PathFinding.isValidPath(getMap(), fighter.getCell()!!.getId(), pathRef, this, null, -1)
        val newPath = pathRef.get()
        if (nStep > getCurFighterPm() || nStep == -1000) {
            if (fighter.getPlayer() != null) {
                val lol = fighter.getInvocator()
                if(lol != null) {
                    SocketManager.GAME_SEND_GA_PACKET(fighter.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET(fighter.getPlayer()!!.getGameClient(), "", "0", "", "")
                }
            }

            this.setCurAction("")
            return false
        }
        setCurFighterPm(getCurFighterPm() - nStep)
        this.curFighterUsedPm += nStep
        val nextCellID = World.world.getCryptManager().cellCode_To_ID(newPath.substring(newPath.length - 2))
        // los monstruos no han de GAS//GAF
        if (current.getPlayer() != null)
            if(current.getInvocator() != null) {
                SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, current.getInvocator()!!.getId())
            }
        else
            {
                SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, current.getId())
            }

        // Si el jugador no es invisible
        if (!current.isHide()) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, GA.id, "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
        } else {
            if (current.getPlayer() != null) {
                if (current.getPlayer()!!.getSlaveLeader() != null) {
                    if(current.getPlayer()!!.getSlaveLeader()!!.oneWindows){
                        //Se envía también al líder si él en como un.
                        SocketManager.GAME_SEND_GA_PACKET(current.getPlayer()!!.getSlaveLeader()!!.getGameClient(), GA.id.toString() + "", "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
                    }
                }

                // Se envía el ruta que al jugador que se desplaza
                    var out = current.getPlayer()!!.getGameClient()
                    if (current.getInvocator() != null) {
                        if (current.getInvocator()!!.getPlayer()!!.getCurrentCompagnon() != null) {
                            out = current.getInvocator()!!.getPlayer()!!.getGameClient()
                        }
                    }
                    SocketManager.GAME_SEND_GA_PACKET(out, GA.id.toString() + "", "1", current.getId().toString() + "", "a" + World.world.getCryptManager().cellID_To_Code(fighter.getCell()!!.getId()) + newPath)
            }
        }

        // Si llevado
        val po = current.getHoldedBy()
        if (po != null) {
            // si el jugador va mover
            if (nextCellID != po.getCell()!!.getId()) {
                // se quita los estados
                po.setState(EffectConstant.ETAT_PORTEUR, 0)
                current.setState(EffectConstant.ETAT_PORTE, 0)
                // se quita dado vincula los 2 luchadores
                po.setIsHolding(null)
                current.setHoldedBy(null)
                // La nueva casilla será definida más tard en el código. Se
                // envía los paquetes !
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, po.getId().toString() + "", po.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, current.getId().toString() + "", current.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            }
        }

        val previousCellId = current.getCell()!!.getId()
        current.getCell()!!.getFighters().clear()
        current.setCell(getMap().getCase(nextCellID))
        current.getCell()!!.addFighter(current)
        RoublardBombManager.INSTANCE.onFighterMoved(this, current)
        FrigostRuntime.INSTANCE.onMoveResolved(this, current, previousCellId, nextCellID)
        EliotropeRuntimeCatalog.onFighterMoved(this, current)
        feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.refresh(this)
        if (po != null)// méme error que tantét, bug o más de luchador sobria la
            // casilla
            po.getCell()!!.addFighter(po)
        if (nStep < 0) {
            nStep = nStep * (-1)
        }


        setCurAction("GA;129;" + current.getId().toString() + ";" + current.getId().toString() + ",-" + nStep)
        // Si porteur
         val po2 = current.getIsHolding()
        if (po2 != null && current.haveState(EffectConstant.ETAT_PORTEUR) && po2.haveState(EffectConstant.ETAT_PORTE)) {
            // se desplaza el llevado sobria la casilla
            po2.setCell(current.getCell())
        }

        if (fighter.getPlayer() == null) {
            try
            {
                Thread.sleep((400 + 100 * Math.sqrt(nStep.toDouble())).toLong())
            }
            catch (e: Exception)
            {
            }
            this.setWalkingPacket("")
            Trap.doTraps(this, fighter)
            return true
        }

        if ((getType() == Constant.FIGHT_TYPE_PVM) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector() || (getType() == Constant.FIGHT_TYPE_DOPEUL) && (getAllChallenges().size > 0) && !current.isInvocation() && !current.isDouble() && !current.isCollector())
            this.getAllChallenges().values.stream().filter { c -> c != null }.forEach { c -> c.onPlayerMove(fighter) }
        // Si es una invocación controllé
        if(fighter.getInvocator() != null && fighter.getMob() == null)
        {
            fighter.getInvocator()!!.getPlayer()!!.getGameClient().addAction(GA)
            val Leader = fighter.getInvocator()!!.getPlayer()!!.getSlaveLeader()
            if(Leader != null){
               if(Leader.oneWindows){
                    Leader.getGameClient().addAction(GA)
                }
            }
        // SocketManager.GAME_SEND_GM_REFRESH_FIGHTER_IN_FIGHT(this, fighter)
         }
         else { // Si es un personaje controllé
            fighter.getPlayer()!!.getGameClient().addAction(GA)
            val leader = fighter.getPlayer()!!.getSlaveLeader()
            if (leader != null && leader.oneWindows && leader.getFight() == this && leader.getCurrentCompagnon() == fighter && leader.getGameClient() != null) {
                // El maestro debe poder acquitter el mouvement desde su ventana,
                // sin depender del rendu/ACK de la ventana del personaje secondaire.
                leader.getGameClient().addAction(GA)
            }

         }
        return true
    }

    fun setWalkingPacket(walkingPacket: String) {
        this.setCurAction(walkingPacket)
        this.walkingPacket = walkingPacket
    }

    fun onFighterDie(target: Fighter, caster: Fighter) {
        // Modern jugador-backed invocaciones must release their slot exactly once, including recursive muertes.
        if (SteamerTurretManager.INSTANCE.isTurret(target) && target.isDead()) return
        if(Config.INSTANCE.HEROIC) {
            val player = caster.getPlayer()
            val deadPlayer = target.getPlayer()

            if(deadPlayer != null) {
                val type: Byte = if (caster.isMob()) 2.toByte() else if (player === deadPlayer) (-1).toByte() else 1.toByte()
                val id: Long = if (type.toInt() == 1) player!!.getId().toLong() else if (type.toInt() == 2) caster.getMob()!!.template.getId().toLong() else 0
                target.killedBy = Couple<Byte, Long>(type, id)
            }
            if (player != null && target != caster && deadPlayer != null)
                player.increaseTotalKills()
        }

        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return

        target.setIsDead(true)
        feature.modernclass.combat.ForgelancePortalRuntime.onDeath(this,target)
        feature.gladiatrool.GladiaRaval.beginDeath(this,target)
        try {
        if (ModernInvocationControl.isMandatory(target)) {
            resetMandatoryInvocationControl(target)
            val owner = target.getInvocator()!!.getPlayer()
            if (owner != null) owner.getAllCompagnons().remove(target.getPlayer())
            if(feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getPlayer()!!.fight = null
        }
        if (!target.hasLeft() )
            this.getDeadList().put(target.getId(), target)
        RoublardBombManager.INSTANCE.onFighterDeath(this, target, caster)
        ZobalRuntimeCatalog.onFighterDeath(this, target)
        SteamerTurretManager.INSTANCE.onFighterDeath(this, target)
        EliotropeRuntimeCatalog.onFighterDeath(this, target)
        HuppermageRuntimeCatalog.onFighterDeath(this, target)
        PortalModernRuntimeCatalog.onFighterDeath(this, target)
        FrigostRuntime.INSTANCE.onFighterDeath(this, target, caster)
        SocketManager.GAME_SEND_FIGHT_PLAYER_DIE_TO_FIGHT(this, 7, target.getId())
        target.getCell()!!.getFighters().clear() // Elimina todo causait bug si llevado/porteur
        if (target.haveState(EffectConstant.ETAT_PORTEUR)) {
            val f = target.getIsHolding()
            f!!.setCell(f.getCell())
            f.getCell()!!.addFighter(f) // El bug venía por falta de esto, él ni tenía más de firstFighter
            f.setState(EffectConstant.ETAT_PORTE, 0) // Yo añade esto cuando méme para señalar que ellos ya no su en estado llevado/porteur
            target.setState(EffectConstant.ETAT_PORTEUR, 0)
            f.setHoldedBy(null)
            target.setIsHolding(null)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 950, target.getId().toString() + "", target.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        }
        if ((this.getType() == Constant.FIGHT_TYPE_PVM) && (this.getAllChallenges().size > 0) || this.getType() == Constant.FIGHT_TYPE_DOPEUL && this.getAllChallenges().size > 0)
            this.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge.onFighterDie(target) }
        if (target.getTeam() == 0) {
            val team: HashMap<Int, Fighter> = HashMap(this.getTeam0())
            for (entry in team.values) {
                if (entry.getInvocator() == null)
                    continue
                if (entry.getPdv() == 0 || entry.isDead())
                    continue
                if (entry.getInvocator()!!.getId() == target.getId()) {
                    this.onFighterDie(entry, caster)
                    try {
                        if(this.getOrderPlaying() != null) {
                            val index = this.getOrderPlaying().indexOf(entry)
                            if (index != -1)
                                this.getOrderPlaying().removeAt(index)
                        }
                        if (this.getTeam0().containsKey(entry.getId()))
                            this.getTeam0().remove(entry.getId())
                        else if (this.getTeam1().containsKey(entry.getId()))
                            this.getTeam1().remove(entry.getId())
                    } catch (e: Exception) {
                        if (Logging.USE_LOG)
                            Logging.getInstance().write("Error", "onFighterDie error" + e.message)
                        log.error("Error en onFighterDie", e)
                    }
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", this.getGTL())
                }
            }
        } else if (target.getTeam() == 1) {
            val team: HashMap<Int, Fighter> = HashMap(this.getTeam1())
            for (fighter in team.values) {
                if (fighter.getInvocator() == null)
                    continue
                if (fighter.getPdv() == 0 || fighter.isDead())
                    continue
                if (fighter.getInvocator()!!.getId() == target.getId()) {// si él a sido invocado por el jugador muerte
                    fighter.setLevelUp(true)
                    this.onFighterDie(fighter, caster)
                    if (this.getOrderPlaying() != null && !this.getOrderPlaying().isEmpty()) {
                        try {
                            val index = this.getOrderPlaying().indexOf(fighter)
                            if (index != -1)
                                this.getOrderPlaying().removeAt(index)
                        } catch (e: Exception) {
                            log.error("Error en onFighterDie", e)
                            if (Logging.USE_LOG)
                                Logging.getInstance().write("Error", "onFighterDie2 error" + e.message)
                        }
                    }
                    if (this.getTeam0().containsKey(fighter.getId()))
                        this.getTeam0().remove(fighter.getId())
                    else if (this.getTeam1().containsKey(fighter.getId()))
                        this.getTeam1().remove(fighter.getId())
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", getGTL())
                }
            }
        }

        if (target.getMob() != null || SteamerTurretManager.INSTANCE.isTurret(target)) {
            try {
                if (target.isInvocation() && !target.isStatique) {
                    if(!SteamerTurretManager.INSTANCE.isTurret(target)&&!feature.frigost.quests.QuestAllies.isSupport(target)&&!feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getInvocator()!!.nbrInvoc--
                    // Él ya no puede jugar, y es muerte se vuelve al jugador
                    // précedent para que el startTurn pasada al siguiente TODO : Pq se reviendrai al anterior ?
                    if (!target.canPlay() && current.getId() == target.getId()) {
                        //this.setCurPlayer(getCurPlayer() - 1)
                        this.setCurAction("")
                        this.endTurn(false, current)
                    }
                    // Él puede jugar, y es muerte entonces se pasada su turno
                    // para que el otro juega, luego se el elimina de el índice
                    // sin problémes
                    if (target.canPlay() && current.getId() == target.getId()) {
                        this.setCurAction("")
                        this.endTurn(false, current)
                    }
                    if (this.getOrderPlaying() != null && !this.getOrderPlaying().isEmpty()) {
                        val index = this.getOrderPlaying().indexOf(target)
                        // Si el jugador corriente a un índice más élevé, se el
                        // disminuye para evitar el outOfBound
                        if (index != -1) {
                            if (getCurPlayer() > index && getCurPlayer() > 0)
                                this.setCurPlayer(getCurPlayer() - 1)
                            this.getOrderPlaying().removeAt(index)
                        }

                        if (this.getCurPlayer() < 0)
                            return
                        if (this.getTeam0().containsKey(target.getId()))
                            this.getTeam0().remove(target.getId())
                        else if (this.getTeam1().containsKey(target.getId()))
                            this.getTeam1().remove(target.getId())
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 999, target.getId().toString() + "", this.getGTL())
                    }
                }
            } catch (e: Exception) {
                if (Logging.USE_LOG)
                    Logging.getInstance().write("Error", "onFighterDie3 error" + e.message)
                log.error("Error en onFighterDie", e)
            }
        }
        else if(target.isControllable())
        {
            if(!feature.frigost.quests.QuestCompanionCombat.isCompanion(target))target.getInvocator()!!.nbrInvoc--
        }
        if ((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_DOPEUL) && getAllChallenges().size > 0)
            this.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge.onMobDie(target, caster) }
        ArrayList(this.getAllGlyphs()).stream().filter { glyph -> glyph.caster.getId() == target.getId() }.forEach { glyph -> 
            //SocketManager.GAME_SEND_GDZ_PACKET_TO_FIGHT(this, 7, "-", glyph.getCell().getId(), glyph.getSize(), 4)
            //SocketManager.GAME_SEND_GDC_PACKET_TO_FIGHT(this, 7, glyph.getCell().getId())
            glyph.disappear()
            this.getAllGlyphs().remove(glyph) }
        ArrayList(this.getAllTraps()).stream().filter { trap -> trap.caster.getId() == target.getId() }.forEach { trap -> 
            trap.desappear()
            this.getAllTraps().remove(trap) }
        if (target.canPlay() && current.getId() == target.getId() && !current.hasLeft()) // java.lang.NullPointerException
            this.endTurn(false, target)
        if (target.isCollector()) {// El recaudador vengo de morir se pone fin al
            this.getFighters(target.getTeam2()).stream().filter { f -> !f.isDead() }.forEach { f -> 
                this.onFighterDie(f, target)
                this.verifIfTeamAllDead() }
        }
        if (target.isPrisme()) {
            this.getFighters(target.getTeam2()).stream().filter { f -> !f.isDead() }.forEach { f -> 
                this.onFighterDie(f, target)
                this.verifIfTeamAllDead() }
        }

        for (fighter in getFighters(3)) {
            val newBuffs: ArrayList<Effect> = ArrayList()
            for (entry in fighter.getFightBuff()) {
                when ((entry.getSpell()).toInt()) {
                    431, 433, 437, 441, 443 -> {
                        newBuffs.add(entry)
                        continue
                    }
                }
                if (entry.caster!!.getId() != target.getId())
                    newBuffs.add(entry)
            }
            fighter.getFightBuff().clear()
            fighter.getFightBuff().addAll(newBuffs)
        }
        feature.gladiatrool.GladiaRaval.finishedDeath(this,target)
        SocketManager.GAME_SEND_GTL_PACKET_TO_FIGHT(this, 7)
        this.verifIfTeamAllDead()
        } finally { feature.gladiatrool.GladiaRaval.releaseDeath(this,target); }
    }

    fun getFighters(teams: Int): ArrayList<Fighter> {// Entre 0 et 7, binaire([spec][t2][t1]).
        var teams = teams
        val fighters: ArrayList<Fighter> = ArrayList()
        if (teams - 4 >= 0) {
            fighters.addAll(ArrayList(this.getViewer().values).stream().filter { player -> player != null }.map { player -> Fighter(this, player) }.collect(Collectors.toList()))
            teams -= 4
        }
        if (teams - 2 >= 0) {
            ArrayList(this.getTeam1().values).stream().filter { fighter -> fighter != null }.forEach(fighters::add)
            teams -= 2
        }
        if (teams - 1 >= 0)
            ArrayList(this.getTeam0().values).stream().filter { fighter -> fighter != null }.forEach(fighters::add)
        return fighters
    }

    fun getFighters2(teams: Int): ArrayList<Fighter> {
        val fighters: ArrayList<Fighter> = ArrayList()
        if (teams == 0)
            fighters.addAll(getViewer().entries.stream().map { entry -> Fighter(this, entry.value) }.collect(Collectors.toList()))
        if (teams == 2)
            fighters.addAll(getTeam1().entries.stream().map({ it.value }).collect(Collectors.toList()))
        if (teams == 1)
            fighters.addAll(getTeam0().entries.stream().map({ it.value }).collect(Collectors.toList()))
        return fighters
    }

    fun getFighterByPerso(player: Player): Fighter? {
        var fighter: Fighter? = null
        if (this.getTeam0().get(player.getId()) != null)
            fighter = this.getTeam0().get(player.getId())
        if (this.getTeam1().get(player.getId()) != null)
            fighter = this.getTeam1().get(player.getId())
        return World.uncheckedCast(fighter)
    }

    private fun getSpecificCell(cell2: GameCase): GameCase? {
        var cell: GameCase? = null
        var limit = 0
        do {
            cell = cell2
            limit++
        }
        while ((cell == null || !cell.getFighters().isEmpty()) && limit < 80)
        if (limit == 80) {
            return null
        }
        return cell
    }

    private fun getRandomCell(cells: MutableList<GameCase>): GameCase? {
        var cell: GameCase? = null
        if (cells.isEmpty())
            return null
        var limit = 0
        do {
            val id = Formulas.random.nextInt(cells.size)
            cell = cells.get(id)
            limit++
        }
        while ((cell == null || !cell.getFighters().isEmpty()) && limit < 80)
        if (limit == 80) {
            return null
        }
        return cell
    }

    @Synchronized
        fun exchangePlace(perso: Player, cell: Int) {
        if (perso == null || perso.getFight() != this || getState() != 2) return
        val fighter = getFighterByPerso(perso)
        if (fighter == null || fighter.getCell() == null || getMap().getCase(cell) == null) return
        val team = fighter.getTeam()
        if (collector != null && this.collectorProtect && collector!!.defenserId != null && !collector!!.defenserId.containsValue(perso))
            return
        var valid1 = false
        var valid2 = false

        for (a in 0 until getStart0().size)
            if (getStart0().get(a).getId() == cell)
                valid1 = true
        for (a in 0 until getStart1().size)
            if (getStart1().get(a).getId() == cell)
                valid2 = true
        if (getState() != 2 || isOccuped(cell) || perso.isReady() || (team == 0 && !valid1) || (team == 1 && !valid2))
            return
        fighter.getCell()!!.getFighters().clear()
        fighter.setCell(getMap().getCase(cell))
        getMap().getCase(cell)!!.addFighter(fighter)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), perso.getId(), cell)
    }

    @Synchronized
        fun exchangePlace2(perso: Player, FighterID: Int) {
        if (perso == null || perso.getFight() != this || getState() != 2) return
        val fighter = getFighterByPerso(perso)
        var fightercible = getTeam0().get(FighterID)
        if (fightercible == null) fightercible = getTeam1().get(FighterID)
        if (fighter == null || fightercible == null || fighter == fightercible || fightercible.getPlayer() == null || fightercible.getPlayer()!!.getFight() != this || fighter.getTeam() != fightercible.getTeam() || fighter.getCell() == null || fightercible.getCell() == null) return
        val cell = fightercible.getCell()!!.getId()
        val cell2 = fighter.getCell()!!.getId()
        //println("La cellule voulu :" + cell)
        //println("Le fighter dessus :" + fightercible)
        //println("La celda que tengo :" + cell2)
        val team = fighter.getTeam()
        if (collector != null && this.collectorProtect && collector!!.defenserId != null && !collector!!.defenserId.containsValue(perso))
            return

        var valid1 = false
        var valid2 = false

        for (a in 0 until getStart0().size)
            if (getStart0().get(a).getId() == cell)
                valid1 = true
        for (a in 0 until getStart1().size)
            if (getStart1().get(a).getId() == cell)
                valid2 = true
        if (getState() != 2  || perso.isReady() || fightercible.getPlayer()!!.isReady() || (team == 0 && !valid1) || (team == 1 && !valid2)){
            perso.sendMessage("El jugador no está en tu equipo")
            return
        }

        if(perso.getParty() == null){
            perso.sendMessage("Solo puedes intercambiar los puestos con miembros de tu grupo, que no pareces tener")
            return
        }

        val Players = perso.getParty()!!.getPlayers()
        if (!Players.contains(fightercible.getPlayer())){
            perso.sendMessage("El jugador no está en tu equipo")
            return

        }

        fightercible.getCell()!!.getFighters().clear()
        fighter.getCell()!!.getFighters().clear()
        fightercible.setCell(getMap().getCase(cell2))
        fighter.setCell(getMap().getCase(cell))
        getMap().getCase(cell)!!.addFighter(fighter)
        getMap().getCase(cell2)!!.addFighter(fightercible)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), perso.getId(), cell)
        SocketManager.GAME_SEND_FIGHT_CHANGE_PLACE_PACKET_TO_FIGHT(this, 3, getMap(), fightercible.getPlayer()!!.getId(), cell2)
    }

    /** Placement only; never grant control based on an arbitrary client ID. */
    @Synchronized
        fun moveControlledPreparation(actor: Player, targetId: Int, cell: Int) {
        if (actor == null || getState() != 2 || actor.getFight() != this) return
        val from = getFighterByPerso(actor)
        var target = getTeam0().get(targetId)
        if (target == null) target = getTeam1().get(targetId)
        if (from == null || target == null || target.getPlayer() == null || from.getTeam() != target.getTeam() || actor.isReady()) return
        val controlled = target.getPlayer()
        if (controlled != actor) {
            val leader = if (actor.getSlaveLeader() == null) actor else actor.getSlaveLeader()
            if (leader != controlled && controlled!!.getSlaveLeader() != leader) return
            if (actor.getParty() == null || controlled!!.getParty() != actor.getParty()) return
            if (!actor.isOnline() || !controlled.isOnline() || actor.getAccount() == null || controlled.getAccount() == null || actor.getAccount().currentIp == null || actor.getAccount().currentIp.isEmpty() || !java.util.Objects.equals(actor.getAccount().currentIp, controlled.getAccount().currentIp)) return
        }
        // Reuse the native swap verificaciones (party, equipo, listo estado and arranque celdas).
        // The actor's authority over the dragged luchador was verificado above.
        if (controlled.getFight() != this || controlled.isReady() || target.getCell() == null) return
        if (getMap().getCase(cell) == null) return
        if (isOccuped(cell)) {
            if (getMap().getCase(cell)!!.getFighters().size != 1) return
            val occupant = getMap().getCase(cell)!!.getFighters().get(0)
            if (occupant == target || occupant.getPlayer() == null || controlled.getParty() == null || occupant.getPlayer()!!.getParty() != controlled.getParty()) return
            val starts = if (target.getTeam() == 0) getStart0() else getStart1()
            val sourceCell = target.getCell()!!.getId()
            if (starts.stream().noneMatch { start -> start.getId() == sourceCell }) return
            exchangePlace2(controlled, occupant.getId())
        } else exchangePlace(controlled, cell)
    }

    fun getFighterByID(teams: Int, ID: Int): Fighter? {
        val fighters: ArrayList<Fighter> = ArrayList()
        var fighter: Fighter? = null
        if (teams == 0)
            fighters.addAll(getViewer().entries.stream().map { entry -> Fighter(this, entry.value) }.collect(Collectors.toList()))
        if (teams == 2)
            fighters.addAll(getTeam1().entries.stream().map({ it.value }).collect(Collectors.toList()))
        if (teams == 1)
            fighters.addAll(getTeam0().entries.stream().map({ it.value }).collect(Collectors.toList()))
        for (ok in fighters) {

            if(ok.getId() == ID){
                fighter = ok
                return fighter
            }

        }

        return World.uncheckedCast(fighter)
    }

    fun isOccuped(cell: Int): Boolean {
        return getMap().getCase(cell) == null || getMap().getCase(cell)!!.getFighters().size > 0
    }

    fun getNextLowerFighterGuid(): Int {
        return nextId--
    }

    fun addFighterInTeam(f: Fighter, team: Int) {
        if (team == 0)
            getTeam0().put(f.getId(), f)
        else if (team == 1)
            getTeam1().put(f.getId(), f)
    }

    private fun addChevalier() {
        var groupData = ""
        var a = 0
        for (F in getTeam0().values) {
            if (F.getPlayer() == null)
                continue
            if (getTeam1().size > getTeam0().size)
                continue
            groupData = groupData + "394," + Constant.getLevelForChevalier(F.getPlayer()!!) + "," + Constant.getLevelForChevalier(F.getPlayer()!!)
            if (a < getTeam0().size - 1)
                groupData = groupData + ";"
            a++
        }
        setMobGroup(Monster.MobGroup(getMapOld().nextObjectId, getInit0().getPlayer()!!.getCurCell()!!.getId(), groupData))
        for (entry in getMobGroup().getMobs().entries) {
            entry.value.setInFightID(entry.key)
            getTeam1().put(entry.key, Fighter(this, entry.value))
        }
        val e: MutableList<MutableMap.MutableEntry<Int, Fighter>> = ArrayList()
        e.addAll(getTeam1().entries)
        for (entry in e) {
            if (entry.value.getPlayer() != null)
                continue
            val f = entry.value
            val cell = getRandomCell(getStart1())
            if (cell == null) {
                getTeam1().remove(f.getId())
            } else {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, f.getId().toString() + "", f.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
                f.setCell(cell)
                f.getCell()!!.addFighter(f)
                f.setTeam(1)
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit0().getPlayer()!!.getCurMap(), getMobGroup().getId(), entry.value)
                SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_MAP(getInit1().getPlayer()!!.getCurMap(), getMobGroup().getId(), entry.value)
            }
        }
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, getMap())
    }

    fun playerDisconnect(player: Player, verif: Boolean): Boolean {
        // True si entra en modo desconexión en combate, false si no
        if(this.getState() == Constant.FIGHT_STATE_INIT || this.getState() == Constant.FIGHT_STATE_PLACE) {
            player.setReady(true)
            player.getFight().verifIfAllReady()
            SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(this, 3, player.getId(), true)
            return true
        }

        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return false
        val f = getFighterByPerso(player)
        if (f == null)
            return false
        if(player.start != null) {
            this.endFight(true)
            return true
        }

        if (getState() == Constant.FIGHT_STATE_INIT || getState() == Constant.FIGHT_STATE_FINISHED) {
            if (!verif)
                leftFight(player, null)
            return false
        }
        if (f.getNbrDisconnection() >= 5) {
            if (!verif) {
                leftFight(player, null)
                for (e in this.getFighters(7)) {
                    if (e.getPlayer() == null || !e.getPlayer()!!.isOnline())
                        continue
                    SocketManager.GAME_SEND_MESSAGE(e.getPlayer()!!, f.getPacketsName().toString() + " se ha desconectado más de 5 veces en el mismo combate, hemos decidido hacerle abandonar.", "A00000")
                }
            }
            return false
        }
        if (!verif) {
            if (!isBegin()) {
                player.setReady(true)
                player.getFight().verifIfAllReady()
                SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(player.getFight(), 3, player.getId(), true)
            }
        }
        if (!verif) {
            if (!player.getFight().getFighterByPerso(player)!!.isDeconnected())
                SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "1182;" + f.getPacketsName().toString() + "~20")
            f.Disconnect()
        }
        if (current.getId() == f.getId())
            endTurn(false, current)
        return true
    }

    fun playerReconnect(player: Player): Boolean {
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return false
        val f = getFighterByPerso(player)
        if (f == null)
            return false
        if (getState() == Constant.FIGHT_STATE_INIT)
            return false
        f.Reconnect()
        if (getState() == Constant.FIGHT_STATE_FINISHED)
            return false
        // Si combate en patios se envíos de im
        val all: ArrayList<Fighter> = ArrayList()
        all.addAll(this.getTeam0().values)
        all.addAll(this.getTeam1().values)
        all.stream().filter { fighter -> fighter != null && fighter.isHide() }.forEach { f1 -> SocketManager.GAME_SEND_GA_PACKET(this, player, 150, f1.getId().toString() + "", f1.getId().toString() + ",4") }
        SocketManager.GAME_SEND_Im_PACKET_TO_FIGHT(this, 7, "1184;" + f.getPacketsName())
        if (getState() == Constant.FIGHT_STATE_ACTIVE)
            SocketManager.GAME_SEND_GJK_PACKET(player, getState(), 0, 0, 0, 0, getType()) // Join Fight => getState(), pas d'anulation...
        else {
            if (getType() == Constant.FIGHT_TYPE_CHALLENGE)
                SocketManager.GAME_SEND_GJK_PACKET(player, 2, 1, 1, 0, 0, getType())
            else
                SocketManager.GAME_SEND_GJK_PACKET(player, 2, 0, 1, 0, 0, getType())
        }

        SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, getMap(), (if (f.getTeam() == 0) getInit0() else getInit1()).getId(), f) // Indication de la equipo
        SocketManager.GAME_SEND_STATS_PACKET(player)
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS(this, getMap(), player)
        // Las celdas de muro su un estado servidor persistant : ellas su retransmises al jugador después de la reconstruction de combatientes.
        RoublardBombManager.INSTANCE.syncWallVisualsToPlayer(this, player)
        if (getState() == Constant.FIGHT_STATE_PLACE) {
            SocketManager.GAME_SEND_FIGHT_PLACES_PACKET(player.getGameClient(), getMap().getPlaces(), getSt1())
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, player.getId().toString() + "", player.getId().toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        } else {
            SocketManager.GAME_SEND_GS_PACKET(player) // Inicio del juego
            SocketManager.GAME_SEND_GTL_PACKET(player, this) // Lista de turnos
            SocketManager.GAME_SEND_GAMETURNSTART_PACKET(player, current.getId(), (System.currentTimeMillis() - launchTime).toInt())
            if (this.getType() == Constant.FIGHT_TYPE_PVM || this.getType() == Constant.FIGHT_TYPE_DOPEUL && this.getAllChallenges().size > 0) {
                this.getAllChallenges().values.stream().filter { challenge -> challenge != null && !challenge.loose() }
                        .forEach { challenge -> 
                            SocketManager.GAME_SEND_CHALLENGE_PERSO(player, challenge.parseToPacket())
                            if(!challenge.loose())
                                challenge.challengeSpecLoose(player) }
            }
            for (f1 in getFighters(3)) {
                f1.sendState(player)
                f1.rebuff()
            }
        }

        if(current.getPlayer() != null && !(current.hasLeft() || current.isDead() || current.getPlayer()!!.passturn ) ) {
            if(current.isInvocation()) {
                // Control de invocación
                initControlInvoc()
            }
            if (current.getPlayer()!!.getSlaveLeader() != null ) {
                //OneWindow
                initOneWindow()
            }
        }

        return true
    }

    fun verifIfAllReady() {
        var `val` = true
        if (getType() == Constant.FIGHT_TYPE_DOPEUL) {
            for (f in getTeam0().values) {
                if (f == null || f.getPlayer() == null)
                    continue
                val perso = f.getPlayer()
                if (!perso!!.isReady())
                    `val` = false
            }
            if (`val`)
                startFight()
            return
        }

        // Se cambio de método para gusano Si es eso que empechait los reboots.
        if (getType() == Constant.FIGHT_TYPE_PVM || getType()==Constant.FIGHT_TYPE_GLADIATROOL&&feature.gladiatrool.GladiaRuntime.ready()) {
            for (f in getTeam0().values) {
                if (f == null || f.getPlayer() == null)
                    continue
                val perso = f.getPlayer()
                if (!perso!!.isReady())
                    `val` = false
                perso.lastfightmap = perso.getCurMap().getId().toInt().toInt()
                perso.lastfightcell = f.getCell()
            }
        }

        /*for (a in 0 until getTeam0().size) {
            if()
            if (!getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().isReady())
                `val` = false
            getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().lastfightmap = getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().getCurMap().getId()
            getTeam0().get(getTeam0().keys.toTypedArray()[a])!!.getPlayer().lastfightcell = getTeam0().get(getTeam0().keys.toTypedArray()[a]).getCell()
        }*/

        if (getType() != 4 && getType() != 5 && getType() != 7 && getType() != Constant.FIGHT_TYPE_CONQUETE)
            for (a in 0 until getTeam1().size) {
                if(getTeam1()[getTeam1().keys.toTypedArray()[a]]!!.getPlayer() != null)
                    if (!getTeam1()[getTeam1().keys.toTypedArray()[a]]!!.getPlayer()!!.isReady())
                        `val` = false
            }

        if (getType() == 5 || getType() == 2)
            `val` = false
        if (`val`)
            startFight()
    }

    private fun verifyStillInFight(): Boolean {
        for (f in getTeam0().values) {
            if (f.isCollector())
                return false
            if (f.isInvocation() || f.isDead() || f.getPlayer() == null || f.getMob() != null || f.getDouble() != null || f.hasLeft())
                continue
            if (f.getPlayer() != null && f.getPlayer()!!.getFight() != null && f.getPlayer()!!.getFight().getId() == this.getId()) // Si él ya no es en este combate
                return false
        }
        for (f in getTeam1().values) {
            if (f.isCollector())
                return false
            if (f.isInvocation() || f.isDead() || f.getPlayer() == null || f.getMob() != null || f.getDouble() != null || f.hasLeft())
                continue
            if (f.getPlayer() != null && f.getPlayer()!!.getFight() != null && f.getPlayer()!!.getFight().getId() == this.getId()) // Si él ya no es en este combate
                return false
        }
        return true
    }

    fun verifIfTeamIsDead(): Boolean {
        var finish = true
        for (entry in getTeam1().entries) {
            if (entry.value.isInvocation())
                continue
            if (!entry.value.isDead()) {
                finish = false
                break
            }
        }
        return finish
    }

    fun verifIfTeamAllDead() {
        if (getState() >= Constant.FIGHT_STATE_FINISHED)
            return

        var team0 = true
        var team1 = true

        for (fighter in getTeam0().values) {
            if (fighter.isInvocation())
                continue
            if (!fighter.isDead()) {
                team0 = false
                break
            }
        }

        for (fighter in getTeam1().values) {
            if (fighter.isInvocation())
                continue
            if (!fighter.isDead()) {
                team1 = false
                break
            }
        }

        if ((team0 || team1 || verifyStillInFight()) && !finish) {
            this.finish = true
            val copyTeam0: MutableMap<Int, Fighter> = HashMap()
            val copyTeam1: MutableMap<Int, Fighter> = HashMap()
            for (entry in this.getTeam0().entries) {
                if (entry.value.getMob() != null)
                    if (entry.value.getMob()!!.template.getId() == 375)
                        Bandit.getBandits()!!.setPop(false)
                if(!entry.value.isControllable() && !entry.value.isMultiman())
                    copyTeam0.put(entry.key, entry.value)
            }

            for (entry in this.getTeam1().entries) {
                if (entry.value.getMob() != null)
                    if (entry.value.getMob()!!.template.getId() == 375)
                        Bandit.getBandits()!!.setPop(false)
                if(!entry.value.isControllable() && !entry.value.isMultiman())
                    copyTeam1.put(entry.key, entry.value)
            }

            val winners = team0
            val fighters: ArrayList<Fighter> = ArrayList()
            fighters.addAll(copyTeam0.values)
            fighters.addAll(copyTeam1.values)
            if(this.turn != null) {
                this.turn!!.stop()
            }
            this.turn = null
            try {
                var challenges = ""
                if (((getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_GLADIATROOL) && getAllChallenges().size > 0) || (getType() == Constant.FIGHT_TYPE_DOPEUL && getAllChallenges().size > 0)) {
                    for (challenge in getAllChallenges().values) {
                        if (challenge != null) {
                            challenge.fightEnd()
                            challenges += (if (challenges.isEmpty()) challenge.getPacketEndFight() else "," + challenge.getPacketEndFight())
                        }
                    }
                }

                this.setState(Constant.FIGHT_STATE_FINISHED)
                feature.gladiatrool.GladiaRuntime.finished(this,!winners)
                RoublardBombManager.INSTANCE.cleanup(this)
                ZobalRuntimeCatalog.cleanupFight(this)
                SteamerTurretManager.INSTANCE.cleanup(this)
                EliotropeRuntimeCatalog.cleanupFight(this)
                HuppermageRuntimeCatalog.cleanupFight(this)
                PortalMechanicStateManager.INSTANCE.cleanupFight(this)
                feature.modernclass.combat.ForgelancePortalRuntime.cleanup(this)
                FrigostRuntime.INSTANCE.cleanup(this)
                val winTeam: ArrayList<Fighter> = ArrayList()
                val looseTeam: ArrayList<Fighter> = ArrayList()
                if (winners) {
                    looseTeam.addAll(copyTeam0.values)
                    winTeam.addAll(copyTeam1.values)
                } else {
                    winTeam.addAll(copyTeam0.values)
                    looseTeam.addAll(copyTeam1.values)
                }

                if ( (Constant.FIGHT_TYPE_PVM == this.getType() || (Constant.FIGHT_TYPE_GLADIATROOL == this.getType() && !feature.gladiatrool.GladiaRuntime.enabled())) && this.getMapOld().hasEndFightAction(this.getType()) ) {


                    for (fighter in winTeam) {
                        val player = fighter.getPlayer()
                        if (player == null)
                            continue
                        if(player.isMultiman())
                        {
                            continue
                        }
                        player.fight = null
                        if (fighter.isDeconnected()) {
                            player.setNeededEndFight(this.getType(), this.getMobGroup())
                            player.getCurMap().applyEndFightAction(player)
                            player.setNeededEndFight(-1, null)
                        } else {
                            player.setNeededEndFight(this.getType(), this.getMobGroup())
                        }

                    }


                }

                if(Constant.FIGHT_TYPE_PVM == this.getType()){
                    var isPlayerWin = false
                    for (fighter in winTeam) {
                        val player = fighter.getPlayer()
                        if (player == null)
                            continue
                        if (player.isMultiman()) {
                            continue
                        }

                        isPlayerWin = true
                    }

                    if (isPlayerWin) {

                    }
                }

                for (fighter in fighters) {
                    val player = fighter.getPlayer()
                    if (player == null)
                        continue
                    if (player.getFight() != null)
                        player.fight = null
                    player.refreshLife(false)
                    if(player.getCurrentCompagnon() != null)
                    {
                        player.deleteCurrentCompagnon()
                        SocketManager.ENVIAR_AI_CAMBIAR_ID(player, player.getId())
                    }
                    SocketManager.send(player, "SC")
                    SocketManager.ENVIAR_AB_PERSONAJE_A_LIDER(player, player)
                    //SocketManager.GAME_SEND_ASK(player.getGameClient(), player)
                    SocketManager.GAME_SEND_STATS_PACKET(player)
                    SocketManager.ENVIAR_AI_CAMBIAR_ID(player, player.getId())
                    SocketManager.GAME_SEND_SL_LISTE_SORTS(player)
                    SocketManager.GAME_SEND_Aa_TURN_LIDER(player, player)
                    SocketManager.GAME_SEND_ITEM_CLASSE_ON_LEADER(player, player)
                    if (!player.getCurCell()!!.isWalkable(false))
                        player.setCurCell(player.getCurMap().getCase(player.getCurMap().getRandomFreeCellId()))
                        //player.teleport(player.getCurMap(), player.getCurMap().getRandomFreeCellId())
                    if (player.getAccount().isBanned())
                        player.getGameClient().kick()
                    if (fighter.isDeconnected())
                        player.getAccount().disconnect(player)
                    if(player.getMorphMode())
                        SocketManager.GAME_SEND_SPELL_LIST(player)
                }

                val achievementWinningTeam = if (winners) 2 else 1
                val packet = this.getGE(achievementWinningTeam)
                feature.achievements.AchievementRuntime.victory(this, achievementWinningTeam)
                feature.frigost.quests.FrigostQuestRuntime.victory(this,achievementWinningTeam)
                feature.gladiatrool.GladiaRuntime.huntVictory(this,achievementWinningTeam)
                for (fighter in fighters) {
                    val player = fighter.getPlayer()
                    if (player != null) {
                        player.fight = null
                        feature.frigost.quests.FrigostQuestRuntime.afterFight(player)
                        feature.gladiatrool.GladiaRuntime.afterHuntFight(player)
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getMap(), fighter.getId().toLong())
                        Database.getStatics().playerData.update(player)
                    }

                }

                this.setCurPlayer(-1)
                when (this.getType()) {
                    Constant.FIGHT_TYPE_CHALLENGE, Constant.FIGHT_TYPE_AGRESSION, Constant.FIGHT_TYPE_CONQUETE -> {
                        for (fighter in copyTeam1.values) {
                            val player = fighter.getPlayer()
                            if (player != null) {
                                player.setDuelId(-1)
                                player.setReady(false)
                            }
                        }
                    }
                }

                for (fighter in this.getTeam0().values) {
                    val player = fighter.getPlayer()
                    if (player != null && !player.isMultiman()) {
                        player.setDuelId(-1)
                        player.setReady(false)
                    }
                }

                for (fighter in this.getFighters(3))
                    fighter.getFightBuff().clear()
                this.getMapOld().removeFight(this.getId())
                SocketManager.GAME_SEND_MAP_FIGHT_COUNT_TO_MAP(World.world.getMap(this.getMap().getId())!!)
                val str = (if (this.getPrism() != null) this.getPrism()!!.map.toString() + "|" + this.getPrism()!!.getX() + "|" + this.getPrism()!!.getY() else "")
                this.setMap(null)
                this.orderPlaying = null
                /** WINNER **/
                for (fighter in winTeam) {
                    /** Recaudador **/
                    if (fighter.getCollector() != null) {
                        World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null }.filter { z -> z.isOnline() }.forEach { player -> 
                            SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                            SocketManager.GAME_SEND_PERCO_INFOS_PACKET(player, fighter.getCollector()!!, "S") }
                        fighter.getCollector()!!.inFight = 0
                        fighter.getCollector()!!.inFightId = -1
                        fighter.getCollector()!!.clearDefenseFight()
                        this.getMapOld().getPlayers().stream().filter { player -> player != null }
                                .forEach { player -> SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(player.getGameClient(), player.getCurMap()) }
                    }
                    /** Prism **/
                    if (fighter.getPrism() != null) {
                        World.world.getOnlinePlayers().stream().filter { player -> player != null }.filter { player -> player.get_align().toInt() == getPrism()!!.alignement }
                                .forEach { player -> SocketManager.SEND_CS_SURVIVRE_MESSAGE_PRISME(player, str) }
                        fighter.getPrism()!!.inFight = -1
                        fighter.getPrism()!!.fightId = -1
                        this.getMapOld().getPlayers().stream().filter { player -> player != null }
                                .forEach { player -> SocketManager.SEND_GM_PRISME_TO_MAP(player.getGameClient(), player.getCurMap()) }
                    }

                    if (fighter.isInvocation())
                        continue
                    if (fighter.hasLeft())
                        continue
                    if(fighter.isMultiman())
                        continue
                    this.onPlayerWin(fighter, looseTeam)
                }
                /** FIN WINNER **/

                /** LOOSER **/
                for (fighter in looseTeam) {
                    if (fighter.getCollector() != null) {
                        World.world.getGuild(getGuildId()).getPlayers().stream().filter { player -> player != null }.filter { z -> z.isOnline() }.forEach { player -> 
                            SocketManager.GAME_SEND_gITM_PACKET(player, Collector.parseToGuild(player.getGuild()!!.id))
                            SocketManager.GAME_SEND_PERCO_INFOS_PACKET(player, fighter.getCollector()!!, "D") }
                        this.getMapOld().RemoveNpc(fighter.getCollector()!!.id)
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getMapOld(), fighter.getCollector()!!.id.toLong())
                        fighter.getCollector()!!.reloadTimer()
                        this.getCollector()!!.delCollector(fighter.getCollector()!!.id)
                        Database.getDynamics().collectorData.delete(fighter.getCollector()!!.id)
                    }

                    if (fighter.getPrism() != null) {
                        val subarea = this.getMapOld().getSubArea()
                        for (player in World.world.getOnlinePlayers()) {
                            if (player == null)
                                continue
                            if (player.get_align().toInt() == 0) {
                                SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea!!.id.toString() + "|-1|1")
                                continue
                            }

                            if (player.get_align().toInt() == getPrism()!!.alignement)
                                SocketManager.SEND_CD_MORT_MESSAGE_PRISME(player, str)
                            SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea!!.id.toString() + "|-1|0")
                            if (getPrism()!!.conquestArea != -1) {
                                SocketManager.GAME_SEND_aM_ALIGN_PACKET_TO_AREA(player, subarea.area!!.id.toString() + "|-1")
                                subarea.area.prismId = 0
                                subarea.area.setAlignement(0)
                            }
                            SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(player, subarea.id.toString() + "|0|1")
                        }
                        val id = fighter.getPrism()!!.id
                        subarea!!.prismId = 0
                        subarea.setAlignement(0)
                        this.getMapOld().RemoveNpc(id)
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getMapOld(), id.toLong())
                        World.world.removePrisme(id)
                        Database.getDynamics().prismData.delete(id)
                    }

                    if (fighter.getMob() != null)
                        continue
                    if (fighter.isInvocation())
                        continue
                    this.onPlayerLoose(fighter)
                }
                /** FIN LOOSER **/

                for (player in this.getViewer().values) {
                    player.refreshMapAfterFight()
                    player.setSpec(false)
                    player.send(packet)
                    if (player.getAccount().isBanned())
                        player.getGameClient().kick()
                }

                for (fighter in fighters) {
                    val player = fighter.getPlayer()
                    if (player != null) {
                        if (this.isBegin()) {
                            if (!player.isMultiman()) {
                                if (player.getCurMap().getId().toInt() == 8357 && player.hasItemTemplate(7373, 1) && player.hasItemTemplate(7374, 1) && player.hasItemTemplate(7375, 1) && player.hasItemTemplate(7376, 1) && player.hasItemTemplate(7377, 1) && player.hasItemTemplate(7378, 1)) {
                                    player.removeByTemplateID(7373, 1)
                                    player.removeByTemplateID(7374, 1)
                                    player.removeByTemplateID(7375, 1)
                                    player.removeByTemplateID(7376, 1)
                                    player.removeByTemplateID(7377, 1)
                                    player.removeByTemplateID(7378, 1)
                                }
                                player.send(packet)
                                feature.gladiatrool.GladiaRuntime.afterFight(player)
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                log.error("Error en verifIfTeamAllDead", e)
                for (fighter in fighters) {
                    val player = fighter.getPlayer()
                    if (player != null) {
                        player.setDuelId(-1)
                        player.setReady(false)
                        player.fight = null
                        SocketManager.GAME_SEND_GV_PACKET(player)
                    }
                }
            }


        }

    }

    fun onPlayerWin(fighter: Fighter, looseTeam: ArrayList<Fighter>) {
        val player = fighter.getPlayer()
        if (player == null)
            return
        if(player.isGladiaRun()){player.afterFight=true;player.setPdv(Math.max(1,fighter.getPdv()));return;}

        player.afterFight = true
        if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
            val bonbon = player.getObjetByPos(Constant.ITEM_POS_BONBON)
            if (bonbon != null) {
                if (bonbon.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = bonbon.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(bonbon.getGuid(), 1, true, true)
                    } else {
                        bonbon.getStats().getEffects().remove(Constant.STATS_TURN)
                        bonbon.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, bonbon)
                    }
                }
            }
            val benediction = player.getObjetByPos(Constant.ITEM_POS_BENEDICTION)
            if (benediction != null) {
                if (benediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = benediction.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(benediction.getGuid(), 1, true, true)
                    } else {
                        benediction.getStats().getEffects().remove(Constant.STATS_TURN)
                        benediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, benediction)
                    }
                }
            }
            val malediction = player.getObjetByPos(Constant.ITEM_POS_MALEDICTION)
            if (malediction != null) {
                if (malediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = malediction.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(malediction.getGuid(), 1, true, true)
                    } else {
                        malediction.getStats().getEffects().remove(Constant.STATS_TURN)
                        malediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, malediction)
                    }
                }
            }
            val weapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
            if (weapon != null) {
                if (weapon.getTxtStat().containsKey(Constant.STATS_RESIST)) {
                    val statNew = Integer.parseInt(weapon.getTxtStat().get(Constant.STATS_RESIST), 16) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(weapon.getGuid(), 1, true, true)
                    } else {
                        weapon.getTxtStat().remove(Constant.STATS_RESIST) // se quita los stats "32c"
                        weapon.addTxtStat(Constant.STATS_RESIST, java.lang.Integer.toHexString(statNew)) // se añadido los bonnes stats
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, weapon)
                    }
                }
            }
        }

        if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
            if (fighter.getPdv() <= 0)
                player.setPdv(1)
            else
                player.setPdv(fighter.getPdv())
            if (fighter.getLevelUp() || (GameplayOptions.isFullHealAfterPvm() && this.getType() == Constant.FIGHT_TYPE_PVM)) player.fullPDV()
        }

        if (this.getType() == 2)
            if (this.getPrism() != null)
                SocketManager.SEND_CP_INFO_DEFENSEURS_PRISME(player, this.getDefenders())
        if (this.getType() == Constant.FIGHT_TYPE_PVT)
            if (player.getGuildMember() != null)
                if (this.getCollector()!!.guildId == player.getGuildMember()!!.guild.id)
                    player.teleportOldMap()
        if (this.getType() == Constant.FIGHT_TYPE_PVM) {
            val obj = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
            if (obj != null) {
                val souls: MutableMap<Int, Int> = HashMap()
                for (f in looseTeam) {
                    if (f.getMob() == null)
                        continue
                    val id = f.getMob()!!.template.getId()
                    if (!souls.isEmpty() && souls.containsKey(id))
                        souls.put(id, souls.get(id)!! + 1)
                    else
                        souls.put(id, 1)
                }
                if (!souls.isEmpty()) {
                    val pet = World.world.getPetsEntry(obj.getGuid())
                    if (pet != null) {
                        pet.eatSouls(player, souls)
                    }
                }
            }
        }
    }

    fun onPlayerLoose(fighter: Fighter) {
        val player = fighter.getPlayer()
        if (player == null)
            return
        if(player.isGladiaRun())return
        if (player.getMorphMode() && player.donjon)
            player.unsetFullMorph()
        if(this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
            val bonbon = player.getObjetByPos(Constant.ITEM_POS_BONBON)
            if (bonbon != null) {
                if (bonbon.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = bonbon.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(bonbon.getGuid(), 1, true, true)
                    } else {
                        bonbon.getStats().getEffects().remove(Constant.STATS_TURN)
                        bonbon.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, bonbon)
                    }
                }
            }
            val benediction = player.getObjetByPos(Constant.ITEM_POS_BENEDICTION)
            if (benediction != null) {
                if (benediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = benediction.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(benediction.getGuid(), 1, true, true)
                    } else {
                        benediction.getStats().getEffects().remove(Constant.STATS_TURN)
                        benediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, benediction)
                    }
                }
            }
            val malediction = player.getObjetByPos(Constant.ITEM_POS_MALEDICTION)
            if (malediction != null) {
                if (malediction.getStats().getMap().containsKey(Constant.STATS_TURN)) {
                    val statNew = malediction.getStats().get(Constant.STATS_TURN) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(malediction.getGuid(), 1, true, true)
                    } else {
                        malediction.getStats().getEffects().remove(Constant.STATS_TURN)
                        malediction.getStats().getEffects().put(Constant.STATS_TURN, statNew)
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, malediction)
                    }
                }
            }

            val arme = player.getObjetByPos(Constant.ITEM_POS_ARME)
            if (arme != null) {
                if (arme.getTxtStat().containsKey(Constant.STATS_RESIST)) {
                    val statNew = Integer.parseInt(arme.getTxtStat().get(Constant.STATS_RESIST), 16) - 1
                    if (statNew <= 0) {
                        SocketManager.send(player, "Im160")
                        player.removeItem(arme.getGuid(), 1, true, true)
                    } else {
                        arme.getTxtStat().remove(Constant.STATS_RESIST) // se quita los stats "32c"
                        arme.addTxtStat(Constant.STATS_RESIST, java.lang.Integer.toHexString(statNew)) // se añadido los bonnes stats
                        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, arme)
                    }
                }
            }

            if (player.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null && this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
                val obj = player.getObjetByPos(Constant.ITEM_POS_FAMILIER)
                if (obj != null) {
                    val pets = World.world.getPetsEntry(obj.getGuid())
                    if (pets != null)
                        pets.looseFight(player)
                }
            }
        }
        if (player.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null)
            player.setMascotte(0)
        if (this.getType() == 2)
            if (this.getPrism() != null)
                SocketManager.SEND_CP_INFO_DEFENSEURS_PRISME(player, this.getDefenders())
        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
            var honor = player.get_honor() - 500
            if (honor < 0) honor = 0
            player.set_honor(honor)
        }

        if (this.getType() != Constant.FIGHT_TYPE_CHALLENGE) {
            val loose = Formulas.getLoosEnergy(player.getLevel(), getType() == 1, getType() == 5)
            val energy = player.getEnergy() - loose
            player.setEnergy((if (energy < 0) 0 else energy))
            if (player.isOnline())
                SocketManager.GAME_SEND_Im_PACKET(player, "034;" + loose)
            if(Config.INSTANCE.HEROIC) {
                if(fighter.killedBy != null)
                    player.die(fighter.killedBy!!.first, fighter.killedBy!!.second)
            } else {
                if (energy <= 0) {
                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION && fighter.getTraqued()) {
                        if (getTeam1().containsValue(fighter))
                            player.teleportFaction(this.getAlignementOfTraquer(this.getTeam0().values, player))
                        else
                            player.teleportFaction(this.getAlignementOfTraquer(this.getTeam1().values, player))
                        player.setEnergy(1)
                    } else {
                        player.setFuneral()
                    }
                } else {
                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION && fighter.getTraqued()) {
                        if (getTeam1().containsValue(fighter))
                            player.teleportFaction(this.getAlignementOfTraquer(this.getTeam0().values, player))
                        else
                            player.teleportFaction(this.getAlignementOfTraquer(this.getTeam1().values, player))
                    } else {
                        if (player.getCurMap() != null && player.getCurMap().getSubArea() != null && (player.getCurMap().getSubArea()!!.id == 319 || player.getCurMap().getSubArea()!!.id == 210)) {
                            player.setNeededEndFightAction(Action(1001, "9558,224", "", null))
                            player.teleportLaby((9558).toShort(), 224)
                            TimerWaiter.addNext( {
                                Minotoror.sendPacketMap(player) // Retarde el paquete si no las puertas su cerrados. El paquete de GameInformation debe hacer chier este pédé
                                player.setPdv(1)
                            }, 3500, TimeUnit.MILLISECONDS)
                        } else {
                            player.setNeededEndFightAction(Action(1001, player.getSavePosition(), "", null))
                            player.setPdv(1)
                        }
                    }
                }
            }
        }
    }

    fun getAlignementOfTraquer(fighters: MutableCollection<Fighter>, player: Player): Int {
        for (fighter in fighters)
            if (fighter.getPlayer() != null)
                if (fighter.getPlayer()!!.get_traque()!!.getTraque() == player)
                    return (fighter.getPlayer()!!.get_align().toInt()).toInt()
        return 0
    }

    fun onGK(player: Player) {
        val current = this.getFighterByOrdreJeu()
        if (current == null)
            return
        if (getCurAction().equals("") || current.getId() != player.getId() || getState() != Constant.FIGHT_STATE_ACTIVE)
            return

        SocketManager.GAME_SEND_GAMEACTION_TO_FIGHT(this, 7, this.getCurAction())
        SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 2, current.getId())
        if(!this.getCurAction().equals("casting")) {
            val fighter = getFighterByPerso(player)
            val currentCell = fighter!!.getCell()!!.getId()
            val trapstoInvoke: ArrayList<Trap> = ArrayList()
            val trapsRepuToInvoke: ArrayList<Trap> = ArrayList()
            for (trap in ArrayList(this.getAllTraps())) {
                if (PathFinding.getDistanceBetween(this.getMap(), trap.cell.getId(), currentCell) <= trap.size.toInt()) {
                    if (trap.spellID == 73) {
                        trapsRepuToInvoke.add(trap)
                    } else {
                        trapstoInvoke.add(trap)
                    }
                }
            }
            for (traptoUse in trapstoInvoke) {
                    traptoUse.onTraped(fighter)
                if (this.getState() == Constant.FIGHT_STATE_FINISHED)
                    break
            }
            for (traptoUse in trapsRepuToInvoke) {
                traptoUse.onTraped(fighter)
                if(this.getState() == Constant.FIGHT_STATE_FINISHED)
                    break
            }
        }

        this.setWalkingPacket("")
        this.setCurAction("")
    }

    fun LvlMoyenJoueurs(team: ArrayList<Fighter>): Int {
        var levelMoyen =0
        for (fighter in team) {
            levelMoyen = levelMoyen + fighter.getLvl()
        }
        levelMoyen = Math.round((levelMoyen / team.size).toFloat())
        return levelMoyen
    }

    fun LvlMaxJoueurs(team: ArrayList<Fighter>): Int {
        var maxLvl =1
        for (fighter in team) {
            if (fighter.getLvl() > maxLvl)
                maxLvl = fighter.getLvl()
        }

        return maxLvl
    }

    fun getGE(win: Int): String {
        var type = Constant.FIGHT_TYPE_CHALLENGE
        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION || getType() == Constant.FIGHT_TYPE_CONQUETE)
            type = 1
        if (this.getType() == Constant.FIGHT_TYPE_PVT)
            type = Constant.FIGHT_TYPE_CHALLENGE
        val packet = StringBuilder()
        packet.append("GE").append(System.currentTimeMillis() - getStartTime())
        if (getType() == Constant.FIGHT_TYPE_PVM && getMobGroup() != null)
            packet.append(';').append(getMobGroup().getStarBonus())
        packet.append("|").append(this.getInit0().getId()).append("|").append(type).append("|")
        var winners: ArrayList<Fighter> = ArrayList()
        val loosers: ArrayList<Fighter> = ArrayList()
        var iterator = this.getTeam0().entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            val fighter = entry.value
            if(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) iterator.remove()
            if(fighter.isDouble()) iterator.remove()
            if(fighter.isControllable() || fighter.isMultiman()) iterator.remove()
        }

        iterator = this.getTeam1().entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            val fighter = entry.value
            if(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) iterator.remove()
            if(fighter.isDouble()) iterator.remove()
            if(fighter.isControllable() || fighter.isMultiman()) iterator.remove()
        }

        if (win == 1) {
            winners.addAll(this.getTeam0().values)
            loosers.addAll(this.getTeam1().values)
        } else {
            winners.addAll(this.getTeam1().values)
            loosers.addAll(this.getTeam0().values)
        }
        
        if(this.kolizeum != null) {
            for (f in winners) {
                packet.append("2;").append(f.getId()).append(";").append(f.getPacketsName()).append(";")
                        .append(f.getLvl()).append(";0;").append(if ((f.getPdv() == 0 || f.hasLeft())) 1 else 0)
                        .append(";").append(f.xpString(";")).append(";0;;;").append(TeamMatch.OBJECT)
                        .append("~").append(TeamMatch.QUANTITY).append(";").append(TeamMatch.KAMAS).append("|")
                f.getPlayer()!!.setCurrentPositionToOldPosition()
                f.getPlayer()!!.sendMessage("Acabas de ganar " + TeamMatch.KAMAS + " kamas y 3 kolisetas tras tu victoria en el Koliseo !")
                f.getPlayer()!!.addKamas(TeamMatch.KAMAS.toLong())
                f.getPlayer()!!.addObjet(World.world.getObjTemplate(TeamMatch.OBJECT.toInt())!!.createNewItem(TeamMatch.QUANTITY.toInt(), true,0)!!, true)
            }

            for (f in loosers) {
                f.getPlayer()!!.setCurrentPositionToOldPosition()
                packet.append("0;").append(f.getId()).append(";").append(f.getPacketsName()).append(";").append(f.getLvl())
                        .append(";0;1").append(";").append(f.xpString(";")).append(";;;;|")
                f.getPlayer()!!.sendMessage("Acabas de perder el Koliseo, ¡ganarás la próxima vez!")
            }

            FightManager.removeTeamMatch(kolizeum!!)
            return packet.toString()
        } else if(this.deathMatch != null) {
            for (f in winners) {
                val deathMatch = this.deathMatch!!
                deathMatch.finish(f.getPlayer()!!)
                f.getPlayer()!!.setCurrentPositionToOldPosition()
                packet.append("2;").append(f.getId()).append(";").append(f.getPacketsName()).append(";")
                        .append(f.getLvl()).append(";0;").append(if ((f.getPdv() == 0 || f.hasLeft())) 1 else 0)
                        .append(";").append(f.xpString(";")).append(";0;;;").append(deathMatch.winObject!!.getTemplate().getId())
                        .append("~").append(1).append(";").append(0).append("|")
            }

            for (f in loosers) {

                f.getPlayer()!!.setCurrentPositionToOldPosition()
                packet.append("0;").append(f.getId()).append(";").append(f.getPacketsName()).append(";").append(f.getLvl())
                        .append(";0;1").append(";").append(f.xpString(";")).append(";;;;|")
            }
            return packet.toString()
        }

        //region Gladitroll
        if (this.getType() == Constant.FIGHT_TYPE_GLADIATROOL) {
            try {
                val time = System.currentTimeMillis() - getStartTime()
                val initGUID = getInit0().getId()
                val Packet = StringBuilder()
                Packet.append("GE").append(time)
                Packet.append("|").append(initGUID).append("|").append(0).append("|")
                for (i in winners)//Los Ganador
                {
                    val player = i.getPlayer()
                    var gfx = ""
                    if(player != null){
                        gfx=player.getGfxId().toString()+""
                    }

                    if (i.isInvocation() && i.getMob() != null)
                        continue //No de invocación en los ganancias
                    if (i.getMob() != null)
                        continue
                    if (i.getDouble() != null)
                        continue //No de doble en los ganancias
                    if (i.getPdv() == 0 || i.hasLeft() || i.isDead()) {
                        Packet.append("2;")
                                .append(i.getId()).append(";")
                                .append(i.getPacketsName()).append(";")
                                .append(i.getLvl()).append(";").append("1;;;;0;;;;0").append(";|")
                                //append(gfx).append(";")

                    }
                    else {
                        Packet.append("2;")
                                .append(i.getId()).append(";")
                                .append(i.getPacketsName()).append(";")
                                .append(i.getLvl()).append(";").append("0;;;;0;;;;0").append(";|")
                                //.append(gfx).append(";")

                    }
                }
                // Fin ganador
                for (i in loosers)//Los perdedores
                {
                    if (i.isInvocation() && i.getMob() != null)
                        continue //No de invocación en los ganancias
                    if (i.getDouble() != null)
                        continue //No de doble en los ganancias

                    if (i.isDead() || i.hasLeft() || i.isDead() ) {
                        Packet.append("0;")
                                .append(i.getId()).append(";")
                                .append(i.getPacketsName()).append(";")
                                .append(i.getLvl()).append(";").append(";")
                                //.append("1")
                                .append(";;;;;;;;;|")
                    }
                    else{
                        Packet.append("0;")
                                .append(i.getId()).append(";")
                                .append(i.getPacketsName()).append(";")
                                .append(i.getLvl()).append(";").append(";")
                                //.append("0")
                                .append(";;;;;;;;;|")
                    }

                }
                return Packet.toString()
            } catch (e: Exception) {
                log.error("Error en getGE", e)
            }
        }
        //endregion

        try {
            /* Var heroic mod **/
            var team = false
            var totalXP = 0L
            for (F in loosers) {
                if (F.getMob() != null)
                    totalXP += F.getMob()!!.getBaseXp()
                if(F.getPlayer() != null)
                    team = true
            }

            /* Capture de émes **/
            var mobCapturable = feature.frigost.quests.QuestCombats.captureAllowed(this.getMobGroup())
            for (fighter in loosers) {
                if(fighter.getMob() == null || !fighter.getMob()!!.hasTemplate() || !fighter.getMob()!!.template.isCapturable()) {
                    mobCapturable = false
                }
                /*if(fighter.getMob() != null && fighter.getMob().hasTemplate()) {
                    for (protector in JobConstant.JOB_PROTECTORS) {
                        if(protector[0] == fighter.getMob().template.getId()) {
                            mobCapturable = false
                        }
                    }
                }*/
            }

            if (mobCapturable && !SoulStone.isInArenaMap(this.getMapOld().getId().toInt()) && !this.getMapOld().isArena()) {
                var maxLvl = 0
                var maxGrade = 0
                var isBossSoulStone = false
                var isArchiSoulStone = false
                var stats: String? = ""
                for (fighter in loosers) {
                    if(fighter.isInvocation() || fighter.getInvocator() != null || fighter.getMob() == null)
                        continue
                    if (fighter.getMob()!!.grade <= 5) {
                        maxGrade = fighter.getMob()!!.grade
                    }
                    else{
                        maxGrade = 5
                    }
                    stats += "274#"+maxGrade+"#0#"+ java.lang.Integer.toHexString(fighter.getMob()!!.template.getId()) +","
                    if ( fighter.getMob()!!.template.getGrade(maxGrade)!!.getLevel() > maxLvl)
                        maxLvl = fighter.getMob()!!.template.getGrade(maxGrade)!!.getLevel()
                    if(ArrayUtils.contains(Constant.MONSTRE_TYPE_ARCHI,fighter.getMob()!!.template.getType())){
                        isArchiSoulStone = true
                    }
                    if(ArrayUtils.contains(Constant.BOSS_ID,fighter.getMob()!!.template.getId())){
                        isBossSoulStone = true
                    }
                }
                stats = Formulas.removeLastChar(stats!!)
                if(isBossSoulStone) {
                    this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 10417, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
                }
                else if(isArchiSoulStone) {
                    this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 10418, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
                }
                else{
                    this.setFullSoul(SoulStone(Database.getStatics().objectData.getNextId(), 1, 7010, Constant.ITEM_POS_NO_EQUIPED, stats)) // Crea la piedra de éme
                }
                winners.stream().filter { F -> !F.isInvocation() && F.haveState(EffectConstant.ETAT_CAPT_AME) }.forEach { F -> getCapturer().add(F) }
                if (this.getCapturer().size > 0 && !SoulStone.isInArenaMap(this.getMapOld().getId().toInt()) && !this.getMapOld().isArena()) // Se hay de captureurs
                {
                    for (i in 0 until this.getCapturer().size) {
                        try {
                            val f = this.getCapturer().get(Formulas.getRandomValue(0, this.getCapturer().size - 1)) // Récupére un captureur al azar en la lista
                            if(f != null && f.getPlayer() != null) {
                                if(f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_ARME) == null || !(f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME)) {
                                    this.getCapturer().remove(f)
                                    continue
                                }
                                val playerSoulStone = Formulas.decompPierreAme(f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_ARME)!!) // Récupére los stats de la piedra équippé

                                if (playerSoulStone.second < maxLvl) {// Si la piedra es demasiado débil
                                    this.getCapturer().remove(f)
                                    continue
                                }
                                if (Formulas.getRandomValue(1, 100) <= Formulas.totalCaptChance(playerSoulStone.first, f.getPlayer()!!)) {// Si el jugador obtiens la capture Quita la piedra vacío al personaje y lui envía este cambio
                                    val emptySoulStone = f.getPlayer()!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getGuid()
                                    f.getPlayer()!!.deleteItem(emptySoulStone)
                                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(f.getPlayer()!!, emptySoulStone)
                                    this.setCaptWinner(f.getId())
                                    break
                                }
                            }
                        } catch (e: NullPointerException) {
                            log.error("Error en getGE", e)
                        }
                    }
                }
            }
            /* Capture de émes **/

            /* Misión **/
            if (this.getType() == Constant.FIGHT_TYPE_PVM || this.getType() == Constant.FIGHT_TYPE_DOPEUL) {
                for (fighter in winners) {
                    val player = fighter.getPlayer()
                    if (player == null) continue
                    if (!player.getQuestPerso().isEmpty()) {
                        for (ennemy in loosers) {
                            if (ennemy.getMob() == null) continue
                            if (!ennemy.getMob()!!.hasTemplate()) continue
                            for (questP in player.getQuestPerso().values) {
                                if(questP == null) continue
                                val quest = questP.quest
                                if(quest == null) continue
                                quest.questSteps.stream().filter { qEtape -> !questP.isQuestStepIsValidate(qEtape) && (qEtape.type.toInt() == 0 || qEtape.type.toInt() == 6) }.filter { qEtape -> qEtape.monsterId == ennemy.getMob()!!.template.getId() }.forEach { qEtape -> 
                                    try {
                                        player.getQuestPersoByQuest(qEtape.getQuestData()!!)!!.monsterKill.put(ennemy.getMob()!!.template.getId(), 1.toShort())
                                        qEtape.getQuestData()!!.updateQuestData(player, false, 2)
                                    } catch (e: Exception) {
                                        log.error("Error en getGE", e)
                                        player.sendMessage("Report to an admin : " + e.message)
                                    }
                                 }
                            }
                        }
                    }
                }
            }
            /* Apprivoisement **/
            var amande = false
            var rousse = false
            var doree = false

            for (fighter in loosers) {
                try {
                    if (fighter.getMob()!!.template.getId() == 171)
                        amande = true
                    if (fighter.getMob()!!.template.getId() == 200)
                        rousse = true
                    if (fighter.getMob()!!.template.getId() == 666)
                        doree = true
                } catch (e: Exception) {
                    amande = false
                    rousse = false
                    doree = false
                    break
                }
            }
            if (amande || rousse || doree) {
                winners.stream().filter { fighter -> !fighter.isInvocation()  }.forEach { F -> getTrainer().add(F) }
                if (getTrainer().size > 0) {
                    for (i in 0 until getTrainer().size) {
                        try {
                            val f = getTrainer().get(Formulas.getRandomValue(0, getTrainer().size - 1)) // Récupére un captureur al azar en la lista
                            val player = f.getPlayer()
                            var boostChance = 0
                            var appriChance = 0
                            if (player!!.getObjetByPos(Constant.ITEM_POS_ARME) == null || !(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getType() == Constant.ITEM_TYPE_FILET_CAPTURE)) {
                                appriChance = 5
                            }
                            else{
                                appriChance = 33
                                if( f.haveState(EffectConstant.ETAT_APPRIVOISEMENT) ){
                                    appriChance += Formulas.totalAppriChance(amande, rousse, doree, player) 
                                }
                            }
                            val chance = Formulas.getRandomValue(1, 100)
                            //appriChance = Formulas.totalAppriChance(amande, rousse, doree, player)
                            if (chance <= appriChance) {
                                if (player.getObjetByPos(Constant.ITEM_POS_ARME) == null || !(player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getType() == Constant.ITEM_TYPE_FILET_CAPTURE)) {
                                    // getTrainer().remove(f)
                                    // continúa
                                }
                                else {
                                    // Quita el filet al personaje y lui envía este cambio
                                    val filet = player.getObjetByPos(Constant.ITEM_POS_ARME)!!.getGuid()
                                    player.deleteItem(filet)
                                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, filet)
                                }
                                setTrainerWinner(f.getId())
                                break
                            }
                        } catch (e: NullPointerException) {
                            log.error("Error en getGE", e)
                        }
                    }
                }
            }
            /** Apprivoisement **/
            var memberGuild = 0
            if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1)
                for (i in winners)
                    if (i.getPlayer() != null)
                        if (i.getPlayer()!!.getGuildMember() != null)
                            memberGuild++
            var lvlLoosers = 0
            var lvlWinners = 0
            var lvlMaxLooser = 0
            var lvlMax: Int = 0
            var lvlMin: Int = 0
            var challXp = 0
            var nbbonus = 0
            for (c in getAllChallenges().values)
                if (c != null && c.getWin())
                    challXp += c.getXp()
            for (entry in loosers) {
                if(!entry.isInvocation() && !entry.isDouble())
                    lvlLoosers += entry.getLvl()
            }
            for (entry in winners) {
                if(!entry.isInvocation() && !entry.isDouble())
                    lvlWinners += entry.getLvl()
                if (entry.getLvl() > lvlMaxLooser && entry.getPlayer() != null)
                    lvlMaxLooser = entry.getLvl()
            }
            if (lvlLoosers > lvlWinners) {
                lvlMax = lvlLoosers
                lvlMin = lvlWinners
            } else {
                lvlMax = lvlWinners
                lvlMin = lvlLoosers
            }
            for (entry in winners)
                if (entry.getLvl() > (lvlMaxLooser / 3) && entry.getPlayer() != null)
                    nbbonus += 1
            if (lvlWinners <= 0)
                lvlWinners = 1
            val mobs: MutableMap<Int, Int> = HashMap()
            loosers.stream().filter { mob -> mob.getMob() != null }.forEach { mob -> 
                if (mobs.get(mob.getMob()!!.template.getId()) != null)
                    mobs.put(mob.getMob()!!.template.getId(), mobs.get(mob.getMob()!!.template.getId())!! + 1) // cantidad
                else
                    mobs.put(mob.getMob()!!.template.getId(), 1) }
            Collections.sort(winners)
            val gains: MutableMap<Int, StringBuilder> = HashMap()
            /**********************/
            /**       Drop       **/
            /**********************/
            // Cálculo the total prospecting.
            var totalProspecting = 0
            var challengeFactor = 0
            var starFactor = if (this.getMobGroup() != null) (this.getMobGroup().getStarBonus() / 100) + 1 else 1
            val chancebase = 1.0
            for (fighter in winners)
                if(fighter != null && !fighter.isDouble())
                    if (!fighter.isInvocation() || (fighter.getMob() != null && fighter.getMob()!!.hasTemplate() && fighter.getMob()!!.template.getId() == 285))
                        totalProspecting += fighter.getPros()
            if (starFactor < 1) starFactor = 1
            if (totalProspecting < 0) totalProspecting = 0
            // Cálculo the total desafío percent.
            if (this.getType() == Constant.FIGHT_TYPE_PVM && this.getAllChallenges().size > 0)
                for (challenge in this.getAllChallenges().values)
                    if (challenge.getWin()) challengeFactor += challenge.getDrop()
            if (challengeFactor < 1) challengeFactor = 1
            challengeFactor = 1 + (challengeFactor / 100)
            val dropsPlayers: ArrayList<Drop> = ArrayList()
            val dropsMeats: ArrayList<Drop> = ArrayList()
            var dropsCollector: Collection<GameObject>? = null
            var kamas: Couple<Int, Int>? = null
            val levels: MutableList<Int> = ArrayList() 
            if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1) {
                val kamasCollector = (Math.ceil(collector!!.kamas.toDouble()).toInt() / winners.size)
                kamas = Couple(kamasCollector, kamasCollector)
                dropsCollector = this.getCollector()!!.getDrops() as MutableCollection<GameObject>
            } else {
                var minKamas = 0
                var maxKamas = 0
                for (fighter in loosers) {
                    if (!fighter.isInvocation() && fighter.getMob() != null && !fighter.isDouble()) {
                        minKamas += fighter.getMob()!!.template.getMinKamas()
                        maxKamas += fighter.getMob()!!.template.getMaxKamas()
                        levels.add(fighter.getLvl())
                        for (drop1 in fighter.getMob()!!.template.getDrops()) {
                            when ((drop1.getAction()).toInt()) {
                                1 -> {
                                    val drop = drop1.copy(fighter.getMob()!!.grade)
                                    if(drop == null) break
                                    dropsMeats.add(drop)
                                }
                                else -> {
                                    if (fighter.getMob() != null) {
                                        val drop = drop1.copy(fighter.getMob()!!.grade)
                                        if(drop == null) break
                                        val test = World.world.getTemplateById(drop.getObjectId())
                                        if(  ArrayUtils.contains( Constant.FILTER_EQUIPEMENT,test!!.getType()) ){
                                            var IsAlreadyOnlist = false
                                            for (c in dropsPlayers) {
                                                if (drop.getObjectId() == c.getObjectId() ) {
                                                    c.setLocalPercent( c.getLocalPercent()*2 )
                                                    IsAlreadyOnlist = true
                                                    break
                                                }
                                            }
                                            if(!IsAlreadyOnlist){

                                                // TODO : hacer un truc más limpia para los eventos doble drop para un tipo de objeto
                                                /*if( World.world.getObjTemplate(drop.getObjectId()).getType() == Constant.ITEM_TYPE_DOFUS  ){
                                                    drop.setLocalPercent(drop.getLocalPercent()*2) // ON double le drop temporairement
                                                }*/

                                                dropsPlayers.add(drop)
                                            }


                                        }
                                        else{
                                            dropsPlayers.add(drop)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    else{
                        //levels.add(1)
                    }
                }

                kamas = Couple(minKamas, maxKamas)
            }

            var sum = 0
            for (level in levels) {
                sum +=level
            }
            if(levels.size <= 0){
                levels.add(1)
            }
            val Maxlvlgroupe =  Collections.max(levels)
            var lvlMoygroupe = Math.round((sum / levels.size).toFloat())
            if(lvlMoygroupe>=200){
                lvlMoygroupe = 200
            }

            // Hechizo luchador by prospecting.
            val temporary1: ArrayList<Fighter> = ArrayList()
            var higherFighter: Fighter? = null
            while (temporary1.size < winners.size) {
                var currentProspecting = -1
                for (fighter in winners) {
                    if (fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) > currentProspecting && !temporary1.contains(fighter)) {
                        higherFighter = fighter
                        currentProspecting = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS)
                    }
                }
                temporary1.add(higherFighter!!)
            }
            winners.clear()
            winners.addAll(temporary1)
            val formatter = DecimalFormat("#0.000")
            /**********************/
            /**     Fin Drop     **/
            /**********************/

            /** Stalk **/
            var curPlayer: Player? = null
            var stalk = false
            var quantity = 2
            if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                var isAlone = true
                for (fighter in winners)
                    if (!fighter.isInvocation())
                        curPlayer = fighter.getPlayer()
                for (fighter in winners)
                    if (fighter.getPlayer() != curPlayer && !fighter.isInvocation())
                        isAlone = false
                if (isAlone) {
                    for (fighter in loosers) {
                        if (!fighter.isInvocation() && curPlayer != null && curPlayer.get_traque() != null && curPlayer.get_traque()!!.getTraque() == fighter.getPlayer()) {
                            SocketManager.GAME_SEND_MESSAGE(curPlayer, "Thomas Sacre : Contrato terminado, vuelve a verme para recuperar tu recompensa.", "000000")
                            curPlayer.get_traque()!!.setTime(-2)
                            stalk = true
                            fighter.setTraqued(true)
                            val stalkTarget = fighter.getPlayer()!!.get_traque()
                            if (stalkTarget != null)
                                if (stalkTarget.getTraque() == curPlayer)
                                    quantity = 4
                            val `object` = World.world.getObjTemplate(10275)!!.createNewItem(quantity, false,0)
                            if (curPlayer.addObjet(`object`!!, true))
                                World.world.addGameObject(`object`, true)
                            kamas = Couple(1000 * quantity, 1000 * quantity)
                            curPlayer.addKamas(1000L * quantity)
                        }
                    }
                }

                if (!stalk) {
                    var traqued: Player? = null
                    curPlayer = null
                    for (fighter in loosers)
                        if (fighter.getPlayer() != null)
                            if (fighter.getPlayer()!!.get_traque() != null)
                                traqued = fighter.getPlayer()!!.get_traque()!!.getTraque()
                    if (traqued != null)
                        for (fighter in winners)
                            if (fighter.getPlayer() == traqued)
                                curPlayer = traqued
                    if (curPlayer != null) {
                        kamas = Couple(1000 * quantity, 1000 * quantity)
                        curPlayer.addKamas(1000L * quantity)
                        val `object` = World.world.getObjTemplate(10275)!!.createNewItem(quantity, false,0)
                        if (curPlayer.addObjet(`object`!!, true))
                            World.world.addGameObject(`object`, true)
                        stalk = true
                    }
                }
            }
            /** Stalk **/

            /** Heroic **/
            var list: MutableMap<Player, String>? = null
            var objects: ArrayList<GameObject>? = null

            if(Config.INSTANCE.HEROIC) {
                when (this.getType()) {
                    Constant.FIGHT_TYPE_AGRESSION -> {
                        val objects1: ArrayList<GameObject> = ArrayList()
                        for (fighter in loosers) {
                            val player = fighter.getPlayer()
                            if (player != null) objects1.addAll(player.getItems().values)
                        }

                        list = Fight.give(objects1, winners)
                    }
                    Constant.FIGHT_TYPE_PVM -> {
                        try {
                            val group = this.getMobGroup()
                            if (team) { // Jugadores have loose the pelea, mob victoria the pelea
                                objects = ArrayList()
                                for (fighter in loosers) {
                                    val player = fighter.getPlayer()
                                    if (player != null)
                                        objects.addAll(player.getItems().values)
                                }

                                if(group.isFix()) {
                                    val infos = this.getMapOld().getId().toString() + "," + group.getCellId()
                                    if(GameMap.fixMobGroupObjects.get(infos) != null) {
                                        objects.addAll(GameMap.fixMobGroupObjects.get(infos)!!)
                                        GameMap.fixMobGroupObjects.remove(infos)
                                        GameMap.fixMobGroupObjects.put(infos, objects)
                                    } else {
                                        GameMap.fixMobGroupObjects.put(infos, objects)
                                        Database.getDynamics().heroicMobsGroups.insertFix(this.getMapOld().getId(), group, objects)
                                    }
                                } else {
                                    group.getObjects().addAll(objects)
                                    this.getMapOld().respawnGroup(group)
                                    Database.getDynamics().heroicMobsGroups.insert(this.getMapOld().getId(), group, objects)
                                }
                            } else { // mob loose..
                                list = Fight.give(if (group.isFix()) GameMap.fixMobGroupObjects.get(this.getMapOld().getId().toString() + "," + group.getCellId())!! else group.getObjects(), winners)
                                if(!group.isFix() && !feature.frigost.quests.QuestCombats.ephemeral(group)) this.getMapOld().spawnAfterTimeGroup()
                            }
                        } catch (e: Exception) { log.error("Error en getGE", e); }
                    }
                }
            }

            /** Fin heroic **/

            /** New Bonuses **/
            var playersip: ArrayList<String> = ArrayList()
            val playersclass: ArrayList<Int> = ArrayList()
            var k =0
            for (i in winners) {
                if(i.isInvocation() && i.getMob() != null)
                    continue
                if(i.isDouble())
                    continue
                val player = i.getPlayer()
                if(player != null) {
                    k++
                    if (!(playersclass.contains(player.getClasse()))) {
                        playersclass.add(player.getClasse())
                    }
                    if (!(playersip.contains(player.getAccount().currentIp))) {
                        playersip.add(player.getAccount().currentIp)
                    }
                }
            }

            var Maxlvlmob = Maxlvlgroupe
            if(Maxlvlmob>200){
                Maxlvlmob=200
            }

            if(k ==0){
                k =1
            }

            val lvlMoyenPlayer = lvlWinners /k
            var BonuslvlMoyen = 1.0
            if(lvlMoyenPlayer >= Maxlvlmob){
                BonuslvlMoyen = (Maxlvlmob / lvlMoyenPlayer).toDouble() 
            }
            else{
                BonuslvlMoyen = (lvlMoyenPlayer / Maxlvlmob).toDouble() 
            }

            var BonusPerdiffclasse = 1 + ((playersclass.size.toDouble() / k.toDouble()) * 0.8)
            var BonusPerdiffip = 1 + ((playersip.size.toDouble() / k.toDouble()) * 0.8F.toDouble()) 
            if(BonusPerdiffclasse < 1 ){
                BonusPerdiffclasse = 1.0
            }
            if(BonusPerdiffip < 1 ){
                BonusPerdiffip = 1.0
            }

            /** Fin New Bonuses **/

            /** Winners **/
            for (i in winners) {
                if(i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                    continue
                if(i.isDouble())
                    continue
                var bonusVip = 1.0
                val player = i.getPlayer()
                if (player != null) {
                    if (player.getAccount().vip == 1) {
                        bonusVip = 1.15
                    }
                }
                if (player != null && getType() != Constant.FIGHT_TYPE_CHALLENGE)
                    player.calculTurnCandy()
                if (getType() == Constant.FIGHT_TYPE_PVT || getType() == Constant.FIGHT_TYPE_PVM || getType() == Constant.FIGHT_TYPE_CHALLENGE || getType() == Constant.FIGHT_TYPE_DOPEUL) {
                    var drops = ""
                    var xpPlayer = 0L
                    var xpGuild = 0L
                    var xpMount = 0L
                    var xpPlayer2 = 0L
                    var percentBonusFinal = 0L
                    var winKamas: Int = 0
                    val XP: AtomicReference<Long> = AtomicReference()
                    /** Xp,kamas **/
                    if (player != null) {
                        //xpPlayer = FormuleOfficiel.getXp(i, winners, totalXP, nbbonus, (getMobGroup() != null ? getMobGroup().getStarBonus() : 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners)
                        xpPlayer2 = FormuleOfficiel.getXp2(i, winners, totalXP.toLong(),BonuslvlMoyen , (if (getMobGroup() != null) getMobGroup().getStarBonus() else 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners,BonusPerdiffip,BonusPerdiffclasse,player.isXpOffilike)
                        //player.sendMessage("Con el antiguo método de cálculo habrías ganado " + xpPlayer+ " XP")
                        XP.set(xpPlayer2)
                        if(player.isXpOffilike)
                            percentBonusFinal =0
                        else
                            percentBonusFinal = (Math.round(BonusPerdiffip * 100) - 100) + (Math.round(BonusPerdiffclasse * 100) - 100) + (Math.round(bonusVip * 100) - 100)
                        if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1) {
                            if (player != null && memberGuild != 0)
                                if (player.getGuildMember() != null)
                                    xpGuild = Math.floor((this.getCollector()!!.xp / memberGuild).toDouble()).toLong()
                        } else
                            xpGuild = Formulas.getGuildXpWin(i, XP)
                        if (player.isOnMount()) {
                            xpMount = Formulas.getMountXpWin(i, XP)
                            player.getMount()!!.addXp(xpMount)
                            SocketManager.GAME_SEND_Re_PACKET(player, "+", player.getMount()!!)
                        }

                        if(player.noxp) {
                            XP.set(0L)
                        }

                    }


                    winKamas = if ((this.getType()).toInt() == Constant.FIGHT_TYPE_PVT && win == 1)
                            Math.floor((kamas!!.first / winners.size).toDouble()).toInt() else Formulas.getKamasWin(i, winners, kamas!!.first, kamas.second)
                    /** Xp,kamas **/
                    /**********************/
                    /**       Drop       **/
                    /**********************/
                    var objectsWon: MutableMap<Int, Int> = HashMap()
                    val itemWon2: MutableMap<Int, Int> = HashMap()
                    val nativeWon: MutableMap<Int, Int> = HashMap()
                    if (this.getType() == Constant.FIGHT_TYPE_PVT && win == 1 && dropsCollector != null) {
                        val objectPerPlayer = (Math.floor(dropsCollector.size.toDouble()).toInt() / winners.size)
                        var counter = 0
                        val temporary2: ArrayList<GameObject> = ArrayList(dropsCollector)
                        Collections.shuffle(temporary2)
                        for (`object` in temporary2) {
                            if (counter <= objectPerPlayer) {
                                objectsWon.put(`object`.getTemplate().getId(), `object`.getQuantity())
                                (dropsCollector as MutableCollection<GameObject>).remove(`object`)
                                World.world.removeGameObject(`object`.getGuid())
                                counter++
                            }
                        }
                    } else {
                        val temporary3: ArrayList<Drop> = ArrayList(dropsPlayers)
                        //temporary3.addAll(World.world.getEtherealWeapons(i.isInvocation() ? i.getInvocator().getLvl() : i.getLvl()).stream().map { objectTemplate -> //Drop(objectTemplate.getId(), 0.001, 0) }.collect(Collectors.toList()))
                        try {
                            if (this.getType() == Constant.FIGHT_TYPE_PVM && win == 1) {

                               //temporary3.addAll(World.world.getPotentialBlackItem((Maxlvlmob).toInt(), this.fightdifficulty).stream().map { objectTemplate -> //             Drop(objectTemplate.getId(), 0.01, 0) }.collect(Collectors.toList()))
                                for (entry in loosers) {
                                    temporary3.add( World.world.getPotentialRuneReini( entry.getLvl() , this.fightdifficulty ))
                                    var boost = ((entry.getLvl()).toDouble()/100.0)
                                    if(boost<=1.0) {
                                        boost = 1.0
                                    }

                                    // TODO : Hacer un truc más limpia para los eventos drop sobria los boss temporal
                                    /*if(ArrayUtils.contains(Constant.BOSS_ID, entry.getMob().template.getId())) {
                                        temporary3.add(Drop(9617, (0.05D * (boost)), 0, true))
                                        temporary3.add(Drop(8693, (0.05D * (boost)), 0, true))
                                    }*/

                                    if (ArrayUtils.contains(Constant.BOSS_ID, entry.getMob()!!.template.getId()) && this.fightdifficulty == 3) {
                                        temporary3.add(Drop(12827, 0.1*(boost*2), 0,true))
                                    }
                                    if (ArrayUtils.contains(Constant.BOSS_ID, entry.getMob()!!.template.getId()) && this.fightdifficulty == 4) {
                                        temporary3.add(Drop(12780, 0.1*(boost*2), 0,true))
                                    }
                                    if (this.fightdifficulty == 4) {
                                        temporary3.add(Drop(12885, 5*boost, 0,true))
                                        temporary3.add(Drop(12839, 0.1*(boost), 0,true))
                                    }
                                }

                            }
                        }
                        catch (e: Exception) {
                            if(player != null) {
                                player.sendMessage(e.toString())
                            }
                        }

                        Collections.shuffle(temporary3)
                        val conquestFactor = World.world.getConquestBonusNew(player)
                        for (drop in temporary3) {
                            var prospecting = i.getPros() / 100.0
                            if (prospecting < 1) prospecting = 1.0
                            val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                            var chance = 0.0
                            if (drop.isNoPPInfluence())
                                chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * 1 * conquestFactor * challengeFactor * 1 * 1 * chancebase * BonusPerdiffip * BonusPerdiffclasse * bonusVip ).replace(',', '.'))
                            else
                                chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * prospecting * conquestFactor * challengeFactor * starFactor * Config.INSTANCE.RATE_DROP * chancebase * BonusPerdiffip * BonusPerdiffclasse * bonusVip ).replace(',', '.'))
                            var ok = false
                            when ((drop.getAction()).toInt()) {
                                4 -> {
                                    if (player != null && ConditionParser.validConditions(player, "QE=" + drop.getCondition()))
                                        ok = true
                                }
                            }


                            /*if(player != null) {
                                if (fightdifficulty == 3 && drop.getObjectId() == 12827) {
                                    player.sendMessage("Tenías " + chance + "% de drop la montura en este jefe")
                                }
                                if (fightdifficulty == 4 && drop.getObjectId() == 12780) {
                                    player.sendMessage("Tenías " + chance + "% de drop la montura en este jefe")
                                }
                            }*/

                            if (jet < chance || ok) {
                                val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                                if (objectTemplate == null)
                                    continue
                                if(fightdifficulty == 4){
                                    if(objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS && objectTemplate.getType() != Constant.ITEM_TYPE_FAMILIER && objectTemplate.getId() != 12780 && objectTemplate.getId() != 12885 && objectTemplate.getType() != Constant.ITEM_TYPE_RUNE_FORGEMAGIE  )
                                        continue
                                }

                                quantity = 1
                                var minQuantity = quantity+fightdifficulty
                                var maxQuantity = Config.INSTANCE.RATE_DROP + (fightdifficulty)
                                /*minQuantity = Math.round(minQuantity * (4/k) )
                                maxQuantity = Math.round(maxQuantity * (4/k) );*/


                                if(fightdifficulty == 2 ){
                                    minQuantity = Math.round(minQuantity.toFloat())
                                    maxQuantity = Math.round(maxQuantity*1.5f)
                                }
                                if(fightdifficulty == 3 ){
                                    minQuantity = minQuantity
                                    maxQuantity = maxQuantity*2
                                }
                                if( ArrayUtils.contains( Constant.FILTER_RESSOURCES, objectTemplate.getType() ) && (objectTemplate.getType() != Constant.ITEM_TYPE_CLEFS) && (objectTemplate.getId() != 12885) ) {
                                    quantity = Formulas.getRandomValue(minQuantity, maxQuantity)
                                }

                                if( quantity ==1 && drop.getLocalPercent() >= 100) {
                                    quantity = (Math.round(drop.getLocalPercent()).toInt()/100) 
                                }

                                var itsOk = false
                                var unique = false
                                when (drop.getAction()) {
                                    -2 -> {
                                        unique = true
                                        itsOk = true
                                    }
                                    -1 -> {
                                        itsOk = true
                                    }
                                    1 -> {

                                    }
                                    2 -> {
                                        for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition()))
                                            if (id.equals(java.lang.String.valueOf(getMap().getId())))
                                                itsOk = true
                                    }
                                    3 -> {
                                        if (this.getMapOld().getSubArea() == null)
                                            break
                                        when (drop.getCondition()) {
                                            "0" -> {
                                                if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                    itsOk = true
                                            }
                                            "1" -> {
                                                if (this.getMapOld().getSubArea()!!.alignement == 1)
                                                    itsOk = true
                                            }
                                            "2" -> {
                                                if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                    itsOk = true
                                            }
                                            "3" -> {
                                                if (this.getMapOld().getSubArea()!!.alignement == 3)
                                                    itsOk = true
                                            }
                                            else -> {
                                                itsOk = true
                                            }
                                        }

                                    }
                                    4 -> {
                                        if (ConditionParser.validConditions(player, "QE=" + drop.getCondition()))
                                            itsOk = true
                                    }
                                    5 -> {
                                        if (player == null) break
                                        if (player.getNbItemTemplate(objectTemplate.getId()) > 0) break
                                        itsOk = true
                                    }
                                    6 -> {
                                        if (player == null) break
                                        val item = (drop.getCondition()).toInt()
                                        if (item == 2039) {
                                            if (this.getMap().id == (7388).toShort()) {
                                                if (player.hasItemTemplate(item, 1))
                                                    itsOk = true
                                            } else
                                                itsOk = false
                                        } else if (player.hasItemTemplate(item, 1))
                                            itsOk = true
                                    }
                                    7 -> {
                                        if (player == null) break
                                        if (player.hasItemTemplate(objectTemplate.getId(), 1))
                                            break
                                        for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition())) {
                                            if (id.equals(java.lang.String.valueOf(this.getMap().getId()))) {
                                                itsOk = true
                                            }
                                        }

                                    }
                                    8 -> {
                                        val split = java.util.regex.Pattern.compile(",").split(drop.getCondition())
                                        quantity = Formulas.getRandomValue((split[0]).toInt(), (split[1]).toInt())
                                        itsOk = true
                                    }
                                    9 -> {
                                        if (player != null && Minotoror.isValidMap(player.getCurMap()))
                                            itsOk = true
                                    }
                                    10 -> {
                                        if (player == null) break
                                        val diff = (drop.getCondition()).toInt()
                                        if (this.fightdifficulty  >= diff)
                                            itsOk = true
                                    }
                                    999 -> {
                                        itsOk = true
                                    }
                                    else -> {
                                        itsOk = true
                                    }
                                }
                                if (itsOk) {
                                    // GESTIÓN BLACK OBJETO
                                    if (player != null || (i.getMob() != null && i.getMob()!!.template.getId() == 285)) {
                                        val target = if (player != null) player else i.getInvocator()!!.getPlayer()
                                        val chief = target!!.getSlaveLeader()
                                        if (chief != null) { // Si el jefe a noitem
                                            if (chief.noblackitems) {
                                                if (drop.isBlackitem()) {
                                                    continue
                                                }
                                            }
                                        }
                                        if (target.noblackitems) {
                                            if (drop.isBlackitem()) {
                                                continue
                                            }
                                        }
                                    }

                                    objectsWon.put(objectTemplate.getId(), (if (objectsWon.get(objectTemplate.getId()) == null) quantity else objectsWon.get(objectTemplate.getId())!! + quantity))
                                    if (unique) dropsPlayers.remove(drop)
                                }
                            }
                        }
                        nativeWon.putAll(objectsWon)
                        SmartLootEngine.apply(objectsWon, i, loosers, totalProspecting)
                        /** Drop Cazador **/
                        if (player != null) {
                            val temporary: ArrayList<Drop> = ArrayList(dropsMeats)
                            Collections.shuffle(temporary)
                            val weapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
                            val ok = job.DemonisJobs.TOOLLESS || (weapon != null && weapon.getStats().getEffect(795) == 1)
                            if(ok) {
                                for (drop in temporary) {
                                    val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                                    val chance = java.lang.Double.parseDouble(formatter.format(drop.getLocalPercent() * (i.getPros() / 100.0)).replace(',', '.'))
                                    if (jet < chance) {
                                        val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                                        if (drop.getAction() == 1 && objectTemplate != null && player.getMetierByID(41) != null && player.getMetierByID(41)!!.get_lvl() >= drop.getLevel())
                                            itemWon2.put(objectTemplate.getId(), (if (itemWon2.get(objectTemplate.getId()) == null) 0 else itemWon2.get(objectTemplate.getId())!!) + 1)
                                    }
                                }
                            }
                        }
                    }

                    // La se atribuye los drops
                    if (player != null || (i.getMob() != null && i.getMob()!!.template.getId() == 285)) {
                        if (player != null) {
                            if (this.getTrainerWinner() != -1 && i.getId() == this.getTrainerWinner() && player.getMount() == null) {
                                val color = Formulas.getCouleur(amande, rousse, doree)
                                val mount = Mount(color, i.getId(), false)
                                player.setMount(mount)
                                SocketManager.GAME_SEND_Re_PACKET(player, "+", mount)
                                SocketManager.GAME_SEND_Rx_PACKET(player)
                                SocketManager.GAME_SEND_STATS_PACKET(player)
                                if (drops.length > 0) drops += ","
                                when ((color).toInt()) {
                                    20 -> {
                                        drops += "7807~1"
                                    }
                                    10 -> {
                                        drops += "7809~1"
                                    }
                                    18 -> {
                                        drops += "7864~1"
                                    }
                                }
                            }
                            if (i.getId() == this.getCaptWinner() && this.getFullSoul() != null) {
                                if (drops.length > 0)
                                    drops += ","
                                drops += this.getFullSoul().getTemplate().getId().toString() + "~" + 1
                                if (player.addObjet(this.getFullSoul(), false))
                                    World.world.addGameObject(this.getFullSoul(), true)
                            }
                            if(list != null) {
                                val value = list.get(i.getPlayer())
                                if(value != null && !value.isEmpty())
                                    drops += (if (drops.isEmpty()) "" else ",") + value
                            }
                        }

                        for (entry in objectsWon.entries) {
                            val objectTemplate = World.world.getObjTemplate(entry.key)
                            if(player == null && i.getInvocator() == null) break
                            if (objectTemplate == null) continue
                            //if (drops.length > 0) drops += ","
                            var target = if (player != null) player else i.getInvocator()!!.getPlayer()
                            val chief = target!!.getSlaveLeader()
                            if(chief != null){ // Si el jefe a noitem
                                if(chief.noitems ){
                                    if(ArrayUtils.contains( Constant.ITEM_TYPE_WITH_RARITY, objectTemplate.getType() ) && objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS ){
                                        //target.sendMessage("El objeto " + objectTemplate.getName().toString() + " ignorado del drop porque " + target.getName().toString() + " Ha lanzado .noitems")
                                        continue
                                    }
                                }
                            }

                            if(target.noitems){ // Si la objetivo a noitem
                                if(ArrayUtils.contains( Constant.ITEM_TYPE_WITH_RARITY, objectTemplate.getType() ) && objectTemplate.getType() != Constant.ITEM_TYPE_DOFUS ){
                                    //target.sendMessage("El objeto " + objectTemplate.getName().toString() + " ignorado del drop porque " + target.getName().toString() + " Ha lanzado .noitems")
                                    continue
                                }
                            }


                            val rarityDrop =this.getType()==Constant.FIGHT_TYPE_PVM && feature.rarity.ItemRarity.eligible(objectTemplate)
                            if(!rarityDrop){if (drops.length > 0) drops += ",";drops += objectTemplate.getId().toString() + "~" + entry.value;}
                            //target.sendMessage(drops)
                            try{

                                if(chief != null ){
                                    if(target.redirectHeroLootTo(chief)){
                                        if(objectTemplate.getType() != Constant.ITEM_TYPE_CLEFS && objectTemplate.getType() != Constant.ITEM_TYPE_OBJET_MISSION && objectTemplate.getType() != Constant.ITEM_TYPE_QUETES){
                                            target = chief
                                        }
                                    }
                                }
                            }
                            catch (e: Exception){
                                target.sendMessage("Error :"+ e.toString())
                                if (Logging.USE_LOG)
                                    Logging.getInstance().write("getGE", "drop error" + e.message + " " + e.localizedMessage)
                            }


                            if (objectTemplate.getType() == 32 && player != null) {
                                player.setMascotte(entry.key)
                            } else {

                                if(rarityDrop){
                                    val nativeQuantity =nativeWon.getOrDefault(entry.key,0)
                                    for (unit in 0 until entry.value){
                                        val origin =if (unit < nativeQuantity) feature.rarity.ItemRarity.Origin.DROP_PVM_NATIVE else feature.rarity.ItemRarity.Origin.DROP_PVM_SMARTLOOT
                                        val awarded =feature.rarity.ItemRarity.createPvm(objectTemplate,origin)
                                        if(target!!.addObjet(awarded!!,true))World.world.addGameObject(awarded,true)
                                        if(drops.length>0)drops+=","
                                        drops+=objectTemplate.getId().toString()+"~1~"+awarded.getRarity()
                                    }
                                    continue
                                }
                                val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplicationAndRarityBoost(target!!.getItems().values, entry.value, false,fightdifficulty)
                                if (newObj != null) {
                                    if (target.addObjet(newObj, true))
                                        World.world.addGameObject(newObj, true)
                                }

                                if(newObj!!.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE && newObj.getTemplate().getId() != 7807 && newObj.getTemplate().getId() != 7809 && newObj.getTemplate().getId() != 7864 && player!= null){
                                    val mount = Mount(Constant.getMountColorByParchoTemplate(newObj.getTemplate().getId()), player.getId(), false)
                                    newObj.clearStats()
                                    newObj.getStats().addOneStat(995, - (mount.getId()))
                                    newObj.getTxtStat().put(996, player.getName())
                                    newObj.getTxtStat().put(997, mount.getName())
                                    mount.setCastrated()
                                }
                            }

                        }

                        for (entry in itemWon2.entries) {
                            val objectTemplate = World.world.getObjTemplate(entry.key)
                            if(player == null && i.getInvocator()!!.getPlayer() == null) break
                            if (objectTemplate == null) continue
                            if (drops.length > 0) drops += ","
                            drops += entry.key.toString() + "~" + entry.value
                            val target = if (player != null) player else i.getInvocator()!!.getPlayer()
                            val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplication(target!!.getItems().values, entry.value, false)
                            if (newObj != null) {
                                if (target.addObjet(newObj, true))
                                    World.world.addGameObject(newObj, true)
                            }

                        }

                        if (this.getType() == Constant.FIGHT_TYPE_DOPEUL) {
                            for (F in loosers) {
                                val mob = F.getMob()
                                val m = mob!!.template
                                if (m == null)
                                    continue
                                val IDmob = m.getId()
                                if (drops.length > 0)
                                    drops += ","
                                drops += Constant.getCertificatByDopeuls(IDmob).toString() + "~1"
                                // Certificado :
                                val OT2 = World.world.getObjTemplate(Constant.getCertificatByDopeuls(IDmob))
                                if(OT2 != null) {
                                    val obj2 = OT2.createNewItem(1, false,0)
                                    if (player!!.addObjet(obj2!!, true))// Si el jugador no tenía de objeto similar
                                        World.world.addGameObject(obj2, true)
                                    obj2.refreshStatsObjet("325#0#0#" + System.currentTimeMillis())
                                    SocketManager.GAME_SEND_Ow_PACKET(player)
                                }
                            }
                        }
                        if (this.getType() == Constant.FIGHT_TYPE_PVM && player != null) {
                            var bouftou = 0
                            var tofu = 0

                            for (mob in getMobGroup().getMobs().values) {
                                when ((mob.template.getId()).toInt()) {
                                    793 -> {
                                        bouftou++
                                    }
                                    794 -> {
                                        tofu++
                                    }
                                    289 -> {
                                        if (player.getCurMap().getSubArea()!!.id == 211)
                                            Monster.MobGroup.MAITRE_CORBAC.repop(player.getCurMap().getId())
                                    }
                                }
                            }




                            if (Config.INSTANCE.HALLOWEEN) {
                                if ((bouftou > 0 || tofu > 0) && !player.hasEquiped(976)) {
                                    if (bouftou > tofu) {
                                        drops += (if (drops.length > 0) "," else "") + "8169~1"
                                        player.setMalediction(8169)
                                        player.setFullMorph(Formulas.getRandomValue(16, 20), false, false)
                                    } else if (tofu > bouftou) {
                                        drops += (if (drops.length > 0) "," else "") + "8170~1"
                                        player.setMalediction(8170)
                                        player.setFullMorph(Formulas.getRandomValue(21, 25), false, false)
                                    } else {
                                        when ((Formulas.getRandomValue(1, 2)).toInt()) {
                                            1 -> {
                                                drops += (if (drops.length > 0) "," else "") + "8169~1"
                                                player.setMalediction(8169)
                                                player.setFullMorph(Formulas.getRandomValue(16, 20), false, false)
                                            }
                                            2 -> {
                                                drops += (if (drops.length > 0) "," else "") + "8170~1"
                                                player.setMalediction(8170)
                                                player.setFullMorph(Formulas.getRandomValue(21, 25), false, false)
                                            }
                                        }
                                    }
                                }
                            }
                            if(!player.isMultiman()) {
                                when ((player.getCurMap().getId()).toInt()) {
                                    8984 -> {
                                        val obj = World.world.getObjTemplate(8012)!!.createNewItem(1, false, 0)
                                        if (player.addObjet(obj!!, true))
                                            World.world.addGameObject(obj, true)
                                        drops += (if (drops.length > 0) "," else "") + "8012~1"
                                    }
                                }
                            }
                        }
                        /**********************/
                        /**     Fin Drop     **/
                        /**********************/

                        if (player != null) {
                            xpPlayer = XP.get()
                            if (xpPlayer != 0L) {
                                if (player.getMorphMode()) {
                                    val obj = player.getObjetByPos(Constant.ITEM_POS_ARME)
                                    if (obj != null)
                                        if (Constant.isIncarnationWeapon(obj.getTemplate().getId()))
                                            if (player.addXpIncarnations(xpPlayer))
                                                i.setLevelUp(true)
                                } else if (player.addXp(xpPlayer))
                                    i.setLevelUp(true)
                            }

                            if (winKamas != 0)
                                player.addKamas(winKamas.toLong())
                            if (xpGuild > 0 && player.getGuildMember() != null)
                                player.getGuildMember()!!.giveXpToGuild(xpGuild)
                        }
                        if (winKamas != 0 && i.isInvocation() && !i.isDouble() && i.getInvocator()!!.getPlayer() != null)
                            i.getInvocator()!!.getPlayer()!!.addKamas(winKamas.toLong())
                    }


                    val p = StringBuilder()
                    p.append("2;")
                    p.append(i.getId()).append(";")
                    p.append(i.getPacketsName()).append(";")
                    p.append(i.getLvl()).append(";")
                    p.append(percentBonusFinal).append(";")
                    p.append((if (i.isDead()) "1" else "0")).append(";")
                    p.append(i.xpString(";")).append(";")
                    p.append((if (xpPlayer == 0L) "" else xpPlayer)).append(";")
                    p.append((if (xpGuild == 0L) "" else xpGuild)).append(";")
                    p.append((if (xpMount == 0L) "" else xpMount)).append(";")
                    p.append(drops).append(";") // Drop
                    p.append((if (winKamas == 0) "" else winKamas)).append("|")
                    gains.put(i.getId(), p)
                } else {
                    // Si es un neutro, no se gana de puntos
                    var winH = 0
                    var winD = 0

                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                        if (i.isInvocation() || i.isPrisme() || i.isMob() || i.isDouble())
                            continue
                        if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                            if (getInit1().getPlayer()!!.get_align().toInt() != 0 && getInit0().getPlayer()!!.get_align().toInt() != 0) {
                                if (getInit1().getPlayer()!!.getAccount().currentIp.compareTo(getInit0().getPlayer()!!.getAccount().currentIp) != 0)
                                    winH = Formulas.calculHonorWin(winners, loosers, i)
                                if (player!!.getDeshonor() > 0)
                                    winD = -1
                            }
                        } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE)
                            winH = Formulas.calculHonorWin(winners, loosers, i)
                        if (player!!.get_align().toInt() != 0) {
                            if (player.get_honor() + winH < 0)
                                winH = -player.get_honor()
                            player.addHonor(winH)
                            player.setDeshonor(player.getDeshonor() + winD)
                        }

                        var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                        if (maxHonor == -1) maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                        val temporary = StringBuilder()
                        temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                        temporary.append(player.get_honor()).append(";")
                        temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                        temporary.append(winH).append(";")
                        temporary.append(player.getGrade()).append(";")
                        temporary.append(player.getDeshonor()).append(";")
                        temporary.append(winD)
                        temporary.append(";")
                        temporary.append(if (stalk) "10275~" + quantity else "")
                        if(Config.INSTANCE.HEROIC && list != null) {
                            var value: String? = null
                            value = list.get(player)
                            if(value != null)
                                if(!value.isEmpty())
                                    temporary.append(if (stalk) "," else "").append(value)
                        }
                        temporary.append(";").append(Formulas.getRandomValue(kamas!!.first, kamas.second)).append(";0;0;0;0|")
                        temporary.append(";;0;0;0;0;0|")
                        gains.put(i.getId(), temporary)
                    } else if(this.getType() == Constant.FIGHT_TYPE_PVT) {
                      if(i.isCollector())
                      {
                          i.getCollector()!!.isDead = false
                      }
                    } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
                        if (player != null) {
                            if (player.get_honor() + winH < 0)
                                winH = -player.get_honor()
                            player.addHonor(winH)
                            if (player.getDeshonor() - winD < 0)
                                winD = 0
                            player.setDeshonor(player.getDeshonor() - winD)
                            var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                            if (maxHonor == -1)
                                maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                            val temporary = StringBuilder()
                            temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                            temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                            temporary.append(player.get_honor()).append(";")
                            temporary.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                            temporary.append(winH).append(";")
                            temporary.append(player.getGrade()).append(";")
                            temporary.append(player.getDeshonor()).append(";")
                            temporary.append(winD)
                            temporary.append(";;0;0;0;0;0|")
                            gains.put(i.getId(), temporary)
                        } else {
                            val prism = i.getPrism()
                            winH = winH * 5
                            if (prism!!.honor + winH < 0) winH = -prism.honor
                            winH *= 3
                            prism.addHonor(winH)
                            var maxHonor = World.world.getExpLevel(prism.level + 1)!!.pvp
                            if (maxHonor == -1)
                                maxHonor = World.world.getExpLevel(prism.level)!!.pvp
                            val temporary = StringBuilder()
                            temporary.append("2;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                            temporary.append(World.world.getExpLevel(prism.level)!!.pvp).append(";")
                            temporary.append(prism.honor).append(";")
                            temporary.append(maxHonor).append(";")
                            temporary.append(winH).append(";")
                            temporary.append(prism.level).append(";")
                            temporary.append("0;0;;0;0;0;0;0|")
                            gains.put(i.getId(), temporary)
                        }
                    }
                }
            }

            Collections.shuffle(winners)
            val invoks: MutableMap<Int, Int> = HashMap()
            winners.stream().filter { i -> i.isInvocation() && i.getMob() != null }.filter { i -> i.getMob()!!.template.getId() == 285 }.forEach { i -> invoks.put(i.getId(), i.getInvocator()!!.getId()) }
            if (invoks != null && invoks.size > 0)
                for (entry in invoks.entries)
                    winners = this.deplace(winners, entry.value, entry.key)
            winners.stream().filter { fighter -> !(fighter.isInvocation() && fighter.getMob() != null && fighter.getMob()!!.template.getId() != 285) }.filter { fighter -> !fighter.isDouble() && gains.get(fighter.getId()) != null }.forEach { fighter -> packet.append(gains.get(fighter.getId()).toString()) }
            /** Fin winner **/

            /** Looser **/
            for (i in loosers) {
                if(i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                    continue
                if(i.isDouble())
                    continue
                val player = i.getPlayer()
                if (player != null && this.getType() != Constant.FIGHT_TYPE_CHALLENGE)
                    player.calculTurnCandy()
                if (this.getType() != Constant.FIGHT_TYPE_AGRESSION && this.getType() != Constant.FIGHT_TYPE_CONQUETE) {
                    val temporary = StringBuilder()
                    if (i.getPdv() == 0 || i.hasLeft() || i.isDead())
                        temporary.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;1").append(";").append(i.xpString(";")).append(";;;;|")
                    else
                        temporary.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;0").append(";").append(i.xpString(";")).append(";;;;|")
                    packet.append(temporary)
                } else {
                    // Si es un neutro, no se gana de puntos
                    var winH = 0
                    var winD = 0
                    if (this.getType() == Constant.FIGHT_TYPE_AGRESSION) {
                        if (getInit1().getPlayer()!!.get_align().toInt() != 0 && getInit0().getPlayer()!!.get_align().toInt() != 0)
                            if (getInit1().getPlayer()!!.getAccount().currentIp.compareTo(getInit0().getPlayer()!!.getAccount().currentIp) != 0)
                                winH = Formulas.calculHonorWin(winners, loosers, i)
                        if (player == null)
                            continue
                        if (player.get_align().toInt() != 0) {
                            player.remHonor(if (player.get_honor() + winH < 0) -player.get_honor() else -winH)
                            if (player.getDeshonor() - winD < 0)
                                winD = 0
                            player.setDeshonor(player.getDeshonor() - winD)
                        }

                        var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                        if (maxHonor == -1)
                            maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                        packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                        packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                        packet.append(player.get_honor()).append(";")
                        packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                        packet.append(winH).append(";")
                        packet.append(player.getGrade()).append(";")
                        packet.append(player.getDeshonor()).append(";")
                        packet.append(winD)
                        packet.append(";;0;0;0;0;0|")
                    } else if(this.getType() == Constant.FIGHT_TYPE_PVT) {
                        if(i.isCollector())
                        {
                            i.getCollector()!!.isDead = true
                        }
                    } else if (this.getType() == Constant.FIGHT_TYPE_CONQUETE) {
                        winH = Formulas.calculHonorWin(winners, loosers, i)
                        if (player != null) {
                            winH = 0
                            if (player.getDeshonor() - winD < 0)
                                winD = 0
                            var maxHonor = World.world.getExpLevel(player.getGrade() + 1)!!.pvp
                            if (maxHonor == -1)
                                maxHonor = World.world.getExpLevel(player.getGrade())!!.pvp
                            player.setDeshonor(player.getDeshonor() - winD)
                            packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                            packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) World.world.getExpLevel(player.getGrade())!!.pvp else 0).append(";")
                            packet.append(player.get_honor()).append(";")
                            packet.append(if (player.get_align().toInt() != Constant.ALIGNEMENT_NEUTRE) maxHonor else 0).append(";")
                            packet.append(winH).append(";")
                            packet.append(player.getGrade()).append(";")
                            packet.append(player.getDeshonor()).append(";")
                            packet.append(winD)
                            packet.append(";;0;0;0;0;0|")
                        } else {
                            val prism = i.getPrism()
                            if (prism!!.honor + winH < 0)
                                winH = -prism.honor
                            var maxHonor = World.world.getExpLevel(prism.level + 1)!!.pvp
                            if (maxHonor == -1)
                                maxHonor = World.world.getExpLevel(prism.level)!!.pvp
                            prism.addHonor(winH)
                            packet.append("0;").append(i.getId()).append(";").append(i.getPacketsName()).append(";").append(i.getLvl()).append(";0;").append((if (i.isDead()) "1" else "0")).append(";")
                            packet.append(World.world.getExpLevel(prism.level)!!.pvp).append(";")
                            packet.append(prism.honor).append(";")
                            packet.append(maxHonor).append(";")
                            packet.append(winH).append(";")
                            packet.append(prism.level).append(";")
                            packet.append("0;0;;0;0;0;0;0|")
                        }
                    }
                }
            }
            /** Fin Looser **/


            /** Respawn Hotomani **/
            if(getType() == Constant.FIGHT_TYPE_PVM){
                if(fightdifficulty == 4) {
                    var playersWin = false
                    for (i in winners) {
                        if (i.isInvocation() && i.getMob() != null && i.getMob()!!.template.getId() != 285)
                            continue
                        if (i.isDouble())
                            continue
                        if (i.getPlayer() != null) {
                            playersWin = true
                            break
                        }
                    }

                    if (playersWin) {
                        // La se hace repop un grupo hotomani
                        if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, map!!.getId().toInt())) {
                            Hotomani.spawnGroupHotomani(map!!.getId())
                        }
                    } else {
                        // La se hace repop el grupo hotomani
                        val group = this.getMobGroup()
                        if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, map!!.getId().toInt())) {
                            Hotomani.spawnOldGroupHotomani(map!!.getId(), group)
                        }
                    }
                }
            }
            /** Fin Respawn Hotomani **/

            if (Collector.getCollectorByMapId(getMap().getId()) != null && getType() == Constant.FIGHT_TYPE_PVM) {
                val collector = Collector.getCollectorByMapId(getMap().getId())!!
                val winxp = FormuleOfficiel.getXp(collector, winners, totalXP, nbbonus.toByte(), (if (getMobGroup() != null) getMobGroup().getStarBonus() else 0), challXp, lvlMax, lvlMin, lvlLoosers, lvlWinners) / 10
                val winkamas = Math.floor(Formulas.getKamasWinPerco(kamas!!.first, kamas.second).toDouble()).toLong()
                collector.xp = collector.xp + winxp
                collector.kamas = collector.kamas + winkamas
                val guild = World.world.getGuild(collector.guildId)
                packet.append("5;").append(collector.id).append(";").append(collector.getFullName()).append(";").append(World.world.getGuild(collector.guildId).lvl).append(";0;")
                packet.append(guild.lvl).append(";")
                packet.append(guild.xp).append(";")
                packet.append("0").append(";")
                packet.append(World.world.getGuildXpMax(guild.lvl)).append(";")
                packet.append(";") // XpGagner
                packet.append(winxp).append(";") // XpGuilde
                packet.append(";") // Montura

                var drops = ""
                val temporary: ArrayList<Drop> = ArrayList(dropsPlayers)
                Collections.shuffle(temporary)
                val objectsWon: MutableMap<Int, Int> = HashMap()
                if (collector.getPodsTotal() < collector.getMaxPod()) {
                    for (drop in temporary) {
                        val jet = java.lang.Double.parseDouble(formatter.format(Math.random() * 100).replace(',', '.'))
                                val chance = ((drop.getLocalPercent()).toInt() * (World.world.getGuild(collector.guildId).getStats(EffectConstant.STATS_ADD_PROS) / 100.0))
                        if (jet < chance) {
                            val objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                            if (objectTemplate == null)
                                continue
                            var itsOk = false
                            var unique = false
                            when (drop.getAction()) {
                                -2 -> {
                                    unique = true
                                    itsOk = true
                                }
                                -1 -> {
                                    itsOk = true
                                }
                                1 -> {

                                }
                                2 -> {
                                    for (id in java.util.regex.Pattern.compile(",").split(drop.getCondition()))
                                        if (id.equals(getMap().getId().toString() + ""))
                                            itsOk = true
                                }
                                3 -> {
                                    if (this.getMapOld().getSubArea() == null)
                                        break
                                    when (drop.getCondition()) {
                                        "0" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                itsOk = true
                                        }
                                        "1" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 1)
                                                itsOk = true
                                        }
                                        "2" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 2)
                                                itsOk = true
                                        }
                                        "3" -> {
                                            if (this.getMapOld().getSubArea()!!.alignement == 3)
                                                itsOk = true
                                        }
                                        else -> {
                                            itsOk = true
                                        }
                                    }

                                }
                                4 -> {
                                    if (objectTemplate.getId() == 2553)//Gran boulet
                                        itsOk = true
                                }
                                5 -> {
                                    itsOk = false
                                }
                                6, 7 -> {

                                }
                                else -> {
                                    itsOk = true
                                }
                            }

                            if (itsOk) {
                                objectsWon.put(objectTemplate.getId(), (if (objectsWon.get(objectTemplate.getId()) == null) 0 else objectsWon.get(objectTemplate.getId())!!) + 1)
                                if (unique)
                                    dropsPlayers.remove(drop)
                            }
                        }
                    }

                    for (entry in objectsWon.entries) {
                        val objectTemplate = World.world.getObjTemplate(entry.key)
                        if (objectTemplate == null || collector.getPodsTotal() + objectTemplate.getPod() * entry.value >= collector.getMaxPod())
                            continue
                        if (drops.length > 0) drops += ","
                        drops += entry.key.toString() + "~" + entry.value
                        val newObj = World.world.getObjTemplate(objectTemplate.getId())!!.createNewItemWithoutDuplication(collector.objects.values, entry.value, false)
                        if (newObj != null && collector.objects.get(newObj.getGuid()) == null) {
                            if (collector.addObjet(newObj))
                                World.world.addGameObject(newObj,true)
                        }
                    }
                }
                packet.append(drops).append(";") // Drop
                packet.append(winkamas).append("|")
                Database.getDynamics().collectorData.update(collector)
            }
            return packet.toString()
        } catch (e: Exception) {
            log.error("Error en getGE", e)
            logger.error("Error cuando el servidor iba a enviar el paquete 'GE' : " + e.message + " " + e.localizedMessage)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "Send fail : GE " + e.message + " " + e.localizedMessage )
            //println("Error cuando el servidor iba a enviar el paquete 'GE' : " + e.message + " " + e.localizedMessage)
        }
        return ""
    }

    fun deplace(TEAM1: ArrayList<Fighter>, Invocator: Int, Invocation: Int): ArrayList<Fighter> {
        var k = 0
        var p = 0
        var j = 0
        val s = TEAM1.size - 1
        var b = true
        var invok: Fighter? = null
        for (i in TEAM1) {
            if (i.getId() == Invocation) {
                invok = i
                b = false
            }
            if (!b && invok != i) {
                TEAM1.set((k - 1), i)
            }
            k++
        }
        TEAM1.set(s, invok!!)
        k = 0
        b = true
        for (i in TEAM1) {
            if (i.getId() == Invocator) {
                p = k
                b = false
            }
            if (!b && i.getId() != Invocator) {
                j++
                if (k < s)
                    TEAM1.set((s - j + 1), TEAM1.get(s - j))
            }
            k++
        }
        TEAM1.set(p + 1, invok)
        return TEAM1
    }

    fun getGTL(): String {
        var packet = "GTL"
        if (this.orderPlaying != null)
            for (f in this.orderPlaying!!)
                if(!f.isDead())
                    packet += "|" + f.getId()
        return packet + (0x00).toChar()
    }

    fun parseFightInfos(): String {
        val infos = StringBuilder()
        infos.append(getId()).append(";")
        val time = startTime + TimeZone.getDefault().getRawOffset()
        infos.append((if (getStartTime() == 0L) "-1" else time)).append(";")
        // Team1
        infos.append("0,") // 0 porque siempre jugador :)
        when (getType()) {
            Constant.FIGHT_TYPE_CHALLENGE -> {
                infos.append("0,")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
                // Team2
                infos.append("0,")
                infos.append("0,")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
            }
            Constant.FIGHT_TYPE_AGRESSION -> {
                infos.append(getInit0().getPlayer()!!.get_align().toInt()).append(",")
                infos.append(getTeam0().size).append(";")
                // Team2
                infos.append("0,")
                infos.append(getInit1().getPlayer()!!.get_align().toInt()).append(",")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
            }
            Constant.FIGHT_TYPE_CONQUETE -> {
                infos.append(getInit0().getPlayer()!!.get_align().toInt()).append(",")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
                // Team2
                infos.append("0,")
                infos.append(getPrism()!!.alignement).append(",")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
            }
            Constant.FIGHT_TYPE_PVM -> {

            }
            Constant.FIGHT_TYPE_DOPEUL -> {
                infos.append("0,")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
                // Team2
                infos.append("1,")
                if (getTeam0().isEmpty())
                    infos.append("0,")
                else
                    infos.append(getTeam1()[getTeam1().keys.toTypedArray()[0]]!!.getMob()!!.template.getAlign()).append(",")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
            }
            // Team2

            Constant.FIGHT_TYPE_PVT -> {
                infos.append("0,")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam0().values)).append(";")
                // Team2
                infos.append("3,")
                infos.append("0,")
                infos.append(this.getTeamSizeWithoutInvocation(this.getTeam1().values)).append(";")
            }
        }
        return infos.toString()
    }

    fun getTeamSizeWithoutInvocation(fighters: MutableCollection<Fighter>): Int {
        var i = 0
        for (fighter in fighters) if(!fighter.isInvocation()) i++
        return i
    }

    fun getFighterByOrdreJeu(): Fighter? {
        if (this.orderPlaying == null)
            return null
        if (this.curPlayer >= this.orderPlaying!!.size)
            this.curPlayer = this.orderPlaying!!.size - 1
        if (this.curPlayer < 0)
            this.curPlayer = 0
        val orderPlaying = this.orderPlaying!!
        if (orderPlaying.size <= 0)
            return null
        var current: Fighter? = null
        try {
            current = orderPlaying.get(this.curPlayer)
        } catch (e: Exception) {
            log.error("Error en getFighterByOrdreJeu", e)
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "getFighterByOrdreJeu error" + e.message + " " + e.localizedMessage)
        }
        return current
    }

    fun getOrderPlayingSize(): Int {
        if (this.orderPlaying == null)
            return 0
        val orderPlaying = this.orderPlaying!!
        if (orderPlaying.size <= 0)
            return 0
        return orderPlaying.size
    }

    fun haveFighterInOrdreJeu(f: Fighter): Boolean {
        return this.orderPlaying != null && f != null && this.orderPlaying!!.contains(f)
    }

    fun getOrderPlaying(): MutableList<Fighter> {
        return game.world.World.uncheckedCast(this.orderPlaying)
    }

    fun cast(fighter: Fighter, runnable: Runnable) {
        // El cerrojo de acción debe seguir la duración real del turno anunciada al cliente.
        // El antiguo hardcode 30000 bloqueaba déplacement, hechizos y CaC después 30 s,
        // même lorsque gameplay.combat.turnSeconds était configuré à 60 s.
        if (this.turn != null && System.currentTimeMillis() - this.turn!!.startTime >= this.turn!!.getDurationMillis()) {
            return
        }

        SocketManager.GAME_SEND_GAS_PACKET_TO_FIGHT(this, 7, fighter.getId())
        try { runnable.run(); } catch (e: Exception) {
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "cast error" + e.message + " " + e.localizedMessage)
            log.error("Error en cast", e)
        }
        SocketManager.GAME_SEND_GAF_PACKET_TO_FIGHT(this, 7, 0, fighter.getId())
    }

    fun getdifficulty(): Int {
        return this.fightdifficulty
    }

    fun isCurAction(): Boolean {
        if(!curAction.isEmpty()){
            return true
        }
        return false
    }

    fun getTurnTotal(): Int {
        return turnTotal
    }

    fun isTraped(): Boolean {
        return this.traped
    }

    fun setTraped(traped: Boolean) {
        this.traped = traped
    }

    fun removeTraped() {
        if(this.isTraped())
            TimerWaiter.addNext( {
                this.setTraped(false)
            },1000, TimeUnit.MILLISECONDS)
    }

    // Kotlin propiedad bridges for .x syntax se Java-style accessors
    val frigostEncounterId: Int
        @JvmName("getFrigostEncounterId\$bridge")
        get() = getFrigostEncounterId()

    val nextLowerFighterGuid: Int
        @JvmName("getNextLowerFighterGuid\$bridge")
        get() = getNextLowerFighterGuid()

    val gTL: String
        @JvmName("getGTL\$bridge")
        get() = getGTL()

    val fighterByOrdreJeu: Fighter?
        @JvmName("getFighterByOrdreJeu\$bridge")
        get() = getFighterByOrdreJeu()

    val orderPlayingSize: Int
        @JvmName("getOrderPlayingSize\$bridge")
        get() = getOrderPlayingSize()
}
