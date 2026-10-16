/*
Versión: 1.0.121-r66
Author: Demonis contributor
Script/File: Player.java
Descripción: Gestiona el personaje Demonis y carga los hechizos modernos con el rango Unity determinado por el nivel real del personaje.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package client
import area.map.GameCase
import area.map.GameMap
import area.map.entity.House
import area.map.entity.InteractiveObject
import area.map.entity.MountPark
import area.map.labyrinth.Minotoror
import area.map.labyrinth.PigDragon
import client.other.Party
import client.other.Restriction
import client.other.Stalk
import client.other.Stats
import command.administration.Group
import common.Formulas
import common.SocketManager
import database.Database
import dynamic.Start
import entity.Collector
import entity.Prism
import entity.monster.Monster
import entity.mount.Mount
import entity.pet.Pet
import entity.pet.PetEntry
import event.EventManager
import feature.dualclass.DualClassManager
import feature.modernclass.ModernClassRegistry
import feature.modernclass.ModernSpellProgressionPolicy
import feature.modernclass.ModernSpellLegacyBridgeCatalog
import feature.modernclass.ModernSpellRankCatalog
import fight.Fight
import fight.Fighter
import fight.arena.DeathMatch
import fight.arena.TeamMatch
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.GameClient
import game.GameServer
import game.action.ExchangeAction
import game.action.GameAction
import game.world.World
import guild.Guild
import guild.GuildMember
import job.Job
import job.DemonisJobs
import job.JobAction
import job.JobStat
import kernel.*
import `object`.GameObject
import `object`.ObjectSet
import `object`.ObjectTemplate
import org.apache.commons.lang3.ArrayUtils
import other.Action
import other.Dopeul
import other.QuickSets
import other.Titre
import quest.Quest
import quest.QuestPlayer
import util.TimerWaiter
import java.io.PrintWriter
import java.io.StringWriter
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.*
import java.util.Map.Entry
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("client.Player")

class Player {
    companion object {
    @JvmStatic
    fun CREATE_PERSONNAGE(name: String, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int, compte: Account): Player? {
        var z = ""
        if (Config.INSTANCE.ALL_ZAAP) {
            for (i in Constant.ZAAPS.entries) {
                if (z.length != 0)
                    z += ","
                z += i.key
            }
        }
        if (!ModernClassRegistry.isPlayableClass(classe))
            return null
        if (sexe < 0 || sexe > 1)
            return null
        val startMap = Config.INSTANCE.START_MAP
        val startCell = Config.INSTANCE.START_CELL
        val perso = Player(Database.getStatics().playerData.getNextId(), name, -1, sexe, classe, color1, color2, color3, Config.INSTANCE.startKamas, ((Config.INSTANCE.startLevel - 1)), ((Config.INSTANCE.startLevel - 1) * 5), 10000, Config.INSTANCE.startLevel, World.world.getPersoXpMin(Config.INSTANCE.startLevel), 100, ModernClassRegistry.getPlayerGfxId(classe, sexe), (0).toByte(), compte.id, HashMap<Int, Int>(), (1).toByte(), (0).toByte(), (0).toByte(), "*#%!pi$:?", if (startMap != 0) (startMap).toShort() else Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(classe)), if (startCell != 0) startCell else Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(classe)),
                //(6824).toShort(),
                //224,
                "", "", 100, "",(if (startMap != 0) (startMap).toShort() else Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(classe))).toString()+ "," + if (startCell != 0) (startCell).toShort() else Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(classe)), "", 0, -1, 0, 0, 0, z, (0).toByte(), 0, "0;0", "",if (Config.INSTANCE.ALL_EMOTE) "0;1;2;3;4;5;6;7;8;9;10;11;12;13;14;15;16;17;18;19;20;21" else "0", 0, true, "118,0;119,0;123,0;124,0;125,0;126,0", 0, false, "0,0,0,0", (0).toByte(), 0, 0)
        perso.emotes.add(1)
        job.DemonisJobs.ensureAll(perso)
        perso._sorts = Constant.getStartSorts(classe)
        for (a in 1..perso.getLevel())
            Constant.onLevelUpSpells(perso, a)
        perso._sortsPlaces = Constant.getStartSortsPlaces(classe)
        SocketManager.GAME_SEND_WELCOME(perso)
        if (!Database.getStatics().playerData.add(perso))
            return null
        World.world.addPlayer(perso)
        // Starter pack Demonis : independiente de la clave técnica Login/Exchange.
        for (t in World.world.getItemSet(5)!!.getItemTemplates()) {
            val obj = t.createNewItem(1, true,5)
            if (perso.addObjet(obj!!, true))
                World.world.addGameObject(obj, true)
        }
        val template = World.world.getObjTemplate(10207)
        if(template != null) {
            // createNewItem inicializa ya las mazmorras y la fecha del trousseau.
            val `object` = template.createNewItem(1, true,5)
            if(`object` != null) {
                if(perso.addObjet(`object`, true))
                    World.world.addGameObject(`object`, true)
            }
        }
        return perso
    }

    /** Companion progression is fuente-defined, not scaled by the dueño's equipment. */
    @JvmStatic
    fun createFrigostCompanion(id: Int, grade: Monster.MobGrade, caster: Fighter): Player {
        if(id>=0||grade==null||grade.getLevel()<30||grade.getLevel()>200||caster==null||caster.getPlayer()==null||caster.isInvocation())throw IllegalArgumentException("Invalid companion proxy")
        val companion =Player(id,grade,caster,false)
        companion.isInvocControlable=true
        companion.regenRate=0
        companion.regenTime=System.currentTimeMillis()
        return companion
    }

    @JvmStatic
    fun createInvoControlable(id: Int, grade: Monster.MobGrade, caster: Fighter): Player {
        val multiman = Player(id, grade, caster)
        multiman.isInvocControlable  = true
        return multiman
    }

    /** A modern factory has already computed the fuente-defined characteristics. */
    @JvmStatic
    fun createSourceDefinedInvocation(id: Int, grade: Monster.MobGrade, caster: Fighter): Player {
        val invocation = Player(id, grade, caster, false)
        invocation.isInvocControlable = true
        return invocation
    }

    @JvmStatic
    fun getCompiledEmote(i: MutableList<Int>): String {
        var i2 = 0
        for (b in i) i2 += (2 shl (b - 2))
return (i2).toString()+ "|0"
    }

    //CLONAGE
    @JvmStatic
    fun ClonePerso(P: Player, id: Int, pdv: Int): Player {
        val stats: HashMap<Int, Int> = HashMap()
        stats.put(EffectConstant.STATS_ADD_VITA, pdv)
        stats.put(EffectConstant.STATS_ADD_FORC, P.getStats().getEffect(EffectConstant.STATS_ADD_FORC))
        stats.put(EffectConstant.STATS_ADD_SAGE, P.getStats().getEffect(EffectConstant.STATS_ADD_SAGE))
        stats.put(EffectConstant.STATS_ADD_INTE, P.getStats().getEffect(EffectConstant.STATS_ADD_INTE))
        stats.put(EffectConstant.STATS_ADD_CHAN, P.getStats().getEffect(EffectConstant.STATS_ADD_CHAN))
        stats.put(EffectConstant.STATS_ADD_AGIL, P.getStats().getEffect(EffectConstant.STATS_ADD_AGIL))
        stats.put(EffectConstant.STATS_ADD_PA, P.getStats().getEffect(EffectConstant.STATS_ADD_PA))
        stats.put(EffectConstant.STATS_ADD_PM, P.getStats().getEffect(EffectConstant.STATS_ADD_PM))
        stats.put(EffectConstant.STATS_ADD_RP_NEU, P.getStats().getEffect(EffectConstant.STATS_ADD_RP_NEU))
        stats.put(EffectConstant.STATS_ADD_RP_TER, P.getStats().getEffect(EffectConstant.STATS_ADD_RP_TER))
        stats.put(EffectConstant.STATS_ADD_RP_FEU, P.getStats().getEffect(EffectConstant.STATS_ADD_RP_FEU))
        stats.put(EffectConstant.STATS_ADD_RP_EAU, P.getStats().getEffect(EffectConstant.STATS_ADD_RP_EAU))
        stats.put(EffectConstant.STATS_ADD_RP_AIR, P.getStats().getEffect(EffectConstant.STATS_ADD_RP_AIR))
        stats.put(EffectConstant.STATS_ADD_AFLEE, P.getStats().getEffect(EffectConstant.STATS_ADD_AFLEE))
        stats.put(EffectConstant.STATS_ADD_MFLEE, P.getStats().getEffect(EffectConstant.STATS_ADD_MFLEE))
        var showWings = 0
        var alvl = 0
        if ((P.get_align()).toInt() != 0 && P._showWings) {
            showWings = 1
            alvl = P.getGrade()
        }
        var mountID = -1
        if (P.getMount() != null) {
            mountID = P.getMount()!!.getId()
        }

        val Clone = Player(id, P.getName(),P.getGroupe()?.id ?: -1, P.getSexe(), P.getClasse(), P.getColor1(), P.getColor2(), P.getColor3(), P.getLevel(), 100, P.getGfxId(), stats, "", 100, (showWings).toByte(), mountID, alvl, P.get_align())
        Clone.objects = HashMap()
        Clone.objects.putAll(P.objects)
        Clone.set_isClone(true)
        if (P._onMount) {
            Clone._onMount = true
        }
        return Clone
    }

    /**
     * Convierte una posición de hechizo encodée en HASH alphabet (a-z, A-Z, 0-9, -, _)
     * vers la représentation HEX attendue par le client 1.43.7 (cf. Spell.initialize
     * ligne 453 : `parseInt(sCompressedPosition, 16)`).
     * Vuelve "_" si la posición es inválido o fuera de alcance 1-31.
     */
    private fun _hashedPositionToHex(c: Char?): String {
        if (c == null) return "_"
        val ch = (c)
        var idx = -1
        for (i in 0 until common.CryptManager.HASH.size) {
            if (common.CryptManager.HASH[i] == ch) { idx = i; break; }
        }
        if (idx < 1 || idx > 31) return "_" // fuera de alcance visible
        return java.lang.Integer.toHexString(idx)
    }

    @JvmStatic
    fun nombreValido(nombre: String, comando: Boolean): String? {
        var nombre = nombre
        if (World.world.getPlayerPerName(nombre) != null) {
            return null
        }
        if (nombre.length < 1 || nombre.length > 20) {
            return ""
        }
        if (!comando) {
            val nombreFinal = StringBuilder()
            val nLower = nombre.lowercase()
            val abcMin = "abcdefghijklmnopqrstuvwxyz-"
            var cantSimbol = 0
            var letra_A = ' '
            var letra_B = ' '
            var primera = true
            for (letra in nLower.toCharArray()) {
                if (primera && letra == '-' || !abcMin.contains(letra + "") || letra == letra_A && letra == letra_B) {
                    return ""
                }
                if (primera) {
                    nombreFinal.append((letra + "").uppercase())
                } else {
                    nombreFinal.append(letra)
                }
                primera = false
                if (abcMin.contains(letra + "") && letra != '-') {
                    letra_A = letra_B
                    letra_B = letra
                } else if (letra == '-') {
                    primera = true
                    if (cantSimbol >= 1) {
                        return ""
                    }
                    cantSimbol++
                }
            }
                nombre = nombreFinal.toString()
        }
        return nombre
    }
    }

    /** especial pelea **/
    @JvmField var kolizeum: TeamMatch? = null
    @JvmField var deathMatch: DeathMatch? = null
    @JvmField var restriction: Restriction? = null
    @JvmField var stats: Stats? = null
    /** var for commands **/
    @JvmField var isNew = false
    @JvmField var controleinvo = false
    @JvmField var noxp = false
    @JvmField var prestigeProgress = feature.prestige.PrestigePolicy.Progress(0, 0, 0)
    @JvmField var needRestat = 0.toByte()
    //Suiveur - Seguimiento
    @JvmField var follower: MutableMap<Int, Player> = HashMap()
    @JvmField var follow: Player? = null
    //Commande héhé
    @JvmField var thatMap = -1
    @JvmField var thatCell = -1
    @JvmField var walkFast = false
    @JvmField var getCases = false
    @JvmField var mpToTp = false
    @JvmField var noall = false
    @JvmField var isXpOffilike = false
    //Oficio
    private var _curJobAction: JobAction? = null
    //Disponibilité
    @JvmField var _isAbsent = false
    @JvmField var _isInvisible = false
    //Doble
    @JvmField var _isClone = false
    //Prisión Alineación :
    @JvmField var isInEnnemyFaction = false
    @JvmField var enteredOnEnnemyFaction = 0L
    @JvmField var donjon = false
    @JvmField var thisCases: ArrayList<Int> = ArrayList()
    @JvmField var id = 0
    @JvmField var name: String? = null
    @JvmField var sexe = 0
    @JvmField var classe = 0
    @JvmField var secondaryClass = 0
    private var classeinit: Classe? = null
    @JvmField var color1 = 0
    @JvmField var color2 = 0
    @JvmField var color3 = 0
    @JvmField var level = 0
    @JvmField var energy = 0
    @JvmField var exp = 0L
    @JvmField var curPdv = 0
    @JvmField var maxPdv = 0
    @JvmField var statsParcho = Stats(true)
    @JvmField var kamas = 0L
    private var _spellPts = 0
    private var _capital = 0
    private var _size = 0
    @JvmField var gfxId = 0
    @JvmField var _orientation = 1
    @JvmField var account: Account? = null
    //PDV
    private var _accID = 0
    private var canAggro = true
    //Emote
    @JvmField var emotes: MutableList<Int> = ArrayList()
    //Variables de ali
    @JvmField var _align = 0.toByte()
    private var _deshonor = 0
    private var _honor = 0
    private var _showWings = false
    private var _aLvl = 0
    private var _guildMember: GuildMember? = null
    private var _showFriendConnection = false
    private var _canaux: String? = null
    @JvmField var fight: Fight? = null
    private var away = false
    @JvmField var curMap: GameMap? = null
    @JvmField var curCell: GameCase? = null
    private var ready = false
    @JvmField var isOnline = false
    @JvmField var party: Party? = null
    private var duelId = -1
    private val buffs: MutableMap<Int, Effect> = HashMap()
    private var objects: MutableMap<Long, GameObject> = HashMap()
    private var _savePos: String? = null
    private var _emoteActive = 0
    private var savestat = 0
    private var _curHouse: House? = null
    //Invitation
    private var _inviting = 0
    private val craftingType: ArrayList<Int> = ArrayList()
    private val _metiers: MutableMap<Int, JobStat> = java.util.TreeMap()
    //Cercado
    //Montura
    private var _mount: Mount? = null
    private var _mountXpGive = 0
    private var _onMount = false
    //Zaap
    private var _zaaps: ArrayList<Short> = ArrayList()
    //Hechizo
    private var _sorts: MutableMap<Int, SpellGrade> = HashMap()
    private var _sortsPlaces: MutableMap<Int, Char> = HashMap()
    //Inventario shortcut bar (1.43.7) : posición → objeto GUID
    private var _inventoryShortcuts: MutableMap<Int, Long> = HashMap()
    //Título
    private var _title = 0.toByte()
    //Matrimonio
    @JvmField var wife = 0
    private var _isOK = 0
    //Fantome
    @JvmField var isGhost = false
    private var _Speed = 0
    //Mercader
    private var _seeSeller = false
    private val _storeItems: MutableMap<Long, Int> = HashMap()
    //<ObjID, Precio>
    //Metier
    private var _metierPublic = false
    private var _livreArti = false
    //Pelea fin
    private var hasEndFight = -1
    private var endFightAction: Action? = null
    private var hasMobGroup: Monster.MobGroup? = null
    //Objeto clase
    @JvmField var objectsClassSpell: MutableMap<Int, HashMap<Int, Int>> = HashMap()
    private var _bendHechizo = 0
    private var _bendEfecto = 0
    private var _bendModif = 0
    // Taverne
    @JvmField var timeTaverne = 0L
    //GA
    private var _gameAction: GameAction? = null
    //Número
    //Pelea :
    private var _spec = false
    //Traque
    private var _traqued: Stalk? = null
    @JvmField var doAction = false
    //FullMorph Stats
    private var _morphMode = false
    // DEMONIS_GLADIA_1854 : surcouche de ejecuta, jamás un objeto equipado real.
    private var gladiaRun: feature.gladiatrool.GladiaState.Run? = null
    private var gladiaStats: Stats? = null
    private var _morphId = 0
    private val _saveSorts: MutableMap<Int, SpellGrade> = HashMap()
    private val _saveSortsPlaces: MutableMap<Int, Char> = HashMap()
    // DEMONIS_R47_SOURCE_SPELL_PERSISTENCE
    // Los Ids fuente bloqueados no su inyectados en el runtime Retro, pero su slot queda conservado para la persistance DB.
    private var _modernSourceSpellPlaces: MutableMap<Int, Char> = HashMap()
    private var _saveSpellPts = 0
    private var pa = 0
    private var pm = 0
    private var vitalite = 0
    private var sagesse = 0
    private var terre = 0
    private var feu = 0
    private var eau = 0
    private var air = 0
    private var initiative = 0
    private var useStats = false
    private var useCac = true
    private var useInventory = true
    // Other ?
    private var oldMap = 0.toShort()
    private var oldCell = 0
    private var _allTitle: String? = null
    private var isBlocked = false
    private var action = -1
    //Regen hp
    private var sitted = false
    private var regenRate = 500
    private var regenTime = -1L
    //-1 quiere decir que la nadie  nunca es conecta
    private var isInPrivateArea = false
    @JvmField var start: Start? = null
    @JvmField var groupe: Group? = null
    private var isInvisible = false
    private val questList: MutableMap<Int, QuestPlayer> = HashMap()
    private var changeName = false
    @JvmField var afterFight = false
    @JvmField var lastfightmap = 0
    @JvmField var lastfightcell: GameCase? = null
    @JvmField var isParcho = 0
    private var maitre = false
    @JvmField var ipdrop = false
    // Explicit Héros choice, local to this follower && current leader/session only.
    private var heroLootMaster: Player? = null
    private var heroLootConnection: game.GameClient? = null
    private var heroLootEnabled = false
    // Sesión-scoped presentation/follow preference. No combate rol cambios,
    // no persisted jugador id, and no reuse after a different connection.
    private var heroWorldConnection: game.GameClient? = null
    private var heroWorldFollowing = false
    @JvmField var oneWindows = false
    @JvmField var difficulty = 0
    @JvmField var noitems = false
    @JvmField var noblackitems = false
    @JvmField var passturn = false
    //public boolean boutique =  false;
    @JvmField var isInvocControlable = false
    private val compagnon: ArrayList<Player> = ArrayList()
    private var currentCompagnon: Fighter? = null
    @JvmField var LastTonicProposed = IntArray(3)
    //Sistema de Maestro
    //Commande .maestro
    @JvmField var PlayerList1: MutableList<Player> = ArrayList()
    @JvmField var SlaveLeader: Player? = null
    @JvmField var lastTonicPacket = ""
    /** Heroic **/
    private var dead = 0.toByte()
    /** Heroic **/
    private var deadType = 0.toByte()
    private var deadTime = 0L
    private var killByTypeId = 0L
    @JvmField var totalKills = 0L
    @JvmField var exchangeAction: ExchangeAction<*>? = null

    constructor(id: Int, name: String, groupe: Int, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int, kamas: Long, pts: Int, _capital: Int, energy: Int, level: Int, exp: Long, _size: Int, _gfxid: Int, alignement: Byte, account: Int, stats: MutableMap<Int, Int>, seeFriend: Byte, seeAlign: Byte, seeSeller: Byte, canaux: String, map: Short, cell: Int, stuff: String, storeObjets: String, pdvPer: Int, spells: String, savePos: String, jobs: String, mountXp: Int, mount: Int, honor: Int, deshonor: Int, alvl: Int, z: String, title: Byte, wifeGuid: Int, morphMode: String, allTitle: String?, emotes: String, prison: Long, isNew: Boolean, parcho: String, timeDeblo: Long, noall: Boolean, deadInformation: String, needRestat: Byte, totalKills: Long, isParcho: Int) {
            var stuff = stuff
        this.id = id
        this.noall = noall
        this.name = name
        this.groupe = Group.getGroupeById(groupe)
        this.sexe = sexe
        this.classe = classe
        this.classeinit = World.world.getClasse(classe)
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
        this.kamas = kamas
        this._capital = _capital
        this._align = alignement
        this._honor = honor
        this._deshonor = deshonor
        this._aLvl = alvl
        this.energy = energy
        this.level = level
        this.exp = exp
        if (mount != -1) {
            this._mount = World.world.getMountById(mount)
        }
        this._size = _size
        this.gfxId = _gfxid
        this._mountXpGive = mountXp
        this.stats = Stats(stats, true, this)
        this._accID = account
        this.account = World.world.getAccount(account)
        this._showFriendConnection = seeFriend.toInt() == 1
        this.wife = wifeGuid
        this._metierPublic = false
        this._title = title
        this.changeName = false
        this._allTitle = allTitle
        this._seeSeller = seeSeller.toInt() == 1
        savestat = 0
        this._canaux = canaux
        this.curMap = World.world.getMap(map)
        this._savePos = savePos
        this.isNew = isNew
        this.regenTime = System.currentTimeMillis()
        //Database.getStatics().questPlayerData!!.loadPerso(this)
        this.restriction = Restriction.get(this.id)
        this.timeTaverne = timeDeblo
        try {
            val split = java.util.regex.Pattern.compile(",").split(deadInformation)
            this.dead = (split[0]).toByte()
            this.deadTime = (split[1]).toLong()
            this.deadType = (split[2]).toByte()
            this.killByTypeId = (split[3]).toLong()
        } catch (e: Exception) {
            log.error("Error en nombreValido", e)
        }
        this.totalKills = totalKills
        this.needRestat = needRestat
        try {
            if (!emotes.isEmpty())
                for (i in java.util.regex.Pattern.compile(";").split(emotes))
                    this.addStaticEmote((i).toInt())
            var morphMode = morphMode
            if (morphMode.isNotEmpty()) {
                if (morphMode == "0")
                    morphMode = "0;0"
                val i = java.util.regex.Pattern.compile(";").split(morphMode)
                _morphMode = i[0].equals("1")
                if (!i[1].equals(""))
                    _morphId = (i[1]).toInt()
            }
            if (_morphMode)
                this._saveSpellPts = pts.toInt()
            else
                this._spellPts = pts.toInt()
            if (prison != 0.toLong()) {
                this.isInEnnemyFaction = true
                this.enteredOnEnnemyFaction = prison
            }
            this._showWings = this.get_align().toInt() != 0 && seeAlign.toInt() == 1
            if (curMap == null && World.world.getMap(7411.toShort()) != null) {
                this.curMap = World.world.getMap(7411.toShort())
                this.curCell = curMap!!.getCase(311)
            } else if (curMap == null && World.world.getMap(7411.toShort()) == null) {
                GameServer.a("Null MAP")
                Main.INSTANCE.stop("Player1")
                return
            } else if (curMap != null) {
                this.curCell = curMap!!.getCase(cell)
                if (curCell == null) {
                    this.curMap = World.world.getMap(7411.toShort())
                    this.curCell = curMap!!.getCase(311)
                }
            }
            if (!z.equals("", ignoreCase = true)) {
                for (str in java.util.regex.Pattern.compile(",").split(z)) {
                    try {
                        _zaaps.add((str).toShort())
                    } catch (e: Exception) {
                        log.error("Error en nombreValido", e)
                    }
                }
            }
            if (!isNew && (curMap == null || curCell == null)) {
                Main.INSTANCE.stop("Player2")
                return
            }
            if (!stuff.equals("")) {
                if (stuff[stuff.length - 1] == '|')
                    stuff = stuff.substring(0, stuff.length - 1)
                Database.getStatics().objectData.load(stuff.replace("|", ","))
            }
            for (item in java.util.regex.Pattern.compile("\\|").split(stuff)) {
                if (item.equals(""))
                    continue
                val infos = java.util.regex.Pattern.compile(":").split(item)
                var guid = 0L
                try {
                    guid = (infos[0]).toLong()
                } catch (e: Exception) {
                    log.error("Error en nombreValido", e)
                    continue
                }

                val obj = World.world.getGameObject(guid)
                if (obj == null)
                    continue
                try {
                    if (obj.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {
                        val MyPets = World.world.getPetsEntry(guid)
                        if (MyPets == null) {
                            obj.getTemplate().createOldFamilier(obj)
                        }
                    }
                }catch (e: Exception){
                    log.error("Error en nombreValido", e)
                    //println(this.getName() + " - Error al crear la mascota "+ obj.getGuid() + " - " + e )
                    continue
                }

                objects.put(obj.getGuid(), obj)
            }
            try {
                if (parcho != null && !parcho.equals("", ignoreCase = true))
                    for (stat in java.util.regex.Pattern.compile(";").split(parcho))
                        if (!stat.equals("", ignoreCase = true)){
                            var value = java.util.regex.Pattern.compile(",").split(stat)[1].toInt()
                            if( value > 101 ){
                                value = 101
                            }
                            this.statsParcho.addOneStat((stat.javaSplit(",")[0]).toInt(), value)
                        }

            } catch (e: Exception) {
                log.error("Error en nombreValido", e)
            }

            if (!storeObjets.equals("")) {
                for (_storeObjets in java.util.regex.Pattern.compile("\\|").split(storeObjets)) {
                    val infos = java.util.regex.Pattern.compile(",").split(_storeObjets)
                    var guid = 0L
                    var price = 0
                    try {
                        guid = (infos[0]).toLong()
                        price = (infos[1]).toInt()
                    } catch (e: Exception) {
                        log.error("Error en nombreValido", e)
                        continue
                    }

                    val obj = World.world.getGameObject(guid)
                    if (obj == null)
                        continue
                    _storeItems.put(obj.getGuid(), price)
                }
            }
            this.maxPdv = (this.level - 1) * 5 + 55 + getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA) + getTotalStats().getEffect(EffectConstant.STATS_ADD_VIE)
            if (this.curPdv <= 0)
                this.curPdv = 1
            if (pdvPer > 100)
                this.curPdv = (this.maxPdv * 100 / 100)
            else
                this.curPdv = (this.maxPdv * pdvPer / 100)
            if (this.curPdv <= 0)
                this.curPdv = 1
            parseSpells(spells)
            //Carga de oficios del jugadores
            if (jobs != null && !jobs.equals("")) {
                val loadedJobs = java.util.HashSet<Int>()
                for (aJobData in java.util.regex.Pattern.compile(";").split(jobs)) {
                    val infos = java.util.regex.Pattern.compile(",").split(aJobData)
                    try {
                        val jobID = (infos[0]).toInt()
                        val xp = (infos[1]).toLong()
                        val m = World.world.getMetier(jobID)
                        if (m == null || !job.DemonisJobs.playable(jobID) || !loadedJobs.add(jobID))
                            continue
                        var pos = learnJob(m)
                        if (pos == -1)
                            pos = getPosByJob(jobID)
                        val SM = _metiers.get(pos)
                        if (SM != null)
                            SM.addXp(this, Math.max(0, xp))
                    } catch (e: Exception) {

                        log.error("Error en nombreValido", e)
                    }
                }
            }

            job.DemonisJobs.ensureAll(this)
            if (this.energy == 0)
                setGhost()
            else if (this.energy == -1)
                setFuneral()
            this.isParcho = isParcho
        } catch (e: Exception) {
            log.error("Error en nombreValido", e)
        }
    }

    //Clone doble
    constructor(id: Int, name: String, groupe: Int, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int, level: Int, _size: Int, _gfxid: Int, stats: MutableMap<Int, Int>, stuff: String, pdvPer: Int, seeAlign: Byte, mount: Int, alvl: Int, alignement: Byte) {
        this.id = id
        this.name = name
        this.groupe = Group.getGroupeById(groupe)
        this.sexe = sexe
        this.classe = classe
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
        this.level = level
        this._aLvl = alvl
        this._size = _size
        this.gfxId = _gfxid
        this.stats = Stats(stats, true, this)
        this.changeName = false
        this.restriction = null
        this.set_isClone(true)
        for (item in java.util.regex.Pattern.compile("\\|").split(stuff)) {
            if (item.equals(""))
                continue
            val infos = java.util.regex.Pattern.compile(":").split(item)
            val guid = (infos[0]).toLong()
            val obj = World.world.getGameObject(guid)
            if (obj == null)
                continue
            objects.put(obj.getGuid(), obj)
        }
        this.maxPdv = (this.level - 1) * 5 + 50 + getStats().getEffect(EffectConstant.STATS_ADD_VITA)
        this.curPdv = (this.maxPdv * pdvPer) / 100
        this._align = alignement
        this._showWings = this.get_align().toInt() != 0 && seeAlign.toInt() == 1
        if (mount != -1)
            this._mount = World.world.getMountById(mount)
    }

    //controlable
    constructor(id: Int, mobModelo: Monster.MobGrade, caster: Fighter) : this(id,mobModelo,caster,true) {}

    constructor(id: Int, mobModelo: Monster.MobGrade, caster: Fighter, inheritOwnerStats: Boolean) {
        val stats = Stats(mobModelo)
        val PDV = mobModelo.getPdv()
        this.id = id
        name = mobModelo.template.getName()
        classe = Constant.CLASS_MULTIMAN
        level = mobModelo.getLevel()
        gfxId = mobModelo.template.getGfxId()
        _size = 100
        this.stats = stats
        curPdv = PDV
        maxPdv = curPdv
        if(inheritOwnerStats)modifStatByInvocator(caster, mobModelo)
        account = null
        restriction = null
        var i = 0
        for (entry in mobModelo.getSpells().entries) {
            val st = entry.value
            if (st == null) {
                continue
            }
            learnSpell(st.spellID, st.level, Constant.SPELL_PLACES.get(i+1))
            i++
        }
        _saveSorts.putAll(mobModelo.getSpells())
    }

    @Synchronized
        fun getPrestigeProgress(): feature.prestige.PrestigePolicy.Progress { return prestigeProgress; }

    @Synchronized
        fun restorePrestige(rank: Int, xp: Long, accountedXp: Long) {
        prestigeProgress = feature.prestige.PrestigePolicy.Progress(rank, xp, accountedXp)
    }

    fun getPrestigeStats(): Stats { return feature.prestige.PrestigeRuntime.stats(this); }

    fun isPrestigeStatContext(): Boolean { return !useStats && gladiaRun == null; }

    fun getInventoryShortcuts(): MutableMap<Int, Long> { return _inventoryShortcuts; }

    fun parseInventoryShortcutsToDB(): String {
        val sb = StringBuilder()
        for (e in _inventoryShortcuts.entries) {
            if (sb.length > 0) sb.append(",")
            sb.append(e.key).append(":").append(e.value)
        }
        return sb.toString()
    }

    fun parseInventoryShortcuts(s: String?) {
        _inventoryShortcuts.clear()
        if (s == null || s.isEmpty()) return
        for (pair in java.util.regex.Pattern.compile(",").split(s)) {
            val kv = java.util.regex.Pattern.compile(":").split(pair)
            if (kv.size == 2) {
                try {
                    _inventoryShortcuts.put((kv[0]).toInt(), (kv[1]).toLong())
                } catch (ignored: NumberFormatException) {}
            }
        }
    }

    /**
     * Construye los paquetes OrA a enviar al cliente al login para restaurar la
     * shortcut bar d'items. Format : `OrA<pos>;<templateID>;<compressedEffects>`
     * (cf. InventoryShortcutItem lado cliente).
     * Las entradas cuyo objeto ya no existe en el inventario su silencieusement
     * filtrées (el objeto a puede-ser sido destruye/vendido desde).
     */
    fun parseInventoryShortcutsListPacket(): String {
        val sb = StringBuilder()
        var first = true
        for (e in _inventoryShortcuts.entries) {
            // Negative references are native QuickSet slots, never inventario GUIDs.
            if (e.value >= -10 && e.value <= -1) {
                val slot = (-e.value - 1)
                if (World.world.getSetByPersoIDandNB(getId().toInt(), slot.toInt()) == null) continue
                if (!first) sb.append("|")
                sb.append("OrA").append(e.key).append(";").append(e.value).append(";QS")
                first = false
                continue
            }
            val obj = this.getItems().get(e.value)
            if (obj == null) continue
            if (!first) sb.append("|")
            sb.append("OrA").append(e.key)
              .append(";").append(obj.getTemplate().getId())
              .append(";").append(obj.parseStatsString())
            first = false
        }
        return sb.toString()
    }

    fun getGladiaRun(): feature.gladiatrool.GladiaState.Run { return gladiaRun!! }

    fun isGladiaRun(): Boolean { return gladiaRun != null; }

    fun persistedGfx(): Int { return if (gladiaRun == null) gfxId else gladiaRun!!.normal.gfx;}

    fun persistedHpPercent(): Int { return if (gladiaRun == null) get_pdvper() else (gladiaRun!!.normal.extra["hpPercent"]!!).toInt();}

    fun persistedMorph(): String { return if (gladiaRun == null) (if (_morphMode) 1 else 0).toString() + ";" + _morphId else "0;0";}

    fun snapshotGladia(): feature.gladiatrool.GladiaState.Snapshot {
        if (gladiaRun != null || _morphMode || fight != null) throw IllegalStateException("Transformación o combate ya activo")
        val s = feature.gladiatrool.GladiaState.Snapshot()
        s.primaryClass = classe; s.secondaryClass = getSecondaryClass(); s.spellPoints = _spellPts; s.morph = _morphId; s.gfx = gfxId
        refreshLife(false);s.hp=curPdv;s.map = curMap!!.getId().toInt(); s.cell = curCell!!.getId();s.mounted=_onMount
        s.spells=parseSpellToDB();s.itemBars=parseInventoryShortcutsToDB()
        s.extra.put("hpPercent",java.lang.Integer.toString(get_pdvper()));s.extra.put("maxHp",java.lang.Integer.toString(maxPdv))
        s.extra.put("inventoryAllowed",java.lang.Boolean.toString(useInventory));s.extra.put("cacAllowed",java.lang.Boolean.toString(useCac))
        val weapon =getObjetByPos(Constant.ITEM_POS_ARME);s.equippedWeapon= if (weapon==null) 0 else weapon.getGuid()
        return s
    }

    @Synchronized
        fun applyGladia(run: feature.gladiatrool.GladiaState.Run, arena: Stats) {
        if (run==null || run.owner!=id || arena==null) throw IllegalStateException("Sobrecapa Gladiatrool inválida")
        val kit: MutableMap<Int, SpellGrade> = LinkedHashMap()
        for (e in run.spells.entries) {
            val definition =World.world.getSort(e.key)
            val grade = if (definition==null) null else definition.getStatsByLevel(e.value.rank())
            if (grade==null) throw IllegalStateException("Kit Gladiatrool no cargado");kit.put(e.key,grade)
        }
        if (kit.size!=15) throw IllegalStateException("Kit Gladiatrool incomplet")
        if (gladiaRun==null) {
            if (_morphMode) throw IllegalStateException("Transformation native incompatible")
            _saveSorts.clear();_saveSorts.putAll(_sorts);_saveSortsPlaces.clear();_saveSortsPlaces.putAll(_sortsPlaces);_saveSpellPts=_spellPts
        }
        _sortsPlaces.clear();_sortsPlaces.putAll(run.spellPlaces)
        gladiaRun=run;gladiaStats=arena;_morphMode=true;_morphId=100+run.incarnation;useInventory=false;useCac=true;_onMount=false
        _sorts.clear();_sorts.putAll(kit);_spellPts=0;gfxId=run.incarnation*10+sexe
        maxPdv=Math.max(1,arena.getEffect(EffectConstant.STATS_ADD_VITA));curPdv=Math.min(Math.max(1,curPdv),maxPdv)
    }

    @Synchronized
        fun restoreGladia() {
        if (gladiaRun==null) return
        val s = gladiaRun!!.normal
        _morphMode=false;_morphId=s.morph;gfxId=s.gfx;_spellPts=_saveSpellPts
        _sorts.clear();_sorts.putAll(_saveSorts);_sortsPlaces.clear();_sortsPlaces.putAll(_saveSortsPlaces)
        _onMount=s.mounted;useInventory=(s.extra["inventoryAllowed"]!!).toBoolean();useCac=(s.extra["cacAllowed"]!!).toBoolean()
        maxPdv=(s.extra["maxHp"]!!).toInt();curPdv=Math.min(Math.max(1,s.hp),maxPdv)
        gladiaStats=null;gladiaRun=null;regenTime=System.currentTimeMillis()
        // El arma, la clase secondaire y los raccourcis de objetos nunca han sido modificados.
    }

    fun setHeroWorldFollowing(enabled: Boolean) {heroWorldConnection=getGameClient();heroWorldFollowing=enabled;}

    // Explicit native stacked transitions; native slave/group restrictions remain.
    fun setHeroWorldLegacyFollowing() {heroWorldConnection=null;heroWorldFollowing=false;}

    fun usesHeroWorldFollowing(): Boolean {return getGameClient()!=null&&heroWorldConnection==getGameClient();}

    fun allowsHeroWorldTravel(): Boolean {return !usesHeroWorldFollowing()||heroWorldFollowing;}

    fun setHeroLoot(master: Player, enabled: Boolean) {heroLootMaster=master;heroLootConnection=master.getGameClient();heroLootEnabled=enabled;}

    fun redirectHeroLootTo(master: Player): Boolean {
        if(master==null)return false
        if(master==heroLootMaster&&master.getGameClient()==heroLootConnection)return heroLootEnabled
        return master.ipdrop
    }

    //Vuelve la lista de esclavos
    fun getSlaves(): MutableList<Player> {
        return PlayerList1
    }

    fun addSlave(givenSlave: Player) {
        PlayerList1.add(givenSlave)
    }

    //Vuelve el jefe de esclavos
    fun getSlaveLeader(): Player? {
        return game.world.World.uncheckedCast(SlaveLeader)
    }

    //Defini un jefe para este Jugador
    fun setSlaveLeader(givenPlayer: Player?) {
        if(SlaveLeader!=givenPlayer){heroLootMaster=null;heroLootConnection=null;}
        SlaveLeader = givenPlayer
    }

    //Dispose
    fun disposeSlavery() {
        for (slave in PlayerList1) {
            if(slave == null)continue
            if(slave.getFight() != null)continue
            if(!slave.isOnline())continue
            if(slave.getSlaveLeader() != this)continue
            slave.setSlaveLeader(null)
        }
        this.PlayerList1.clear() // se vacío la lista
    }

    fun getIsCraftingType(): ArrayList<Int> {
        return craftingType
    }

    fun modifStatByInvocator(caster: Fighter, MobModelo: Monster.MobGrade) {
        val tauxlvl = (1.0F + (caster.getLvl()) / 100.0F)
        val tauxstat = 0.25F
        val tauxhp = 0.1F
        val boostlife = caster.getPdvMax() * tauxhp
        val casterboost = caster.getTotalStats()
        var force2 = 0f
        var intel2 = 0f
        var agili2 = 0f
        var sages2 = 0f
        var chanc2 = 0f
        if(!ArrayUtils.contains(Constant.STATIC_INVO,MobModelo.template.getId())) {
            force2 = casterboost.get(EffectConstant.STATS_ADD_FORC) * tauxstat
            intel2 = casterboost.get(EffectConstant.STATS_ADD_INTE) * tauxstat
            agili2 = casterboost.get(EffectConstant.STATS_ADD_AGIL) * tauxstat
            sages2 = casterboost.get(EffectConstant.STATS_ADD_SAGE) * tauxstat
            chanc2 = casterboost.get(EffectConstant.STATS_ADD_CHAN) * tauxstat
        }

        val stats = this.stats!!
        val force3 = (stats.get(EffectConstant.STATS_ADD_FORC) * tauxlvl) 
        val intel3 =  (stats.get(EffectConstant.STATS_ADD_INTE) * tauxlvl) 
        val agili3 = (stats.get(EffectConstant.STATS_ADD_AGIL) * tauxlvl) 
        val sages3 =  (stats.get(EffectConstant.STATS_ADD_SAGE) * tauxlvl) 
        val chanc3 =  (stats.get(EffectConstant.STATS_ADD_CHAN) * tauxlvl) 
        val life = Math.round(this.maxPdv * tauxlvl) + Math.round(boostlife)
        this.curPdv = life
        this.maxPdv = life
        val force = Math.round( force3 + force2 )
        val intel = Math.round( intel3 + intel2 )
        val agili = Math.round( agili3 + agili2 )
        val sages = Math.round( sages3 + sages2 )
        val chanc = Math.round( chanc3 + chanc2 )
        stats.addOneStat(EffectConstant.STATS_ADD_FORC, -(stats.get(EffectConstant.STATS_ADD_FORC)))
        stats.addOneStat(EffectConstant.STATS_ADD_INTE, -(stats.get(EffectConstant.STATS_ADD_INTE)))
        stats.addOneStat(EffectConstant.STATS_ADD_AGIL, -(stats.get(EffectConstant.STATS_ADD_AGIL)))
        stats.addOneStat(EffectConstant.STATS_ADD_SAGE, -(stats.get(EffectConstant.STATS_ADD_SAGE)))
        stats.addOneStat(EffectConstant.STATS_ADD_CHAN, -(stats.get(EffectConstant.STATS_ADD_CHAN)))
        stats.addOneStat(EffectConstant.STATS_ADD_FORC, force)
        stats.addOneStat(EffectConstant.STATS_ADD_INTE, intel)
        stats.addOneStat(EffectConstant.STATS_ADD_AGIL, agili)
        stats.addOneStat(EffectConstant.STATS_ADD_SAGE, sages)
        stats.addOneStat(EffectConstant.STATS_ADD_CHAN, chanc)
    }

    /** Account-less combat proxies are not persistent characters; do not call setName/setGfxId. */
    fun setControlledInvocationAppearance(invocationName: String, invocationGfx: Int) {
        if (!isInvocControlable || account != null) {
            throw IllegalStateException("La sustitución de apariencia está reservada a los proxies de invocación controlada")
        }
        this.name = invocationName
        this.gfxId = invocationGfx
    }

    fun setCurrentCompagnon(fighter: Fighter?) {
        currentCompagnon = fighter
    }

    fun getCurrentCompagnon(): Fighter? {return game.world.World.uncheckedCast(currentCompagnon); }

    fun deleteCurrentCompagnon() {
        currentCompagnon = null
    }

    fun getisParcho(): Int { return isParcho;}

    fun setisParcho(activate: Int) { this.isParcho = activate;}

    fun getAllCompagnons(): ArrayList<Player> {
        return compagnon
    }

    fun getCompagnon(player: Player): Player? {
        for (p in compagnon) {
            if(p == player)
            {
                return p
            }
        }
        return null
    }

    fun addCompagnon(player: Player) {
        compagnon.add(player)
    }

    fun isMultiman(): Boolean {
        if(classe == Constant.CLASS_MULTIMAN)
        {
            return true
        }
        return false
    }

    fun getId(): Int {
        return this.id
    }

    fun getName(): String {
        return this.name!!
    }

    fun setName(name: String) {
        this.name = name
        this.changeName = false
        Database.getStatics().playerData.updateInfos(this)
        if (this.getGuildMember() != null)
            Database.getDynamics().guildMemberData.update(this)
    }

    fun getGroupe(): Group? {
        return game.world.World.uncheckedCast(this.groupe)
    }

    fun setGroupe(groupe: Group?, reload: Boolean) {
        this.groupe = groupe
        if (reload)
            Database.getStatics().playerData.updateGroupe(this)
    }

    fun isInvisible(): Boolean {
        return this.isInvisible
    }

    fun setInvisible(b: Boolean) {
        this.isInvisible = b
    }

    fun getSexe(): Int {
        return this.sexe
    }

    fun setSexe(sexe: Int) {
        this.sexe = sexe
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.sexe))
    }

    fun getClasse(): Int {
        return this.classe
    }

    fun setClasse(classe: Int) {
        this.classe = classe
        this.classeinit = World.world.getClasse(classe)
    }

    fun getSecondaryClass(): Int {
        return this.secondaryClass
    }

    fun setSecondaryClass(secondaryClass: Int) {
        this.secondaryClass = secondaryClass
    }

    fun getColor1(): Int {
        return this.color1
    }

    fun getColor2(): Int {
        return this.color2
    }

    fun getColor3(): Int {
        return this.color3
    }

    fun getLevel(): Int {
        return this.level
    }

    fun setLevel(level: Int) {
        this.level = level
    }

    fun getEnergy(): Int {
        return this.energy
    }

    fun setEnergy(energy: Int) {
        this.energy = energy
    }

    fun getExp(): Long {
        return this.exp
    }

    @Synchronized
        fun setExp(exp: Long) {
        this.exp = exp
    }

    fun getCurPdv(): Int {
        if(isInvocControlable)
        {
            return this.curPdv
        }
        else {
            refreshLife(false)
            return this.curPdv
        }
    }

    fun setPdv(pdv: Int) {
        this.curPdv = pdv
        if (this.curPdv >= this.maxPdv)
            this.curPdv = this.maxPdv
        val g = party
        if (g != null)
            SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(g, this)
    }

    fun getMaxPdv(): Int {
        return this.maxPdv
    }

    fun setMaxPdv(maxPdv: Int) {
        this.maxPdv = maxPdv
        SocketManager.GAME_SEND_STATS_PACKET(this)
        val g = party
        if (g != null)
            SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(g, this)
    }

    fun getStats(): Stats {
        if (gladiaRun != null) return gladiaStats!!
        if (useStats)
            return newStatsMorph()
        else
            return this.stats!!
    }

    fun getStatsParcho(): Stats {
        return statsParcho
    }

    fun parseStatsParcho(): String {
        var parcho = ""
        for (i in statsParcho.getEffects().entries) {
            var value = i.value
            if(value > 101){
                value = 101
            }

            parcho += if (parcho.isEmpty()) i.key.toString() + "," + value else ";" + i.key + "," + value
        }

        return parcho
    }

    fun getDoAction(): Boolean {
        return doAction
    }

    fun setDoAction(b: Boolean) {
        doAction = b
    }

    fun setRoleplayBuff(id: Int) {
        var objTemplate = 0
        when ((id).toInt()) {
            10673 -> {
                objTemplate = 10844
            }
            10669 -> {
                objTemplate = 10681
            }
        }
        if (objTemplate == 0)
            return
        if (getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null) {
            val guid = getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }

        val obj = (World.world.getObjTemplate(objTemplate)!!.createNewRoleplayBuff())!!
        this.addObjet(obj, false)
        World.world.addGameObject(obj, true)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun setBenediction(id: Int) {
        if (getObjetByPos(Constant.ITEM_POS_BENEDICTION) != null) {
            val guid = getObjetByPos(Constant.ITEM_POS_BENEDICTION)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }
        if (id == 0) {
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
            return
        }
        var turn = 0
        when ((id).toInt()) {
            10682 -> {
                turn = 20
            }
            else -> {
                turn = 1
            }
        }

        val obj = (World.world.getObjTemplate(id)!!.createNewBenediction(turn))!!
        this.addObjet(obj, false)
        World.world.addGameObject(obj, true)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun setMalediction(id: Int) {
        var objTemplate = 0
        when ((id).toInt()) {
            10827 -> {
                objTemplate = 10838
            }
            else -> {
                objTemplate = id
            }
        }
        if (objTemplate == 0) {
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
            return
        }
        if (getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null) {
            val guid = getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }

        val obj = (World.world.getObjTemplate(objTemplate)!!.createNewMalediction())!!
        this.addObjet(obj, false)
        World.world.addGameObject(obj, true)
        if (this.getFight() != null) {
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
            SocketManager.GAME_SEND_Ow_PACKET(this)
            SocketManager.GAME_SEND_STATS_PACKET(this)
            Database.getStatics().playerData.update(this)
        }
    }

    fun setMascotte(id: Int) {
        val currentFollower =getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
        if(currentFollower!=null&&feature.frigost.quests.QuestFollowerTemplates.gfx(currentFollower.getTemplate().getId())>0)return
        if (getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null) {
            val guid = getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }
        if (id == 0) {
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
            return
        }

        val obj = World.world.getObjTemplate(id)!!.createNewFollowPnj(1)
        if (obj != null)
            if (this.addObjet(obj, false))
                World.world.addGameObject(obj, true)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun setCandy(id: Int) {
        if (getObjetByPos(Constant.ITEM_POS_BONBON) != null) {
            val guid = getObjetByPos(Constant.ITEM_POS_BONBON)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }
        var turn = 30
        when ((id).toInt()) {
            8948, 8949, 8950, 8951, 8952, 8953, 8954, 8955 -> {
                turn = 5
            }
            10665 -> {
                turn = 20
            }
            else -> {
                turn = 30
            }
        }

        val obj = (World.world.getObjTemplate(id)!!.createNewCandy(turn))!!
        this.addObjet(obj, false)
        World.world.addGameObject(obj, true)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun calculTurnCandy() {
        var obj = getObjetByPos(Constant.ITEM_POS_BONBON)
        if (obj != null) {
            obj.getStats().addOneStat(Constant.STATS_TURN, -1)
            if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                this.deleteItem(obj.getGuid())
            } else {
                SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
            }
            Database.getStatics().objectData.update(obj)
        }
        obj = getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)
        if (obj != null) {
            obj.getStats().addOneStat(Constant.STATS_TURN, -1)
            if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                this.deleteItem(obj.getGuid())
            } else {
                SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
            }
            Database.getStatics().objectData.update(obj)
        }
        obj = getObjetByPos(Constant.ITEM_POS_BENEDICTION)
        if (obj != null) {
            obj.getStats().addOneStat(Constant.STATS_TURN, -1)
            if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                this.deleteItem(obj.getGuid())
            } else {
                SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
            }
            Database.getStatics().objectData.update(obj)
        }
        obj = getObjetByPos(Constant.ITEM_POS_MALEDICTION)
        if (obj != null) {
            obj.getStats().addOneStat(Constant.STATS_TURN, -1)
            if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
                gfxId = ModernClassRegistry.getPlayerGfxId(getClasse(), getSexe())
                if (this.getFight() == null)
                    SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                when ((obj.getTemplate().getId()).toInt()) {
                    8169, 8170 -> {
                        unsetFullMorph()
                    }
                }

                this.deleteItem(obj.getGuid())
            } else {
                SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
            }
            Database.getStatics().objectData.update(obj)
        }
        obj = getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)
        if (obj != null) {
            obj.getStats().addOneStat(Constant.STATS_TURN, -1)
            if (obj.getStats().getEffect(Constant.STATS_TURN) <= 0) {
                gfxId = ModernClassRegistry.getPlayerGfxId(getClasse(), getSexe())
                SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                this.deleteItem(obj.getGuid())
            } else {
                SocketManager.GAME_SEND_UPDATE_ITEM(this, obj)
            }
            Database.getStatics().objectData.update(obj)
        }
    }

    fun isSpec(): Boolean {
        return _spec
    }

    fun setSpec(s: Boolean) {
        this._spec = s
    }

    fun getAllTitle(): String? {
        _allTitle = Database.getStatics().playerData.loadTitles(this.getId())
        return World.uncheckedCast(_allTitle)
    }

    fun getAllSets(player: Player): MutableList<QuickSets> {
        World.world.getSetsByPlayer(player.getId())
        return java.util.ArrayList(World.world.getSetsByPlayer(player.getId()))
    }

    fun haveTitrebyID(Id: Int): Boolean {
        var titres = World.world.getTitres()
        val titlepossess = this.getAllTitle()
        if(titlepossess == null || titlepossess === "" ||titlepossess.isEmpty() ||titlepossess.isBlank())
            return false
        if(titlepossess.contains(",")) {
            val words = java.util.regex.Pattern.compile(",").split(titlepossess)
            val arr = IntArray(words.size)
            for (i in 0 until words.size) {
                arr[i] = Integer.valueOf(words[i])
            }

            if( ArrayUtils.contains( arr, Id ) ){
                return true
            }
        }
        else{
            val titreid = Integer.valueOf(titlepossess)
            if(titreid == Id){
                return true
            }
        }

        return false
    }

    fun setAllTitle(title: String) {
            var title = title
        var erreur = false
        if (title.equals("") ||title.isEmpty() || title == null)
            title = "0"
        if (_allTitle != null)
            for (i in java.util.regex.Pattern.compile(",").split(_allTitle))
                if (i.equals(title))
                    erreur = true
        if (_allTitle == null && !erreur)
            _allTitle = title
        else if (!erreur)
            _allTitle += "," + title
        Database.getStatics().playerData.updateTitles(this.getId(), _allTitle!!)
    }

    fun setSpells(spells: MutableMap<Int, SpellGrade>) {
        _sorts.clear()
        _sortsPlaces.clear()
        _sorts = spells
        _sortsPlaces = Constant.getStartSortsPlaces(this.getClasse())
    }

    fun teleportOldMap() {
        this.teleport(oldMap, oldCell)
    }

    fun setCurrentPositionToOldPosition() {
        this.curMap = World.world.getMap(this.oldMap)
        this.curCell = this.curMap!!.getCase(this.oldCell)
    }

    fun setOldPosition() {
        this.oldMap = this.getCurMap().getId()
        this.oldCell = this.getCurCell()!!.getId()
    }

    fun setOnline(isOnline: Boolean) {
        this.isOnline = isOnline
    }

    fun isOnline(): Boolean {
        return isOnline
    }

    fun getParty(): Party? {
        return game.world.World.uncheckedCast(this.party)
    }

    fun setParty(party: Party?) {
        this.party = party
    }

    // DEMONIS_R64_UNITY_RUNTIME_RANK
    // El grado runtime sigue el rango Unity calculado desde el nivel del personaje.
    private fun getModernSourcePersistedRankR47(sourceSpellId: Int): Int {
        val activeRank = ModernSpellProgressionPolicy.getActiveRank(sourceSpellId, getLevel())
return if (activeRank == null) 0 else activeRank.getRankIndex() + 1
    }

    private fun appendPersistedSpellR47(sorts: StringBuilder, runtimeSpellId: Int, spellGrade: SpellGrade?, runtimePlaces: MutableMap<Int, Char>, emittedSourceIds: MutableSet<Int>) {
        if (spellGrade == null) {
            return
        }
        val sourceSpellId = if (ModernSpellLegacyBridgeCatalog.isInitialized()) ModernSpellLegacyBridgeCatalog.getSourceSpellId(runtimeSpellId) else null
        if (sourceSpellId != null) {
            val persistedRank = getModernSourcePersistedRankR47(sourceSpellId)
            var place = runtimePlaces.get(runtimeSpellId)
            if (place == null) {
                place = _modernSourceSpellPlaces.get(sourceSpellId)
            }
            sorts.append(sourceSpellId).append(";").append(persistedRank).append(";")
                    .append(if (place == null) '_' else place).append(",")
            emittedSourceIds.add(sourceSpellId)
            return
        }
        val place = runtimePlaces.get(runtimeSpellId)
        sorts.append(spellGrade.spellID).append(";").append(spellGrade.level).append(";")
                .append(if (place == null) '_' else place).append(",")
    }

    private fun appendLockedModernSourceSpellsR47(sorts: StringBuilder, emittedSourceIds: MutableSet<Int>) {
        for (entry in _modernSourceSpellPlaces.entries) {
            val sourceSpellId = entry.key
            if (emittedSourceIds.contains(sourceSpellId)) {
                continue
            }
            val persistedRank = getModernSourcePersistedRankR47(sourceSpellId)
            sorts.append(sourceSpellId).append(";").append(persistedRank).append(";")
                    .append(if (entry.value == null) '_' else entry.value).append(",")
        }
    }

    fun parseSpellToDB(): String {
        val sorts = StringBuilder()
        val emittedSourceIds: MutableSet<Int> = HashSet()
        val runtimeSorts = if (_morphMode) _saveSorts else _sorts
        val runtimePlaces = if (_morphMode) _saveSortsPlaces else _sortsPlaces
        for (key in runtimeSorts.keys) {
            appendPersistedSpellR47(sorts, key, runtimeSorts.get(key)!!, runtimePlaces, emittedSourceIds)
        }
        appendLockedModernSourceSpellsR47(sorts, emittedSourceIds)
return if (sorts.length == 0) "" else sorts.substring(0, sorts.length - 1)
    }

    private fun parseSpells(str: String) {
        if (str.equals("", ignoreCase = true)) {
            return
        }
        if (!ModernSpellLegacyBridgeCatalog.isInitialized()) {
            throw IllegalStateException("El puente legacy moderno debe inicializarse antes de la carga de los hechizos de personaje.")
        }

        val spells = java.util.regex.Pattern.compile(",").split(str)
        val runtimeSorts = if (_morphMode) _saveSorts else _sorts
        val runtimePlaces = if (_morphMode) _saveSortsPlaces else _sortsPlaces
        runtimeSorts.clear()
        runtimePlaces.clear()
        _modernSourceSpellPlaces.clear()
        for (e in spells) {
            try {
                val fields = java.util.regex.Pattern.compile(";").split(e,  -1)
                if (fields.size != 3 || fields[2].isEmpty()) {
                    throw IllegalStateException("Entrada players.spells inválida : " + e)
                }
                val id = (fields[0]).toInt()
                var persistedRank = (fields[1]).toInt()
                val place = fields[2][0]
                val legacySpellId = ModernSpellLegacyBridgeCatalog.getLegacySpellId(id)
                if (legacySpellId != null) {
                    _modernSourceSpellPlaces.put(id, place)
                    var effectiveRank = getModernSourcePersistedRankR47(id)
            // DEMONIS_R66_LEVEL_BASED_UNITY_RANK
            // Los hechizos modernos suivent automáticamente el rango DofusDB desbloqueado por el nivel del personaje.
            val demonisActiveRankR66 = ModernSpellProgressionPolicy.getActiveRank(id, this.getLevel())
            if (demonisActiveRankR66 != null) {
                effectiveRank = demonisActiveRankR66.getRankIndex() + 1
            }
                    if (persistedRank != effectiveRank) {
                        persistedRank = effectiveRank
                    }
                    if (persistedRank > 0) {
                        if (_morphMode) {
                            learnSpell(legacySpellId, effectiveRank)
                        } else {
                            learnSpell(legacySpellId, effectiveRank, false, false, false)
                        }
                        runtimePlaces.put(legacySpellId, place)
                    }
                    continue
                }

                if (_morphMode) {
                    learnSpell(id, persistedRank)
                } else {
                    learnSpell(id, persistedRank, false, false, false)
                }
                runtimePlaces.put(id, place)
            } catch (e1: NumberFormatException) {
                log.error("Error en parseSpells", e1)
            }
        }
    }

    private fun parseSpellsFullMorph(str: String) {
        val spells = java.util.regex.Pattern.compile(",").split(str)
        _sorts.clear()
        _sortsPlaces.clear()
        for (e in spells) {
            try {
                val id = java.util.regex.Pattern.compile(";").split(e)[0].toInt()
                val lvl = java.util.regex.Pattern.compile(";").split(e)[1].toInt()
                val place = java.util.regex.Pattern.compile(";").split(e)[2][0]
                if (!_morphMode)
                    learnSpell(id, lvl, false, false, false)
                else
                    learnSpell(id, lvl, false, true, false)
                _sortsPlaces.put(id, place)
            } catch (e1: NumberFormatException) {
                log.error("Error en parseSpellsFullMorph", e1)
            }
        }
    }

    private fun parseSpellsFullMorphGladia(str: String) {
        val spells = java.util.regex.Pattern.compile(",").split(str)
        _sorts.clear()
        _sortsPlaces.clear()
        for (e in spells) {
            try {
                val id = java.util.regex.Pattern.compile(";").split(e)[0].toInt()
                val lvl = java.util.regex.Pattern.compile(";").split(e)[1].toInt()
                val placeid = java.util.regex.Pattern.compile(";").split(e)[2].toInt(16)
                val place = Constant.SPELL_PLACES.get(placeid)
                learnSpell(id, lvl, false, false, false)
                _sortsPlaces.put(id, place)
            } catch (e1: NumberFormatException) {
                log.error("Error en parseSpellsFullMorphGladia", e1)
            }
        }
        SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    fun getSavePosition(): String {
        return _savePos!!
    }

    fun set_savePos(savePos: String) {
        _savePos = savePos
    }

    fun getKamas(): Long {
        return kamas
    }

    @Synchronized
        fun setKamas(l: Long) {
        if(l < 0) {
            val stackTrace = Thread.currentThread().getStackTrace()
            var str = ""
            var i = 0
            for (caller in stackTrace) {
                i++
                str += "["+ i +"] :" + "De " + caller.getMethodName() + "/" + caller.getClassName() + " && "
                if(i > 4)
                    break
            }
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de retirada de "+l+" kamas cuando solo tenía "+this.getKamas() +" : Trace" + str, this)
            this.banAccount()
        }
        else{
            this.kamas = l
        }
    }

    fun get_buff(): MutableMap<Int, Effect> {
        return buffs
    }

    fun getAccount(): Account {
        return game.world.World.uncheckedCast(this.account)
    }

    fun setAccount(c: Account) {
        account = c
    }

    fun get_spellPts(): Int {
        if (_morphMode)
            return _saveSpellPts
        else
            return _spellPts
    }

    fun set_spellPts(pts: Int) {
        if (_morphMode)
            _saveSpellPts = pts
        else
            _spellPts = pts
    }

    fun getGuild(): Guild? {
        if (_guildMember == null)
            return null
        return _guildMember!!.guild
    }

    fun setChangeName(changeName: Boolean) {
        this.changeName = changeName
        if (changeName) this.send("AlEr")
    }

    fun isChangeName(): Boolean {
        return changeName
    }

    fun isReady(): Boolean {
        return ready
    }

    fun setReady(ready: Boolean) {
        this.ready = ready
    }

    fun getDuelId(): Int {
        return duelId
    }

    fun setDuelId(_duelid: Int) {
        duelId = _duelid
    }

    fun getFight(): Fight {
        return game.world.World.uncheckedCast(this.fight)
    }

    fun setFight(fight: Fight?) {
        refreshLife(false)
        if (fight == null)
            SocketManager.send(this, "ILS2000")
        else
            SocketManager.send(this, "ILF0")
        this.sitted = false
        if(fight==null)feature.frigost.quests.QuestCompanionCombat.release(this)
        this.fight = fight
        if(fight!=null)feature.frigost.quests.FrigostQuestRuntime.combatEntered(this)
    }

    fun is_showFriendConnection(): Boolean {
        return _showFriendConnection
    }

    fun is_showWings(): Boolean {
        return _showWings
    }

    fun isShowSeller(): Boolean {
        return _seeSeller
    }

    fun setShowSeller(`is`: Boolean) {
        _seeSeller = `is`
    }

    fun get_canaux(): String {
        return _canaux!!
    }

    fun getCurCell(): GameCase? {
        return curCell
    }

    fun setCurCell(cell: GameCase?) {
        curCell = cell
    }

    fun get_size(): Int {
        return _size
    }

    fun set_size(_size: Int) {
        this._size = _size
    }

    fun getGfxId(): Int {
        return gfxId
    }

    fun setGfxId(_gfxid: Int) {
        if (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()) != _gfxid) {
            if (this.isOnMount())
                this.toogleOnMount()
            this.send("AR3K")
        } else {
            this.send("AR6bK")
        }
        gfxId = _gfxid
    }

    fun isMorphMercenaire(): Boolean {
        return (this.gfxId == 8009 || this.gfxId == 8006)
    }

    fun getCurMap(): GameMap {
        return game.world.World.uncheckedCast(curMap)
    }

    fun setCurMap(curMap: GameMap) {
        if (this.curMap != curMap) cancelHarvest()
        this.curMap = curMap
        feature.frigost.quests.FrigostQuestRuntime.onMap(this)
        feature.achievements.AchievementRuntime.snapshot(this)
    }

    fun isAway(): Boolean {
        return false
    }

    /** Keep the legacy isAway contract elsewhere; jobs must respect the actual busy flag. */
    fun isBusyForJob(): Boolean {
        return this.away
    }

    fun setAway(away: Boolean) {
        this.away = away
    }

    fun isSitted(): Boolean {
        return sitted
    }

    fun setSitted(sitted: Boolean) {
        if (this.sitted == sitted) {
            return
        }
        this.sitted = sitted
        refreshLife(false)
        regenRate = if (sitted) 250 else 500
        SocketManager.send(this, "ILS" + regenRate)
    }

    fun get_capital(): Int {
        return _capital
    }

    fun setSpellsPlace(ok: Boolean) {
        if (ok)
            _sortsPlaces = Constant.getStartSortsPlaces(this.getClasse())
        else
            _sortsPlaces.clear()
        SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    fun learnSpell(spell: Int, level: Int, pos: Char) {
        if (World.world.getSort(spell)!!.getStatsByLevel(level) == null) {
            GameServer.a("LearnSpell " + spell + " level " + level)
            return
        }

        if ((!_sorts.containsKey(spell))){
            _sorts.put(spell, World.world.getSort(spell)!!.getStatsByLevel(level)!!)
            replace_SpellInBook(pos)
            _sortsPlaces.remove(spell)
            _sortsPlaces.put(spell, pos)
            SocketManager.GAME_SEND_SPELL_LIST(this)
            SocketManager.GAME_SEND_Im_PACKET(this, "03;" + spell)
        }
    }

    fun learnSpell(spellID: Int, level: Int, save: Boolean, send: Boolean, learn: Boolean): Boolean {
            var level = level

        if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID)) {
            val active = ModernSpellProgressionPolicy.getActiveRank(spellID, getLevel())
            if (active == null) return false
            level = active.getRankIndex() + 1
        }

        if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
            GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
            return false
        }

        if (_sorts.containsKey(Integer.valueOf(spellID)) && learn) {
            SocketManager.GAME_SEND_MESSAGE(this, "Ya tienes este hechizo.")
            return false
        } else {
            _sorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
            val source = ModernSpellProgressionPolicy.resolveSourceSpellId(spellID)
            val remembered = if (source == null) null else _modernSourceSpellPlaces.get(source)
            if (!_sortsPlaces.containsKey(spellID) && remembered != null && remembered != '_' && !_sortsPlaces.containsValue(remembered)) _sortsPlaces.put(spellID, remembered)
            if (send) {
                SocketManager.GAME_SEND_SPELL_LIST(this)
                SocketManager.GAME_SEND_Im_PACKET(this, "03;" + spellID)
            }
            if (save)
                Database.getStatics().playerData.update(this)
            return true
        }
    }

    fun learnSpell(spellID: Int, level: Int): Boolean {
        if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
            GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
            return false
        }

        if (_saveSorts.containsKey(Integer.valueOf(spellID))) {
            return false
        } else {
            _saveSorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
            return true
        }
    }

    fun unlearnSpell(spell: Int): Boolean {
        if (World.world.getSort(spell) == null) {
            GameServer.a("Learn Spell " + spell +"/ Sin definir")
            return false
        }

        _sorts.remove(spell)
        this._sortsPlaces.remove(spell)
        SocketManager.GAME_SEND_SPELL_LIST(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
        return true
    }

    /**
     * Quita en una única operación los hechizos indiqués del grimoire y de la barra,
     * luego reembolso exactement los puntos investis al-delà del nivel 1.
     *
     * @parámetro spellIds hechizos a quitar
     * @parámetro guardar verdadero para persister immédiatement el personaje
     * @return número total de puntos de hechizos reembolsados
     */
    fun removeSpellsAndRefund(spellIds: MutableSet<Int>, save: Boolean): Int {
        if (spellIds == null || spellIds.isEmpty()) {
            return 0
        }

        var refunded = 0
        var changed = false
        for (spellId in spellIds) {
            if (spellId == null) {
                continue
            }

            // Elimina persisted fuente shortcuts too, including bloqueado ranks.
            val sourceId = ModernSpellProgressionPolicy.resolveSourceSpellId(spellId)
            if (sourceId != null && _modernSourceSpellPlaces.remove(sourceId) != null) changed = true
            val current = _sorts.get(spellId)
            if (current == null) {
                continue
            }

            if (ModernSpellProgressionPolicy.canRefundSpellPoints(spellId)) {
                refunded += Formulas.spellCost(current.level)
            }
            _sorts.remove(spellId)
            _sortsPlaces.remove(spellId)
            changed = true
        }

        if (!changed) {
            return 0
        }

        addSpellPoint(refunded)
        if (save) {
            Database.getStatics().playerData.update(this)
        }

        return refunded
    }

    fun unlearnSpell(perso: Player, spellID: Int, level: Int, ancLevel: Int, save: Boolean, send: Boolean): Boolean {
        if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
            return false
        var spellPoint = 1
        if (ancLevel == 2)
            spellPoint = 1
        if (ancLevel == 3)
            spellPoint = 2 + 1
        if (ancLevel == 4)
            spellPoint = 3 + 3
        if (ancLevel == 5)
            spellPoint = 4 + 6
        if (ancLevel == 6)
            spellPoint = 5 + 10
        if (World.world.getSort(spellID)!!.getStatsByLevel(level) == null) {
            GameServer.a("Learn Spell " + spellID + " level "+ level + "/ Sin definir")
            return false
        }

        _sorts.put(Integer.valueOf(spellID), World.world.getSort(spellID)!!.getStatsByLevel(level)!!)
        if (send) {
            SocketManager.GAME_SEND_SPELL_LIST(this)
            SocketManager.GAME_SEND_Im_PACKET(this, "0154;" + "<b>" + ancLevel + "</b>" + "~" + "<b>" + spellPoint + "</b>")
            addSpellPoint(spellPoint)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
        }
        if (save)
            Database.getStatics().playerData.update(this)
        return true
    }

    fun boostSpell(spellID: Int): Boolean {
        if (gladiaRun != null) return false
        if (!ModernSpellProgressionPolicy.canSpendSpellPoints(spellID))
            return false
        if (getSortStatBySortIfHas(spellID) == null)
            return false
        val AncLevel = getSortStatBySortIfHas(spellID)!!.level
        if (AncLevel == 6)
            return false
        if (_spellPts >= AncLevel && World.world.getSort(spellID)!!.getStatsByLevel(AncLevel + 1)!!.reqLevel <= this.getLevel()) {
            if (learnSpell(spellID, AncLevel + 1, true, false, false)) {
                _spellPts -= AncLevel
                Database.getStatics().playerData.update(this)
                return true
            } else {
                return false
            }
        } else
        //No el nivel o no los Puntos
        {
            if (_spellPts < AncLevel)
                if (World.world.getSort(spellID)!!.getStatsByLevel(AncLevel + 1)!!.reqLevel > this.getLevel())
                    return false
        }
        return false
    }

    fun downgradeSpell(spellID: Int): Boolean {
        if (gladiaRun != null) return false
        if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
            return false
        val current = getSortStatBySortIfHas(spellID)
        if (current == null || current.level <= 1)
            return false
        if (World.world.getSort(spellID) == null)
            return false
        val currentLevel = current.level
        val previous = World.world.getSort(spellID)!!.getStatsByLevel(currentLevel - 1)
        if (previous == null)
            return false
        // El cout del pasaje N-1 hacia N es N-1 : este importe único es reembolso.
        val refund = currentLevel - 1
        this._sorts.put(spellID, previous)
        this._spellPts += refund
        Database.getStatics().playerData.update(this)
        return true
    }

    fun boostSpellIncarnation() {
        for (i in _sorts.entries) {
            if (getSortStatBySortIfHas(i.value.spell.spellID) == null)
                continue
            if (learnSpell(i.value.spell.spellID, i.value.level + 1, true, false, false))
                Database.getStatics().playerData.update(this)
        }
    }

    fun forgetSpell(spellID: Int): Boolean {
        if (gladiaRun != null) return false
        if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID))
            return false
        if (getSortStatBySortIfHas(spellID) == null) {
            return false
        }
        val AncLevel = getSortStatBySortIfHas(spellID)!!.level
        if (AncLevel <= 1)
            return false
        if (learnSpell(spellID, 1, true, false, false)) {
            _spellPts += Formulas.spellCost(AncLevel)
            Database.getStatics().playerData.update(this)
            return true
        } else {
            return false
        }
    }

    fun demorph() {
        if (this.getMorphMode()) {
            val morphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
            this.setGfxId(morphID)
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
        }
        else if(_morphId != ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        {
            this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
            SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
        }
    }

    fun getMorphMode(): Boolean {
        return _morphMode
    }

    fun getMorphId(): Int {
        return _morphId
    }

    fun setMorphId(id: Int) {
        this._morphId = id
    }

    fun setFullMorph(morphid: Int, isLoad: Boolean, join: Boolean) {
        if (gladiaRun != null) return
        if (this.isOnMount()) this.toogleOnMount()
        if (_morphMode && !join)
            unsetFullMorph()
        if (this.isGhost) {
            SocketManager.send(this, "Im1185")
            return
        }

        val fullMorph = World.world.getFullMorph(morphid)
        if (fullMorph == null) return
        if (!join) {
            if (!_morphMode) {
                _saveSpellPts = _spellPts
                _saveSorts.putAll(_sorts)
                _saveSortsPlaces.putAll(_sortsPlaces)
            }
            if (isLoad) {
                _saveSpellPts = _spellPts
                _saveSorts.putAll(_sorts)
                _saveSortsPlaces.putAll(_sortsPlaces)
            }
        }

        _morphMode = true
        _sorts.clear()
        _sortsPlaces.clear()
        _spellPts = 0
        if( 10 <= (fullMorph.get("gfxid"))!!.toInt() && (fullMorph.get("gfxid"))!!.toInt() <= 120) {
            setGfxId((fullMorph.get("gfxid"))!!.toInt()+this.getSexe())
        }
        else{
            setGfxId((fullMorph.get("gfxid"))!!.toInt())
        }

        //setGfxId((fullMorph.get("gfxid")).toInt())
        if (this.fight == null) SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        if(this.getObjetByPos(Constant.ITEM_POS_ARME) != null) {
            SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this, this.getObjetByPos(Constant.ITEM_POS_ARME)!!)
        }

        this.send("SLo-")
        if(Constant.isGladiatroolMorph(morphid)){
            //GladiatroolSpells gladiatroolSpells!! = World.world.getGladiatroolSpellsFromPlayer(this, morphid)
            parseSpellsFullMorphGladia(fullMorph.get("spells")!!)
        }
        else {
            parseSpellsFullMorph(fullMorph.get("spells")!!)
        }
        setMorphId(morphid)
        if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null)
            if (Constant.isIncarnationWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))
                for (i in 0..this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!)
                    if (i == 10 || i == 20 || i == 30 || i == 40 || i == 50)
                        boostSpellIncarnation()
        if (this.fight == null && !Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
            SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
            SocketManager.GAME_SEND_Ow_PACKET(this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
        }

        if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null) {
            if (Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
                this.useStats = false
                this.donjon = fullMorph.get("donjon").equals("1")
                this.useCac = true
            } else {
                if (fullMorph.get("vie") != null) {
                    try {
                        this.maxPdv = (fullMorph.get("vie"))!!.toInt()
                        this.setPdv(this.getMaxPdv())
                        this.pa = (fullMorph.get("pa"))!!.toInt()
                        this.pm = (fullMorph.get("pm"))!!.toInt()
                        this.vitalite = (fullMorph.get("vitalite"))!!.toInt()
                        this.sagesse = (fullMorph.get("sagesse"))!!.toInt()
                        this.terre = (fullMorph.get("terre"))!!.toInt()
                        this.feu = (fullMorph.get("feu"))!!.toInt()
                        this.eau = (fullMorph.get("eau"))!!.toInt()
                        this.air = (fullMorph.get("air"))!!.toInt()
                        this.initiative = (fullMorph.get("initiative"))!!.toInt() + this.sagesse + this.terre + this.feu + this.eau + this.air
                        this.useStats = fullMorph.get("stats").equals("1")
                        this.donjon = fullMorph.get("donjon").equals("1")
                        this.useCac = false
                    } catch (e: Exception) {
                        log.error("Error en setFullMorph", e)
                    }
                }
            }
        }
        if (this.fight == null) {
            if (!Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())) {
                SocketManager.GAME_SEND_STATS_PACKET(this)
            }
        }

        if (this.fight == null) SocketManager.GAME_SEND_STATS_PACKET(this)
        if (!join)
            Database.getStatics().playerData.update(this)
    }

    fun isMorph(): Boolean {
        return (this.gfxId != (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())))
    }

    fun canCac(): Boolean {
        return this.useCac
    }

    fun unsetMorph() {
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
        Database.getStatics().playerData.update(this)
    }

    fun unsetFullMorph() {
        if (gladiaRun != null) return
        if (!_morphMode)
            return

        val morphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
        setGfxId(morphID)
        useStats = false
        donjon = false
        _morphMode = false
        this.useCac = true
        _sorts.clear()
        _sortsPlaces.clear()
        _spellPts = _saveSpellPts
        _sorts.putAll(_saveSorts)
        _sortsPlaces.putAll(_saveSortsPlaces)
        parseSpells(parseSpellToDB())
        setMorphId(0)
        if (this.getFight() == null) {
            SocketManager.GAME_SEND_SPELL_LIST(this)
            SocketManager.GAME_SEND_STATS_PACKET(this)
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
        }
        Database.getStatics().playerData.update(this)
    }

    fun parseSpellList(): String {
        val packet = StringBuilder()
        packet.append("SL")
        val i = _sorts.values.iterator()
        while (i.hasNext()) {
            val SS = (i.next())
            packet.append(SS.spellID).append("~").append(SS.level).append("~").append(_hashedPositionToHex(_sortsPlaces.get(SS.spellID))).append(";")
        }
        if(feature.gladiatrool.GladiaRuntime.boufteaCharge(this)!=null&&!_sorts.containsKey(30165))packet.append("30165~1~").append(_hashedPositionToHex(_sortsPlaces.get(30165))).append(";")
        return packet.toString()
    }

    fun set_SpellPlace(SpellID: Int, Place: Char) {
        if(isGladiaRun()){feature.gladiatrool.GladiaRuntime.spellPlace(this,SpellID,Place);return;}
        if(SpellID==30165&&feature.gladiatrool.GladiaRuntime.boufteaCharge(this)==null)return
        replace_SpellInBook(Place)
        _sortsPlaces.remove(SpellID)
        _sortsPlaces.put(SpellID, Place)
        val source = ModernSpellProgressionPolicy.resolveSourceSpellId(SpellID)
        if (source != null) _modernSourceSpellPlaces.put(source, Place)
        Database.getStatics().playerData.update(this)
    }

    fun remove_SpellPlace(Place: Char): Boolean {
        if(isGladiaRun()) {
            for (entry in _sortsPlaces.entries)if(entry.value!=null&&entry.value.equals(Place))return feature.gladiatrool.GladiaRuntime.spellPlace(this,entry.key,null)
            return false
        }
        var spellId: Int? = null

        for (entry in _sortsPlaces.entries) {
            val currentPlace = entry.value
            if (currentPlace != null && currentPlace.equals(Place)) {
                spellId = entry.key
                break
            }
        }

        if (spellId == null)
            return false
        _sortsPlaces.remove(spellId)
        val source = ModernSpellProgressionPolicy.resolveSourceSpellId(spellId)
        if (source != null) _modernSourceSpellPlaces.put(source, '_')
        Database.getStatics().playerData.update(this)
        return true
    }

    private fun replace_SpellInBook(Place: Char) {
        _modernSourceSpellPlaces.replaceAll({ source,position -> if (position!=null&&position.equals(Place)) '_' else position})
        // Carga es temporal y no appartient a _sorts. Sabido posición
        // mémorisée nunca debe duplicar aquella de un hechizo ordinario.
        if(_sortsPlaces.get(30165)!=null&&_sortsPlaces.get(30165)!!.equals(Place))_sortsPlaces.remove(30165)
        for (key in _sorts.keys)
            if (_sortsPlaces.get(key) != null)
                if (_sortsPlaces.get(key)!!.equals(Place))
                    _sortsPlaces.remove(key)
    }

    fun getSortStatBySortIfHas(spellID: Int): SpellGrade? {
        refreshModernSpellRanks()
        if (spellID == 30165 && !isGladiaRun()) return feature.gladiatrool.GladiaRuntime.boufteaCharge(this)
        return _sorts.get(spellID)
    }

    /** Synchronizes only learned modern spells, without spending, SQL || shortcut reset. */
    fun refreshModernSpellRanks() {
        if (_morphMode || isGladiaRun()) return
        for (alias in ArrayList<Int>(_sorts.keys)) {
            if (!ModernSpellProgressionPolicy.usesAutomaticRank(alias)) continue
            val active = ModernSpellProgressionPolicy.getActiveRank(alias, getLevel())
            if (active == null) {
                val source = ModernSpellProgressionPolicy.resolveSourceSpellId(alias)
                val place = _sortsPlaces.remove(alias)
                if (source != null && place != null) _modernSourceSpellPlaces.put(source, place)
                _sorts.remove(alias)
            } else if (_sorts.get(alias)!!.level != active.getRankIndex() + 1) {
                val spell = World.world.getSort(alias)
                if (spell != null && (spell.getStatsByLevel(active.getRankIndex() + 1) != null))
                    _sorts.put(alias, spell.getStatsByLevel(active.getRankIndex() + 1)!!)
            }
        }
    }

    fun parseALK(): String {
        val perso = StringBuilder()
        perso.append("|")
        perso.append(this.getId()).append(";")
        perso.append(this.getName()).append(";")
        perso.append(this.getLevel()).append(";")
        var gfx = this.gfxId
        if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10681)
                gfx = 8037
        perso.append(gfx).append(";")
        var color1 = this.getColor1()
        var color2 = this.getColor2()
        var color3 = this.getColor3()
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }
        perso.append(if (color1 != -1) java.lang.Integer.toHexString(color1) else "-1").append(";")
        perso.append(if (color2 != -1) java.lang.Integer.toHexString(color2) else "-1").append(";")
        perso.append(if (color3 != -1) java.lang.Integer.toHexString(color3) else "-1").append(";")
        perso.append(getGMStuffString()).append(";")
        perso.append(if (this.isShowSeller()) 1 else 0).append(";")
        perso.append(Config.INSTANCE.SERVER_ID).append(";")
        if (this.dead.toInt() == 1 && Config.INSTANCE.HEROIC) {
            perso.append(this.dead).append(";").append(0)
        } else {
            perso.append(0)
        }
        return perso.toString()
    }

    fun removeFromDDB() {
        Database.getStatics().playerData.delete(this)
    }

    fun OnJoinGame() {
        if(!feature.hdv.HdvSaleRuntime.recover(this))return
        val account = this.account!!
        account.currentPlayer = this
        this.setOnline(true)
        if (account.gameClient == null)
            return

        val client = account.gameClient
        if(!feature.gladiatrool.GladiaRuntime.login(this))return
        if (this.isShowSeller()) {
            this.setShowSeller(false)
            World.world.removeSeller(this.getId(), this.getCurMap().getId())
            SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        }

        if (this._mount != null)
            SocketManager.GAME_SEND_Re_PACKET(this, "+", this._mount!!)
        if (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()) != this.getGfxId())
            this.send("AR3K")
        SocketManager.GAME_SEND_Rx_PACKET(this)
        SocketManager.GAME_SEND_ASK(client!!, this)
        for (a in 1 until World.world.getItemSetNumber())
            if (this.getNumbEquipedItemOfPanoplie(a) != 0)
                SocketManager.GAME_SEND_OS_PACKET(this, a)
        if (this.fight != null) SocketManager.send(this, "ILF0")
        else SocketManager.send(this, "ILS2000")
        if (this._metiers.size > 0) {
            val list: ArrayList<JobStat> = ArrayList()
            list.addAll(this._metiers.values)
            //paquete JS
            SocketManager.GAME_SEND_JS_PACKET(this, list)
            //paquete JX
            SocketManager.GAME_SEND_JX_PACKET(this, list)
            //Paquete JO (Oficio Opción)
            SocketManager.GAME_SEND_JO_PACKET(this, list)
            val obj = getObjetByPos(Constant.ITEM_POS_ARME)
            if (obj != null)
                for (sm in list)
                    if (sm.template.isValidTool(obj.getTemplate().getId()))
                        SocketManager.GAME_SEND_OT_PACKET(account.gameClient!!, sm.template.id)
        }

        SocketManager.GAME_SEND_ALIGNEMENT(client, _align.toInt())
        SocketManager.GAME_SEND_ADD_CANAL(client, _canaux + "^" + (if (this.getGroupe() != null) "@" else ""))
        if (_guildMember != null)
            SocketManager.GAME_SEND_gS_PACKET(this, _guildMember!!)
        SocketManager.GAME_SEND_ZONE_ALLIGN_STATUT(client)
        SocketManager.GAME_SEND_EMOTE_LIST(this, getCompiledEmote(this.emotes))
        SocketManager.GAME_SEND_RESTRICTIONS(client)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_SEE_FRIEND_CONNEXION(client, _showFriendConnection)
        SocketManager.GAME_SEND_SPELL_LIST(this)
        account.sendOnline()
        //Mensajes de bienvenida
        SocketManager.GAME_SEND_Im_PACKET(this, "189")
        if (!account.lastConnectionDate.equals("") && !account.lastIP.equals(""))
            SocketManager.GAME_SEND_Im_PACKET(this, "0152;" + account.lastConnectionDate + "~" + account.lastIP)
        SocketManager.GAME_SEND_Im_PACKET(this, "0153;" + account.currentIp)
        account.lastIP = account.currentIp
        //Posta a día del lastConnectionDate
        val actDate = Date()
        var dateFormat = SimpleDateFormat("dd")
        val jour = dateFormat.format(actDate)
        dateFormat = SimpleDateFormat("MM")
        val mois = dateFormat.format(actDate)
        dateFormat = SimpleDateFormat("yyyy")
        val annee = dateFormat.format(actDate)
        dateFormat = SimpleDateFormat("HH")
        val heure = dateFormat.format(actDate)
        dateFormat = SimpleDateFormat("mm")
        val min = dateFormat.format(actDate)
        account.lastConnectionDate = annee + "~" + mois + "~" + jour + "~" + heure + "~" + min
        if (_guildMember != null)
            _guildMember!!.lastCo = annee + "~" + mois + "~" + jour + "~" + heure + "~" + min
        //Cartelería de prismas
        World.world.showPrismes(this)
        //Actualisation en la DB
        Database.getStatics().accountData.updateLastConnection(account)
        if (!Config.INSTANCE.startMessage.equals(""))//Si el motd es notifié
            SocketManager.GAME_SEND_MESSAGE(this, Config.INSTANCE.startMessage!!)
        for (`object` in this.objects.values) {
            if (`object`.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {
                val p = World.world.getPetsEntry(`object`.getGuid())
                val pets = World.world.getPets(`object`.getTemplate().getId())
                if (p == null || pets == null) {
                    if (p != null && p.pdv > 0)
                        SocketManager.GAME_SEND_Im_PACKET(this, "025")
                    continue
                }
                if (pets.type == 0 || pets.type == 1 || pets.type == -1)
                    continue
                p.updatePets(this, java.util.regex.Pattern.compile(",").split(pets.gap)[1].toInt())
            } else if (`object`.getTemplate().getId() == 10207) {
                var date = `object`.getTxtStat().get(Constant.STATS_DATE)
                if (date != null) {
                    if (date.contains("#")) {
                        date = java.util.regex.Pattern.compile("#").split(date)[3]
                    }
                    if (System.currentTimeMillis() - (date).toLong() > 604800000) {
                        `object`.getTxtStat().clear()
                        `object`.getTxtStat().putAll(Dopeul.generateStatsTrousseau())
                        SocketManager.GAME_SEND_UPDATE_ITEM(this, `object`)
                    }
                }
            }
        }

        if (_morphMode && !isGladiaRun())
            setFullMorph(_morphId, true, true)
        if (Config.INSTANCE.AUTO_REBOOT)
            this.send(Reboot.toStr())
        if(Main.INSTANCE.fightAsBlocked)
            this.sendServerMessage("No puedes luchar hasta nueva orden.")
        val manager = EventManager.getInstance()
        if(manager.getCurrentEvent() != null && manager.state == EventManager.State.PROCESSED)
            this.sendMessage("(<b>Info</b>) : El evento '" + manager.getCurrentEvent()!!.getName() + "' ha comenzado, inscríbete con <b>.event</b>.")
        //this.checkVote()
        SocketManager.GAME_SEND_SETS_PACKET(this)
        World.world.logger.info("El jugador " + this.getName() + " se ha conectado.")
        if(this.needRestat.toInt() ==1){
            this.Restat_Stats(true)
            this.needRestat = 0
            Database.getStatics().playerData.update(this)
            SocketManager.GAME_SEND_MESSAGE(this, "Tras una actualización, tus características han sido reiniciadas. No olvides recolocarlas", "2997F1")
        }

        if (this.getCurMap().getSubArea() != null) {
            if (this.getCurMap().getSubArea()!!.id == 319 || this.getCurMap().getSubArea()!!.id == 210)
                TimerWaiter.addNext({ Minotoror.sendPacketMap(this) }, 3, TimeUnit.SECONDS)
            else if (this.getCurMap().getSubArea()!!.id == 200)
                TimerWaiter.addNext({ PigDragon.sendPacketMap(this) }, 3, TimeUnit.SECONDS)
        }

        if(this.getCurMap().getId().toInt() == 13000 && this.level >= 150){
            this.sendMessage("Has alcanzado el nivel máximo para permanecer en este mapa")
            this.teleport((7411).toShort(), 311)
        }

        // permet de géré si le joueurs était en gladia et qu'il n'a pas choisi son (tonique).toInt() et qu'il s'est déconnecté et ou le serveur a rédémarrer
        if(!feature.gladiatrool.GladiaRuntime.enabled() && Constant.isInGladiatorDonjon(this.getCurMap().getId().toInt())){
            val palier = Constant.getPalierByNewMap(this.getCurMap().getId().toInt())
            val toniquePos = 64 + palier
            // Si él no tenía elegido su tonique
            if(this.getObjetByPos(toniquePos) == null ) {
                // Si se lui tenía ya proposé de tonique
                if(this.lastTonicPacket !== "")
                    SocketManager.send(this, this.lastTonicPacket)
                else // si no se en crear de nuevos
                    SocketManager.GAME_SEND_wr(this,palier)
            }
        }


        if (this.getEnergy() == 0) this.setGhost()
        if(!feature.hdv.HdvSaleRuntime.recover(this))return
        feature.frigost.quests.FrigostQuestRuntime.join(this)
        if(feature.frigost.quests.QuestPersistenceFence.unsafe(this.getId()))return
        feature.achievements.AchievementRuntime.join(this)
        if (!feature.achievements.AchievementRuntime.allowSave(this)) return
        synchronized (this) {
            // Recompensa recovery may have committed native XP before a crash. Resume once from the persisted ledger.
            feature.prestige.PrestigeRuntime.reconcile(this)
            Database.getStatics().playerData.update(this)
        }
        feature.prestige.PrestigeRuntime.send(this, true)
    }

    fun checkVote() {
        val IP = this.getAccount().lastIP
        val now = System.currentTimeMillis() / 1000
        var vote = true
        for (account in World.world.getAccounts()) {
            if (account != null && account.lastVoteIP != null && !account.lastVoteIP.equals("", ignoreCase = true)) {
                if (account.lastVoteIP.equals(IP, ignoreCase = true)) {
                    if ((account.heureVote + 3600 * 3) > now) {
                        vote = false
                        break
                    }
                }
            }
        }

       // if (vote) this.send("Im116;<b>Server</b>~" + Lang.get(this, 13))
    }

    fun SetSeeFriendOnline(bool: Boolean) {
        _showFriendConnection = bool
    }

    fun sendGameCreate() {
        this.setOnline(true)
        val account = this.account!!
        account.currentPlayer = this
        if (account.gameClient == null)
            return

        val client = account.gameClient
        SocketManager.GAME_SEND_GAME_CREATE(client!!, this.getName())
        SocketManager.GAME_SEND_STATS_PACKET(this)
        // 1.43.7 : envoi de la shortcut bar d'items (chaque entrée comme OrA<pos>;<id>;)
        val shortcutsPacket = this.parseInventoryShortcutsListPacket()
        if (shortcutsPacket.length > 0) {
            for (p in java.util.regex.Pattern.compile("\\|").split(shortcutsPacket)) {
                client.send(p)
            }
        }
        Database.getStatics().playerData.updateLogged(this.id, 1)
        this.verifEquiped()
        if (this.needEndFight() == -1) {
            SocketManager.GAME_SEND_MAPDATA(client, this.curMap!!.getId().toInt(), this.curMap!!.getDate(), this.curMap!!.key)
            SocketManager.GAME_SEND_MAP_FIGHT_COUNT(client, this.getCurMap())
            if (this.getFight() == null) this.curMap!!.addPlayer(this)
        } else {
            try {
                client.parsePacket("GI")
            } catch (e: InterruptedException) {
                log.error("Error en sendGameCreate", e)
            }
        }
    }

    fun parseToOa(): String {
        return "Oa"  + this.getId() + "|"+ getGMStuffString() 
    }

    fun parseToGM(): String {
        val str = StringBuilder()
        if (fight == null && curCell != null)// Fuera de combate
        {
            str.append(curCell!!.getId()).append(";").append(_orientation).append(";")
            str.append("0").append(";") //FIXME:?
            str.append(this.getId()).append(";").append(this.getName()).append(";").append(this.getClasse())
            val frigostWornTitle =feature.frigost.quests.QuestEquipment.displayedTitle(this)
            str.append(if (frigostWornTitle > 0) ("," + frigostWornTitle + ";") else ";")
            var gfx = gfxId
            if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                if (this.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10681)
                    gfx = 8037
            gfx=feature.frigost.quests.FrigostQuestRuntime.mapAppearance(this,gfx)
            str.append(gfx).append("^").append(_size) //gfxID^size
            str.append(feature.frigost.quests.FrigostQuestRuntime.escortAppearance(this))
            if (this.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR) != null)
                str.append(",").append(Constant.getItemIdByMascotteId(this.getObjetByPos(Constant.ITEM_POS_PNJ_SUIVEUR)!!.getTemplate().getId())).append("^100")
            str.append(";").append(this.getSexe()).append(";")
            str.append(_align).append(",")
            str.append("0").append(",") //FIXME:?
            str.append(if (_showWings) getGrade() else "0").append(",")
            str.append(this.getLevel() + this.getId())
            if (_showWings && _deshonor > 0) {
                str.append(",")
                str.append(if (_deshonor > 0) 1 else 0).append(';')
            } else {
                str.append(";")
            }
            var color1 = this.getColor1()
            var color2 = this.getColor2()
            var color3 = this.getColor3()
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
                if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                    color1 = 16342021
                    color2 = 16342021
                    color3 = 16342021
                }

            str.append(if (color1 == -1) "-1" else java.lang.Integer.toHexString(color1)).append(";")
            str.append(if (color2 == -1) "-1" else java.lang.Integer.toHexString(color2)).append(";")
            str.append(if (color3 == -1) "-1" else java.lang.Integer.toHexString(color3)).append(";")
            str.append(getGMStuffString()).append(";")
            if (hasEquiped(10054) || hasEquiped(10055) || hasEquiped(10056) || hasEquiped(10058) || hasEquiped(10061) || hasEquiped(10102)) {
                str.append(3).append(";")
                set_title(2)
            } else {
                if (get_title().toInt() == 2)
                    set_title(0)
                val g = this.getGroupe()
                var level = this.getLevel()
                if (g != null)
                    if (!g.isPlayer() || this.get_size() <= 0) // Si es un grupo no jugador o que el se es invisible se oculto el tendrá
                        level = 1
                str.append(if (level > 99) (if (level > 199) (2) else (1)) else (0)).append(";")
            }
            str.append(";") //Emote
            str.append(";") //Emote temporizador
            if (this._guildMember != null && this._guildMember!!.guild.haveTenMembers())
                str.append(this._guildMember!!.guild.name).append(";").append(this._guildMember!!.guild.emblem).append(";")
            else
                str.append(";;")
            if (this.dead.toInt() == 1 && !this.isGhost)
                str.append("-1")
            str.append(getSpeed()).append(";") //Restricción
            str.append(if (_onMount && _mount != null) _mount!!.getStringColor(parsecolortomount()) else "").append(";")
            str.append(this.isDead()).append(";")
        }
        return str.toString()
    }

    fun parseToMerchant(): String {
        val str = StringBuilder()
        str.append(curCell!!.getId()).append(";")
        str.append(_orientation).append(";")
        str.append("0").append(";")
        str.append(this.getId()).append(";")
        str.append(this.getName()).append(";")
        str.append("-5").append(";") //Merchant identificar
        str.append(gfxId).append("^").append(_size).append(";")
        var color1 = this.getColor1()
        var color2 = this.getColor2()
        var color3 = this.getColor3()
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }
        str.append(if (color1 == -1) "-1" else java.lang.Integer.toHexString(color1)).append(";")
        str.append(if (color2 == -1) "-1" else java.lang.Integer.toHexString(color2)).append(";")
        str.append(if (color3 == -1) "-1" else java.lang.Integer.toHexString(color3)).append(";")
        str.append(getGMStuffString()).append(";") //acessories
        str.append(if (_guildMember != null) _guildMember!!.guild.name else "").append(";") //guildName
        str.append(if (_guildMember != null) _guildMember!!.guild.emblem else "").append(";") //emblem
        str.append("0;") //offlineType
        return str.toString()
    }

    fun getGMStuffString(): String {
        val str = StringBuilder()
        var `object` = getObjetByPos(Constant.ITEM_POS_ARME)
        if (`object` != null)
            str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
        str.append(",")
        `object` = getObjetByPos(Constant.ITEM_POS_COIFFE)
        if (`object` != null) {
            `object`.parseStatsString()
            val obvi = `object`.getStats().getEffects().get(970)
            if (obvi == null) {
                val mimibiote = `object`.getTxtStat().get(915)
                if(mimibiote != null)
                {
                    str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
                }
                else {
                    str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
                }
            } else {
                str.append(java.lang.Integer.toHexString(obvi)).append("~16~").append(`object`.getObvijevanLook())
            }
        }

        str.append(",")
        `object` = getObjetByPos(Constant.ITEM_POS_CAPE)
        if (`object` != null) {
            `object`.parseStatsString()
            val obvi = `object`.getStats().getEffects().get(970)
            if (obvi == null) {
                val mimibiote = `object`.getTxtStat().get(915)
                if(mimibiote != null)
                {
                    str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
                }
                else {
                    str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
                }
            } else {
                str.append(java.lang.Integer.toHexString(obvi)).append("~17~").append(`object`.getObvijevanLook())
            }
        }

        str.append(",")
        `object` = getObjetByPos(Constant.ITEM_POS_FAMILIER)
        if (`object` != null) {
            `object`.parseStatsString()
            val mimibiote = `object`.getTxtStat().get(915)
            if (mimibiote != null) {
                str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
            } else {
                str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
            }
        }

        str.append(",")
        `object` = getObjetByPos(Constant.ITEM_POS_BOUCLIER)
        if (`object` != null) {
            `object`.parseStatsString()
            val mimibiote = `object`.getTxtStat().get(915)
            if (mimibiote != null) {
                str.append(java.lang.Integer.toHexString((mimibiote).toInt()))
            } else {
                str.append(java.lang.Integer.toHexString(`object`.getTemplate().getId()))
            }
        }

        return str.toString()
    }

    fun getAsPacket(): String {
        refreshStats()
        refreshLife(true)
        val ASData = StringBuilder()
        ASData.append("As").append(xpString(",")).append("|")
        ASData.append(kamas).append("|").append(_capital).append("|").append(if (gladiaRun == null) _spellPts else 0).append("|")
        ASData.append(_align).append("~").append(_align).append(",").append(_aLvl).append(",").append(getGrade()).append(",").append(_honor).append(",").append(_deshonor).append(",").append(if (_showWings) "1" else "0").append("|")
        var pdv = this.curPdv
        var pdvMax = this.maxPdv
        val curFight = fight
        if (curFight != null && !curFight.isFinish()) {
            val f = curFight.getFighterByPerso(this)
            if (f != null) {
                pdv = f.getPdv()
                pdvMax = f.getPdvMax()
            }
        }
        val stats = this.getStats()
        val sutffStats = this.getStuffStats()
        val donStats = this.getDonsStats()
        val buffStats = this.getBuffsStats()
        val totalStats = this.getTotalStats()

        ASData.append(pdv).append(",").append(pdvMax).append("|")
        ASData.append(this.getEnergy()).append(",10000|")
        ASData.append(getInitiative()).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PROS) + sutffStats.getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil(((totalStats.getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble()).toInt())) + buffStats.getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil((buffStats.getEffect(EffectConstant.STATS_ADD_CHAN) / 10).toDouble()).toInt()))).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PA)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_PA)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PM)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_PM)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_FORC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_FORC)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_VITA)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_VITA)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_SAGE)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_CHAN)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AGIL)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_INTE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_INTE)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PO)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PO)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(donStats.getEffect(EffectConstant.STATS_CREATURE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_CREATURE)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_DOMA)+stats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_DOMA)+sutffStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_DOMA)+donStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_DOMA)+buffStats.getEffect(EffectConstant.STATS_ADD_DOMA2)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PDOM)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MAITRISE)).append("|") //ASData.append("0,0,0,0|");//Maitrise ?
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_PERDOM)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_TRAPDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_TRAPDOM)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(donStats.getEffect(EffectConstant.STATS_TRAPPER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_TRAPPER)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_SOIN)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(donStats.getEffect(EffectConstant.STATS_RETDOM)).append(",").append(buffStats.getEffect(EffectConstant.STATS_RETDOM)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_CC)).append(",").append(totalStats.getEffect(EffectConstant.STATS_ADD_CC)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(donStats.getEffect(EffectConstant.STATS_ADD_EC)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_EC)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_AFLEE)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_MFLEE)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_NEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_TER)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_TER)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_EAU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_AIR)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_FEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)).append("|")
        ASData.append(stats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(sutffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(0).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append(",").append(buffStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)).append("|")
        return ASData.toString()
    }

    fun getGrade(): Int {
        if (_align.toInt() == Constant.ALIGNEMENT_NEUTRE)
            return 0
        if (_honor >= 17500)
            return 10
        for (n in 1..10)
            if (_honor < World.world.getExpLevel(n)!!.pvp)
                return n - 1
        return 0
    }

    fun stringStatsComplemento(): String {
        refreshStats()
        refreshLife(true)
        val ASData = StringBuilder()
        ASData.append("As").append(xpString(",")).append("|")
        ASData.append(kamas).append("|").append(_capital).append("|").append(if (gladiaRun == null) _spellPts else 0).append("|")
        ASData.append(_align).append("~").append(_align).append(",").append(_aLvl).append(",").append(getGrade()).append(",").append(_honor).append(",").append(_deshonor).append(",").append(if (_showWings) "1" else "0").append("|")
        var pdv = this.curPdv
        var pdvMax = this.maxPdv
        val curFight = fight
        if (curFight != null && !curFight.isFinish()) {
            val f = curFight.getFighterByPerso(this)
            if (f != null) {
                pdv = f.getPdv()
                pdvMax = f.getPdvMax()
            }
        }
        ASData.append(pdv).append(",").append(pdvMax).append("|")
        ASData.append(this.getEnergy()).append(",10000|")
        ASData.append(getInitiative()).append("|")
        return ASData.toString()
    }

    fun stringStats(): String {
        val str = StringBuilder()
        str.append(stringStatsComplemento())
        var base = 0
        var equipement = 0
        var bendMald = 0
        var buff = 0
        var total = 0
        val stats = this.getStats()
        val stuffStats = this.getStuffStats()
        val donStats = this.getDonsStats()
        val buffStats = this.getBuffsStats()
        val totalStats = this.getTotalStats()
        total = (stats.getEffect(EffectConstant.STATS_ADD_PROS) + this.getStuffStats().getEffect(EffectConstant.STATS_ADD_PROS) + ((Math.ceil(((totalStats.getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble()).toInt())) + buffStats.getEffect(EffectConstant.STATS_ADD_PROS) + (Math.ceil((buffStats.getEffect(EffectConstant.STATS_ADD_CHAN) / 10).toDouble()).toInt())).toInt()
        // prospeccion
        str.append(total).append("|")
        val statsArray = intArrayOf(111, 128, 118, 125, 124, 123, 119, 126, 117, 182, 112, 142, 165, 138, 178, 225, 226, 220, 115,
                122, 160, 161, 244, 214, 264, 254, 240, 210, 260, 250, 241, 211, 261, 251, 242, 212, 262, 252, 243, 213, 263, 253)
        for (s in statsArray) {
                base = stats.getEffect(s)
                equipement = stuffStats.getEffect(s)
                bendMald = donStats.getEffect(s)
                buff = buffStats.getEffect(s)
                total = totalStats.getEffect(s)
            str.append(base).append(",").append(equipement).append(",").append(bendMald).append(",").append(buff).append(",").append(total).append("|")
        }
        return str.toString()
    }

    fun xpString(c: String): String {
        if (!_morphMode) {
return (this.getDisplayedNativeXp()).toString()+ c + World.world.getPersoXpMin(this.getLevel()) + c + World.world.getPersoXpMax(this.getLevel())
        } else {
            if (this.getObjetByPos(Constant.ITEM_POS_ARME) != null)
                if (Constant.isIncarnationWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))
                    if (this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP) != null)
return (this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP)).toString()+ c + World.world.getBanditsXpMin(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!) + c + World.world.getBanditsXpMax(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!)
        }
return (1).toString()+ c + 1 + c + 1
    }

    fun emoteActive(): Int {
        return _emoteActive
    }

    fun setEmoteActive(emoteActive: Int) {
        this._emoteActive = emoteActive
    }

    fun getStuffStats(): Stats {
        if (gladiaRun != null) return Stats()
        if (this.useStats) return Stats()
        var stats = Stats(false, null)
        val itemSetApplied: ArrayList<Int> = ArrayList()
        for (gameObject in this.getEquippedObjects()) {
            val position = (gameObject.getPosition()).toByte()
            if (position.toInt() != Constant.ITEM_POS_NO_EQUIPED) {
                if (position >= 35 && position <= 48)
                    continue
                stats = Stats.cumulStat(stats, gameObject.getStats())
                val id = gameObject.getTemplate().getPanoId()
                if (id > 0 && !`object`.ClassSetBonus.isClassSet(id) && !itemSetApplied.contains(id)) {
                    itemSetApplied.add(id)
                    val objectSet = World.world.getItemSet(id)
                    if (objectSet != null) {
                        stats = Stats.cumulStat(stats, objectSet.getBonusStatByItemNumb(this.getNumbEquipedItemOfPanoplie(id)))
                        if(objectSet.id ==166){
                            var NumOfPrimal = 0
                            for (Dofus in this.getEquippedObjects()) {
                                if (Dofus.getTemplate().getType() == Constant.ITEM_TYPE_DOFUS){
                                    if(Dofus.getRarity() ==5)
                                        NumOfPrimal++
                                }
                            }
                            if(NumOfPrimal >= 3){
                                stats.addOneStat(EffectConstant.STATS_ADD_PM,1)
                                if(NumOfPrimal >= 6){
                                    stats.addOneStat(EffectConstant.STATS_ADD_PA,1)
                                }
                            }
                        }
                    }
                }
            }
        }

        stats = Stats.cumulStat(stats, `object`.ClassSetBonus.stats(`object`.ClassSetBonus.pieces(this)))
        if (this._mount != null && this._onMount)
            stats = Stats.cumulStat(stats, this._mount!!.getStats())
        return stats
    }

    fun getBuffsStats(): Stats {
        val stats = Stats(false, null)
        if (this.fight != null)
            if (this.fight!!.getFighterByPerso(this) != null)
                for (entry in this.fight!!.getFighterByPerso(this)!!.getFightBuff())
                    stats.addOneStat(entry.effectID, entry.fixvalue)
        for (entry in buffs.entries)
            stats.addOneStat(entry.value.effectID, entry.value.fixvalue)
        return stats
    }

    fun get_orientation(): Int {
        return _orientation
    }

    fun set_orientation(_orientation: Int) {
        this._orientation = _orientation
    }

    fun getInitiative(): Int {
        if (!useStats ) {
            if(!this.isInvocControlable && !Constant.isInGladiatorDonjon(this.getCurMap().getId().toInt()) && this.getCurMap().getId().toInt()!=12277) {
                var fact = 4
                val maxPdv = this.maxPdv - 55
                val curPdv = this.curPdv - 55
                if (this.getClasse() == Constant.CLASS_SACRIEUR)
                    fact = 8
                var coef = maxPdv / fact
                coef += getStuffStats().getEffect(EffectConstant.STATS_ADD_INIT)
                coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
                coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN)
                coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
                coef += getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC)
                var init = 1
                if (maxPdv != 0)
                    init = ((coef * ((curPdv).toDouble() / (maxPdv)))).toInt()
                if (init < 0)
                    init = 0
                return init
            }
            else{
                return this.initiative
            }
        } else {
            return this.initiative
        }
    }

    fun getTotalStats(): Stats {
        if (gladiaRun != null) return if (fight == null) gladiaStats!! else Stats.cumulStat(gladiaStats!!, getBuffsStats())
        var total = Stats(false, null)
        if (!useStats) {
            total = Stats.cumulStat(total, this.getStats())
            total = Stats.cumulStat(total, this.getStuffStats())
            total = Stats.cumulStat(total, this.getDonsStats())
            if (fight != null)
                total = Stats.cumulStat(total, this.getBuffsStats())
        } else {
            return newStatsMorph()
        }
        return total
    }

    fun getDonsStats(): Stats {
        // Existing native stat-source slot; dedicated Prestige UI gives it an explicit identity.
        // Derived afresh: never capital, parchottage, item jets || persisted invested stats.
        return getPrestigeStats()
    }

    /** Explicit modern-invocación inheritance: getTotalStats includes pelea buffs even
     * when called through Fighter.getTotalStatsLessBuff on a player. */
    fun getTotalStatsWithoutFightBuffs(): Stats {
        if(gladiaRun!=null)return Stats.cumulStat(Stats(false,null),gladiaStats!!)
        if(useStats)return newStatsMorph()
        var total =Stats.cumulStat(Stats(false,null),getStats())
        total=Stats.cumulStat(total,getStuffStats())
        return Stats.cumulStat(total,getDonsStats())
    }

    fun newStatsMorph(): Stats {
        val stats = Stats()
        stats.addOneStat(EffectConstant.STATS_ADD_PA, this.pa)
        stats.addOneStat(EffectConstant.STATS_ADD_PM, this.pm)
        stats.addOneStat(EffectConstant.STATS_ADD_VITA, this.vitalite)
        stats.addOneStat(EffectConstant.STATS_ADD_SAGE, this.sagesse)
        stats.addOneStat(EffectConstant.STATS_ADD_FORC, this.terre)
        stats.addOneStat(EffectConstant.STATS_ADD_INTE, this.feu)
        stats.addOneStat(EffectConstant.STATS_ADD_CHAN, this.eau)
        stats.addOneStat(EffectConstant.STATS_ADD_AGIL, this.air)
        stats.addOneStat(EffectConstant.STATS_ADD_INIT, this.initiative)
        stats.addOneStat(EffectConstant.STATS_ADD_PROS, 100)
        stats.addOneStat(EffectConstant.STATS_CREATURE, 1)
        this.useCac = false
        return stats
    }

    fun getPodUsed(): Int {
        var pod = 0
        for (entry in objects.entries) {
            pod += entry.value.getTemplate().getPod() * entry.value.getQuantity()
        }

        pod += parseStoreItemsListPods()
        return pod
    }

    fun getMaxPod(): Int {
        var total = Stats(false, null)
        total = Stats.cumulStat(total, this.getStats())
        total = Stats.cumulStat(total, this.getStuffStats())
        total = Stats.cumulStat(total, this.getDonsStats())
        var pods = total.getEffect(EffectConstant.STATS_ADD_PODS)
        pods += total.getEffect(EffectConstant.STATS_ADD_FORC) * 15
        for (SM in _metiers.values) {
            pods += SM.get_lvl() * Config.INSTANCE.RATE_JOB
            if (SM.get_lvl() == 100)
                pods += 1000
        }
        if (pods < 1000)
            pods = 1000
        return pods+5000
    }

    fun refreshLife(refresh: Boolean) {
        if(isGladiaRun()){regenTime=System.currentTimeMillis();return;}
        if (get_isClone())
            return
        val time = (System.currentTimeMillis() - regenTime)
        regenTime = System.currentTimeMillis()
        if (fight != null)
            return
        if (regenRate == 0)
            return
        if (this.curPdv > this.maxPdv) {
            this.curPdv = this.maxPdv - 1
            if (!refresh)
                SocketManager.GAME_SEND_STATS_PACKET(this)
            return
        }

        val diff = (time).toInt() / regenRate
        if (diff >= 10 && this.curPdv < this.maxPdv && regenRate == 500)
            SocketManager.send(this, "ILF" + diff)
        setPdv(this.curPdv + diff)
    }

    fun get_align(): Byte {
        return (_align).toByte()
    }

    fun get_pdvper(): Int {
        refreshLife(false)
        var pdvper = 100
        pdvper = (100 * this.curPdv) / this.maxPdv
        if (pdvper > 100)
            return 100
        return pdvper
    }

    fun useSmiley(str: String) {
        try {
            val id = (str).toInt()
            val map = curMap
            if (fight == null)
                SocketManager.GAME_SEND_EMOTICONE_TO_MAP(map!!, this.getId(), id)
            else
                SocketManager.GAME_SEND_EMOTICONE_TO_FIGHT(fight!!, 7, this.getId(), id)
        } catch (e: NumberFormatException) {
            log.error("Error en useSmiley", e)
        }
    }

    fun boostStatFixedCount(stat: Int, countVal: Int) {
        if (gladiaRun != null) return
        for (i in 0 until countVal) {
            var value = 0
            when ((stat).toInt()) {
                10 -> {
                    value = this.getStats().getEffect(EffectConstant.STATS_ADD_FORC)
                }
                13 -> {
                    value = this.getStats().getEffect(EffectConstant.STATS_ADD_CHAN)
                }
                14 -> {
                    value = this.getStats().getEffect(EffectConstant.STATS_ADD_AGIL)
                }
                15 -> {
                    value = this.getStats().getEffect(EffectConstant.STATS_ADD_INTE)
                }
            }
            val cout = Constant.getReqPtsToBoostStatsByClass(this.getClasse(), stat, value)
            if (cout <= _capital) {
                when ((stat).toInt()) {
                    11 -> {
                        if (this.getClasse() != Constant.CLASS_SACRIEUR)
                            this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 1)
                        else
                            this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 2)
                    }
                    12 -> {
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_SAGE, 1)
                    }
                    10 -> {
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_FORC, 1)
                    }
                    13 -> {
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_CHAN, 1)
                    }
                    14 -> {
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_AGIL, 1)
                    }
                    15 -> {
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_INTE, 1)
                    }
                    else -> {
                        return
                    }
                }
                _capital -= cout
            }
        }
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun isMuted(): Boolean {
        return account!!.isMuted()
    }

    fun parseObjetsToDB(): String {
        val str = StringBuilder()
        if (objects.isEmpty())
            return ""
        for (entry in objects.entries) {
            val obj = entry.value
            if (obj == null)
                continue
            str.append(obj.getGuid()).append("|")
        }

        return str.toString()
    }

    @Synchronized
        fun addObjet(newObj: GameObject, stackIfSimilar: Boolean): Boolean {
        if(stackIfSimilar) {
            // No sobria eso.
            if(newObj.getPosition() != -1 && this.getObjetByPos(newObj.getPosition()) != null)
                newObj.setPosition(-1)
            for (entry in objects.entries) {
                val obj = entry.value
                if (World.world.getConditionManager().stackIfSimilar2(obj, newObj, stackIfSimilar)) {
                    obj.setQuantity(obj.getQuantity() + newObj.getQuantity()) //Se añade QUA objeto a la quantitê de el objeto existant
                    if (isOnline)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                    Database.getStatics().objectData.update(obj)
                    return false
                }
            }
        }

        if(newObj.getGuid() == -1.toLong())
            newObj.setId()
        objects.put(newObj.getGuid(), newObj)
        Database.getStatics().playerData.update(this)
        SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)
        return true
    }

    @Synchronized
        fun addObjet(newObj: GameObject) {
        objects.put(newObj.getGuid(), newObj)
        Database.getStatics().playerData.updateInventory(this)
        SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)
    }

    @Synchronized
        fun addObject(newObj: GameObject, display: Boolean) {
        this.objects.put(newObj.getGuid(), newObj)
        if(display) {
            SocketManager.GAME_SEND_OAKO_PACKET(this, newObj)
        }
    }

    fun getItems(): MutableMap<Long, GameObject> {
        return objects
    }

    fun parseItemToASK(): String {

        val str = StringBuilder()
        if (objects.isEmpty())
            return ""
        for (obj in objects.values) {
            str.append(obj.parseItem())
        }
        return str.toString()
    }

    fun parseItemEquippedToASK(): String {
        val equipedObject = this.getEquippedObjects()
        val str = StringBuilder()
        if (equipedObject.isEmpty())
            return ""
        for (obj in equipedObject) {
            str.append(obj.parseItem())
        }
        return str.toString()
    }

    fun getItemsIDSplitByChar(splitter: String): String {
        val str = StringBuilder()
        if (objects.isEmpty())
            return ""
        for (entry in objects.keys) {
            if (str.length != 0)
                str.append(splitter)
            str.append(entry)
        }

        return str.toString()
    }

    fun getStoreItemsIDSplitByChar(splitter: String): String {
        val str = StringBuilder()
        if (_storeItems.isEmpty())
            return ""
        for (entry in _storeItems.keys) {
            if (str.length != 0)
                str.append(splitter)
            str.append(entry)
        }
        return str.toString()
    }

    fun hasItemGuid(guid: Long): Boolean {
        return objects.get(guid) != null && objects.get(guid)!!.getQuantity() > 0
    }

    fun sellItem(guid: Long, qua: Int) {
            var qua = qua
        if(feature.frigost.quests.QuestPersonalItems.personal(this.getItems().get(guid)))return
        if (qua <= 0)
            return

        if (objects.get(guid)!!.getQuantity() < qua)//Si él a menos de objeto que este que se quiere Del
            qua = objects.get(guid)!!.getQuantity()
        val prix = qua * (objects.get(guid)!!.getTemplate().getPrice() / 10) //Cálculo del precio de venta (precio de compra/10)
        val newQua = objects.get(guid)!!.getQuantity() - qua
        if (newQua <= 0)//No debería ser <0, se ya no hay objeto después la venta
        {
            objects.remove(guid)
            World.world.removeGameObject(guid)
            Database.getStatics().objectData.delete(guid)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
        } else
        //Se queda de objetos después la venta
        {
            objects.get(guid)!!.setQuantity(newQua)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, objects.get(guid)!!)
        }
        kamas = kamas + prix
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_ESK_PACKEt(this)
    }

    @Synchronized
        fun removeItem(guid: Long) {
        objects.remove(guid)
    }

    @Synchronized
        fun removeItem(guid: Long, nombre: Int, send: Boolean, deleteFromWorld: Boolean) {
                var nombre = nombre
        val obj = objects.get(guid)
        if(obj == null) return
        if (nombre > obj.getQuantity())
            nombre = obj.getQuantity()
        if (obj.getQuantity() >= nombre) {
            val newQua = obj.getQuantity() - nombre
            if (newQua > 0) {
                obj.setQuantity(newQua)
                if (send && isOnline)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
            } else {
                //se elimina de el inventario y del Mundo
                objects.remove(obj.getGuid())
                if (deleteFromWorld)
                    World.world.removeGameObject(obj.getGuid())
                //Se envía el paquete si conectado
                if (send && isOnline)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            }
        }

        SocketManager.GAME_SEND_Ow_PACKET(this)
    }

    @Synchronized
        fun deleteItem(guid: Long) {
        objects.remove(guid)
        World.world.removeGameObject(guid)
    }

    fun getObjetByPos(pos: Int): GameObject? {
        if (pos == Constant.ITEM_POS_NO_EQUIPED)
            return null
        for (gameObject in this.objects.values) {
            if (gameObject.getPosition() == pos && pos == Constant.ITEM_POS_FAMILIER) {
                if (gameObject.getTxtStat().isEmpty()) return null
                else if (World.world.getPetsEntry(gameObject.getGuid()) == null) return null
            }
            if (gameObject.getPosition() == pos) return gameObject
        }

        return null
    }

    //TODO: Elimina se te función.
    fun getObjetByPos2(pos: Int): GameObject? {
        if (pos == Constant.ITEM_POS_NO_EQUIPED)
            return null
        for (entry in objects.entries) {
            val obj = entry.value
            if (obj.getPosition() == pos)
                return obj
        }
        return null
    }

    fun getObjetByPos3(pos: Int, test: MutableList<GameObject>): GameObject? {
        if (pos == Constant.ITEM_POS_NO_EQUIPED)
            return null
        for (entry in test) {
            if (entry.getPosition() == pos)
                return entry
        }
        return null
    }

    fun refreshStats() {
        if (gladiaRun != null) { maxPdv=Math.max(1,gladiaStats!!.getEffect(EffectConstant.STATS_ADD_VITA));curPdv=Math.min(curPdv,maxPdv);return; }
        val actPdvPer = (100 * (this.curPdv)).toDouble() / (this.maxPdv).toDouble()
        if (!useStats)
            this.maxPdv = (this.getLevel() - 1) * 5 + (50).toInt() + (getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA)).toInt()
        if(_morphMode && (Constant.isInGladiatorDonjon(this.curMap!!.getId().toInt()) || this.getCurMap().getId().toInt() == 12277))
            this.maxPdv = getTotalStats().getEffect(EffectConstant.STATS_ADD_VITA)
        this.curPdv = (Math.round(maxPdv * actPdvPer / 100)).toInt()
    }

    @Synchronized
        fun levelUp(send: Boolean, addXp: Boolean): Boolean {
        if (this.getLevel() >= Math.min(200, World.world.getExpLevelSize()))
            return false
        this.level++
        _capital += 5
        _spellPts++
        this.maxPdv += 5
        this.setPdv(this.getMaxPdv())
        if (this.getLevel() == 100)
            this.getStats().addOneStat(EffectConstant.STATS_ADD_PA, 1)
        if (this.getLevel() == 200)
            this.getStats().addOneStat(EffectConstant.STATS_ADD_PM, 1)
        Constant.onLevelUpSpells(this, this.getLevel())
        DualClassManager.INSTANCE.onLevelUp(this, this.getLevel())
        if (addXp)
            this.exp = World.world.getExpLevel(this.getLevel())!!.perso
        if (send && isOnline) {
            SocketManager.GAME_SEND_STATS_PACKET(this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
        }
        if(this.getCurMap().getId().toInt() == 13000 && this.level >= 150){
            this.sendMessage("Has alcanzado el nivel máximo para permanecer en este mapa")
            this.teleport((7411).toShort(), 311)
        }

        feature.achievements.AchievementRuntime.snapshot(this)
        return true
    }

    fun NerfSpell(spellID: Int): Boolean {
        if (ModernSpellProgressionPolicy.usesAutomaticRank(spellID)) return false
        if(getFight() != null)
            return false
        val antNivel = getSortStatBySortIfHas(spellID)!!.level
        if (antNivel <= 1)
            return false
        if (learnSpell(spellID, (antNivel-1), true, false, false)) {
            var total = 0
            for (i in (antNivel-1) until antNivel)
                total += i
            _spellPts += total
            Database.getStatics().playerData.update(this)
            SocketManager.GAME_SEND_STATS_PACKET(this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
            return true
        }
        return false
    }

    fun stringStats2(): String {
        val str = StringBuilder("Ak")
        str.append(stringStatsComplement())
        return str.toString()
    }

    fun stringExperience(c: String): String {
return (World.world.getPersoXpMin(this.level)).toString()+ c + getDisplayedNativeXp() + c + World.world.getPersoXpMax(this.level)
    }

    fun getDisplayedNativeXp(): Long {
return if (level >= 200) World.world.getPersoXpMin(200) else exp
    }

    fun stringStatsComplement(): String {
        val str = StringBuilder()
        str.append(stringExperience(",")).append("|")
        str.append(kamas).append("|")
        if (_morphMode != true) {
            str.append("0|0|")
        } else {
            str.append(_capital).append("|").append(_spellPts).append("|")
        }
        str.append(_align).append("~")
        str.append(_align).append(",") // fake alineacion, si su diferentes se activa haveFakeAlignment
        str.append(_aLvl).append(",") // orden alineacion
        str.append(getGrade()).append(",") // nValue
        str.append(_honor).append(",") // nHonour
        str.append(_deshonor).append(",") // nDisgrace
        str.append(if (is_showWings()) "1" else "0").append("|") // bEnabled
        var PDV = getCurPdv()
        var PDVMax = getMaxPdv()
        val curFight2 = fight
        if (curFight2 != null && curFight2.getFighterByPerso(this) != null) {
            val luchador = curFight2.getFighterByPerso(this)
            if (luchador != null) {
                PDV = luchador.getPdv()
                PDVMax = luchador.getPdvMax()
            }
        }
        str.append(PDV).append(",").append(PDVMax).append("|")
        str.append(energy).append(",10000|")
        return str.toString()
    }

    @Synchronized
        fun addXp(winxp: Long): Boolean {
        var up = false
        this.exp = Math.addExact(this.exp, winxp)
        while (this.getExp() >= World.world.getPersoXpMax(this.getLevel()) && this.getLevel() < Math.min(200, World.world.getExpLevelSize())) {
            up = levelUp(true, false)
        }
        feature.prestige.PrestigeRuntime.reconcile(this)
        if (isOnline) {
            if (up) {
                SocketManager.GAME_SEND_NEW_LVL_PACKET(account!!.gameClient!!, this.getLevel())
            }
            //SocketManager.ENVIAR_Ak_KAMAS_PDV_EXP_PJ(this)
            SocketManager.GAME_SEND_STATS_PACKET(this)
        }
        return up
    }

    fun levelUpIncarnations(send: Boolean, addXp: Boolean): Boolean {
        var level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
        if (level == 50)
            return false
        level++
        this.setPdv(this.getMaxPdv())
        SocketManager.GAME_SEND_STATS_PACKET(this)
        when ((level).toInt()) {
            10, 20, 30, 40, 50 -> {
                boostSpellIncarnation()
            }
        }

        if (send && isOnline) {
            SocketManager.GAME_SEND_STATS_PACKET(this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
        }

        this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().clear()
        this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.STATS_NIVEAU, level)
        this.getObjetByPos(Constant.ITEM_POS_ARME)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this, this.getObjetByPos(Constant.ITEM_POS_ARME)!!)
        return true
    }

    fun addXpIncarnations(winxp: Long): Boolean {
        var up = false
        var level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
        var exp = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.ERR_STATS_XP)!!
        exp += winxp.toInt()
        if ((Constant.isBanditsWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))){
            while (exp >= World.world.getBanditsXpMax(level) && level < 50) {
                up = levelUpIncarnations(true, false)
                level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
            }
        } else if ((Constant.isTourmenteurWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()))){
            while (exp >= World.world.getTourmenteursXpMax(level) && level < 50) {
                up = levelUpIncarnations(true, false)
                level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
            }
        }
        if (isOnline)
            SocketManager.GAME_SEND_STATS_PACKET(this)
        level = this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().get(Constant.STATS_NIVEAU)!!
        this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().clear()
        this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.STATS_NIVEAU, level)
        this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getSoulStat().put(Constant.ERR_STATS_XP, (exp))!!.toInt()
        return up
    }

    fun banAccount() {
        val days = 0
        if (this == null) {
            if (Logging.USE_LOG) {
                Logging.getInstance().write("BanFail", "El jugador no ha sido encontrado para ban UseFaille")
            }
            return
        }

        if (this.getAccount() == null)
            Database.getStatics().accountData.load(this.getAccID())
        if (this.getAccount() == null) {
            if (Logging.USE_LOG) {
                Logging.getInstance().write("BanFail", "La cuenta del jugador no ha sido encontrada para ban UseFaille")
            }
            return
        }

        this.getAccount().banned = true
        Database.getStatics().accountData.updateBannedTime(this.getAccount(), (System.currentTimeMillis() + 86400000) * days)
        if (this.getGameClient() != null)
            this.getGameClient().kick()
    }

    @Synchronized
        fun addKamas(l: Long) {
        // Si retirada de plata
        if(l < 0 ){
            // Si el jugador no tenía el plata que él a intentar hacerse quitar : USE FAILLE BAN
            if( ( kamas + l) < 0 ) {
                val stackTrace = Thread.currentThread().getStackTrace()
                var str = ""
                var i = 0
                for (caller in stackTrace) {
                        i++
                        str += "["+ i +"] :" + "De " + caller.getMethodName() + "/" + caller.getClassName() + " && "
                        if(i > 4)
                            break
                }
                World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de retirada de "+l+" kamas cuando solo tenía "+this.getKamas() +" : Trace" + str, this)
                this.banAccount()
                kamas = 0
            }
            else{
                kamas += l
            }
        }
        // Si añadido de plata
        else{
            kamas += l
        }
    }

    fun getSimilarItem(exGameObject: GameObject): GameObject? {
        if (exGameObject.getTemplate().getId() == 8378)
            return null
        for (gameObject in this.objects.values) {
            if (gameObject.getGuid() == exGameObject.getGuid()) {
                continue
            }
            if (World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true))
                return gameObject
        }

        return null
    }

    fun getSimilarInventoryItem(exGameObject: GameObject, vararg excludedGuids: Long): GameObject? {
        if (exGameObject == null || exGameObject.getTemplate().getId() == 8378) {
            return null
        }

        for (gameObject in this.objects.values) {
            if (gameObject == null || gameObject.getPosition() != Constant.ITEM_POS_NO_EQUIPED) {
                continue
            }

            var excluded = gameObject.getGuid() == exGameObject.getGuid()
            if (!excluded && excludedGuids != null) {
                for (excludedGuid in excludedGuids) {
                    if (gameObject.getGuid() == excludedGuid) {
                        excluded = true
                        break
                    }
                }
            }

            if (!excluded && World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true)) {
                return gameObject
            }
        }

        return null
    }

    fun learnJob(m: Job): Int {
        if (m == null || !job.DemonisJobs.playable(m.id)) return -1
        for (entry in _metiers.entries) {
            if (entry.value.template.id == m.id)//Si el jugador a déjé el oficio
                return -1
        }
        var pos = 0
        //Posición en función del oficio
        when (m.id){
            2 -> {
                pos = 0
            }
            24 -> {
                pos = 2
            }
            28 -> {
                pos = 3
            }
            25 -> {
                pos = 4
            }
            36 -> {
                pos = 5
            }
            58 -> {
                pos = 6
            }
            41 -> {
                pos = 7
            }
            56 -> {
                pos = 8
            }
            26 -> {
                pos = 9
            }
            15 -> {
                pos = 10
            }
            16 -> {
                pos = 11
            }
            27 -> {
                pos = 12
            }
            11 -> {
                pos = 13
            }
            14 -> {
                pos = 14
            }
            17 -> {
                pos = 15
            }
            20 -> {
                pos = 16
            }
            31 -> {
                pos = 17
            }
            13 -> {
                pos = 18
            }
            18 -> {
                pos = 19
            }
            19 -> {
                pos = 20
            }
            60 -> {
                pos = 21
            }
            65 -> {
                pos = 22
            }
            62 -> {
                pos = 23
            }
            63 -> {
                pos = 24
            }
            64 -> {
                pos = 25
            }
            43 -> {
                pos = 26
            }
            44 -> {
                pos = 27
            }
            45 -> {
                pos = 28
            }
            46 -> {
                pos = 29
            }
            47 -> {
                pos = 30
            }
            48 -> {
                pos = 31
            }
            49 -> {
                pos = 32
            }
            50 -> {
                pos = 33
            }
        }

        val sm = JobStat(pos, m, 1, 0)
        _metiers.put(pos, sm) //Se aprende el oficio lvl 1 con 0 xp
        if (isOnline) {
            //crearse la listas de JobStats a enviar (Solo aquella ci)
            val list: ArrayList<JobStat> = ArrayList()
            list.add(sm)
            SocketManager.GAME_SEND_Im_PACKET(this, "02;" + m.id)
            //paquete JS
            SocketManager.GAME_SEND_JS_PACKET(this, list)
            //paquete JX
            SocketManager.GAME_SEND_JX_PACKET(this, list)
            //Paquete JO (Oficio Opción)
            SocketManager.GAME_SEND_JO_PACKET(this, list)
            //GameObject obj = getObjetByPos(Constant.ITEM_POS_ARME)
            //if (obj != null)
                //if (sm.getTemplate().isValidTool(obj.getTemplate().id))
                    SocketManager.GAME_SEND_OT_PACKET(account!!.gameClient!!, m.id)
        }
        return pos
    }

    fun getPosByJob(jobID: Int): Int {
        var pos =0
        when (jobID){
            2 -> {
                pos = 0
            }
            24 -> {
                pos = 2
            }
            28 -> {
                pos = 3
            }
            25 -> {
                pos = 4
            }
            36 -> {
                pos = 5
            }
            58 -> {
                pos = 6
            }
            41 -> {
                pos = 7
            }
            56 -> {
                pos = 8
            }
            26 -> {
                pos = 9
            }
            15 -> {
                pos = 10
            }
            16 -> {
                pos = 11
            }
            27 -> {
                pos = 12
            }
            11 -> {
                pos = 13
            }
            14 -> {
                pos = 14
            }
            17 -> {
                pos = 15
            }
            20 -> {
                pos = 16
            }
            31 -> {
                pos = 17
            }
            13 -> {
                pos = 18
            }
            18 -> {
                pos = 19
            }
            19 -> {
                pos = 20
            }
            60 -> {
                pos = 21
            }
            65 -> {
                pos = 22
            }
            62 -> {
                pos = 23
            }
            63 -> {
                pos = 24
            }
            64 -> {
                pos = 25
            }
            43 -> {
                pos = 26
            }
            44 -> {
                pos = 27
            }
            45 -> {
                pos = 28
            }
            46 -> {
                pos = 29
            }
            47 -> {
                pos = 30
            }
            48 -> {
                pos = 31
            }
            49 -> {
                pos = 32
            }
            50 -> {
                pos = 33
            }
        }
        return pos
    }

    fun unlearnJob(m: Int) {
        if (isOnline) sendMessage("Todos los oficios son permanentes en Demonis ; ningún olvido es necesario.")
    }

    fun unequipedObjet(o: GameObject) {
        o.setPosition(Constant.ITEM_POS_NO_EQUIPED)
        val oTpl = o.getTemplate()
        val idSetExObj = oTpl.getPanoId()
        if ((idSetExObj >= 81 && idSetExObj <= 92) || (idSetExObj >= 201 && idSetExObj <= 212) ) {
            val stats = java.util.regex.Pattern.compile(",").split(oTpl.getStrTemplate())
            for (stat in stats) {
                val `val` = java.util.regex.Pattern.compile("#").split(stat)
                val modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
                SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
                this.removeObjectClassSpell(`val`[1].toInt(16))
            }
        }
        SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this, o)
        if (oTpl.getPanoId() > 0)
            SocketManager.GAME_SEND_OS_PACKET(this, oTpl.getPanoId())
    }

    fun verifEquiped() {
        if (this.getMorphMode())
            return

        val arme = this.getObjetByPos(Constant.ITEM_POS_ARME)
        val bouclier = this.getObjetByPos(Constant.ITEM_POS_BOUCLIER)
        if (arme != null) {
            if (arme.getTemplate().isTwoHanded() && bouclier != null && !(ArrayUtils.contains(Constant.SHIELD_HANDLING_EXCEPTIONS ,bouclier.getTemplate().getId()) ) ) {
                this.unequipedObjet(arme)
                SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
            }
            else if (!arme.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this, arme.getTemplate().getConditions())) {
                this.unequipedObjet(arme)
                SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
            }
        }
        if (bouclier != null) {
            if (!bouclier.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this, bouclier.getTemplate().getConditions())) {
                this.unequipedObjet(bouclier)
                SocketManager.GAME_SEND_Im_PACKET(this, "119|44")
            }
        }
    }

    fun hasEquiped(id: Int): Boolean {
        return hasEquipedExcept(id, -1L)
    }

    fun hasEquipedExcept(id: Int, excludedGuid: Long): Boolean {
        for (entry in objects.entries) {
            val `object` = entry.value
            if (`object`.getGuid() != excludedGuid && `object`.getTemplate().getId() == id && `object`.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                return true
        }

        return false
    }

    fun getPosItem(id: Int): Int {
        for (entry in objects.entries)
            if (entry.value.getTemplate().getId() == id && entry.value.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                return entry.value.getPosition()
        return Constant.ITEM_POS_NO_EQUIPED
    }

    fun getInvitation(): Int {
        return _inviting
    }

    fun setInvitation(target: Int) {
        _inviting = target
    }

    fun parseToPM(): String {
        val str = StringBuilder()
        str.append(this.getId()).append(";")
        str.append(this.getName()).append(";")
        str.append(gfxId).append(";")
        var color1 = this.getColor1()
        var color2 = this.getColor2()
        var color3 = this.getColor3()
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }
        str.append(color1).append(";")
        str.append(color2).append(";")
        str.append(color3).append(";")
        str.append(getGMStuffString()).append(";")
        str.append(this.curPdv).append(",").append(this.maxPdv).append(";")
        str.append(this.getLevel()).append(";")
        str.append(getInitiative()).append(";")
        str.append(getProspection()).append(";")
        str.append("0") //Side = ?
        return str.toString()
    }

    fun getNumbEquipedItemOfPanoplie(panID: Int): Int {
        var nb = 0
        for (i in objects.entries) {
            //Se ignora los objetos no équipés
            if (i.value.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                continue
            //Se toma que los objetos de la pano pedida, luego se aumenta el número si hace falta
            if (i.value.getTemplate().getPanoId() == panID)
                nb++
        }
        return nb
    }

    fun startActionOnCell(GA: GameAction) {
        var cellID = -1
        var action = -1
        try {
            cellID = java.util.regex.Pattern.compile(";").split(GA.args!!)[0].toInt()
            action = java.util.regex.Pattern.compile(";").split(GA.args!!)[1].toInt()
        } catch (e: Exception) {
            log.error("Error en startActionOnCell", e)
        }
        if (cellID == -1 || action == -1)
            return
        //Si casilla inválido

        if (job.JobConstant.isJobAction(action)) {
            val cell = this.curMap!!.getCase(cellID)
            if (cell == null) { job.DemonisJobs.refuse(this, GA, "Casilla de oficio inválida."); return; }
            synchronized (cell) {
                if (job.DemonisJobs.allowed(this, GA, cell, action)) cell.startAction(this, GA)
            }
            return
        }
        val curMap = this.curMap!!
        if (curMap.getCase(cellID) == null || !curMap.getCase(cellID)!!.canDoAction(action))
            return
        curMap.getCase(cellID)!!.startAction(this, GA)
    }

    fun finishActionOnCell(GA: GameAction) {
        var cellID = -1
        try {
            cellID = java.util.regex.Pattern.compile(";").split(GA.args!!)[0].toInt()
        } catch (e: Exception) {
            log.error("Error en finishActionOnCell", e)
        }
        if (cellID == -1)
            return
        this.curMap!!.getCase(cellID)!!.finishAction(this, GA)
    }

    fun teleportD(newMapID: Short, newCellID: Int) {
        if (this.getFight() != null) return
        if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
        cancelHarvest()
        this.curMap = World.world.getMap(newMapID)
        this.curCell = World.world.getMap(newMapID)!!.getCase(newCellID)
        Database.getStatics().playerData.update(this)
    }

    fun teleportLaby(newMapID: Short, newCellID: Int) {
        if (this.getFight() != null) return
        if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
        val client = this.getGameClient()
        if (client == null)
            return

        if (World.world.getMap(newMapID) == null)
            return

        if (World.world.getMap(newMapID)!!.getCase(newCellID) == null)
            return

        cancelHarvest()
        SocketManager.GAME_SEND_GA2_PACKET(client, (this.getId()))
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
        if (this.getMount() != null)
            if (this.getMount()!!.getFatigue() >= 220)
                this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
        if (this.curCell!!.getPlayers().contains(this))
            this.curCell!!.removePlayer(this)
        this.curMap = World.world.getMap(newMapID)
        this.curCell = this.curMap!!.getCase(newCellID)
        SocketManager.GAME_SEND_MAPDATA(client, newMapID.toInt(), this.curMap!!.getDate(), this.curMap!!.key)
        this.curMap!!.addPlayer(this)
        if (!this.follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
        {
            for (t in this.follower.values) {
                if (t.isOnline())
                    SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                else
                    this.follower.remove(t.getId())
            }
        }
    }

    fun teleport(newMapID: Short, newCellID: Int) {
        if (this.getFight() != null) return
        if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID)) {
            sendMessage("Gladiatrool : termina la sala o usa Abandonar la partida.");return
        }

        val client = this.account!!.gameClient
        if (client == null)
            return


            val map = World.world.getMap(newMapID)
            if (map == null) {
                GameServer.a("Map " + newMapID + " null ")
                return
            }

            if (map.getCase(newCellID) == null) {
                GameServer.a("Cell " + newCellID + " null on map " + newMapID)
                return
            }

            if (newMapID == this.curMap!!.getId()) {
                cancelHarvest()
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
                this.curCell!!.removePlayer(this)
                this.curCell = curMap!!.getCase(newCellID)
                this.curMap!!.addPlayer(this)
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.curMap!!, this)
                return
            }
            this.setAway(false)
            var fullmorph = false
            var deleteGladiaWeapon = false
            cancelHarvest()
            if (Constant.isInMorphDonjon(this.curMap!!.getId().toInt()))
                if (!Constant.isInMorphDonjon(newMapID.toInt()))
                    fullmorph = true
            if (!feature.gladiatrool.GladiaRuntime.enabled() && (Constant.isInGladiatorDonjon(this.curMap!!.getId().toInt()) || this.curMap!!.getId().toInt() == 12277)) {

                if (!Constant.isInGladiatorDonjon(newMapID.toInt())) {
                    fullmorph = true
                    deleteGladiaWeapon = true
                }

                if (Constant.isInGladiatorDonjon(newMapID.toInt()) && this.curMap!!.getId().toInt() != 12277 ) {
                    this.fullPDV()
                    // Call your function (here)!!.toInt()
                    SocketManager.GAME_SEND_wr(this, Constant.getPalierByNewMap(this.curMap!!.getId().toInt()))
                }
            }

            SocketManager.GAME_SEND_GA2_PACKET(client, (this.getId()))
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.curMap!!, this.getId().toLong())
            if (this.getMount() != null)
                if (this.getMount()!!.getFatigue() >= 220)
                    this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
            if (this.curCell!!.getPlayers().contains(this))
                this.curCell!!.removePlayer(this)
            this.curMap = map
            this.curCell = this.curMap!!.getCase(newCellID)
            // Verification del mapa
            // Verificar la validité del mountpark

            if (this.curMap!!.getMountPark() != null && this.curMap!!.getMountPark()!!.owner > 0 && this.curMap!!.getMountPark()!!.guild == null) {

                //if (World.world.getGuild( this.curMap.getMountPark().getGuild().getId() ) == null) {// Ne devrait  pas  arriver
                //GameServer!!.a()
                this.curMap!!.getMountPark()!!.setData(0, -1, this.curMap!!.getMountPark()!!.priceBase, "", "", "", "")
                //Map.MountPark.removeMountPark(curMap.getMountPark().getGuild().getId())
                //}
            }

            // Verificar la validité del Recaudador
            val col = Collector.getCollectorByMapId(this.curMap!!.getId())
            if (col != null) {
                if (World.world.getGuild(col.guildId) == null)// No debería llegar
                {
                    Collector.removeCollector(col.guildId)
                }
            }

            if (this.isInAreaNotSubscribe()) {
                if (!this.isInPrivateArea)
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.getGameClient(), 'S')
                this.isInPrivateArea = true
            } else {
                this.isInPrivateArea = false
            }

        try {
            SocketManager.GAME_SEND_MAPDATA(client, newMapID.toInt(), this.curMap!!.getDate(), this.curMap!!.key)
            this.curMap!!.addPlayer(this)
            if (fullmorph)
                this.unsetFullMorph()
            if(deleteGladiaWeapon) {
                if ( Constant.isGladiatroolWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId()) ) {
                    this.removeByTemplateID(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId(),1)
                }
                for (i in Constant.ITEM_POS_TONIQUE_EQUILIBRAGE..Constant.ITEM_POS_TONIQUE9){
                    this.removeTonique(i)
                }
            }

            if (this.follower != null && !this.follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
            {
                for (t in this.follower.values) {
                    if (t.isOnline())
                        SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                    else
                        this.follower.remove(t.getId())
                }
            }

            if (this.getInHouse() != null)
                if (this.getInHouse()?.mapId == this.curMap!!.getId())
                    this.setInHouse(null)
            if (map.getSubArea() != null) {
                if (map.getSubArea()!!.id == 200) {
                    TimerWaiter.addNext({ PigDragon.sendPacketMap(this) }, 1000, TimeUnit.MILLISECONDS)
                } else if (map.getSubArea()!!.id == 210 || map.getSubArea()!!.id == 319) {
                    TimerWaiter.addNext({ Minotoror.sendPacketMap(this) }, 1000, TimeUnit.MILLISECONDS)
                }
            }
        }
        catch (e: Exception){
            //e.printStackTrace()
            val sw = StringWriter()
            val pw = PrintWriter(sw)
            e.printStackTrace(pw)
            if (Logging.USE_LOG)
                Logging.getInstance().write("error", "tp error 1 " + e.message + " " + pw)
            return
        }
    }

    fun teleport(map: GameMap, cell: Int) {

            if (this.getFight() != null) return
            if(map!=null&&!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,map.getId()))return
            var PW: GameClient? = null
            val account = this.account!!
            if (account.gameClient != null) {
                PW = account.gameClient
            }
            if (map == null) {
                // GameServer.a("Map voulu null")
                return
            }
            if (map.getCase(cell) == null) {
                //GameServer.a()
                return
            }
            cancelHarvest()
            if (!cantTP()) {
                if (this.getCurMap().getSubArea() != null && map.getSubArea() != null) {
                    if (this.getCurMap().getSubArea()!!.id == 165 && map.getSubArea()!!.id == 165) {
                        if (this.hasItemTemplate(997, 1)) {
                            this.removeByTemplateID(997, 1)
                        } else {
                            SocketManager.GAME_SEND_Im_PACKET(this, "14")
                            return
                        }
                    }
                }
            }

            var fullmorph = false
            if (Constant.isInMorphDonjon(curMap!!.getId().toInt()))
                if (!Constant.isInMorphDonjon(map.getId().toInt()))
                    fullmorph = true
            if (map.getId() == curMap!!.getId()) {
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
                curCell!!.removePlayer(this)
                curCell = curMap!!.getCase(cell)
                curMap!!.addPlayer(this)
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(curMap!!, this)
                if (fullmorph)
                    this.unsetFullMorph()
                return
            }
            if (PW != null) {
                SocketManager.GAME_SEND_GA2_PACKET(PW, (this.getId()))
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
            }

        try {

            if (this.getMount() != null)
                if (this.getMount()!!.getFatigue() >= 220)
                    this.getMount()!!.setEnergy(this.getMount()!!.getEnergy() - 1)
            curCell!!.removePlayer(this)
            curMap = map
            curCell = curMap!!.getCase(cell)
            // Verification del mapa
            // Verificar la validité del mountpark
            if (curMap!!.getMountPark() != null && curMap!!.getMountPark()!!.owner > 0 && curMap!!.getMountPark()!!.guild!!.id != -1) {
                if (World.world.getGuild(curMap!!.getMountPark()!!.guild!!.id) == null)// No debería  llegar
                {
                    GameServer.a("El gremio " + curMap!!.getMountPark()!!.guild!!.id + " semble ne pas exister")
                    //FIXME : Map.MountPark.removeMountPark(curMap.getMountPark().getGuild().getId())
                }
            }
            // Verificar la validité del Recaudador
            if (Collector.getCollectorByMapId(curMap!!.getId()) != null) {
                if (World.world.getGuild(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId) == null)// No debería llegar
                {
                    GameServer.a("El gremio " + Collector.getCollectorByMapId(curMap!!.getId())!!.guildId + " semble ne pas exister")
                    Collector.removeCollector(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId)
                }
            }

            if (PW != null) {
                SocketManager.GAME_SEND_MAPDATA(PW, map.getId().toInt(), curMap!!.getDate(), curMap!!.key)
                curMap!!.addPlayer(this)
                if (fullmorph)
                    this.unsetFullMorph()
            }

            if (!follower.isEmpty())// Se pone a día el mapa de personajes que nosotros suivent
            {
                for (t in follower.values) {
                    if (t.isOnline())
                        SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                    else
                        follower.remove(t.getId())
                }
            }
        }
        catch (e: Exception){
            log.error("Error en teleport", e)
            if (Logging.USE_LOG)
                Logging.getInstance().write("error", "tp error 2 " + e.message + " " + e.getLocalizedMessage())
            return

        }
    }

    fun disconnectInFight() {
        //Si en grupo
        if (getParty() != null)
            getParty()?.leave(this)
        resetVars()
        Database.getStatics().playerData.update(this)
        set_isClone(true)
        World.world.unloadPerso(this.getId())
    }

    fun getBankCost(): Int {
        val account = this.account!!
        if(account.vip == 0) {
            return account.bank.size
        }
        else{
            return 0
        }
    }

    @Synchronized
        fun openBank() {
        synchronized(getAccount()) {
        if(this.getExchangeAction() != null)
            return
        if (this.getDeshonor() >= 1) {
            SocketManager.GAME_SEND_Im_PACKET(this, "183")
            return
        }

        val cost = this.getBankCost()
        Database.getStatics().playerData.update(this)
        if (cost > 0) {
            val kamas = this.getKamas()
            val remaining = kamas - cost
            val bank = this.getAccount().bankKamas
            val total = bank + kamas
            if (remaining < 0) {
                if (bank >= cost) {
                    this.setBankKamas(bank - cost)
                } else if (total >= cost) {
                    this.setKamas(0)
                    this.setBankKamas(total - cost)
                    SocketManager.GAME_SEND_STATS_PACKET(this)
                    SocketManager.GAME_SEND_Im_PACKET(this, "020;" + kamas)
                } else {
                    SocketManager.GAME_SEND_MESSAGE_SERVER(this, "10|" + cost)
                    return
                }
            } else {
                this.setKamas(remaining)
                SocketManager.GAME_SEND_STATS_PACKET(this)
                SocketManager.GAME_SEND_Im_PACKET(this, "020;" + cost)
            }
        }
        SocketManager.GAME_SEND_ECK_PACKET(this.getGameClient(), 5, "")
        SocketManager.GAME_SEND_EL_BANK_PACKET(this)
        this.setAway(true)
        this.setExchangeAction(ExchangeAction(ExchangeAction.IN_BANK, 0))
        }
    }

    fun getStringVar(str: String): String {
        when (str) {
            "name" -> {
                return this.getName()
            }
            "bankCost" -> {
return (getBankCost()).toString()+ ""
            }
            "points" -> {
return (this.getAccount().getBoutiquePoints()).toString()+ ""
            }
            "nbrOnline" -> {
return (GameServer.getClients().size).toString()+ ""
            }
            "align" -> {
                return World.world.getStatOfAlign()
            }
        }
        return ""
    }

    fun refreshMapAfterFight() {
        SocketManager.send(this, "ILS" + 500)
        this.regenRate = 500
        this.curMap!!.addPlayer(this)
        if (this.account!!.gameClient != null)
            SocketManager.GAME_SEND_STATS_PACKET(this)
        this.fight = null
        this.away = false
    }

    fun getBankKamas(): Long {

        return account!!.bankKamas
    }

    fun setBankKamas(i: Long) {
        if(i < 0) {
            val stackTrace = Thread.currentThread().getStackTrace()
            var str = ""
            var j = 0
            for (caller in stackTrace) {
                j++
                str += "["+ j +"] :" + "De " + caller.getMethodName() + "/" + caller.getClassName() + " && "
                if(j > 4)
                    break
            }
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Intento de retirada de "+i+" kamas cuando solo tenía "+this.getKamas() +" : Trace" + str, this)
            this.banAccount()
        }
        else{
            val account = this.account!!
            account.bankKamas = i
            Database.getDynamics().bankData.update(account)
        }
    }

    fun parseBankPacket(): String {
        val packet = StringBuilder()
        for (entry in account!!.bank)
            packet.append("O").append(entry.parseItem()).append(";")
        if (getBankKamas() != 0.toLong())
            packet.append("G").append(getBankKamas())
        return packet.toString()
    }

    fun addCapital(pts: Int) {
        _capital += pts
    }

    fun setCaptial(pts: Int) {
        _capital = pts
    }

    fun Restat_Stats(resetParcho: Boolean) {
        try {
            getStats().addOneStat(125, -getStats().getEffect(125))
            getStats().addOneStat(124, -getStats().getEffect(124))
            getStats().addOneStat(118, -getStats().getEffect(118))
            getStats().addOneStat(123, -getStats().getEffect(123))
            getStats().addOneStat(119, -getStats().getEffect(119))
            getStats().addOneStat(126, -getStats().getEffect(126))
            addCapital((getLevel() - 1) * 5 - get_capital())
            if(resetParcho) {
                getStatsParcho().getEffects().clear()
            } else {
                // Los características de base contienen également la parte acquise por parchotage.
                // Esta parte es réinjectée después de la remise a zéro desde el seguimiento persistant del parchotage.
                getStats().addOneStat(125, getStatsParcho().getEffect(125))
                getStats().addOneStat(124, getStatsParcho().getEffect(124))
                getStats().addOneStat(118, getStatsParcho().getEffect(118))
                getStats().addOneStat(123, getStatsParcho().getEffect(123))
                getStats().addOneStat(119, getStatsParcho().getEffect(119))
                getStats().addOneStat(126, getStatsParcho().getEffect(126))
            }
            SocketManager.GAME_SEND_STATS_PACKET(this)
        } catch (e: Exception) {
            log.error("Error en Restat_Stats", e)
            GameServer.a(e.message!!)
        }
    }

    fun addSpellPoint(pts: Int) {
        if (_morphMode)
            _saveSpellPts += pts
        else
            _spellPts += pts
    }

    @Synchronized
        fun addInBank(guid: Long, qua: Int) {
        synchronized(getAccount()) {
        feature.hdv.HdvSaleRuntime.requireBankAvailable(getAccount())
        if(feature.frigost.quests.QuestPersonalItems.personal(this.getItems().get(guid)))return
        if (qua <= 0)
            return
        val PersoObj = World.world.getGameObject(guid)
        if (this.objects == null) return
        if (objects.get(guid) == null) // Si el jugador no ha el objeto en su mochila ...
            return

        if (PersoObj!!.getPosition() != Constant.ITEM_POS_NO_EQUIPED) // Si es un objeto equipado ...
            return

        var BankObj = getSimilarBankItem(PersoObj)
        val newQua = PersoObj.getQuantity() - qua
        if (BankObj == null) // Añadido de un nouvel objeto en la banco
        {
            if (newQua <= 0) // Añadido de toda la cantidad disponible
            {
                removeItem(PersoObj.getGuid()) // Se quita el objeto de la mochila del jugador
                account!!.bank.add(PersoObj) // Se pone el objeto de la mochila en la banco, con la mismo cantidad
                val str = "O+" + PersoObj.getGuid() + "|" + PersoObj.getQuantity() + "|" + PersoObj.getTemplate().getId() + "|" + PersoObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            } else
            //Se queda de objetos al jugador
            {
                PersoObj.setQuantity(newQua) //se modifica la cantidad de objetos de la mochila
                BankObj = GameObject.getCloneObjet(PersoObj, qua) //Se añade el objeto a la banco y al mundo
                World.world.addGameObject(BankObj, true)
                account!!.bank.add(BankObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str) //Envía de paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        } else
        // Se había un objeto del mismo template
        {
            if (newQua <= 0) //Se no queda objeto en la mochila
            {
                removeItem(PersoObj.getGuid()) //Se quita el objeto de la mochila del jugador
                World.world.removeGameObject(PersoObj.getGuid()) //Se quita el objeto del mundo
                BankObj.setQuantity(BankObj.getQuantity() + PersoObj.getQuantity()) //Se añade la cantidad a el objeto en banco
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString() //se envía el añadido a la banco de el objeto
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid) //se envía la eliminación de el objeto de la mochila al jugador
            } else
            //Si quedaba de objetos
            {
                PersoObj.setQuantity(newQua) //se modifica la cantidad de objetos de la mochila
                BankObj.setQuantity(BankObj.getQuantity() + qua)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        }
        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
        Database.getDynamics().bankData.update(account!!)
        }
    }

    private fun getSimilarBankItem(exGameObject: GameObject): GameObject? {
        for (gameObject in this.account!!.bank)
            if (World.world.getConditionManager().stackIfSimilar2(gameObject, exGameObject, true))
                return gameObject
        return null
    }

    @Synchronized
        fun removeFromBank(guid: Long, qua: Int) {
        synchronized(getAccount()) {
        feature.hdv.HdvSaleRuntime.requireBankAvailable(getAccount())
        if (qua <= 0)
            return
        val BankObj = World.world.getGameObject(guid)
        //Si el jugador no ha el objeto en su banco ...
        val index = account!!.bank.indexOf(BankObj)
        if (index == -1)
            return

        var PersoObj = getSimilarItem(BankObj!!)
        val newQua = BankObj.getQuantity() - qua
        if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
        {
            //Se no queda nada en banco
            if (newQua <= 0) {
                //Se quita el objeto de la banco
                account!!.bank.removeAt(index)
                //Se añade al jugador

                objects.put(guid, BankObj)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(this, BankObj)
                val str = "O-" + guid
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            } else
            //Se queda de objetos en banco
            {
                //Se crea una copy de el objeto en banco
                PersoObj = GameObject.getCloneObjet(BankObj, qua)
                //Se el añade al mundo
                World.world.addGameObject(PersoObj, true)
                //Se quita X objeto de la banco
                BankObj.setQuantity(newQua)
                //Se añade al jugador

                objects.put(PersoObj.getGuid(), PersoObj)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(this, PersoObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            }
        } else {
            //Se no queda nada en banco
            if (newQua <= 0) {
                //Se quita el objeto de la banco
                account!!.bank.removeAt(index)
                World.world.removeGameObject(BankObj.getGuid())
                //Se Modifica la cantidad de el objeto de la mochila del jugador
                PersoObj.setQuantity(PersoObj.getQuantity() + BankObj.getQuantity())
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
                val str = "O-" + guid
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            } else
            //Se queda de objetos en banco
            {
                //Se quita X objeto de la banco
                BankObj.setQuantity(newQua)
                //Se añade X objetos al jugadores
                PersoObj.setQuantity(PersoObj.getQuantity() + qua)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
                val str = "O+" + BankObj.getGuid() + "|" + BankObj.getQuantity() + "|" + BankObj.getTemplate().getId() + "|" + BankObj.parseStatsString()
                SocketManager.GAME_SEND_EsK_PACKET(this, str)
            }
        }

        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
        Database.getDynamics().bankData.update(account!!)
        }
    }

    /**
     * MountPark *
     */
    fun openMountPark() {
        if (this.getDeshonor() >= 5) {
            SocketManager.GAME_SEND_Im_PACKET(this, "183")
            return
        }
        if (this.getGuildMember() != null && this.curMap!!.getMountPark()!!.guild != null) {
            if (this.curMap!!.getMountPark()!!.guild!!.id == this.getGuildMember()?.guild?.id) {
                if (this.getGuildMember()?.canDo(Constant.G_USEENCLOS) != true) {
                    SocketManager.GAME_SEND_Im_PACKET(this, "1101")
                    return
                }
            }
        }

        val mountPark = this.curMap!!.getMountPark()
        this.setExchangeAction(ExchangeAction(ExchangeAction.IN_MOUNTPARK, mountPark))
        this.away = true
        val packet = StringBuilder()
        if (mountPark!!.etable.size > 0) {
            for (mount in mountPark.etable) {
                if (mount == null || mount.getSize() == 50) continue
                if (!packet.toString().isEmpty()) packet.append(";")
                if (mount.getOwner() == this.getId()) packet.append(mount.parse())
            }
        }

        packet.append("~")
        if (mountPark.getListOfRaising().size > 0) {
            var first1 = false
            for (id in mountPark.getListOfRaising()) {
                val mount = World.world.getMountById(id)
                if (mount == null) continue
                if (mount.getOwner() == this.getId()) {
                    if (first1)
                        packet.append(";")
                    packet.append(mount.parse())
                    first1 = true
                    continue
                }
                if (getGuildMember() != null) {
                    if (getGuildMember()?.canDo(Constant.G_OTHDINDE) == true && mountPark.owner != -1 && mountPark.guild != null) {
                        if (mountPark.guild!!.id == this.getGuild()!!.id) {
                            if (first1) packet.append(";")
                            packet.append(mount.parse())
                            first1 = true
                        }
                    }
                }
            }
        }

        SocketManager.GAME_SEND_ECK_PACKET(this, 16, packet.toString())
        TimerWaiter.addNext({ mountPark.etable.stream().filter { mount -> mount != null && mount.getSize() == 50 && mount.getOwner() == this.getId() }.forEach { mount -> SocketManager.GAME_SEND_Ee_PACKET_WAIT(this, '~', mount.parse()) } }, 500, TimeUnit.MILLISECONDS)
    }

    fun fullPDV() {
        this.setPdv(this.getMaxPdv())
        SocketManager.GAME_SEND_STATS_PACKET(this)
    }

    fun warpToSavePos() {
        try {
            val infos = java.util.regex.Pattern.compile(",").split(_savePos)
            this.teleport((infos[0]).toShort(), (infos[1]).toInt())
        } catch (e: Exception) {
            log.error("Error en warpToSavePos", e)
        }
    }

    @Synchronized
        fun removeByTemplateID(tID: Int, count: Int) {
        //Copia de la lista para evitar los modif concurrentes
        val list: ArrayList<GameObject> = ArrayList()
        list.addAll(objects.values)
        val remove: ArrayList<GameObject> = ArrayList()
        var tempCount = count
        //se verifica para cada objeto
        for (obj in list) {
            //Si malos TemplateID, se pasada
            if (obj.getTemplate().getId() != tID)
                continue
            if (obj.getQuantity() >= count) {
                val newQua = obj.getQuantity() - count
                if (newQua > 0) {
                    obj.setQuantity(newQua)
                    if (isOnline)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                } else {
                    //se elimina de el inventario y del Mundo
                    objects.remove(obj.getGuid())
                    World.world.removeGameObject(obj.getGuid())
                    //Se envía el paquete si conectado
                    if (isOnline)
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
                }
                return
            } else
            //Si no bastante de objeto
            {
                if (obj.getQuantity() >= tempCount) {
                    val newQua = obj.getQuantity() - tempCount
                    if (newQua > 0) {
                        obj.setQuantity(newQua)
                        if (isOnline)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                    } else
                        remove.add(obj)
                    for (o in remove) {
                        //se elimina de el inventario y del Mundo

                        objects.remove(o.getGuid())
                        World.world.removeGameObject(o.getGuid())
                        //Se envía el paquete si conectado
                        if (isOnline)
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, o.getGuid())
                    }
                } else {
                    // se reduce el compteur
                    tempCount -= obj.getQuantity()
                    remove.add(obj)
                }
            }
        }
    }

    fun getJobs(): ArrayList<Job>? {
        val list: ArrayList<Job> = ArrayList()
        for (js in _metiers.values)
            if (js.template != null)
                list.add(js.template)
        return if (list.isEmpty()) null else list
    }

    fun getMetiers(): MutableMap<Int, JobStat> {
        return _metiers
    }

    fun getJobByClientIndex(index: Int): JobStat? {
        if (index < 0 || index >= _metiers.size) return null
        return ArrayList(_metiers.values).get(index)
    }

    fun getJobClientIndex(job: JobStat): Int {
        return ArrayList(_metiers.values).indexOf(job)
    }

    fun doJobAction(actionID: Int, `object`: InteractiveObject, GA: GameAction, cell: GameCase) {
        val SM = getMetierBySkill(actionID)
        if (SM == null) {
            when ((actionID).toInt()) {
                151 -> {
                    JobAction(151, 4, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                    return
                }
                121 -> {
                    JobAction(121, 8, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                    return
                }
                110 -> {
                    JobAction(110, 2, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                    return
                }
                22 -> {
                    JobAction(22, 1, 0, true, 100, 0).startAction(this, `object`, GA, cell)
                    return

                }
            }
            job.DemonisJobs.refuse(this, GA, "Oficio ausente o nivel insuficiente para esta acción.")
            return
        }
        SM.startAction(actionID, this, `object`, GA, cell)
    }

    fun finishJobAction(actionID: Int, `object`: InteractiveObject, GA: GameAction, cell: GameCase) {
        val SM = getMetierBySkill(actionID)
        if (SM == null)
            return
        SM.endAction(this, `object`, GA, cell)
    }

    fun parseJobData(): String {
        val str = StringBuilder()
        if (_metiers.isEmpty())
            return ""
        for (SM in _metiers.values) {
            if (SM == null)
                continue
            if (str.length > 0)
                str.append(";")
            str.append(SM.template.id).append(",").append(SM.getXp())
        }
        return str.toString()
    }

    fun totalJobBasic(): Int {
        var i = 0
        for (SM in _metiers.values) {
            // Si es un oficio 'basic' :
            if (SM.template.id == 2 || SM.template.id == 11 || SM.template.id == 13 || SM.template.id == 14 || SM.template.id == 15 || SM.template.id == 16 || SM.template.id == 17 || SM.template.id == 18 || SM.template.id == 19 || SM.template.id == 20 || SM.template.id == 24 || SM.template.id == 25 || SM.template.id == 26 || SM.template.id == 27 || SM.template.id == 28 || SM.template.id == 31 || SM.template.id == 36 || SM.template.id == 41 || SM.template.id == 56 || SM.template.id == 58 || SM.template.id == 60 || SM.template.id == 65) {
                i++
            }
        }
        return i
    }

    fun totalJobFM(): Int {
        var i = 0
        for (SM in _metiers.values) {
            // Si es una spécialisation 'FM' :
            if (SM.template.id == 43 || SM.template.id == 44 || SM.template.id == 45 || SM.template.id == 46 || SM.template.id == 47 || SM.template.id == 48 || SM.template.id == 49 || SM.template.id == 50 || SM.template.id == 62 || SM.template.id == 63 || SM.template.id == 64) {
                i++
            }
        }
        return i
    }

    fun canAggro(): Boolean {
        return canAggro
    }

    fun setCanAggro(canAggro: Boolean) {
        this.canAggro = canAggro
    }

    fun getMetierBySkill(skID: Int): JobStat? {
        for (SM in _metiers.values)
            if (SM.isValidMapAction(skID))
                return SM
        return null
    }

    fun parseToFriendList(guid: Int): String {
        val str = StringBuilder()
        str.append(";")
        str.append("?;")
        str.append(this.getName()).append(";")
        if (account!!.isFriendWith(guid)) {
            str.append(this.getLevel()).append(";")
            str.append(_align).append(";")
        } else {
            str.append("?;")
            str.append("-1;")
        }
        str.append(this.getClasse()).append(";")
        str.append(this.getSexe()).append(";")
        str.append(gfxId)
        return str.toString()
    }

    fun parseToEnemyList(guid: Int): String {
        val str = StringBuilder()
        str.append(";")
        str.append("?;")
        str.append(this.getName()).append(";")
        if (account!!.isFriendWith(guid)) {
            str.append(this.getLevel()).append(";")
            str.append(_align).append(";")
        } else {
            str.append("?;")
            str.append("-1;")
        }
        str.append(this.getClasse()).append(";")
        str.append(this.getSexe()).append(";")
        str.append(gfxId)
        return str.toString()
    }

    fun getMetierByID(job: Int): JobStat? {
        for (SM in _metiers.values)
            if (SM.template.id == job)
                return SM
        return null
    }

    fun isOnMount(): Boolean {
        return _onMount
    }

    fun toogleOnMount() {
        val _mount = this._mount ?: return
        if (_mount == null || this.isMorph() || this.getLevel() < 60)
            return
        if (Config.INSTANCE.subscription) {
            SocketManager.GAME_SEND_Im_PACKET(this, "1115")
            return
        }
        if (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()) != this.getGfxId())
            return
        if (this.getInHouse() != null) {
            SocketManager.GAME_SEND_Im_PACKET(this, "1117")
            return
        }
        if (!_onMount && _mount.isMontable() == 0) {
            SocketManager.GAME_SEND_Re_PACKET(this, "Er", null)
            return
        }

        if (!_onMount && _mount.getEnergy() < Formulas.calculEnergieLooseForToogleMount(_mount.getFatigue())) {
            SocketManager.GAME_SEND_Im_PACKET(this, "1113")
            return
        }

        if (!_onMount) {
            val EnergyoLose = _mount.getEnergy()
                    - Formulas.calculEnergieLooseForToogleMount(_mount.getFatigue())
            _mount.setEnergy(EnergyoLose)
        }

        _onMount = !_onMount
        val obj = getObjetByPos(Constant.ITEM_POS_FAMILIER)
        if (_onMount && obj != null) {
            obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this, obj)
        }

        if (_mount.getEnergy() <= 0) {
            _mount.setEnergy(0)
            SocketManager.GAME_SEND_Im_PACKET(this, "1114")
            return
        }
        //Se envían los paquetes
        if (getFight() != null && getFight().getState() == 2) {
            // Posicionamiento snapshots oculto HP, unlike derived PA/PM/statistics.
            // Reconcile after native mount/mascota cambios, before publishing GM/Como.
            refreshStats()
            getFight().getFighterByPerso(this)!!.refreshPlacementLife(this)
            SocketManager.GAME_SEND_ALTER_FIGHTER_MOUNT(getFight(), getFight().getFighterByPerso(this)!!, getId(), getFight().getTeamId(getId()), getFight().getOtherTeamId(getId()))
        } else {
            SocketManager.GAME_SEND_ALTER_GM_PACKET(curMap!!, this)
        }
        SocketManager.GAME_SEND_Re_PACKET(this, "+", _mount)
        SocketManager.GAME_SEND_Rr_PACKET(this,if (_onMount) "+" else "-")
        SocketManager.GAME_SEND_STATS_PACKET(this)
        if(_mount.getColor()==92)SocketManager.GAME_SEND_SPELL_LIST(this)
    }

    fun getMountXpGive(): Int {
        return _mountXpGive
    }

    fun getMount(): Mount? {
        return _mount
    }

    fun setMount(DD: Mount?) {
        _mount = DD
    }

    fun setMountGiveXp(parseInt: Int) {
        _mountXpGive = parseInt
    }

    fun resetVars() {
        cancelHarvest()
        if (this.getExchangeAction() != null) {
            if (this.getExchangeAction().value is JobAction && ((this.getExchangeAction().value as JobAction)).getJobCraft() != null)
                ((this.getExchangeAction().value as JobAction)).getJobCraft().jobAction.broke = true
            this.setExchangeAction(null)
        }
        this._curJobAction = null
        doAction = false
        this.setGameAction(null)
        away = false
        _emoteActive = 0
        fight = null
        duelId = 0
        ready = false
        party = null
        _inviting = 0
        sitted = false
        _onMount = false
        _isClone = false
        _isAbsent = false
        _isInvisible = false
        follower.clear()
        follow = null
        _curHouse = null
        isGhost = false
        _livreArti = false
        _spec = false
        afterFight = false
    }

    fun addChanel(chan: String) {
        if (_canaux!!.indexOf(chan) >= 0)
            return
        _canaux += chan
        SocketManager.GAME_SEND_cC_PACKET(this, '+', chan)
    }

    fun removeChanel(chan: String) {
        _canaux = _canaux!!.replace(chan, "")
        SocketManager.GAME_SEND_cC_PACKET(this, '-', chan)
    }

    fun modifAlignement(i: Int) {
        _honor = 0
        _deshonor = 0
        _align = (i).toByte()
        _aLvl = 1
        SocketManager.GAME_SEND_ZC_PACKET(this, i)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        if (getGuild() != null)
            Database.getDynamics().guildMemberData.update(this)
    }

    fun getDeshonor(): Int {
        return _deshonor
    }

    fun setDeshonor(deshonor: Int) {
        _deshonor = deshonor
    }

    fun setShowWings(showWings: Boolean) {
        _showWings = showWings
    }

    fun get_honor(): Int {
        return _honor
    }

    fun set_honor(honor: Int) {
        _honor = honor
    }

    fun getALvl(): Int {
        return _aLvl
    }

    fun setALvl(a: Int) {
        _aLvl = a
    }

    fun toggleWings(c: Char) {
        if (_align.toInt() == Constant.ALIGNEMENT_NEUTRE)
            return
        val hloose = _honor * 5 / 100
        when (c) {
            '*' -> {
                SocketManager.GAME_SEND_GIP_PACKET(this, hloose)
                return
                }
            '+' -> {
                setShowWings(true)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
                Database.getStatics().playerData.update(this)
                }
            '-' -> {
                setShowWings(false)
                _honor -= hloose
                SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
                Database.getStatics().playerData.update(this)
            }
        }
        SocketManager.GAME_SEND_STATS_PACKET(this)
    }

    fun addHonor(winH: Int) {
        if (_align.toInt() == 0)
            return
        val curGrade = getGrade()
        _honor += winH
        if (_honor > 18000) _honor = 18000
        SocketManager.GAME_SEND_Im_PACKET(this, "080;" + winH)
        //Cambio de grado
        if (getGrade() != curGrade) {
            SocketManager.GAME_SEND_Im_PACKET(this, "082;" + getGrade())
        }
    }

    fun remHonor(losePH: Int) {
        if (_align.toInt() == 0)
            return
        val curGrade = getGrade()
        _honor -= losePH
        SocketManager.GAME_SEND_Im_PACKET(this, "081;" + losePH)
        //Cambio de grado
        if (getGrade() != curGrade) {
            SocketManager.GAME_SEND_Im_PACKET(this, "083;" + getGrade())
        }
    }

    fun getGuildMember(): GuildMember? {
        return game.world.World.uncheckedCast(_guildMember)
    }

    fun setGuildMember(_guild: GuildMember?) {
        this._guildMember = _guild
    }

    fun getAccID(): Int {
        return _accID
    }

    fun parseZaapList(): String {
        val curMap = this.curMap!!
        var map =(curMap.getId()).toString()+ ""
        try {
            map = java.util.regex.Pattern.compile(",").split(_savePos)[0]
        } catch (e: Exception) {
            log.error("Error en parseZaapList", e)
        }

        val str = StringBuilder()
        str.append(map)
        val SubAreaID = curMap.getSubArea()!!.area!!.superArea
        for (i in _zaaps) {
            if (World.world.getMap(i) == null)
                continue
            if (World.world.getMap(i)!!.getSubArea()!!.area!!.superArea != SubAreaID)
                continue
            var cost = Formulas.calculZaapCost(curMap, World.world.getMap(i)!!)
            if (i == curMap.getId())
                cost = 0
            str.append("|").append(i).append(";").append(cost)
        }
        return str.toString()
    }

    fun parsePrismesList(): String {
        val curMap = this.curMap!!
        val map =(curMap.getId()).toString()+ ""
        var str = map + ""
        val SubAreaID = curMap.getSubArea()!!.area!!.superArea
        val finalPrismes: ArrayList<Prism> = ArrayList()
        for (Prisme in World.world.AllPrisme() ?: emptyList()) {

            if (Prisme.alignement != _align.toInt())
                continue
            val MapID = Prisme.map
            if (World.world.getMap(MapID) == null)
                continue
            if (World.world.getMap(MapID)!!.getSubArea()!!.area!!.superArea != SubAreaID)
                continue
            finalPrismes.add(Prisme)
        }

        Collections.sort(finalPrismes, Prism.PrimsXComparator())
        for (Prisme in finalPrismes) {
            val MapID = Prisme.map
            if (Prisme.inFight == 0 || Prisme.inFight == -2) {
                str += "|" + MapID + ";*"
            } else {
                var costo = Formulas.calculZaapCost(curMap, World.world.getMap(MapID)!!)
                if (MapID == curMap.getId())
                    costo = 0
                str += "|" + MapID + ";" + costo
            }
        }
        return str
    }

    fun openZaapMenu() {
        if (this.fight == null) {
            if (!verifOtomaiZaap())
                return
            if (getDeshonor() >= 3) {
                SocketManager.GAME_SEND_Im_PACKET(this, "183")
                return
            }

            this.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAAPING, 0))
            //verifAndAddZaap(curMap.getId())
            SocketManager.GAME_SEND_WC_PACKET(this)
        }
    }

    fun verifAndAddZaap(mapId: Short) {
        if (!verifOtomaiZaap())
            return
        if (!_zaaps.contains(mapId)) {
            _zaaps.add(mapId)
            SocketManager.GAME_SEND_Im_PACKET(this, "024")
            Database.getStatics().playerData.update(this)
        }
    }

    fun verifOtomaiZaap(): Boolean {
        return Config.INSTANCE.ALL_ZAAP || !(this.getCurMap().getId().toInt() == 10643 || this.getCurMap().getId().toInt() == 11210) || common.ConditionParser.validConditions(this, "QT=231") && common.ConditionParser.validConditions(this, "QT=232")
    }

    fun openPrismeMenu() {
        if (this.fight == null) {
            if (getDeshonor() >= 3) {
                SocketManager.GAME_SEND_Im_PACKET(this, "183")
                return
            }

            this.setExchangeAction(ExchangeAction(ExchangeAction.IN_PRISM, 0))
            SocketManager.SEND_Wp_MENU_Prisme(this)
        }
    }

    @Synchronized
        fun checkDoubleStuff() {
        var usingBug = false
        var posCoiffe = 0
        var posCape = 0
        var posFami = 0
        var posAnn1 = 0
        var posAnn2 = 0
        var posCeinture = 0
        var posBottes = 0
        var posAmulette = 0
        var posBouclier = 0
        var posDofusOne = 0
        var posDofusTwo = 0
        var posDofusThree = 0
        var posDofusFour = 0
        var posDofusFive = 0
        var posDofusSix = 0
        var posArme = 0
        for (obj in this.objects.values) {
            if (obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (obj.getPosition() == Constant.ITEM_POS_COIFFE) {
                posCoiffe++
                if (posCoiffe > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_CAPE) {
                posCape++
                if (posCape > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_FAMILIER) {
                posFami++
                if (posFami > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ANNEAU1) {
                posAnn1++
                if (posAnn1 > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ANNEAU2) {
                posAnn2++
                if (posAnn2 > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_CEINTURE) {
                posCeinture++
                if (posCeinture > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_BOTTES) {
                posBottes++
                if (posBottes > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_AMULETTE) {
                posAmulette++
                if (posAmulette > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_BOUCLIER) {
                posBouclier++
                if (posBouclier > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS1) {
                posDofusOne++
                if (posDofusOne > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS2) {
                posDofusTwo++
                if (posDofusTwo > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS3) {
                posDofusThree++
                if (posDofusThree > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS4) {
                posDofusFour++
                if (posDofusFour > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS5) {
                posDofusFive++
                if (posDofusFive > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_DOFUS6) {
                posDofusSix++
                if (posDofusSix > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }

            if (obj.getPosition() == Constant.ITEM_POS_ARME) {
                posArme++
                if (posArme > 1) {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                    usingBug = true
                }
            }
        }

        if (usingBug) {
            World.sendWebhookMessage(Config.INSTANCE.DISCORD_CHANNEL_FAILLE!!,"BAN : Usa un exploit crítico. Doble equipo en la misma casilla. ¡Verificar y banear inmediatamente!", this )
            this.banAccount()
        }

        this.verifEquiped()
        if (this.isOnMount() && this.getObjetByPos(Constant.ITEM_POS_FAMILIER) != null)
            this.unequipedObjet(this.getObjetByPos(Constant.ITEM_POS_FAMILIER)!!)
    }

    /** Snapshot only explicitly linked, colocated && available followers. */
    private fun travelFollowers(): MutableList<Player> {
        val result: MutableList<Player> = ArrayList()
        if (getSlaves() == null || getParty() == null || getCurMap() == null || getAccount() == null)
            return result
        val ip = getAccount().currentIp
        if (ip == null || ip.isEmpty()) return result
        for (p in ArrayList(getSlaves())) {
            if (p == null || p == this || !p.allowsHeroWorldTravel() || p.getSlaveLeader() != this || p.getParty() != getParty() || !p.isOnline() || p.getFight() != null || p.getCurMap() != getCurMap() || p.getExchangeAction() != null || p.isAway() || p.cantTP() || p.getAccount() == null || !ip.equals(p.getAccount().currentIp)) continue
            result.add(p)
        }
        return result
    }

    /** Called only from authenticated admin travel entry points; never a player packet. */
    fun teleportWithFollowers(administrator: Player, mapId: Short, cell: Int) {
        if (administrator == null || administrator.getGroupe()?.isPlayer() != false) return
        val destination = World.world.getMap(mapId)
        if (destination == null || destination.getCase(cell) == null || !destination.getCase(cell)!!.isWalkable(false)) return
        val origin = getCurMap()
        val followers = travelFollowers()
        teleport(mapId, cell)
        if (getCurMap() != destination || getCurCell() == null || getCurCell()!!.getId() != cell || getFight() != null) return
        for (p in followers) if (p.getCurMap() == origin && p.getFight() == null && !p.cantTP()) p.teleport(mapId, cell)
    }

    fun useZaap(id: Short) {
        val origin = getCurMap()
        val followers = travelFollowers()
        useZaapInternal(id, false)
        if (getCurMap() != origin && getCurMap().getId() == id)
            for (p in followers) if (p.getCurMap() == origin) p.useZaapInternal(id, true)
    }

    private fun useZaapInternal(id: Short, following: Boolean) {
        if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAAPING))
            return //S'il n'a pas ouvert l'interface Zaap(hack?)

        if (fight != null || curMap == null || cantTP() || World.world.getMap(id) == null)
            return //Si él combate

        if (!_zaaps.contains(id))
            return //S'il n'a pas le zaap demandé(ne devrais pas arriver)

        val cost = Formulas.calculZaapCost(curMap!!, World.world.getMap(id)!!)
        if (kamas < cost || curMap == World.world.getMap(id) )
            return //Si no ha los kamas (verif lado cliente)

        if (cost < 0)
            return

        val mapID = id
        val SubAreaID = curMap!!.getSubArea()!!.area!!.superArea
        val cellID = World.world.getZaapCellIdByMapId(id)
        if (World.world.getMap(mapID) == null) {
            //GameServer.a()
            SocketManager.GAME_SEND_WUE_PACKET(this)
            return
        }
        if (World.world.getMap(mapID)!!.getCase(cellID) == null) {
            //GameServer.a()
            SocketManager.GAME_SEND_WUE_PACKET(this)
            return
        }
        if (!World.world.getMap(mapID)!!.getCase(cellID)!!.isWalkable(true)) {
            //GameServer.a()
            SocketManager.GAME_SEND_WUE_PACKET(this)
            return
        }
        if (World.world.getMap(mapID)!!.getSubArea()!!.area!!.superArea != SubAreaID) {
            SocketManager.GAME_SEND_WUE_PACKET(this)
            return
        }
        if (id.toInt() == 4263 && this.get_align().toInt() == 2)
            return
        if (id.toInt() == 5295 && this.get_align().toInt() == 1)
            return
        kamas -= cost
        teleport(mapID, cellID)
        SocketManager.GAME_SEND_STATS_PACKET(this) //Se envía la pérdida de kamas
        SocketManager.GAME_SEND_WV_PACKET(this) //Se cierra el interfaz Zaap
        this.setExchangeAction(null)
    }

    fun usePrisme(packet: String) {
        val origin = getCurMap()
        val followers = travelFollowers()
        usePrismeInternal(packet, false)
        if (getCurMap() != origin) for (p in followers)
            if (p.getCurMap() == origin && p.get_align() == get_align()) p.usePrismeInternal(packet, true)
    }

    private fun usePrismeInternal(packet: String, following: Boolean) {
        if (fight != null || curMap == null || cantTP()) return
        if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_PRISM))
            return

        var celdaID = 340
        var MapID: Short = 7411
        var canGo = false
        for (Prisme in World.world.AllPrisme() ?: emptyList()) {
            if (Prisme.map == java.lang.Short.valueOf(packet.substring(2)) && (!following || Prisme.alignement == get_align().toInt())) {
                celdaID = Prisme.cell
                MapID = Prisme.map
                canGo = true
                break
            }
        }

        if (!canGo) {
            //World.sendWebhookMessage(Config.INSTANCE.getDISCORD_CHANNEL_FAILLE(),"**" + this.getName() + "** ha intentado usar un exploit de TP PRISMA. (ID PERSO: **" + this.getId() + "**)",this )
            this.send("Im182")
            return
        }

        var costo = Formulas.calculZaapCost(curMap!!, World.world.getMap(MapID)!!)
        if (MapID == curMap!!.getId())
            costo = 0
        if (kamas < costo || costo < 0) {
            SocketManager.GAME_SEND_MESSAGE(this, "No tienes suficientes Kamas para realizar esta acción.")
            return
        }

        kamas -= costo
        SocketManager.GAME_SEND_STATS_PACKET(this)
        this.teleport(MapID, celdaID)
        SocketManager.SEND_Ww_CLOSE_Prisme(this)
        this.setExchangeAction(null)
    }

    fun parseZaaps(): String {
        val str = StringBuilder()
        var first = true
        if (_zaaps.isEmpty())
            return ""
        for (i in _zaaps) {
            if (!first)
                str.append(",")
            first = false
            str.append(i)
        }
        return str.toString()
    }

    fun parsePrisme(): String {
        var str = ""
        val Prisme = World.world.getPrisme(curMap!!.getSubArea()!!.prismId)
        if (Prisme == null)
            str = "-3"
        else if (Prisme.inFight == 0) {
            str = "0;" + Prisme.turnTime + ";45000;7"
        } else {
            str =(Prisme.inFight).toString()+ ""
        }
        return str
    }

    fun stopZaaping() {
        if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAAPING)
            return

        this.setExchangeAction(null)
        SocketManager.GAME_SEND_WV_PACKET(this)
    }

    fun Zaapi_close() {
        if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAPPI)
            return
        this.setExchangeAction(null)
        SocketManager.GAME_SEND_CLOSE_ZAAPI_PACKET(this)
    }

    fun Prisme_close() {
        if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_PRISM)
            return
        this.setExchangeAction(null)
        SocketManager.SEND_Ww_CLOSE_Prisme(this)
    }

    fun Zaapi_use(packet: String) {
        val origin = getCurMap()
        val followers = travelFollowers()
        useZaapiInternal(packet, false)
        if (getCurMap() != origin) for (p in followers)
            if (p.getCurMap() == origin) p.useZaapiInternal(packet, true)
    }

    private fun useZaapiInternal(packet: String, following: Boolean) {
        if (fight != null || curMap == null || cantTP()) return
        if (if (following) this.getExchangeAction() != null else (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.IN_ZAPPI))
            return
        val map = World.world.getMap(java.lang.Short.valueOf(packet.substring(2)))
        var cell = 100
        if (map != null) {
            for (entry in map.getCases()) {
                val obj = entry.getObject()
                if (obj != null) {
                    if (obj.id == 7031 || obj.id == 7030) {
                        cell = ((entry.getId()).toShort() + 18)
                    }
                }
            }
            if (map.getSubArea() != null && (map.getSubArea()!!.area!!.id == 7 || map.getSubArea()!!.area!!.id == 11)) {
                var price = (20).toInt()
                if (this.get_align().toInt() == 1 || this.get_align().toInt() == 2)
                    price = 10
                // Automation must not create a negative balance || pay for an
                // invalid destino. Apply each follower's own native price.
                if (kamas < price || curMap!!.getSubArea() == null || map.getSubArea()!!.area!!.id != curMap!!.getSubArea()!!.area!!.id || map.getCase(cell) == null || !map.getCase(cell)!!.isWalkable(true)) return
                kamas -= price
                SocketManager.GAME_SEND_STATS_PACKET(this)
                if ((map.getSubArea()!!.area!!.id == 7 && this.getCurMap().getSubArea()!!.area!!.id == 7) || (map.getSubArea()!!.area!!.id == 11 && this.getCurMap().getSubArea()!!.area!!.id == 11)) {
                    this.teleport(java.lang.Short.valueOf(packet.substring(2)), cell)
                }
                SocketManager.GAME_SEND_CLOSE_ZAAPI_PACKET(this)
                this.setExchangeAction(null)
            }
        }
    }

    fun hasItemTemplate(i: Int, q: Int): Boolean {
        for (obj in objects.values) {
            /*if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                continue;*/
            if (obj.getTemplate().getId() != i)
                continue
            if (obj.getQuantity() >= q)
                return true
        }
        return false
    }

    fun hasItemType(type: Int): Boolean {
        for (obj in objects.values) {
            if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (obj.getTemplate().getType() == type)
                return true
        }

        return false
    }

    fun getItemTemplate(i: Int, q: Int): GameObject? {
        for (obj in objects.values) {
            if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (obj.getTemplate().getId() != i)
                continue
            if (obj.getQuantity() >= q)
                return obj
        }
        return null
    }

    fun getItemTemplate(i: Int): GameObject? {

        for (obj in objects.values) {
            if (obj.getTemplate().getId() != i)
                continue
            return obj
        }

        return null
    }

    fun getNbItemTemplate(i: Int): Int {
        for (obj in objects.values) {
            if (obj.getTemplate().getId() != i)
                continue
            return obj.getQuantity()
        }
        return -1
    }

    fun isDispo(sender: Player): Boolean {
        return !_isAbsent && (!_isInvisible || account!!.isFriendWith(sender.getAccount().id))
    }

    fun get_isClone(): Boolean {
        return _isClone
    }

    fun set_isClone(isClone: Boolean) {
        _isClone = isClone
    }

    fun get_title(): Byte {
        return (_title).toByte()
    }

    fun set_title(i: Int) {
        _title = (i).toByte()
    }

    //FIN CLONAGE
    fun VerifAndChangeItemPlace() {
        var isFirstAM = true
        var isFirstAN = true
        var isFirstANb = true
        var isFirstAR = true
        var isFirstBO = true
        var isFirstBOb = true
        var isFirstCA = true
        var isFirstCE = true
        var isFirstCO = true
        var isFirstDa = true
        var isFirstDb = true
        var isFirstDc = true
        var isFirstDd = true
        var isFirstDe = true
        var isFirstDf = true
        var isFirstFA = true
        for (obj in objects.values) {
            if (obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                continue
            if (obj.getPosition() == Constant.ITEM_POS_AMULETTE) {
                if (isFirstAM) {
                    isFirstAM = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_ANNEAU1) {
                if (isFirstAN) {
                    isFirstAN = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_ANNEAU2) {
                if (isFirstANb) {
                    isFirstANb = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_ARME) {
                if (isFirstAR) {
                    isFirstAR = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_BOTTES) {
                if (isFirstBO) {
                    isFirstBO = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_BOUCLIER) {
                if (isFirstBOb) {
                    isFirstBOb = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_CAPE) {
                if (isFirstCA) {
                    isFirstCA = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_CEINTURE) {
                if (isFirstCE) {
                    isFirstCE = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_COIFFE) {
                if (isFirstCO) {
                    isFirstCO = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS1) {
                if (isFirstDa) {
                    isFirstDa = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS2) {
                if (isFirstDb) {
                    isFirstDb = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS3) {
                if (isFirstDc) {
                    isFirstDc = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS4) {
                if (isFirstDd) {
                    isFirstDd = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS5) {
                if (isFirstDe) {
                    isFirstDe = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_DOFUS6) {
                if (isFirstDf) {
                    isFirstDf = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            } else if (obj.getPosition() == Constant.ITEM_POS_FAMILIER) {
                if (isFirstFA) {
                    isFirstFA = false
                } else {
                    obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                }
            }
        }
    }

    fun kick() {
        this.getGameClient().kick()
    }

    //Matrimonio
    fun get_traque(): Stalk? {
        return game.world.World.uncheckedCast(this._traqued)
    }

    fun set_traque(traq: Stalk?) {
        _traqued = traq
    }

    fun setWife(id: Int) {
        this.wife = id
        Database.getStatics().playerData.update(this)
    }

    fun get_wife_friendlist(): String {
        val wife = World.world.getPlayer(this.wife)
        val str = StringBuilder()
        if (wife != null) {
            var color1 = wife.getColor1()
            var color2 = wife.getColor2()
            var color3 = wife.getColor3()
            if (wife.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
                if (wife.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                    color1 = 16342021
                    color2 = 16342021
                    color3 = 16342021
                }
            str.append(wife.getName()).append("|").append(wife.getGfxId()).append("|").append(color1).append("|").append(color2).append("|").append(color3).append("|")
            if (!wife.isOnline()) {
                str.append("|")
            } else {
                str.append(wife.parse_towife()).append("|")
            }
        } else {
            str.append("|")
        }
        return str.toString()
    }

    fun parse_towife(): String {
        var f = 0
        if (fight != null) {
            f = 1
        }
return (curMap!!.getId()).toString()+ "|" + this.getLevel() + "|" + f
    }

    fun meetWife(p: Player?) {
        if (p == null)
            return //  Debería theoriquement jamás se produire.

        if (this.getPodUsed() >= this.getMaxPod()) // Rechazar la téléportation si se es lleno pods.
        {
            SocketManager.GAME_SEND_Im_PACKET(this, "170")
            return
        }

        val curMap = this.curMap!!
        val dist = (curMap.getX() - p.getCurMap().getX()) * (curMap.getX() - p.getCurMap().getX()) + (curMap.getY() - p.getCurMap().getY()) * (curMap.getY() - p.getCurMap().getY())
        if (dist > 100 || p.getCurMap().getId() == this.getCurMap().getId())// La distancia es demasiado gran...
        {
            if (p.getSexe() == 0)
                SocketManager.GAME_SEND_Im_PACKET(this, "178")
            else
                SocketManager.GAME_SEND_Im_PACKET(this, "179")
            return
        }

        val cellPositiontoadd = Constant.getNearestCellIdUnused(p)
        if (cellPositiontoadd == -1) {
            if (p.getSexe() == 0)
                SocketManager.GAME_SEND_Im_PACKET(this, "141")
            else
                SocketManager.GAME_SEND_Im_PACKET(this, "142")
            return
        }

        teleport(p.getCurMap().getId(), cellPositiontoadd)
    }

    fun Divorce() {
        if (isOnline())
            SocketManager.GAME_SEND_Im_PACKET(this, "047;" + World.world.getPlayer(wife)!!.getName())
        wife = 0
        Database.getStatics().playerData.update(this)
    }

    fun getWife(): Int {
        return wife
    }

    fun setisOK(ok: Int): Int {
        _isOK = ok
        return _isOK
    }

    fun getisOK(): Int {
        return _isOK
    }

    fun getEquippedObjects(): MutableList<GameObject> {
        val objects: MutableList<GameObject> = ArrayList()
        this.objects.values.stream().filter { `object` -> `object`.getPosition() != -1 && `object`.getPosition() < 75 }.forEach(objects::add)
        return objects
    }

    fun getFragmentObject(): MutableList<GameObject> {
        val objects: MutableList<GameObject> = ArrayList()
        this.objects.values.stream().filter { `object` -> `object`.getTemplate().getId() == 8378 }.forEach(objects::add)
        return objects
    }

    fun getParcheminMetierObject(): MutableList<GameObject> {
        val objects: MutableList<GameObject> = ArrayList()
        this.objects.values.stream().filter { `object` -> Constant.getParcheminMetierID().contains(`object`.getTemplate().getId()) }.forEach(objects::add)
        return objects
    }

    fun SetsPacket(): String? {
        var packetToSend = "Os"
        val playerid = this.getId()
        val sets = World.world.getSetsByPlayer(playerid)
        //int i =0
        if(sets != null) {
            for (set in sets) {
                //if(i!=0){
                //  packetToSend += "*"
                //}
                packetToSend +=(set.nb).toString()+ "|" + set.name + "|" + set.icon + "|" + set.objects + "*"
                //i++
            }
        }
        else{
            return null
        }
        return packetToSend
    }

    fun changeOrientation(toOrientation: Int) {
        if (this.get_orientation() == 0 || this.get_orientation() == 2 || this.get_orientation() == 4 || this.get_orientation() == 6) {
            this.set_orientation(toOrientation)
            SocketManager.GAME_SEND_eD_PACKET_TO_MAP(getCurMap(), this.getId().toLong(), toOrientation)
        }
    }

    fun isDead(): Byte {
        return (dead).toByte()
    }

    fun getNeedRestat(): Byte {
        return (needRestat).toByte()
    }

    fun setNeedRestat(Needrestat: Byte) {
        this.needRestat = Needrestat
    }

    fun increaseTotalKills() {
        this.totalKills++
    }

    fun getTotalKills(): Long {
        return totalKills
    }

    fun getDeathInformation(): String {
return (dead).toString()+ "," + deadTime + "," + deadType + "," + killByTypeId
    }

    fun die(type: Byte, id: Long) {
        ArrayList(this.getItems().values).stream().filter { `object` -> `object` != null }.forEach { `object` -> this.removeItem(`object`.getGuid(), `object`.getQuantity(), true, false) }
        this.setFuneral()
        //this.deathCount++
        this.deadType = (type).toByte()
        this.killByTypeId = id
    }

    fun revive() {
        val revive = Database.getStatics().playerData.canRevive(this)
        if(revive.toInt() == 1) {
            this.curMap = World.world.getMap(7411.toShort())
            this.curCell = World.world.getMap((7411).toShort())!!.getCase(311)
        } else {
            this.getStats().addOneStat(125, -this.getStats().getEffect(125))
            this.getStats().addOneStat(124, -this.getStats().getEffect(124))
            this.getStats().addOneStat(118, -this.getStats().getEffect(118))
            this.getStats().addOneStat(123, -this.getStats().getEffect(123))
            this.getStats().addOneStat(119, -this.getStats().getEffect(119))
            this.getStats().addOneStat(126, -this.getStats().getEffect(126))
            this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
            this.getStatsParcho().getEffects().clear()
            this._sorts = Constant.getStartSorts(classe)
            this._sortsPlaces = Constant.getStartSortsPlaces(classe)
            this.level = 1
            this.exp = 0
            this.curMap = World.world.getMap(Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(this.classe)))
            this.curCell = this.curMap!!.getCase(Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(this.classe)))
        }
        this._honor = 0
        this._deshonor = 0
        this._align = 0
        this.kamas = 0
        this._metiers.clear()
        job.DemonisJobs.ensureAll(this)
        if(this._mount != null) {
            for (gameObject in this._mount!!.getObjects().values)
                World.world.removeGameObject(gameObject.getGuid())
            this._mount!!.getObjects().clear()
            this.setMount(null)
            this.setMountGiveXp(0)
        }
        this.isGhost = false
        this.dead = 0
        this.setEnergy(10000)
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        this.setCanAggro(true)
        this.setAway(false)
        this.setSpeed(0)
        Database.getStatics().playerData.setRevive(this)
    }

    /** Fin heroic **/
    fun isGhost(): Boolean {
        return this.isGhost
    }

    fun setFuneral() {
        this.dead = 1
        this.deadTime = System.currentTimeMillis()
        this.setEnergy(-1)
        if (this.isOnMount())
            this.toogleOnMount()
        if (this.get_orientation() == 2) {
            this.set_orientation(1)
            SocketManager.GAME_SEND_eD_PACKET_TO_MAP(this.getCurMap(), this.getId().toLong(), 1)
        }
        this.setGfxId(ModernClassRegistry.getClassGfxId(this.getClasse(), 3))
        SocketManager.send(this, "AR3K") //Block el orientación
        SocketManager.send(this, "M112") //T'es mort!! t'es mort!! Mouhhahahahahaaaarg
        SocketManager.GAME_SEND_ALTER_GM_PACKET(getCurMap(), this)
    }

    fun setGhost() {
        if (isOnMount())
            toogleOnMount()
        if(Config.INSTANCE.HEROIC) {
            this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
            this.send("GO")
            return
        }
        if(this.getEnergy() != 0)
            Constant.tpCim(this.getCurMap().getSubArea()!!.area!!.id, this)
        this.dead = 0
        this.isGhost = true
        this.setEnergy(0)
        setGfxId(8004)
        setCanAggro(false)
        setAway(true)
        setSpeed(-40)
        this.regenRate = 0
        SocketManager.send(this, "IH" + Constant.ALL_PHOENIX)
    }

    fun setAlive() {
        if (!this.isGhost)
            return
        this.isGhost = false
        this.dead = 0
        this.setEnergy(1000)
        this.setPdv(1)
        this.setGfxId(ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe()))
        this.setCanAggro(true)
        this.setAway(false)
        this.setSpeed(0)
        SocketManager.GAME_SEND_MESSAGE(this, "Has ganado <b>1000</b> puntos de energía.", "009900")
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.curMap!!, this)
        SocketManager.send(this, "IH")
        SocketManager.send(this, "AR6bk") //Block el orientación
    }

    fun getStoreItems(): MutableMap<Long, Int> {
        return _storeItems
    }

    fun needEndFight(): Int {
        return hasEndFight
    }

    fun hasMobGroup(): Monster.MobGroup {
        return hasMobGroup!!
    }

    fun setNeededEndFight(hasEndFight: Int, group: Monster.MobGroup?) {
        this.endFightAction = null
        this.hasEndFight = hasEndFight
        this.hasMobGroup = group
    }

    fun setNeededEndFightAction(endFightAction: Action) {
        this.hasEndFight = -2
        this.endFightAction = endFightAction
    }

    fun castEndFightAction(): Boolean {
        if(this.endFightAction != null) {
            this.endFightAction!!.apply(this, null, -1, -1)
            this.endFightAction = null
        } else
            return true
        return false
    }

    fun parseStoreItemsList(): String {
        val list = StringBuilder()
        if (_storeItems.isEmpty())
            return ""
        for (obj in _storeItems.entries) {
            val O = World.world.getGameObject(obj.key)
            if (O == null)
                continue
            //O.getPoidOfBaseItem(O.getPlayerId())
            list.append(O.getGuid()).append(";").append(O.getQuantity()).append(";").append(O.getTemplate().getId()).append(";").append(O.parseStatsString()).append(";").append(obj.value).append(";").append(O.getRarity()).append("|")
        }

        return if (list.length > 0) list.toString().substring(0, list.length - 1) else list.toString()
    }

    fun parseStoreItemsListPods(): Int {
        if (_storeItems.isEmpty())
            return 0
        var total = 0
        for (obj in _storeItems.entries) {
            val O = World.world.getGameObject(obj.key)
            if (O != null) {
                val qua = O.getQuantity()
                val poidBase1 = O.getTemplate().getPod() * qua
                total += poidBase1
            }
        }
        return total
    }

    fun parseStoreItemstoBD(): String {
        val str = StringBuilder()
        for (_storeObjets in _storeItems.entries) {
            str.append(_storeObjets.key).append(",").append(_storeObjets.value).append("|")
        }

        return str.toString()
    }

    fun addInStore(ObjID: Long, price: Int, qua: Int) {
        val PersoObj = World.world.getGameObject(ObjID)
        //Si el jugador no ha el objeto en su mochila ...
        if(PersoObj!!.isAttach()) return
        if (_storeItems.get(ObjID) != null) {
                _storeItems.remove(ObjID)
                _storeItems.put(ObjID, price)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
                return
        }

        if (objects.get(ObjID) == null) {
            GameServer.a("Sin objeto " + ObjID)
            return
        }

        //Si es un objeto equipado ...
        if (PersoObj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
            return

        var SimilarObj = getSimilarStoreItem(PersoObj)
        val newQua = PersoObj.getQuantity() - qua
        if (SimilarObj == null)//Si no y de objeto del mismo Template
        {
            //Se no queda objeto en la mochila
            if (newQua <= 0) {
                //Se quita el objeto de la mochila del jugador
                removeItem(PersoObj.getGuid())
                //Se pone el objeto de la mochila en el store, con la mismo cantidad
                _storeItems.put(PersoObj.getGuid(), price)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, PersoObj.getGuid())
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            } else
            //Se queda de objetos al jugador
            {
                //se modifica la cantidad de objetos de la mochila
                PersoObj.setQuantity(newQua)
                //Se añade el objeto a la banco y al mundo
                SimilarObj = GameObject.getCloneObjet(PersoObj, qua)
                World.world.addGameObject(SimilarObj, true)
                _storeItems.put(SimilarObj.getGuid(), price)
                //Envía de paquetes
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        } else
        // Se había un objeto del mismo template
        {
            //Se no queda objeto en la mochila
            if (newQua <= 0) {
                //Se quita el objeto de la mochila del jugador
                removeItem(PersoObj.getGuid())
                //Se quita el objeto del mundo
                World.world.removeGameObject(PersoObj.getGuid())
                //Se añade la cantidad a el objeto en banco
                SimilarObj.setQuantity(SimilarObj.getQuantity() + PersoObj.getQuantity())
                _storeItems.remove(SimilarObj.getGuid())
                _storeItems.put(SimilarObj.getGuid(), price)
                //se envía el añadido a la banco de el objeto
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
                //se envía la eliminación de el objeto de la mochila al jugador
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, PersoObj.getGuid())
            } else
            //Si quedaba de objetos
            {
                //se modifica la cantidad de objetos de la mochila
                PersoObj.setQuantity(newQua)
                SimilarObj.setQuantity(SimilarObj.getQuantity() + qua)
                _storeItems.remove(SimilarObj.getGuid())
                _storeItems.put(SimilarObj.getGuid(), price)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
            }
        }
        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    private fun getSimilarStoreItem(exGameObject: GameObject): GameObject? {
        for (id in _storeItems.keys) {
            val gameObject = World.world.getGameObject(id)
            if (World.world.getConditionManager().stackIfSimilar2(gameObject!!, exGameObject, true))
                return gameObject
        }

        return null
    }

    fun removeFromStore(guid: Long, qua: Int) {
        val SimilarObj = World.world.getGameObject(guid)
        //Si el jugador no ha el objeto en su store ...
        if (_storeItems.get(guid) == null) {
            GameServer.a("Sin objeto "+ guid + " de " + this.getName())
            return
        }

        val PersoObj = getSimilarItem(SimilarObj!!)
        val newQua = SimilarObj.getQuantity() - qua
        if (PersoObj == null)//Si el jugador no tenía ningún objeto similar
        {
            //Se no queda nada en store
            if (newQua <= 0) {
                //Se quita el objeto del store
                _storeItems.remove(guid.toLong())
                //Se añade al jugador
                objects.put(guid, SimilarObj)
                //Se envían los paquetes
                SocketManager.GAME_SEND_OAKO_PACKET(this, SimilarObj)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            }
        } else {
            //Se no queda nada en store
            if (newQua <= 0) {
                //Se quita el objeto de la banco
                _storeItems.remove(SimilarObj.getGuid())
                World.world.removeGameObject(SimilarObj.getGuid())
                //Se Modifica la cantidad de el objeto de la mochila del jugador
                PersoObj.setQuantity(PersoObj.getQuantity() + SimilarObj.getQuantity())
                //Se envían los paquetes
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, PersoObj)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this, this)
            }
        }
        SocketManager.GAME_SEND_Ow_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun removeStoreItem(guid: Int) {
        _storeItems.remove(guid.toLong())
    }

    fun addStoreItem(guid: Long, price: Int) {
        _storeItems.put(guid, price)
    }

    fun getSpeed(): Int {
        return _Speed
    }

    fun setSpeed(_Speed: Int) {
        this._Speed = _Speed
    }

    fun get_savestat(): Int {
        return this.savestat
    }

    fun set_savestat(stat: Int) {
        this.savestat = stat
    }

    fun getMetierPublic(): Boolean {
        return _metierPublic
    }

    fun setMetierPublic(b: Boolean) {
        _metierPublic = b
    }

    fun getLivreArtisant(): Boolean {
        return _livreArti
    }

    fun setLivreArtisant(b: Boolean) {
        _livreArti = b
    }

    fun hasSpell(spellID: Int): Boolean {
        return (getSortStatBySortIfHas(spellID) != null)
    }

    fun leaveEnnemyFaction() {
        if (!isInEnnemyFaction)
            return //no en prisión no se hace la commande
        val pGrade = this.getGrade()
        val compar = System.currentTimeMillis()
                - (enteredOnEnnemyFaction + 60000 * pGrade)
        when ((pGrade).toInt()) {
            1 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 1 minuto de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            2 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 2 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            3 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 3 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            4 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 4 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            5 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 5 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            6 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 6 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            7 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 7 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            8 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 8 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            9 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 9 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
            10 -> {
                if (compar >= 0) {
                    leaveFaction()
                    this.sendMessage("Acabas de ser liberado de prisión tras 10 minutos de espera.")
                } else {
                    var restant = -compar
                    if (restant <= 1000)
                        restant = 1000
                    this.sendMessage("Debes esperar aún " + restant / 1000 + " segundos en prisión.")
                }
            }
        }
        Database.getStatics().playerData.update(this)
    }

    fun leaveEnnemyFactionAndPay(perso: Player) {
        if (!isInEnnemyFaction)
            return //no en prisión no se hace la commande
        val pGrade = perso.getGrade()
        val curKamas = perso.getKamas()
        when ((pGrade).toInt()) {
            1 -> {
                if (curKamas < 1000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 1000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            2 -> {
                if (curKamas < 2000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 2000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            3 -> {
                if (curKamas < 3000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 3000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            4 -> {
                if (curKamas < 4000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 4000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            5 -> {
                if (curKamas < 5000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 5000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            6 -> {
                if (curKamas < 7000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 7000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            7 -> {
                if (curKamas < 9000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 9000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            8 -> {
                if (curKamas < 12000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 12000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            9 -> {
                if (curKamas < 16000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 16000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
            10 -> {
                if (curKamas < 25000) {
                    SocketManager.GAME_SEND_MESSAGE(perso, "Solo tienes " + curKamas + "Kamas. ¡No tienes suficiente dinero para salir!", "009900")
                } else {
                    val countKamas = 25000
                    var newKamas = curKamas - countKamas
                    if (newKamas < 0)
                        newKamas = 0
                    perso.setKamas(newKamas)
                    leaveFaction()
                    SocketManager.GAME_SEND_MESSAGE(perso, "Tu viens de payer " + countKamas + "Kamas para salir. Ahora te quedan " + newKamas + "Kamas.", "009900")
                }
            }
        }
        Database.getStatics().playerData.update(this)
        SocketManager.GAME_SEND_STATS_PACKET(perso)
    }

    fun leaveFaction() {
        try {
            isInEnnemyFaction = false
            enteredOnEnnemyFaction = 0
            warpToSavePos()
        } catch (e: Exception) {
            log.error("Error en leaveFaction", e)
        }
    }

    fun teleportWithoutBlocked(newMapID: Short, newCellID: Int) {
        if(!feature.gladiatrool.GladiaRuntime.allowedTeleport(this,newMapID))return
        var PW: GameClient? = null
        val account = this.account!!
        if (account.gameClient != null) {
            PW = account.gameClient
        }
        if (World.world.getMap(newMapID) == null) {
            //GameServer.a()
            return
        }
        if (World.world.getMap(newMapID)!!.getCase(newCellID) == null) {
            //GameServer.a()
            return
        }
        if (PW != null) {
            SocketManager.GAME_SEND_GA2_PACKET(PW, (this.getId()))
            SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(curMap!!, this.getId().toLong())
        }
        curCell!!.removePlayer(this)
        curMap = World.world.getMap(newMapID)
        curCell = curMap!!.getCase(newCellID)
        //Verification del mapa
        //Verificar la validité del mountpark
        if (curMap!!.getMountPark() != null && curMap!!.getMountPark()!!.owner > 0 && curMap!!.getMountPark()!!.guild!!.id != -1) {
            if (World.world.getGuild(curMap!!.getMountPark()!!.guild!!.id) == null)//No debería llegar
            {
                //GameServer!!.a()
                GameMap.removeMountPark(curMap!!.getMountPark()!!.guild!!.id)
            }
        }
        //Verificar la validité del Recaudador
        if (Collector.getCollectorByMapId(curMap!!.getId()) != null) {
            if (World.world.getGuild(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId) == null)//No debería llegar
            {
                //GameServer!!.a()
                Collector.removeCollector(Collector.getCollectorByMapId(curMap!!.getId())!!.guildId)
            }
        }

        if (PW != null) {
            SocketManager.GAME_SEND_MAPDATA(PW, newMapID.toInt(), curMap!!.getDate(), curMap!!.key)
            curMap!!.addPlayer(this)
        }

        if (!follower.isEmpty())//Se pone a día el mapa de personajes que nosotros suivent
        {
            for (t in follower.values) {
                if (t.isOnline())
                    SocketManager.GAME_SEND_FLAG_PACKET(t, this)
                else
                    follower.remove(t.getId())
            }
        }
    }

    fun teleportFaction(factionEnnemy: Int) {
        var mapID = 0
        var cellID = 0
        enteredOnEnnemyFaction = System.currentTimeMillis()
        isInEnnemyFaction = true
        when ((factionEnnemy).toInt()) {
            1 -> {
                mapID = (6164).toShort().toInt()
                cellID = 236
            }
            2 -> {
                mapID = (6171).toShort().toInt()
                cellID = 397
            }
            3 -> {
                mapID = (1002).toShort().toInt()
                cellID = 326
            }
            else -> { //neutre(WTF? XD)
                mapID = (8534).toShort().toInt()
                cellID = 297
                }
        }
        this.sendMessage("¡Estás en prisión!<br />\nTendrás que esperar unos Minutos antes de poder salir.<br/>\nHabla con el guardián de la prisión para obtener más información.")
        if (this.getEnergy() <= 0) {
            if (isOnMount())
                toogleOnMount()
            this.isGhost = true
            setGfxId(8004)
            setCanAggro(false)
            setAway(true)
            setSpeed(-40)
        }
        teleportWithoutBlocked(mapID.toShort(), cellID)
        Database.getStatics().playerData.update(this)
    }

    fun parsecolortomount(): String {
        var color1 = this.getColor1()
        var color2 = this.getColor2()
        var color3 = this.getColor3()
        if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
            if (this.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                color1 = 16342021
                color2 = 16342021
                color3 = 16342021
            }
        return (if (color1 == -1) "" else java.lang.Integer.toHexString(color1)) + "," + (if (color2 == -1) "" else java.lang.Integer.toHexString(color2)) + "," + (if (color3 == -1) "" else java.lang.Integer.toHexString(color3))
    }

    fun addObjetSimiler(objet: GameObject, hasSimiler: Boolean, oldID: Int): Boolean {
        val objModelo = objet.getTemplate()
        if (objModelo.getType() == 85 || objModelo.getType() == 18)
            return false
        if (hasSimiler) {
            for (entry in objects.entries) {
                val obj = entry.value
                if (obj.getPosition() == -1 && obj.getGuid() != oldID.toLong() && obj.getTemplate().getId() == objModelo.getId() && obj.getStats().isSameStats(objet.getStats()) && World.world.getConditionManager().stackIfSimilar2(obj, objet, hasSimiler)) {
                    obj.setQuantity(obj.getQuantity() + objet.getQuantity())
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this, obj)
                    return true
                }
            }
        }
        return false
    }

    //region Objetos class
    fun getObjectsClassSpell(): MutableMap<Int, HashMap<Int, Int>> {
        return objectsClassSpell
    }

    fun addObjectClassSpell(spell: Int, effect: Int, value: Int) {
        if (!objectsClassSpell.containsKey(spell)) {
            val newMap: HashMap<Int, Int> = HashMap()
            newMap.put(effect, value)
            objectsClassSpell.put(spell, newMap)
        }
        else
        {
            val map = objectsClassSpell.get(spell)
            if(map!!.containsKey(effect))
            {
                val newValue = map.get(effect)!! + value
                map.remove(effect)
                map.put(effect, newValue)
            }
            else
            {
                map.put(effect, value)
            }
            objectsClassSpell.remove(spell)
            objectsClassSpell.put(spell, map)
        }
    }

    fun removeObjectClassSpell(spell: Int) {
        if (objectsClassSpell.containsKey(spell)) {
            objectsClassSpell.remove(spell)
        }
    }

    fun refreshObjectsClass() {
        for (position in 1..74) {
            if (getObjetByPos(position) == null)
                continue
            val obj = getObjetByPos(position)
            val template = obj!!.getTemplate().getId()
            if(obj.getSortStats().isEmpty()) continue
            for (stat in obj.getSortStats()) {
                val `val` = java.util.regex.Pattern.compile("#").split(stat)
                val effect = `val`[0].toInt(16)
                val spell = `val`[1].toInt(16)
                val modif = `val`[3].toInt(16)
                val modifi =(effect).toString()+ ";" + spell + ";" + modif
                SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
                refreshItemClasseSpell(spell, effect, modif)
            }
        }
    }

    fun getValueOfClassObject(spell: Int, effect: Int): Int {
        val modif = 0
        if (objectsClassSpell.containsKey(spell)) {
            if ((objectsClassSpell.get(spell)!!.containsKey(effect))){
                return objectsClassSpell.get(spell)!!.get(effect)!!
            }
        }
        return modif
    }

    //endregion
    fun storeAllBuy(): Int {
        var total = 0
        for (value in _storeItems.entries) {
            val O = World.world.getGameObject(value.key)
            val multiple = O!!.getQuantity()
            val add = value.value * multiple
            total += add
        }

        return total
    }

    fun DialogTimer() {
        TimerWaiter.addNext( {
            if (this.getExchangeAction() == null || this.getExchangeAction().type != ExchangeAction.TRADING_WITH_COLLECTOR)
                return@addNext
            if ((this.getExchangeAction().value as Int) != 0) {
                val collector = World.world.getCollector((this.getExchangeAction().value as Int))
                if (collector == null)
                    return@addNext
                collector.reloadTimer()
                for (z in World.world.getGuild(collector.guildId).getPlayers()) {
                    if (z == null)
                        continue
                    if (z.isOnline()) {
                        SocketManager.GAME_SEND_gITM_PACKET(z, entity.Collector.parseToGuild(z.getGuild()!!.id))
                        var str = "G" + collector.getFullName() + "|.|" + World.world.getMap(collector.map)!!.getX() + "|" + World.world.getMap(collector.map)!!.getY() + "|" + getName() + "|" + collector.xp + ";"
                        if (!collector.getLogObjects().equals(""))
                            str += collector.getLogObjects()
                        this@Player.getGuildMember()?.giveXpToGuild(collector.xp)
                        SocketManager.GAME_SEND_gT_PACKET(z, str)
                    }
                }
                getCurMap().RemoveNpc(collector.id)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(getCurMap(), collector.id.toLong())
                collector.delCollector(collector.id)
                Database.getDynamics().collectorData.delete(collector.id)
            }
            Database.getStatics().playerData.update(getAccount().currentPlayer!!)
            SocketManager.GAME_SEND_EV_PACKET(getGameClient())
            setAway(false)
        }, 5, TimeUnit.MINUTES)
    }

    fun getTimeTaverne(): Long {
        return timeTaverne
    }

    fun setTimeTaverne(timeTaverne: Long) {
        this.timeTaverne = timeTaverne
        Database.getStatics().playerData.updateTimeTaverne(this)
    }

    fun getGameAction(): GameAction {
        return _gameAction!!
    }

    fun setGameAction(Action: GameAction?) {
        _gameAction = Action
    }

    fun getAlignMap(): Int {
        if (this.getCurMap().getSubArea() == null)
            return -1
        if (this.getCurMap().getSubArea()!!.alignement == 0)
            return 1
        if (this.getCurMap().getSubArea()!!.alignement == this.get_align().toInt())
            return 1
        return -1
    }

    fun getEmotes(): MutableList<Int> {
        return emotes
    }

    fun addStaticEmote(emote: Int) {
        if (this.emotes.contains(emote))
            return
        this.emotes.add(emote)
        if (!isOnline())
            return
        SocketManager.GAME_SEND_EMOTE_LIST(this, getCompiledEmote(getEmotes()))
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.send(this, "eA" + emote)
    }

    fun parseEmoteToDB(): String {
        val str = StringBuilder()
        var isFirst = true
        for (i in emotes) {
            if (isFirst)
                str.append(i).append("")
            else
                str.append(";").append(i)
            isFirst = false
        }
        return str.toString()
    }

    fun getBlockMovement(): Boolean {
        return this.isBlocked
    }

    fun setBlockMovement(b: Boolean) {
        this.isBlocked = b
    }

    fun getGameClient(): GameClient {
        if(this.getAccount() != null){
            return game.world.World.uncheckedCast(this.getAccount().gameClient)
        }
        else {
          if (this.getFight().getFighterByPerso(this)!!.isInvocation()) {
                    return this.getFight().getFighterByPerso(this)!!.getInvocator()!!.getPlayer()!!.getGameClient()
          } else {
                    val leader = this.getSlaveLeader()
                    if (leader != null) {
                        return leader.getGameClient()
                    } else {
                        return game.world.World.uncheckedCast(this.getAccount().gameClient)
                    }
          }
        }

    }

    fun send(packet: String) {
        SocketManager.send(this, packet)
    }

    fun sendMessage(msg: String) {
        SocketManager.GAME_SEND_MESSAGE(this, msg)
    }

    fun sendTypeMessage(name: String, msg: String) {
        this.send("Im116;(<b>" + name + "</b>)~" + msg)
    }

    fun sendServerMessage(msg: String) {
        this.sendTypeMessage("Server", msg)
    }

    fun isSubscribe(): Boolean {
        return !Config.INSTANCE.subscription || this.getAccount().isSubscribe()
    }

    fun isInAreaNotSubscribe(): Boolean {
        var ok = Config.INSTANCE.subscription
        if (this.curMap == null)
            return false
        val curMap = this.curMap!!
        when ((curMap.getId()).toInt()) {
            6824, 6825, 6826 -> {
                return false
            }
        }
        if (curMap.getSubArea() == null)
            return false
        if (curMap.getSubArea()!!.area == null)
            return false
        if (curMap.getSubArea()!!.area!!.superArea == 3 || curMap.getSubArea()!!.area!!.superArea == 4 || curMap.getSubArea()!!.area!!.id == 18)
            ok = false
        return ok
    }

    fun cantDefie(): Boolean {
        return getCurMap().mapNoDefie()
    }

    fun cantAgro(): Boolean {
        return getCurMap().mapNoAgression()
    }

    fun cantCanal(): Boolean {
        return getCurMap().noCanal
    }

    fun cantTP(): Boolean {
        return this.isInPrison() || getCurMap().mapNoTeleport() || EventManager.isInEvent(this)
    }

    fun isInPrison(): Boolean {
        if (this.curMap == null)
            return false
        when ((this.curMap!!.getId()).toInt()) {
            666, 8726 -> {
                return true
            }
        }
        return false
    }

    fun addQuestPerso(qPerso: QuestPlayer) {
        questList.put(qPerso.id, qPerso)
    }

    fun delQuestPerso(key: Int) {
        this.questList.remove(key)
    }

    fun getQuestPerso(): MutableMap<Int, QuestPlayer> {
        return questList
    }

    fun getQuestPersoByQuest(quest: Quest): QuestPlayer? {
        for (questPlayer in this.questList.values)
            if (questPlayer != null && questPlayer.quest!!.id == quest.id)
                return questPlayer
        return null
    }

    fun getQuestPersoByQuestId(id: Int): QuestPlayer? {
        for (qPerso in questList.values)
            if (qPerso.quest!!.id == id)
                return qPerso
        return null
    }

    fun getQuestGmPacket(): String {
        val packet = StringBuilder()
        var nb = 0
        packet.append("+")
        for (qPerso in questList.values) {
            packet.append(qPerso.quest!!.id).append(";")
            packet.append(if (qPerso.isFinish) 1 else 0)
            if (nb < questList.size - 1)
                packet.append("|")
            nb++
        }
        return packet.toString()
    }

    fun getInHouse(): House? {
        return game.world.World.uncheckedCast(_curHouse)
    }

    fun setInHouse(h: House?) {
        _curHouse = h
    }

    fun getIsOnDialogAction(): Int {
        return this.action
    }

    fun setIsOnDialogAction(action: Int) {
        this.action = action
    }

    fun getExchangeAction(): ExchangeAction<*> {
        return game.world.World.uncheckedCast(this.exchangeAction)
    }

    @Synchronized
        fun setExchangeAction(exchangeAction: ExchangeAction<*>?) {
        if(exchangeAction == null) this.setAway(false)
        // Se fuerza la fermeture si el jugador es ya en un intercambia quelconque, problema con la método raro actual
        /*if(this.exchangeAction != null && exchangeAction != null){
            this.getGameClient().leaveExchange(this)
        }*/

        this.exchangeAction = exchangeAction
    }

    fun refreshCraftSecure(unequip: Boolean) {
        for (player in this.getCurMap().getPlayers()) {
            if(player == null)
                continue
            val jobs = player.getJobs()
            if (jobs != null) {
                val `object` = player.getObjetByPos(Constant.ITEM_POS_ARME)
                if (!job.DemonisJobs.TOOLLESS && `object` == null) {
                    if (unequip) {
                        for (target in this.getCurMap().getPlayers())
                            target.send("EW+" + player.getId() + "|")
                    }
                    continue
                }

                val packet = "EW+" + player.getId() + "|"
                var data = ""

                for (job in jobs) {
                    if (job.skills.isEmpty())
                        continue
                    if (!DemonisJobs.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))
                        continue
                    for (cell in this.getCurMap().getCases()) {
                        if (cell.getObject() != null) {
                            if (cell.getObject()!!.template != null) {
                                val io = cell.getObject()!!.template!!.id
                                val skills = job.skills.get(io)
                                if (skills != null)
                                    for (skill in skills)
                                        if (player.getMetierBySkill(skill) != null && !java.util.Arrays.asList(*java.util.regex.Pattern.compile(";").split(data)).contains(java.lang.String.valueOf(skill)))
                                            data += if (data.isEmpty()) skill else ";" + skill
                            }
                        }
                    }

                    /*if (!data.isEmpty())
                        break;*/
                }

                for (target in this.getCurMap().getPlayers())
                    target.send(packet + data)
            }
        }
    }

    fun boostStat(stat: Int, capital: Boolean) {
        if (gladiaRun != null) return
        var value = 0
        when ((stat).toInt()) {
            10 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_FORC)
            }
            13 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_CHAN)
            }
            14 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_AGIL)
            }
            15 -> {
                value = this.getStats().getEffect(EffectConstant.STATS_ADD_INTE)
            }
        }
        var cout = Constant.getReqPtsToBoostStatsByClass(this.getClasse(), stat, value)
        if (!capital)
            cout = 0
        if (cout <= _capital) {
            when ((stat).toInt()) {
                11 -> {
                    if (this.getClasse() != Constant.CLASS_SACRIEUR)
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA, 1)
                    else
                        this.getStats().addOneStat(EffectConstant.STATS_ADD_VITA,if (capital) 2 else 1)
                }
                12 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_SAGE, 1)
                }
                10 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_FORC, 1)
                }
                13 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_CHAN, 1)
                }
                14 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_AGIL, 1)
                }
                15 -> {
                    this.getStats().addOneStat(EffectConstant.STATS_ADD_INTE, 1)
                }
                else -> {
                    return
                }
            }
            _capital -= cout
            SocketManager.GAME_SEND_STATS_PACKET(this)
            Database.getStatics().playerData.update(this)
        }
    }

    fun boostStats2(type: Int, pointsRequested: Int) {
        if (gladiaRun != null) return
        // Client 1.43.7 envoie "AB<statID>|<nbStatsVoulus>" (cf. AS2 Account.boost).
        // pointsRequested = número de PUNTOS DE STAT a añadir, no presupuesto de capital.
        // El servidor gasto el coste correspondiente y añade el bueno número de stats,
        // en tenant cuenta de rellanos (1:1 → 2:1 → 3:1 …).
        if (this.getMorphMode()) {
            this.sendMessage("¡Estás encarnado, no puedes añadirte puntos de característica!")
            return
        }
        if (_capital <= 0 || pointsRequested <= 0) {
            return
        }
        var statID: Int = 0
        when ((type).toInt()) {
            10 -> statID = EffectConstant.STATS_ADD_FORC
            11 -> statID = EffectConstant.STATS_ADD_VITA
            12 -> statID = EffectConstant.STATS_ADD_SAGE
            13 -> statID = EffectConstant.STATS_ADD_CHAN
            14 -> statID = EffectConstant.STATS_ADD_AGIL
            15 -> statID = EffectConstant.STATS_ADD_INTE
            else -> return
        }

        var mod = false
        var totalAdded = 0
        while (totalAdded < pointsRequested) {
            val valorStat = this.stats!!.getEffect(statID)
            val boost = classeinit!!.getBoostStat(statID, valorStat)
            if (_capital < boost.cost) break // más bastante de capital para el rellano siguiente
            _capital -= boost.cost
            this.getStats().addOneStat(statID, boost.puntos)
            totalAdded += boost.puntos
            mod = true
        }

        if (statID == EffectConstant.STATS_ADD_VITA) refreshLife(true)
        if (mod) {
            SocketManager.GAME_SEND_STATS_PACKET(this)
            Database.getStatics().playerData.update(this)
        }
    }

    fun setCurJobAction(JA: JobAction?) {
        this._curJobAction = JA
    }

    fun getCurJobAction(): JobAction? {
        return game.world.World.uncheckedCast(this._curJobAction)
    }

    private fun cancelHarvest() {
        if (this._curJobAction != null && getGameClient() != null)
            getGameClient().cancelHarvest()
    }

    // para gusano las celdas de combate del personaje (sobria su mapa)
    fun showFightCells() {
        val places = this.getCurMap().getPlaces()
        if (places.indexOf('|') == -1 || places.length < 2) {
            val mess = "Las plazas no han sido definidas"
            this.sendMessage(mess)
            return
        }
        SocketManager.send(this, "GZB"+ places)
        //SocketManager.send(this, "GZB"+ places)
    }

    fun cancelFightCells() {
        SocketManager.send(this, "GZB"+ "")
    }

    fun getProspection(): Int {
        return (getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) + Math.round(((getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble())).toInt()
    }

    fun SwapClasse(classetochange: Int) {

        if(isMorph())
        {
            return
        }
        if (!ModernClassRegistry.isPlayableClass(classetochange)) {
            SocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Clase inválida")
            return
        }
        if (classetochange == getClasse()) {
            SocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Misma Clase")
            return
        }

        Database.getStatics().playerData.update(this)
        parseSpells(parseSpellToDB())
        for (id in _sorts.keys) {
            val AncLevel = getSortStatBySortIfHas(id)!!.level
            //this.sendMessage("El hechizo "+id+" est lvl "+ AncLevel)
            if (getSortStatBySortIfHas(id) != null){
                if (AncLevel <= 1){}
                else{
                    unlearnSpell(this, id, 1, AncLevel, true, true)
                }
            }
            //getGameClient().forgetSpell(id)
        }

        _sorts.clear()
        _sortsPlaces.clear()
        //Se guarda el todo
        SocketManager.GAME_SEND_STATS_PACKET(this)
        //this.sendMessage("Retirada de los hechizos terminada")
        //_saveSpellPts = _spellPts
        //_saveSorts.putAll(_sorts)
        //_saveSortsPlaces.putAll(_sortsPlaces)
        //No hace falta
        //this.setLevel(1)
        //this.addXp(oldXp)
        //this.sendMessage("Reinicio de las características")
        this.getStatsParcho().getMap().clear()
        this.getStats().addOneStat(125,-this.getStats().getEffect(125))
        this.getStats().addOneStat(124,-this.getStats().getEffect(124))
        this.getStats().addOneStat(118,-this.getStats().getEffect(118))
        this.getStats().addOneStat(123,-this.getStats().getEffect(123))
        this.getStats().addOneStat(119,-this.getStats().getEffect(119))
        this.getStats().addOneStat(126,-this.getStats().getEffect(126))
        this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
        //perso.addCapital((perso.getLevel() * 5) - 5)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_Im_PACKET(this,"023;" + (this.getLevel() * 5 - 5))
        this.setClasse(classetochange)
        //this.sendMessage("Nouveau Morph")
        // Se morph con la Nueva Clase
        val UnMorphID = ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())
        this.setGfxId(UnMorphID)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.getCurMap(), this.getId().toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.getCurMap(), this)
        if (this.fight == null) SocketManager.GAME_SEND_ALTER_GM_PACKET(this.getCurMap(), this)
        //this.sendMessage("Añadidos los hechizos de la nueva clase")
        //se añade los nuevo hechizo
        _sorts = Constant.getStartSorts(classetochange)
        for (a in 1..this.getLevel())
            Constant.onLevelUpSpells(this, a)
        _sortsPlaces = Constant.getStartSortsPlaces(classetochange)
        //this._sorts.putAll(_saveSorts)
        //_sortsPlaces.putAll(_saveSortsPlaces)
        if (this.fight == null) {
            SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
            SocketManager.GAME_SEND_SPELL_LIST(this)
        }

        //if (this.fight == null) SocketManager.GAME_SEND_STATS_PACKET(this)
        //parseSpells(parseSpellToDB())
        Database.getStatics().playerData.update(this)
    }

    fun changeClasse(clase: Int): Boolean {
        if(isMorph())
        {
            this.sendMessage("No puedes cambiar de clase mientras estás transformado")
            return false
        }
        if (!ModernClassRegistry.isPlayableClass(clase)) {
            this.sendMessage("Clase inválida. IDs autorizados : 1 a 12 o 21 a 27.")
            return false
        }
        if (clase == getClasse()) {
            this.sendMessage("No puedes cambiar de clase a la misma clase")
            //ocketManager.GAME_SEND_BN_OUT(this, "Cambio de Clase - Misma Clase")
            return false
        }

        for (sort in this._sorts.values) {
            var point = 0
            when (sort.level){
                1, 2 -> {
                    point =1
                }
                3 -> {
                    point =3
                }
                4 -> {
                    point =6
                }
                5 -> {
                    point =10
                }
                6 -> {
                    point =15
                }
                else -> {
                    point = 0
                }
            }
            this.set_spellPts(this.get_spellPts() + point)
        }

        this.setClasse(clase)
        //Clase = Mundo.getClase(ClaseID)
        SocketManager.GAME_SEND_AC_CHANGE_CLASSE(this, getClasse())
        this._sorts = Constant.getStartSorts(classe)
        for (a in 1..this.getLevel()) {
            Constant.onLevelUpSpells(this, a)
        }
        this._sortsPlaces = Constant.getStartSortsPlaces(classe)
        /*int spellpoints = 0
        for (i in 2 until 201)
        {
            spellpoints += 1
        }
        this._spellPts = spellpoints;*/
        if(isOnline)
        {
            SocketManager.GAME_SEND_SL_LISTE_SORTS(this)
        }
        demorph()
        restat()
        this.stats = Stats(this.stats!!.getMap(), true, this)
        if(this.getisParcho()==1){
            this.getStatsParcho().getMap().clear()
            this.getStatsParcho().getEffects().clear()
            this.getStats().addOneStat(125, 101)
            this.getStats().addOneStat(124, 101)
            this.getStats().addOneStat(118, 101)
            this.getStats().addOneStat(126, 101)
            this.getStats().addOneStat(119, 101)
            this.getStats().addOneStat(123, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_VITA, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_SAGE, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_FORC, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_INTE, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_CHAN, 101)
            this.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_AGIL, 101)
        }
        SocketManager.GAME_SEND_STATS_PACKET(this)
        refreshToMap()
        Database.getStatics().playerData.updateInfos(this)
        Database.getStatics().playerData.update(this)
        this.sendMessage("Guardado del Personaje terminado")
        this.sendMessage("¡Bravo! has cambiado de clase")
        this.getGameClient().kick()
       // SocketManager.GAME_SEND_Im_PACKET(this, "1CHANGED_CLASSE_SUCCESS")
        return true
    }

    private fun refreshToMap() {
        if (fight == null) {
            SocketManager.GAME_SEND_GM_REFRESH_PL_TO_MAP(getCurMap(), this)
        } else if (fight!!.getState() == Constant.FIGHT_STATE_PLACE) {
            val fight = this.fight!!
            val luchador = fight.getFighterByPerso(this)
            if (luchador != null) {
                SocketManager.GAME_SEND_GM_REFRESH_FIGHTER_IN_FIGHT(fight, luchador)
            }
        }
    }

    private fun restat() {
        this.getStatsParcho().getMap().clear()
        this.getStats().addOneStat(125,-this.getStats().getEffect(125))
        this.getStats().addOneStat(124,-this.getStats().getEffect(124))
        this.getStats().addOneStat(118,-this.getStats().getEffect(118))
        this.getStats().addOneStat(123,-this.getStats().getEffect(123))
        this.getStats().addOneStat(119,-this.getStats().getEffect(119))
        this.getStats().addOneStat(126,-this.getStats().getEffect(126))
        this.addCapital((this.getLevel() - 1) * 5 - this.get_capital())
        SocketManager.GAME_SEND_STATS_PACKET(this)
        SocketManager.GAME_SEND_Im_PACKET(this,"023;" + (this.getLevel() * 5 - 5))
    }

    fun stringListeSorts(): String {
        refreshModernSpellRanks()
        val str = StringBuilder()
        for (hp in _sorts.values) {
            if (hp.spell == null) {
                continue
            }
            if (str.length > 0) {
                str.append(";")
            }

            str.append(hp.spellID).append("~").append(hp.level).append("~").append(_hashedPositionToHex(_sortsPlaces.get(hp.spellID)))
        }
        return str.toString()
    }

    fun changeColor(packet: String) {
        val playerOgrine = getAccount().getBoutiquePoints() - Config.INSTANCE.PRIX_CHANGEMENT_COULEUR
        getAccount().setBoutiquePoints(playerOgrine)
        if(!packet.isEmpty())
        {
            val colores = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote("|")).split(packet.substring(3))
            setColors((colores[0]).toInt(), (colores[1]).toInt(), (colores[2]).toInt())
            refreshToMap()
            SocketManager.GAME_SEND_bV_CLOSE_PANEL(this)
        }
    }

    fun setColors(color1: Int, color2: Int, color3: Int) {
            var color1 = color1
            var color2 = color2
            var color3 = color3
        if (color1 < -1) {
            color1 = -1
        } else if (color1 > 16777215) {
            color1 = 16777215
        }
        if (color2 < -1) {
            color2 = -1
        } else if (color2 > 16777215) {
            color2 = 16777215
        }
        if (color3 < -1) {
            color3 = -1
        } else if (color3 > 16777215) {
            color3 = 16777215
        }
        this.color1 = color1
        this.color2 = color2
        this.color3 = color3
        Database.getStatics().playerData.UPDATE_PLAYER_COLORS(this)
    }

    fun changePlayerName(packet: String) {
        if (!packet.isEmpty()) {
            val playerOgrine = getAccount().getBoutiquePoints() - Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
            getAccount().setBoutiquePoints(playerOgrine)
            val params = java.util.regex.Pattern.compile(";").split(packet.substring(3))
            var nombre = params[0]
            /*int colorN = 0
            try {
                colorN = (params[1]).toInt()
                if (colorN > 16777215) {
                    colorN = 0
                }
            } catch (e: Exception) {
                return
            }
            if (nombre.equals(getName())) { // si tiene el mismo nombre y diferente color
                if (colorN == colorNombre) {
                    return
                }
            }*/
            nombre = nombreValido(nombre, false)
            if (nombre == null) {
                SocketManager.ENVIAR_AAE_ERROR_CREAR_PJ(this, "a")
                return
            }
            if (nombre.isEmpty()) {
                SocketManager.ENVIAR_AAE_ERROR_CREAR_PJ(this, "n")
                return
            }
            //_perso.colorNombre = colorN
            setName(nombre)
            SocketManager.ENVIAR_bn_CAMBIAR_NOMBRE_CONFIRMADO(this, nombre)
            refreshToMap()
            SocketManager.GAME_SEND_Im_PACKET(this, "1NAME_CHANGED;" + nombre)
        } else {
            //send(this, "bN" + this.colorNombre)
        }
    }

    fun get_guild(): Guild? {
        if (_guildMember == null)
            return null
        return _guildMember!!.guild
    }

    fun setTonique(id: Int, pos: Int, StatsToAdd: String) {
        if (getObjetByPos(pos) != null) {
            val guid = getObjetByPos(pos)!!.getGuid()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, guid)
            this.deleteItem(guid)
        }

        val template = World.world.getObjTemplate(id) ?: return
        val StatsString =  template.getStrTemplate() + "," + StatsToAdd
        val obj = template.createNewTonique(pos,StatsString)
        if (obj != null)
            if (this.addObjet(obj, false))
                World.world.addGameObject(obj,true)
        SocketManager.GAME_SEND_Im_PACKET(this, "021;" + 1 + "~" + id)
        this.getGameClient().onMovementItemClass(obj!!, pos)
        //this.equipItem(obj)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
        //SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
    }

    fun setToniqueEquilibrage(stats: Stats) {
        val obj = World.world.getObjTemplate(16268)!!.createNewToniqueEquilibrage(stats)
        if (obj != null)
            if (this.addObjet(obj, false))
                World.world.addGameObject(obj,true)
        //this.getGameClient().onMovementItemClass(obj, Constant.ITEM_POS_TONIQUE_EQUILIBRAGE)
        SocketManager.GAME_SEND_Ow_PACKET(this)
        SocketManager.GAME_SEND_STATS_PACKET(this)
        Database.getStatics().playerData.update(this)
    }

    fun removeAllsToniques() {
        for (i in Constant.ITEM_POS_TONIQUE_EQUILIBRAGE..Constant.ITEM_POS_TONIQUE9){
            this.removeTonique(i)
        }
    }

    fun removeTonique(pos: Int) {
        val obj = getObjetByPos(pos)
        if (obj != null) {
            //this.unEquipItem(pos)
            this.getGameClient().onMovementItemClass(obj, -1)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this, obj.getGuid())
            this.deleteItem(obj.getGuid())
            SocketManager.GAME_SEND_Im_PACKET(this, "022;" + 1 + "~" + obj.getTemplate().getId())
            SocketManager.GAME_SEND_STATS_PACKET(this)
            Database.getStatics().playerData.update(this)
            //SocketManager.GAME_SEND_ASK(this.getGameClient(), this)
        }
    }

    fun generateStatsTonique(fullMorph: MutableMap<String, String>): Stats {
        val statTonique = Stats()
        // Vida
        statTonique.equilibreStat(EffectConstant.STATS_ADD_VITA,EffectConstant.STATS_REM_VITA,this,fullMorph,"vie")
        // PA
        if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) == (fullMorph.get("pa"))!!.toInt()) {}
        else if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) > (fullMorph.get("pa"))!!.toInt()) {
            statTonique.addOneStat(EffectConstant.STATS_REM_PA3, getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) - (fullMorph.get("pa"))!!.toInt())
        } else {
            statTonique.addOneStat(EffectConstant.STATS_ADD_PA2, (fullMorph.get("pa"))!!.toInt() - getTotalStats().getEffect(EffectConstant.STATS_ADD_PA))
        }
        // PM
        if (getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) == (fullMorph.get("pm"))!!.toInt()) {}
        else if(getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) > (fullMorph.get("pm"))!!.toInt()) {
            statTonique.addOneStat(EffectConstant.STATS_REM_PM2, getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) - (fullMorph.get("pm"))!!.toInt())
        } else {
            statTonique.addOneStat(EffectConstant.STATS_ADD_PM2, (fullMorph.get("pm"))!!.toInt() - getTotalStats().getEffect(EffectConstant.STATS_ADD_PM))
        }
        // Sabiduría
        statTonique.equilibreStat(EffectConstant.STATS_ADD_SAGE,EffectConstant.STATS_REM_SAGE,this,fullMorph,"sagesse")
        // Fuerza
        statTonique.equilibreStat(EffectConstant.STATS_ADD_FORC,EffectConstant.STATS_REM_FORC,this,fullMorph,"terre")
        // Intel
        statTonique.equilibreStat(EffectConstant.STATS_ADD_INTE,EffectConstant.STATS_REM_INTE,this,fullMorph,"feu")
        // Suerte
        statTonique.equilibreStat(EffectConstant.STATS_ADD_CHAN,EffectConstant.STATS_REM_CHAN,this,fullMorph,"eau")
        // Agi
        statTonique.equilibreStat(EffectConstant.STATS_ADD_AGIL,EffectConstant.STATS_REM_AGIL,this,fullMorph,"air")
        // Ini
        statTonique.equilibreStat(EffectConstant.STATS_ADD_INIT,EffectConstant.STATS_REM_INIT,this,fullMorph,"initiative")
        // DO
        statTonique.equilibreStat(EffectConstant.STATS_ADD_DOMA,EffectConstant.STATS_REM_DOMA,this,fullMorph,"do")
        // % DO
        statTonique.equilibreStat(EffectConstant.STATS_ADD_PERDOM,EffectConstant.STATS_REM_PERDOM,this,fullMorph,"doper")
        // CreaInvo
        statTonique.equilibreStat(EffectConstant.STATS_CREATURE,EffectConstant.STATS_REM_INVO,this,fullMorph,"invo")
        // resiPerNEU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_NEU,EffectConstant.STATS_REM_RP_NEU,this,fullMorph,"resiNeu")
        // resiPerTER
        statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_TER,EffectConstant.STATS_REM_RP_TER,this,fullMorph,"resiTer")
        // resiPerFEU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_FEU,EffectConstant.STATS_REM_RP_FEU,this,fullMorph,"resiFeu")
        // resiPerEAU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_EAU,EffectConstant.STATS_REM_RP_EAU,this,fullMorph,"resiEau")
        // resiPerAIR
        statTonique.equilibreStat(EffectConstant.STATS_ADD_RP_AIR,EffectConstant.STATS_REM_RP_AIR,this,fullMorph,"resiAir")
        // resiFixNEU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_R_NEU,EffectConstant.STATS_REM_R_NEU,this,fullMorph,"rfixNeu")
        // resiFixTER
        statTonique.equilibreStat(EffectConstant.STATS_ADD_R_TER,EffectConstant.STATS_REM_R_TER,this,fullMorph,"rfixTer")
        // resiFixFEU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_R_FEU,EffectConstant.STATS_REM_R_FEU,this,fullMorph,"rfixFeu")
        // resiFixEAU
        statTonique.equilibreStat(EffectConstant.STATS_ADD_R_EAU,EffectConstant.STATS_REM_R_EAU,this,fullMorph,"rfixEau")
        // resiFixAIR
        statTonique.equilibreStat(EffectConstant.STATS_ADD_R_AIR,EffectConstant.STATS_REM_R_AIR,this,fullMorph,"rfixAir")
        // Curación
        statTonique.equilibreStat(EffectConstant.STATS_ADD_SOIN,EffectConstant.STATS_REM_SOIN,this,fullMorph,"soin")
        // CC
        statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
        // EC
        //statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
        // Créa invo
        //statTonique.equilibreStat(EffectConstant.STATS_ADD_CC,EffectConstant.STATS_REM_CC,this,fullMorph,"crit")
        // PO
        statTonique.equilibreStat(EffectConstant.STATS_ADD_PO,EffectConstant.STATS_REM_PO,this,fullMorph,"PO")
        // Renvoi Do
        statTonique.equilibreStat(EffectConstant.STATS_RETDOM,EffectConstant.STATS_REM_RENVOI,this,fullMorph,"renvoie")
        // Do Pieg
        statTonique.equilibreStat(EffectConstant.STATS_TRAPDOM,EffectConstant.STATS_REM_TRAPDOM,this,fullMorph,"dotrap")
        // %Do Pieg
        statTonique.equilibreStat(EffectConstant.STATS_TRAPPER,EffectConstant.STATS_REM_TRAPPER,this,fullMorph,"perdotrap")
        // %Do Pieg
        statTonique.equilibreStat(EffectConstant.STATS_ADD_PDOM,EffectConstant.STATS_REM_PDOM,this,fullMorph,"dophysique")
        // %Do Pieg
        //statTonique.equilibreStat(EffectConstant.STATS_ADD_MFLEE,EffectConstant.STATS_REM_MFLEE,this,fullMorph,"esPM")
        // %Do Pieg
        //statTonique.equilibreStat(EffectConstant!!.STATS_ADD_AFLEE,EffectConstant.STATS_REM_AFLEE,this,fullMorph,"esPA")
        this.initiative = (fullMorph.get("initiative"))!!.toInt()
        return statTonique
    }

    fun getAllToniqueID(): ArrayList<Int> {
        val tableTonic: ArrayList<Int> = ArrayList()
        for (i in Constant.ITEM_POS_TONIQUE1..Constant.ITEM_POS_TONIQUE9) {
            val Obj = this.getObjetByPos(i)
            if(Obj != null)
                tableTonic.add(Obj.getTemplate().getId())
        }
        return tableTonic
    }

    fun getWrPacket(palier: Int): String {

        var packet = ""
        try {
            val WrData = StringBuilder()
            WrData.append("wr")
            val tonics0 = Formulas.getRandomsInt(Constant.TONIQUE1, 7)
            val tonics1 = Formulas.getRandomsInt(Constant.TONIQUE2, 7)
            val classeid = Constant.getClasseByMorphWeapon(this.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())
            val tonics2spell = Constant.getToniques3byclasse(classeid)
            val tonics2final: ArrayList<Int> = ArrayList()
            val tonics2toIgnore = this.getAllToniqueID()
            for (tonicid in tonics2spell) {
                if (!tonics2toIgnore.contains(tonicid)) {
                    tonics2final.add(tonicid)
                }
            }
            val tonics2nospell: ArrayList<Int> = ArrayList()
            tonics2nospell.add(16024)
            tonics2nospell.add(16025)
            tonics2nospell.add(16026)
            tonics2final.addAll(tonics2nospell)
            val nombresAleatoires = IntArray(tonics2final.size)
            var k = 0
            for (id in tonics2final) {
                nombresAleatoires[k] = id
                k++
            }

            val tonics2 = Formulas.getRandomsInt( nombresAleatoires, 7)
            var tonic0 = 0
            var tonic1 = 0
            var tonic2 = 0
            for (i in 0 until tonics0.size) {
                if (i == 0 || i == tonics0.size - 1) {
                    WrData.append((tonics0[i]).toString()+ ";")
                    if (tonic0 == 0) {
                        tonic0 = tonics0[i]
                    }
                } else {
                    WrData.append((tonics0[i]).toString()+ ",")
                }
            }
            WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
            for (i in 0 until tonics1.size) {
                if (i == 0 || i == tonics1.size - 1) {
                    WrData.append((tonics1[i]).toString()+ ";")
                    if (tonic1 == 0) {
                        tonic1 = tonics1[i]
                    }
                } else {
                    WrData.append((tonics1[i]).toString()+ ",")
                }
            }
            WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
            for (i in 0 until tonics2.size) {
                if (i == 0 || i == tonics2.size - 1) {
                    WrData.append((tonics2[i]).toString()+ ";")
                    if (tonic2 == 0) {
                        tonic2 = tonics2[i]
                    }
                } else {
                    WrData.append((tonics2[i]).toString()+ ",")
                }
            }
            WrData.append(Constant.getStatStringbyPalier(palier+1) + "|")
            WrData.append((palier).toString()+ "|")
            WrData.append("10;20;40;60;90;120;160;200;250;300")
            packet = WrData.toString()
            this.LastTonicProposed[0] =tonic0
            this.LastTonicProposed[1] =tonic1
            this.LastTonicProposed[2] =tonic2
            this.lastTonicPacket = packet
        }
        catch (e: Exception){
            log.info(e.toString())
        }
        return packet
    }

    fun removeItemClasseSpell(spell: Int) {
        if (objectsClassSpell.containsKey(spell)) {
            objectsClassSpell.remove(spell)
        }
    }

    fun refreshItemClasseSpell(spell: Int, effect: Int, modif: Int) {
        if (!objectsClassSpell.containsKey(spell)) {
            //objectsClassSpell.put(spell, World.Couple<Int, Integer>(effect, modif))
            val newMap: HashMap<Int, Int> = HashMap()
            newMap.put(effect, modif)
            objectsClassSpell.put(spell, newMap)
        }
        else
        {
            val map = objectsClassSpell.get(spell)
            if(map!!.containsKey(effect))
            {
                //int newValue = map.get(effect) + modif
                map.remove(effect)
                //map.put(effect, newValue)
                map.put(effect, modif)
            }
            else
            {
                map.put(effect, modif)
            }

            objectsClassSpell.remove(spell)
            objectsClassSpell.put(spell, map)
        }
    }

    fun addItemClasseSpell(spell: Int, effect: Int, modif: Int) {
        if (!objectsClassSpell.containsKey(spell)) {
            //objectsClassSpell.put(spell, World.Couple<Int, Integer>(effect, modif))
            val newMap: HashMap<Int, Int> = HashMap()
            newMap.put(effect, modif)
            objectsClassSpell.put(spell, newMap)
        }
        else
        {
            val map = objectsClassSpell.get(spell)
            if(map!!.containsKey(effect))
            {
                val newValue = map.get(effect)!! + modif
                map.remove(effect)
                map.put(effect, newValue)
            }
            else
            {
                map.put(effect, modif)
            }

            objectsClassSpell.remove(spell)
            objectsClassSpell.put(spell, map)
        }
    }

    fun removeSpellEffectofObject(exObj: GameObject) {
        val stats = java.util.regex.Pattern.compile(",").split(exObj.getTemplate().getStrTemplate())
        for (stat in stats) {
            val `val` = java.util.regex.Pattern.compile("#").split(stat)
            try {
                val idStat = `val`[0].toInt(16)
                val idSpell = `val`[1].toInt(16)
                if (EffectConstant.IS_SPELL_BOOST_EFFECT(idStat)){
                    val modifi =(idStat).toString()+ ";" + idSpell+ ";0"
                    SocketManager.SEND_SB_SPELL_BOOST(this, modifi)
                    this.removeObjectClassSpell(idSpell)
                }

            }
            catch (e: Exception){
                continue
            }
        }
    }

    fun getCAC(): GameObject {
        val CAC: GameObject? = null
        for (Obj in this.getEquippedObjects()) {
            if(Obj.getPosition() == 1)
                return Obj
        }
        return CAC!!
    }

    // Kotlin propiedad bridges for .x syntax se Java-style accessors
    val prestigeStats: Stats
        @JvmName("getPrestigeStats\$bridge")
        get() = getPrestigeStats()

    val inventoryShortcuts: MutableMap<Int, Long>
        @JvmName("getInventoryShortcuts\$bridge")
        get() = getInventoryShortcuts()

    val slaves: MutableList<Player>
        @JvmName("getSlaves\$bridge")
        get() = getSlaves()

    var slaveLeader: Player?
        @JvmName("getSlaveLeader\$bridge")
        get() = getSlaveLeader()
        @JvmName("setSlaveLeader\$bridge")
        set(v) { setSlaveLeader(v) }

    val isCraftingType: ArrayList<Int>
        @JvmName("getIsCraftingType\$bridge")
        get() = getIsCraftingType()

    val allCompagnons: ArrayList<Player>
        @JvmName("getAllCompagnons\$bridge")
        get() = getAllCompagnons()

    var allTitle: String?
        @JvmName("getAllTitle\$bridge")
        get() = getAllTitle()
        @JvmName("setAllTitle\$bridge")
        set(v) { if (v != null) setAllTitle(v) } // sin escritores; null no tiene título que añadir

    val savePosition: String
        @JvmName("getSavePosition\$bridge")
        get() = getSavePosition()

    val guild: Guild?
        @JvmName("getGuild\$bridge")
        get() = getGuild()

    val morphMode: Boolean
        @JvmName("getMorphMode\$bridge")
        get() = getMorphMode()

    var morphId: Int
        @JvmName("getMorphId\$bridge")
        get() = getMorphId()
        @JvmName("setMorphId\$bridge")
        set(v) { setMorphId(v) }

    val gMStuffString: String
        @JvmName("getGMStuffString\$bridge")
        get() = getGMStuffString()

    val asPacket: String
        @JvmName("getAsPacket\$bridge")
        get() = getAsPacket()

    val grade: Int
        @JvmName("getGrade\$bridge")
        get() = getGrade()

    val stuffStats: Stats
        @JvmName("getStuffStats\$bridge")
        get() = getStuffStats()

    val buffsStats: Stats
        @JvmName("getBuffsStats\$bridge")
        get() = getBuffsStats()

    val totalStats: Stats
        @JvmName("getTotalStats\$bridge")
        get() = getTotalStats()

    val donsStats: Stats
        @JvmName("getDonsStats\$bridge")
        get() = getDonsStats()

    val totalStatsWithoutFightBuffs: Stats
        @JvmName("getTotalStatsWithoutFightBuffs\$bridge")
        get() = getTotalStatsWithoutFightBuffs()

    val podUsed: Int
        @JvmName("getPodUsed\$bridge")
        get() = getPodUsed()

    val maxPod: Int
        @JvmName("getMaxPod\$bridge")
        get() = getMaxPod()

    val items: MutableMap<Long, GameObject>
        @JvmName("getItems\$bridge")
        get() = getItems()

    val displayedNativeXp: Long
        @JvmName("getDisplayedNativeXp\$bridge")
        get() = getDisplayedNativeXp()

    var invitation: Int
        @JvmName("getInvitation\$bridge")
        get() = getInvitation()
        @JvmName("setInvitation\$bridge")
        set(v) { setInvitation(v) }

    val bankCost: Int
        @JvmName("getBankCost\$bridge")
        get() = getBankCost()

    var bankKamas: Long
        @JvmName("getBankKamas\$bridge")
        get() = getBankKamas()
        @JvmName("setBankKamas\$bridge")
        set(v) { setBankKamas(v) }

    val jobs: ArrayList<Job>?
        @JvmName("getJobs\$bridge")
        get() = getJobs()

    val metiers: MutableMap<Int, JobStat>
        @JvmName("getMetiers\$bridge")
        get() = getMetiers()

    val mountXpGive: Int
        @JvmName("getMountXpGive\$bridge")
        get() = getMountXpGive()

    var mount: Mount?
        @JvmName("getMount\$bridge")
        get() = getMount()
        @JvmName("setMount\$bridge")
        set(v) { setMount(v) }

    var deshonor: Int
        @JvmName("getDeshonor\$bridge")
        get() = getDeshonor()
        @JvmName("setDeshonor\$bridge")
        set(v) { setDeshonor(v) }

    var aLvl: Int
        @JvmName("getALvl\$bridge")
        get() = getALvl()
        @JvmName("setALvl\$bridge")
        set(v) { setALvl(v) }

    var guildMember: GuildMember?
        @JvmName("getGuildMember\$bridge")
        get() = getGuildMember()
        @JvmName("setGuildMember\$bridge")
        set(v) { setGuildMember(v) }

    val accID: Int
        @JvmName("getAccID\$bridge")
        get() = getAccID()

    val equippedObjects: MutableList<GameObject>
        @JvmName("getEquippedObjects\$bridge")
        get() = getEquippedObjects()

    val fragmentObject: MutableList<GameObject>
        @JvmName("getFragmentObject\$bridge")
        get() = getFragmentObject()

    val parcheminMetierObject: MutableList<GameObject>
        @JvmName("getParcheminMetierObject\$bridge")
        get() = getParcheminMetierObject()

    val deathInformation: String
        @JvmName("getDeathInformation\$bridge")
        get() = getDeathInformation()

    val storeItems: MutableMap<Long, Int>
        @JvmName("getStoreItems\$bridge")
        get() = getStoreItems()

    var speed: Int
        @JvmName("getSpeed\$bridge")
        get() = getSpeed()
        @JvmName("setSpeed\$bridge")
        set(v) { setSpeed(v) }

    var metierPublic: Boolean
        @JvmName("getMetierPublic\$bridge")
        get() = getMetierPublic()
        @JvmName("setMetierPublic\$bridge")
        set(v) { setMetierPublic(v) }

    var livreArtisant: Boolean
        @JvmName("getLivreArtisant\$bridge")
        get() = getLivreArtisant()
        @JvmName("setLivreArtisant\$bridge")
        set(v) { setLivreArtisant(v) }

    var gameAction: GameAction?
        @JvmName("getGameAction\$bridge")
        get() = getGameAction()
        @JvmName("setGameAction\$bridge")
        set(v) { setGameAction(v) }

    val alignMap: Int
        @JvmName("getAlignMap\$bridge")
        get() = getAlignMap()

    var blockMovement: Boolean
        @JvmName("getBlockMovement\$bridge")
        get() = getBlockMovement()
        @JvmName("setBlockMovement\$bridge")
        set(v) { setBlockMovement(v) }

    val gameClient: GameClient
        @JvmName("getGameClient\$bridge")
        get() = getGameClient()

    val questPerso: MutableMap<Int, QuestPlayer>
        @JvmName("getQuestPerso\$bridge")
        get() = getQuestPerso()

    val questGmPacket: String
        @JvmName("getQuestGmPacket\$bridge")
        get() = getQuestGmPacket()

    var inHouse: House?
        @JvmName("getInHouse\$bridge")
        get() = getInHouse()
        @JvmName("setInHouse\$bridge")
        set(v) { setInHouse(v) }

    var isOnDialogAction: Int
        @JvmName("getIsOnDialogAction\$bridge")
        get() = getIsOnDialogAction()
        @JvmName("setIsOnDialogAction\$bridge")
        set(v) { setIsOnDialogAction(v) }

    var curJobAction: Any?
        @JvmName("getCurJobAction\$bridge")
        get() = getCurJobAction()
        @JvmName("setCurJobAction\$bridge")
        set(v) { setCurJobAction(v as JobAction) }

    val prospection: Int
        @JvmName("getProspection\$bridge")
        get() = getProspection()

    val allToniqueID: ArrayList<Int>
        @JvmName("getAllToniqueID\$bridge")
        get() = getAllToniqueID()

    val cAC: GameObject
        @JvmName("getCAC\$bridge")
        get() = getCAC()
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

