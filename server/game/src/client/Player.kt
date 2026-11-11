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
    // Upstream 1.14.8 (Player.java:721-725): SQL IDs are allocated by MAX(id)+1. Serialize this existing
    // factory, and stop new allocations after an uncertain starter commit until restart/reconciliation.
    // (@Synchronized en el companion toma su monitor, no Player.class: la exclusión entre llamadas es la misma.)
    private var runicCreationUncertain = false
    @JvmStatic
    @Synchronized
    fun CREATE_PERSONNAGE(name: String, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int, compte: Account): Player? {
        if (runicCreationUncertain) return null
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
                "", "", 100, "",(if (startMap != 0) (startMap).toShort() else Constant.getStartMap(ModernClassRegistry.getVisualFallbackClassId(classe))).toString()+ "," + if (startCell != 0) (startCell).toShort() else Constant.getStartCell(ModernClassRegistry.getVisualFallbackClassId(classe)), "", 0, -1, 0, 0, 0, z, 0, 0, "0;0", "",if (Config.INSTANCE.ALL_EMOTE) "0;1;2;3;4;5;6;7;8;9;10;11;12;13;14;15;16;17;18;19;20;21" else "0", 0, true, "118,0;119,0;123,0;124,0;125,0;126,0", 0, false, "0,0,0,0", (0).toByte(), 0, 0)
        perso.emotes.add(1)
        job.DemonisJobs.ensureAll(perso)
        perso._sorts = Constant.getStartSorts(classe)
        for (a in 1..perso.getLevel())
            Constant.onLevelUpSpells(perso, a)
        perso._sortsPlaces = Constant.getStartSortsPlaces(classe)
        SocketManager.GAME_SEND_WELCOME(perso)
        // Upstream 1.14.8 (Player.java:760-777): bouclier runique de inicio en la misma transacción.
        if (feature.runeshield.RuneShieldSystem.config().enabled && feature.runeshield.RuneShieldSystem.config().starterEnabled) {
            val starter = feature.runeshield.RuneShieldSystem.createStarter(World.world.getObjTemplate(feature.runeshield.RuneShieldConfig.TEMPLATE_ID))
            feature.frigost.quests.QuestPersistenceFence.exclusive().use {
                val outcome = Database.getStatics().playerData.addWithRunicStarter(perso, starter)
                if (outcome == feature.runeshield.RuneShieldTransaction.Outcome.REFUSED) return null
                if (outcome == feature.runeshield.RuneShieldTransaction.Outcome.UNCERTAIN) {
                    runicCreationUncertain = true
                    feature.frigost.quests.QuestPersistenceFence.begin(perso.getId(), listOf(starter.getGuid()))
                    return null
                }
                try {
                    check(perso.addObjet(starter, false)) { "Starter memory insertion refused" }
                    World.world.addGameObjectInWorld(starter) // Already inserted by the atomic transaction.
                } catch (publication: RuntimeException) {
                    runicCreationUncertain = true
                    feature.frigost.quests.QuestPersistenceFence.begin(perso.getId(), listOf(starter.getGuid()))
                    throw publication
                }
            }
        } else if (!Database.getStatics().playerData.add(perso)) return null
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
            alvl = P.getWingGrade()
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
    fun _hashedPositionToHex(c: Char?): String {
        if (c == null) return "_"
        val ch = (c)
        var idx = -1
        for (i in 0 until common.CryptManager.HASH.size) {
            if (common.CryptManager.HASH[i] == ch) { idx = i; break; }
        }
        if (idx < 1 || idx > 31) return "_" // fuera de alcance visible
        return java.lang.Integer.toHexString(idx)
    }

    // Upstream 1.14.8 (Player.java:2712-2714).
    @JvmStatic
    fun powerAura(level: Int, size: Int): Int = if (size <= 0 || level < 100) 0 else (if (level >= 200) 2 else 1)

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
    @JvmField var _curJobAction: JobAction? = null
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
    @JvmField var classeinit: Classe? = null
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
    @JvmField var _spellPts = 0
    @JvmField var _capital = 0
    @JvmField var _size = 0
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
    @JvmField var _deshonor = 0
    @JvmField var _honor = 0
    @JvmField var _showWings = false
    @JvmField var _aLvl = 0
    @JvmField var _guildMember: GuildMember? = null
    @JvmField var _showFriendConnection = false
    @JvmField var _canaux: String? = null
    @JvmField var fight: Fight? = null
    @JvmField var away = false
    @JvmField var curMap: GameMap? = null
    @JvmField var curCell: GameCase? = null
    @JvmField var ready = false
    @JvmField var isOnline = false
    @JvmField var party: Party? = null
    @JvmField var duelId = -1
    @JvmField val buffs: MutableMap<Int, Effect> = HashMap()
    @JvmField var objects: MutableMap<Long, GameObject> = HashMap()
    @JvmField var _savePos: String? = null
    @JvmField var _emoteActive = 0
    private var savestat = 0
    @JvmField var _curHouse: House? = null
    //Invitation
    @JvmField var _inviting = 0
    private val craftingType: ArrayList<Int> = ArrayList()
    @JvmField val _metiers: MutableMap<Int, JobStat> = java.util.TreeMap()
    //Cercado
    //Montura
    @JvmField var _mount: Mount? = null
    private var _mountXpGive = 0
    @JvmField var _onMount = false
    //Zaap
    @JvmField var _zaaps: ArrayList<Short> = ArrayList()
    //Hechizo
    @JvmField var _sorts: MutableMap<Int, SpellGrade> = HashMap()
    @JvmField var _sortsPlaces: MutableMap<Int, Char> = HashMap()
    //Inventario shortcut bar (1.43.7) : posición → objeto GUID
    @JvmField var _inventoryShortcuts: MutableMap<Int, Long> = HashMap()
    //Título
    // Upstream 1.14.8 (Player.java:247): el título es un entero, no un byte.
    private var _title = 0
    //Matrimonio
    @JvmField var wife = 0
    private var _isOK = 0
    //Fantome
    @JvmField var isGhost = false
    private var _Speed = 0
    //Mercader
    private var _seeSeller = false
    @JvmField val _storeItems: MutableMap<Long, Int> = HashMap()
    //<ObjID, Precio>
    //Metier
    private var _metierPublic = false
    @JvmField var _livreArti = false
    //Pelea fin
    private var hasEndFight = -1
    @JvmField var endFightAction: Action? = null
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
    @JvmField var _spec = false
    //Traque
    private var _traqued: Stalk? = null
    @JvmField var doAction = false
    //FullMorph Stats
    @JvmField var _morphMode = false
    // DEMONIS_GLADIA_1854 : surcouche de ejecuta, jamás un objeto equipado real.
    @JvmField var gladiaRun: feature.gladiatrool.GladiaState.Run? = null
    @JvmField var gladiaStats: Stats? = null
    @JvmField var _morphId = 0
    @JvmField val _saveSorts: MutableMap<Int, SpellGrade> = HashMap()
    @JvmField val _saveSortsPlaces: MutableMap<Int, Char> = HashMap()
    // DEMONIS_R47_SOURCE_SPELL_PERSISTENCE
    // Los Ids fuente bloqueados no su inyectados en el runtime Retro, pero su slot queda conservado para la persistance DB.
    @JvmField var _modernSourceSpellPlaces: MutableMap<Int, Char> = HashMap()
    @JvmField var _saveSpellPts = 0
    @JvmField var pa = 0
    @JvmField var pm = 0
    @JvmField var vitalite = 0
    @JvmField var sagesse = 0
    @JvmField var terre = 0
    @JvmField var feu = 0
    @JvmField var eau = 0
    @JvmField var air = 0
    @JvmField var initiative = 0
    @JvmField var useStats = false
    @JvmField var useCac = true
    @JvmField var useInventory = true
    // Other ?
    private var oldMap = 0.toShort()
    private var oldCell = 0
    @JvmField var _allTitle: String? = null
    private var isBlocked = false
    @JvmField var action = -1
    //Regen hp
    @JvmField var sitted = false
    @JvmField var regenRate = 500
    @JvmField var regenTime = -1L
    //-1 quiere decir que la nadie  nunca es conecta
    @JvmField var isInPrivateArea = false
    @JvmField var start: Start? = null
    @JvmField var groupe: Group? = null
    private var isInvisible = false
    @JvmField val questList: MutableMap<Int, QuestPlayer> = HashMap()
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
    @JvmField var dead = 0.toByte()
    /** Heroic **/
    @JvmField var deadType = 0.toByte()
    @JvmField var deadTime = 0L
    @JvmField var killByTypeId = 0L
    @JvmField var totalKills = 0L
    @JvmField var exchangeAction: ExchangeAction<*>? = null

    constructor(id: Int, name: String, groupe: Int, sexe: Int, classe: Int, color1: Int, color2: Int, color3: Int, kamas: Long, pts: Int, _capital: Int, energy: Int, level: Int, exp: Long, _size: Int, _gfxid: Int, alignement: Byte, account: Int, stats: MutableMap<Int, Int>, seeFriend: Byte, seeAlign: Byte, seeSeller: Byte, canaux: String, map: Short, cell: Int, stuff: String, storeObjets: String, pdvPer: Int, spells: String, savePos: String, jobs: String, mountXp: Int, mount: Int, honor: Int, deshonor: Int, alvl: Int, z: String, title: Int, wifeGuid: Int, morphMode: String, allTitle: String?, emotes: String, prison: Long, isNew: Boolean, parcho: String, timeDeblo: Long, noall: Boolean, deadInformation: String, needRestat: Byte, totalKills: Long, isParcho: Int) {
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

    fun getGladiaRun(): feature.gladiatrool.GladiaState.Run { return gladiaRun!! }

    fun isGladiaRun(): Boolean { return gladiaRun != null; }

    fun persistedGfx(): Int { return if (gladiaRun == null) gfxId else gladiaRun!!.normal.gfx;}

    fun persistedHpPercent(): Int { return if (gladiaRun == null) get_pdvper() else (gladiaRun!!.normal.extra["hpPercent"]!!).toInt();}

    fun persistedMorph(): String { return if (gladiaRun == null) (if (_morphMode) 1 else 0).toString() + ";" + _morphId else "0;0";}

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

    fun getDoAction(): Boolean {
        return doAction
    }

    fun setDoAction(b: Boolean) {
        doAction = b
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

    fun getMorphMode(): Boolean {
        return _morphMode
    }

    fun getMorphId(): Int {
        return _morphId
    }

    fun setMorphId(id: Int) {
        this._morphId = id
    }

    fun isMorph(): Boolean {
        return (this.gfxId != (ModernClassRegistry.getPlayerGfxId(this.getClasse(), this.getSexe())))
    }

    fun canCac(): Boolean {
        return this.useCac
    }

    fun removeFromDDB() {
        Database.getStatics().playerData.delete(this)
    }

    fun SetSeeFriendOnline(bool: Boolean) {
        _showFriendConnection = bool
    }

    fun parseToOa(): String {
        return "Oa"  + this.getId() + "|"+ getGMStuffString() 
    }

    fun emoteActive(): Int {
        return _emoteActive
    }

    fun setEmoteActive(emoteActive: Int) {
        this._emoteActive = emoteActive
    }

    fun get_orientation(): Int {
        return _orientation
    }

    fun set_orientation(_orientation: Int) {
        this._orientation = _orientation
    }

    fun get_align(): Byte {
        return (_align).toByte()
    }

    fun isMuted(): Boolean {
        return account!!.isMuted()
    }

    fun getItems(): MutableMap<Long, GameObject> {
        return objects
    }

    fun hasItemGuid(guid: Long): Boolean {
        return objects.get(guid) != null && objects.get(guid)!!.getQuantity() > 0
    }

    fun stringExperience(c: String): String {
return (World.world.getPersoXpMin(this.level)).toString()+ c + getDisplayedNativeXp() + c + World.world.getPersoXpMax(this.level)
    }

    fun getDisplayedNativeXp(): Long {
return if (level >= 200) World.world.getPersoXpMin(200) else exp
    }

    fun unlearnJob(m: Int) {
        if (isOnline) sendMessage("Todos los oficios son permanentes en Demonis ; ningún olvido es necesario.")
    }

    fun hasEquiped(id: Int): Boolean {
        return hasEquipedExcept(id, -1L)
    }

    fun getInvitation(): Int {
        return _inviting
    }

    fun setInvitation(target: Int) {
        _inviting = target
    }

    fun getBankKamas(): Long {

        return account!!.bankKamas
    }

    fun addCapital(pts: Int) {
        _capital += pts
    }

    fun setCaptial(pts: Int) {
        _capital = pts
    }

    fun fullPDV() {
        this.setPdv(this.getMaxPdv())
        SocketManager.GAME_SEND_STATS_PACKET(this)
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

    fun canAggro(): Boolean {
        return canAggro
    }

    fun setCanAggro(canAggro: Boolean) {
        this.canAggro = canAggro
    }

    fun isOnMount(): Boolean {
        return _onMount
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

    fun removeChanel(chan: String) {
        _canaux = _canaux!!.replace(chan, "")
        SocketManager.GAME_SEND_cC_PACKET(this, '-', chan)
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

    fun getGuildMember(): GuildMember? {
        return game.world.World.uncheckedCast(_guildMember)
    }

    fun setGuildMember(_guild: GuildMember?) {
        this._guildMember = _guild
    }

    fun getAccID(): Int {
        return _accID
    }

    fun verifOtomaiZaap(): Boolean {
        return Config.INSTANCE.ALL_ZAAP || !(this.getCurMap().getId().toInt() == 10643 || this.getCurMap().getId().toInt() == 11210) || common.ConditionParser.validConditions(this, "QT=231") && common.ConditionParser.validConditions(this, "QT=232")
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

    fun get_title(): Int {
        return _title
    }

    fun set_title(i: Int) {
        _title = i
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

    /** Fin heroic **/
    fun isGhost(): Boolean {
        return this.isGhost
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

    //region Objetos class
    fun getObjectsClassSpell(): MutableMap<Int, HashMap<Int, Int>> {
        return objectsClassSpell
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

    /** Lectura nula segura para quien necesita el `getGameAction() == null` de Java (FrigostExploration, sprint S07). */
    fun getGameActionOrNull(): GameAction? = _gameAction

    fun setGameAction(Action: GameAction?) {
        _gameAction = Action
    }

    fun getEmotes(): MutableList<Int> {
        return emotes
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

    fun addQuestPerso(qPerso: QuestPlayer) {
        questList.put(qPerso.id, qPerso)
    }

    fun delQuestPerso(key: Int) {
        this.questList.remove(key)
    }

    fun getQuestPerso(): MutableMap<Int, QuestPlayer> {
        return questList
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

    fun setCurJobAction(JA: JobAction?) {
        this._curJobAction = JA
    }

    fun getCurJobAction(): JobAction? {
        return game.world.World.uncheckedCast(this._curJobAction)
    }

    fun cancelHarvest() {
        if (this._curJobAction != null && getGameClient() != null)
            getGameClient().cancelHarvest()
    }

    fun cancelFightCells() {
        SocketManager.send(this, "GZB"+ "")
    }

    fun getProspection(): Int {
        return (getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) + Math.round(((getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN) - getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10).toDouble())).toInt()
    }

    fun get_guild(): Guild? {
        if (_guildMember == null)
            return null
        return _guildMember!!.guild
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

