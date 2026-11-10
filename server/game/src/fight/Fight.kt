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

class Fight {
    companion object {
    @JvmStatic
    fun FightStateAddFlag(map: GameMap, player: Player) {
        map.getFights().stream().filter { fight -> fight.state == Constant.FIGHT_STATE_PLACE && fight.ranked == null }.forEach { fight -> 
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
                    SocketManager.GAME_SEND_ADD_IN_TEAM_PACKET_TO_PLAYER(player, fight.map!!, fight.getMobGroup()!!.getId(), F.value)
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

    fun buildSpellVisualPacket(spell: SpellGrade, targetCell: Int, visual: SpellVisual?): String {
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
    @JvmField var id = 0
    private var state = 0
    @JvmField var guildId = -1
    @JvmField var type = -1
    /** tipo/estado -> byte **/
    private var st1 = 0
    /** tipo/estado -> byte **/
    private var st2 = 0
    @JvmField var curPlayer = 0
    private var captWinner = -1
    private var curFighterPa = 0
    private var curFighterPm = 0
    @JvmField var curFighterUsedPa = 0
    @JvmField var curFighterUsedPm = 0
    private var curRemovedPa = 0
    private var curRemovedPm = 0
    @JvmField val team0: MutableMap<Int, Fighter> = HashMap()
    @JvmField val team1: MutableMap<Int, Fighter> = HashMap()
    private val deadList: LinkedHashMap<Int, Fighter> = LinkedHashMap()
    private val viewer: MutableMap<Int, Player> = HashMap()
    @JvmField var start0: ArrayList<GameCase>? = null
    @JvmField var start1: ArrayList<GameCase>? = null
    private val allChallenges: MutableMap<Int, Challenge> = HashMap()
    private val rholBack: MutableMap<Int, GameCase> = HashMap()
    private val allGlyphs: MutableList<Glyph> = ArrayList()
    @JvmField val allTraps: MutableList<Trap> = ArrayList()
    @JvmField var orderPlaying: MutableList<Fighter>? = ArrayList()
    private val capturer: ArrayList<Fighter> = ArrayList(8)
    private val trainer: ArrayList<Fighter> = ArrayList(8)
    @JvmField var launchTime = 0L
    @JvmField var startTime = 0L
    private var locked0 = false
    private var locked1 = false
    private var onlyGroup0 = false
    private var onlyGroup1 = false
    private var help0 = false
    private var help1 = false
    private var viewerOk = true
    private var haveKnight = false
    @JvmField var beginField = false
    private var checkTimer = false
    @JvmField var finish = false
    @JvmField var collectorProtect = false
    @JvmField var curAction = ""
    // Upstream 1.8.102 (Fight.java:123, sprint S07).
    @JvmField val monsterTurnTrace = fight.ia.MonsterTurnTrace()
    private var mobGroup: Monster.MobGroup? = null
    @JvmField var deathMatch: DeathMatch? = null
    @JvmField var kolizeum: TeamMatch? = null
    /** Combate puntuado 1 contra 1 (sprint 44): en vivo o contra un fantasma. */
    @JvmField var ranked: feature.league.ghost.RankedSession? = null
    @JvmField var collector: Collector? = null
    @JvmField var prism: Prism? = null
    @JvmField var map: GameMap? = null
    private var mapOld: GameMap? = null
    private var init0: Fighter? = null
    private var init1: Fighter? = null
    private var fullSoul: SoulStone? = null
    @JvmField var turn: Turn? = null
    private var defenders = ""
    private var trainerWinner = -1
    private var nextId = -100
    @JvmField var turnTotal = 0
    private var sigIDFighter = 0
    @JvmField var ultimaInvoID = 0
    @JvmField var fightdifficulty = 0
    private var walkingPacket = ""
    private var traped = false
    @JvmField var maxplayer = 8
    @JvmField var maxclasse = 8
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

    /**
     * Combate puntuado (sprint 44, `docs/pvp-fantasma.md`): como el duelo a muerte, pero [init2] puede
     * ser el clon del fantasma (doble sin cuenta ni invocador), que se coloca solo y queda listo. Sin
     * banderas en el mapa: nadie más puede unirse.
     */
    constructor(session: feature.league.ghost.RankedSession, id: Int, map: GameMap, perso: Player, init2: Player) {
        this.ranked = session
        this.launchTime = System.currentTimeMillis()
        this.setType(Constant.FIGHT_TYPE_CHALLENGE)
        this.setId(id)
        this.setMap(map.getMapCopy())
        this.setMapOld(map)
        val ghost = init2._isClone
        this.setInit0(Fighter(this, perso))
        this.setInit1(Fighter(this, init2))
        this.getTeam0().put(perso.getId(), this.getInit0())
        this.getTeam1().put(init2.getId(), this.getInit1())
        SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(perso, this.getMap().getCases())
        if (!ghost)
            SocketManager.GAME_SEND_GDF_PACKET_TO_FIGHT(init2, this.getMap().getCases())
        this.scheduleTimer(45)
        SocketManager.GAME_SEND_FIGHT_GJK_PACKET_TO_FIGHT(this, 7, 2, 0, 1, 0, 45000, this.getType())
        this.start0 = World.world.getCryptManager().parseStartCell(this.getMap(), 0)
        this.start1 = World.world.getCryptManager().parseStartCell(this.getMap(), 1)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 1, this.getMap().getPlaces(), 0)
        SocketManager.GAME_SEND_FIGHT_PLACES_PACKET_TO_FIGHT(this, 2, this.getMap().getPlaces(), 1)
        this.setSt1(0)
        this.setSt2(1)
        for (fid in intArrayOf(perso.getId(), init2.getId())) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, fid.toString(), fid.toString() + "," + EffectConstant.ETAT_PORTE + ",0")
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 3, 950, fid.toString(), fid.toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        }
        this.getInit0().setCell(this.getRandomCell(this.start0 ?: ArrayList()))
        // El fantasma se coloca con la semilla del combate, para poder reproducirlo.
        val free1 = (this.start1 ?: ArrayList()).filter { it.getFighters().isEmpty() }.sortedBy { it.getId() }
        this.getInit1().setCell(if (!ghost || free1.isEmpty()) this.getRandomCell(this.start1 ?: ArrayList()) else free1[session.random.nextInt(free1.size)])
        perso.getCurCell()?.removePlayer(perso)
        this.getInit0().getCell()?.addFighter(this.getInit0())
        this.getInit1().getCell()?.addFighter(this.getInit1())
        perso.setFight(this)
        this.getInit0().setTeam(0)
        this.getInit1().setTeam(1)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, perso.getId().toLong())
        if (ghost) {
            // El fantasma vive en la copia del mapa del combate: lo necesita getInitiative.
            init2.curMap = this.getMap()
            init2.curCell = this.getInit1().getCell()
            init2.setReady(true)
        } else {
            init2.getCurCell()?.removePlayer(init2)
            init2.setFight(this)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map, init2.getId().toLong())
        }
        SocketManager.GAME_SEND_MAP_FIGHT_GMS_PACKETS_TO_FIGHT(this, 7, this.getMap())
        this.setState(Constant.FIGHT_STATE_PLACE)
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
            if(this.getMobGroup()!!.isHotomani){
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
                Collector.parseAttaque(z, getGuildId(), this)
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

    fun getGuildId(): Int {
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

    fun getSt1(): Int {
        return st1
    }

    private fun setSt1(st1: Int) {
        this.st1 = st1
    }

    fun getSt2(): Int {
        return st2
    }

    private fun setSt2(st2: Int) {
        this.st2 = st2
    }

    fun getCurPlayer(): Int {
        return curPlayer
    }

    fun setCurPlayer(curPlayer: Int) {
        this.curPlayer = curPlayer
    }

    fun getCaptWinner(): Int {
        return captWinner
    }

    fun setCaptWinner(captWinner: Int) {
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

    fun setCurFighterUsedPa() {
        this.curFighterUsedPa = 0
    }

    fun getCurFighterUsedPm(): Int {
        return curFighterUsedPm
    }

    fun setCurFighterUsedPm() {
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

    fun setCheckTimer(checkTimer: Boolean) {
        this.checkTimer = checkTimer
    }

    fun getCurAction(): String {
        return curAction
    }

    fun setCurAction(curAction: String) {
        this.curAction = curAction
        monsterTurnTrace.action(curAction != null && !curAction.isEmpty())
    }

    fun getFrigostEncounterId(): Int {return feature.frigost.quests.QuestCombats.identity(this.getMobGroup());}

    // Como en el Java (Fight.java:1184-1186): nulable; un duelo no tiene grupo de monstruos.
    fun getMobGroup(): Monster.MobGroup? {
        return mobGroup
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

    fun startFight() {
        if(getType()==Constant.FIGHT_TYPE_GLADIATROOL){synchronized(gladiatroolStartLock){startFightOnce();}}
        else startFightOnce()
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

    fun setStartedTimerPass(test: Boolean) {
        this.startedTimerPass = test
    }

    fun sendSpellVisualEffect(casterId: Int, cellId: Int, gfxId: Int, displayType: Int, animationId: Int, spellLevel: Int) {
        val data = cellId.toString() + "," + gfxId + "," + displayType + "," + animationId + "," + Math.max(1, spellLevel)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this, 7, 228, java.lang.String.valueOf(casterId), data)
    }

    fun setWalkingPacket(walkingPacket: String) {
        this.setCurAction(walkingPacket)
        this.walkingPacket = walkingPacket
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

    fun getTeamSizeWithoutInvocation(fighters: MutableCollection<Fighter>): Int {
        var i = 0
        for (fighter in fighters) if(!fighter.isInvocation()) i++
        return i
    }

    fun haveFighterInOrdreJeu(f: Fighter): Boolean {
        return this.orderPlaying != null && f != null && this.orderPlaying!!.contains(f)
    }

    fun getOrderPlaying(): MutableList<Fighter> {
        return game.world.World.uncheckedCast(this.orderPlaying)
    }

    fun getdifficulty(): Int {
        return this.fightdifficulty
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
