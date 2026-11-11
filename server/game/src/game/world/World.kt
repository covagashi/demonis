/*
Versión: 1.0.121-r44
Author: Demonis contributor
Script/File: World.java
Descripción: Inicializa y mantiene el mundo Game, con las operaciones Web conditionnées al modo Azuriom.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package game.world
import area.Area
import area.SubArea
import area.map.GameMap
import area.map.entity.*
import area.map.entity.InteractiveObject.InteractiveObjectTemplate
import area.map.labyrinth.Gladiatrool
import area.map.labyrinth.Hotomani
import area.map.labyrinth.Minotoror
import area.map.labyrinth.PigDragon
import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import client.Account
import client.AccountWeb
import client.Classe
import client.Player
import client.other.Stats
import command.AzuriomCommands
import command.administration.Command
import command.administration.Group
import common.*
import database.Database
import entity.Collector
import entity.Prism
import entity.monster.Monster
import entity.mount.Mount
import entity.npc.NpcAnswer
import entity.npc.NpcQuestion
import entity.npc.NpcTemplate
import entity.pet.Pet
import entity.pet.PetEntry
import exchange.transfer.DataQueue
import fight.spells.*
import game.GameClient
import game.GameServer
import game.scheduler.entity.WorldPub
import guild.Guild
import guild.GuildMember
import hdv.Hdv
import hdv.HdvEntry
import job.Job
import kernel.*
import `object`.GameObject
import `object`.ObjectSet
import `object`.ObjectTemplate
import `object`.entity.Fragment
import `object`.entity.SoulStone
import org.apache.commons.lang3.ArrayUtils
import org.slf4j.LoggerFactory
import other.DiscordBot
import other.QuickSets
import other.Titre
import quest.Quest
import quest.QuestObjectif
import quest.QuestPlayer
import quest.QuestStep
import util.TimerWaiter
import util.lang.Lang
import javax.security.auth.login.LoginException
import javax.swing.Timer
import java.awt.event.ActionEvent
import java.awt.event.ActionListener
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.sql.Timestamp
import java.text.SimpleDateFormat
import java.time.*
import java.time.temporal.ChronoUnit
import java.util.*
import java.util.Map.Entry
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit
import java.util.stream.Collectors
import client.getGrade

private val log = LoggerFactory.getLogger("game.world.World")

class World {
    companion object {
        @JvmStatic
        fun sendWebhookMessage(webhookUrl: String, message: String, player: Player) {
            try {
                if(Config.INSTANCE.DISCORD_WH) {
                    if(!webhookUrl.isEmpty()) {
                        val url = URL(webhookUrl)
                        val connection = url.openConnection() as HttpURLConnection
                        connection.setRequestMethod("POST")
                        connection.setRequestProperty("Content-Type", "application/json")
                        connection.setDoOutput(true)
                        connection.addRequestProperty("User-Agent", "Demonis Webhook 1.0")
                        val jsonMessage = "{\"content\":\"" + "Cuenta '" + player.getAccount().name + "' **("+player.getAccount().id+")** - Jugador '" + player.getName() + "' **(" +player.getId()+ ")** : " +  message + "\"}"
                        connection.getOutputStream().use { os ->
                            val input = jsonMessage.toByteArray(charset("utf-8"))
                            os.write(input, 0, input.size)
                        }

                        val responseCode = connection.getResponseCode()
                        if (responseCode != 204) {
                            if (Logging.USE_LOG) {
                                Logging.getInstance().write("WebHookFail", message + " | Webhook Response Code:" + responseCode)
                            }
                        }
                        connection.disconnect()
                    }
                }
            } catch (e: Exception) {
                log.error("Error en sendWebhookMessage", e)
            }
        }
        @JvmStatic
        fun sendWebhookInformations(webhookUrl: String, message: String, player: Player) {
            try {
                if(Config.INSTANCE.DISCORD_WH) {
                    if(!webhookUrl.isEmpty()) {
                        val url = URL(webhookUrl)
                        val connection = url.openConnection() as HttpURLConnection
                        connection.setRequestMethod("POST")
                        connection.setRequestProperty("Content-Type", "application/json")
                        connection.setDoOutput(true)
                        connection.addRequestProperty("User-Agent", "Demonis Webhook 1.0")
                        val jsonMessage = "{\"content\":\"" + "**" + player.getName() + "** : " +  message + "\"}"
                        connection.getOutputStream().use { os ->
                            val input = jsonMessage.toByteArray(charset("utf-8"))
                            os.write(input, 0, input.size)
                        }

                        val responseCode = connection.getResponseCode()
                        if (responseCode != 204) {
                            if (Logging.USE_LOG) {
                                Logging.getInstance().write("WebHookFail", message + " | Webhook Response Code:" + responseCode)
                            }
                        }
                        connection.disconnect()
                    }
                }
            } catch (e: Exception) {
                log.error("Error en sendWebhookInformations", e)
            }
        }
        @JvmStatic
        fun sendWebhookInformationsServeur(message: String) {
            try {
                if(Config.INSTANCE.DISCORD_WH) {
                    if(!Config.INSTANCE.DISCORD_CHANNEL_INFO.isNullOrEmpty()) {
                        val url = URL(Config.INSTANCE.DISCORD_CHANNEL_INFO!!)
                        val connection = url.openConnection() as HttpURLConnection
                        connection.setRequestMethod("POST")
                        connection.setRequestProperty("Content-Type", "application/json")
                        connection.setDoOutput(true)
                        connection.addRequestProperty("User-Agent", "Demonis Webhook 1.0")
                        val jsonMessage = "{\"content\":\"" + "**" + Config.INSTANCE.SERVER_NAME + "** : " +  message + "\"}"
                        connection.getOutputStream().use { os ->
                            val input = jsonMessage.toByteArray(charset("utf-8"))
                            os.write(input, 0, input.size)
                        }

                        val responseCode = connection.getResponseCode()
                        if (responseCode != 204) {
                            if (Logging.USE_LOG) {
                                Logging.getInstance().write("WebHookFail", message + " | Webhook Response Code:" + responseCode)
                            }
                        }
                        connection.disconnect()
                    }
                }
            } catch (e: Exception) {
                log.error("Error en sendWebhookInformationsServeur", e)
            }
        }
        @JvmField
        val world = World()

        @Suppress("UNCHECKED_CAST")
        fun <T> uncheckedCast(v: Any?): T = v as T
    }

    

    @JvmField var logger = (LoggerFactory.getLogger(World::class.java) as Logger)


    private val accounts: MutableMap<Int, Account> = HashMap()
    private val accountsWeb: MutableMap<Int, AccountWeb> = HashMap()
    private val players: MutableMap<Int, Player> = HashMap()
    private val maps: MutableMap<Short, GameMap> = HashMap()
    private val objects: MutableMap<Long, GameObject> = ConcurrentHashMap()

    private val experiences: MutableMap<Int, ExpLevel> = HashMap()
    private val spells: MutableMap<Int, Spell> = HashMap()
    private val spellstriggers: MutableMap<Int, EffectTrigger> = HashMap()
    private val spellsgrades: MutableMap<String, SpellGrade> = HashMap()
    private var spellseffects: MutableMap<Int, Effect> = HashMap()
    private val ObjTemplates: MutableMap<Int, ObjectTemplate> = HashMap()
    private val MobTemplates: MutableMap<Int, Monster> = HashMap()
    private val npcsTemplate: MutableMap<Int, NpcTemplate> = HashMap()
    private val questions: MutableMap<Int, NpcQuestion> = HashMap()
    @JvmField var answers: MutableMap<Int, NpcAnswer> = HashMap()
    private val IOTemplate: MutableMap<Int, InteractiveObjectTemplate> = HashMap()
    private val Dragodindes: MutableMap<Int, Mount> = HashMap()
    private val areas: MutableMap<Int, Area> = HashMap()
    private val subAreas: MutableMap<Int, SubArea> = HashMap()
    private val Jobs: MutableMap<Int, Job> = HashMap()
    private val Crafts: MutableMap<Int, ArrayList<Couple<Int, Int>>> = HashMap()
    private val ItemSets: MutableMap<Int, ObjectSet> = HashMap()
    private val titres: MutableMap<Int, Titre> = HashMap()
    private val QuickSets: MutableMap<Int, QuickSets> = HashMap()
    private val Guildes: MutableMap<Int, Guild> = HashMap()
    private val Hdvs: MutableMap<Int, Hdv> = HashMap()
    private val hdvsItems: MutableMap<Int, MutableMap<Int, ArrayList<HdvEntry>>> = HashMap()
    private val Animations: MutableMap<Int, Animation> = HashMap()
    @JvmField var mountPark: MutableMap<Short, area.map.entity.MountPark> = HashMap()
    @JvmField var trunks: MutableMap<Int, Trunk> = HashMap()
    @JvmField var collectors: MutableMap<Int, Collector> = HashMap()
    private val Houses: MutableMap<Int, House> = HashMap()
    private val Seller: MutableMap<Short, MutableCollection<Int>> = HashMap()
    private val Challenges = StringBuilder()
    private val Prismes: MutableMap<Int, Prism> = HashMap()
    private val fullmorphs: MutableMap<Int, MutableMap<String, String>> = HashMap()
    private val Pets: MutableMap<Int, Pet> = HashMap()
    private val PetsEntry: MutableMap<Long, PetEntry> = HashMap()
    private val mobsGroupsFix: MutableMap<String, MutableMap<String, String>> = HashMap()
    private val extraMonstre: MutableMap<Int, MutableMap<String, MutableMap<String, Int>>> = HashMap()
    private val extraMonstreOnMap: MutableMap<Int, GameMap> = HashMap()
    private val Tutorial: MutableMap<Int, area.map.entity.Tutorial> = HashMap()

    private val Classes: MutableMap<Int, Classe> = HashMap()
    @JvmField var houseToClear: ArrayList<House> = ArrayList()
    @JvmField var bot = DiscordBot()
    private val isOnline = false
    private val clients: MutableSet<GameClient> = Collections.synchronizedSet(HashSet())


    fun addClient(client: GameClient) {
        clients.add(client)
    }

    fun removeClient(client: GameClient) {
        clients.remove(client)
    }

    fun getClients(): Set<GameClient> {
        return clients
    }

    private var timerStart = false
    private var timer: Timer? = null


    @JvmField var houseManager = HouseManager()

    fun getHouseManager(): HouseManager {
        return houseManager
    }

    @JvmField var encryptador = Encryptador()

    fun getEncryptador(): Encryptador {
        return encryptador
    }

    @JvmField var cryptManager = CryptManager()

    fun getCryptManager(): CryptManager {
        return cryptManager
    }

    @JvmField var conditionManager = ConditionParser()

    fun getConditionManager(): ConditionParser {
        return conditionManager
    }

    @JvmField var dataQueue = DataQueue()

    fun getDataQueue(): DataQueue {
        return dataQueue
    }

    fun getNumberOfThread(): Int {
        val fight = getNumberOfFight()
        val player = getOnlinePlayers().size
        return (fight + player) / 30
    }

    fun getNumberOfFight(): Int {
        val fights = intArrayOf(0)
        this.maps.values.forEach { map -> fights[0] += map.getFights().size }
        return fights[0]
    }

    @JvmField var nextObjectHdvId: Int = 0
    @JvmField var nextLineHdvId: Int = 0

    //region Cuentas data
    fun addAccount(account: Account) {
        accounts.put(account.id, account)
    }

    fun getAccount(id: Int): Account? {
        return uncheckedCast(accounts.get(id))
    }

    fun getAccounts(): Collection<Account> {
        return accounts.values
    }

    fun getAccountsByIp(ip: String): Map<Int, Account> {
        val newAccounts = HashMap<Int, Account>()
        accounts.values.stream().filter { account -> account.lastIP.equals(ip, true) }.forEach { account -> newAccounts.put(newAccounts.size, account) }
        return newAccounts
    }

    fun getAccountByPseudo(pseudo: String): Account? {
        for (account in accounts.values)
            if (account.pseudo.equals(pseudo))
                return account
        return uncheckedCast(null)
    }
    //endregion

    //region Cuentas data
    fun addWebAccount(account: AccountWeb) {
        accountsWeb.put(account.id, account)
    }

    fun getWebAccountsByIp(ip: String): Map<Int, AccountWeb> {
        val newAccounts = HashMap<Int, AccountWeb>()
        accountsWeb.values.stream().filter { accountweb -> accountweb.lastIP.equals(ip, true) }.forEach { accountweb -> newAccounts.put(newAccounts.size, accountweb) }
        return newAccounts
    }

    fun getWebAccount(id: Int): AccountWeb? {
        return uncheckedCast(accountsWeb.get(id))
    }

    /*public AccountWeb getWebAccountBygameAccountid(int id) {
        for (account in accountsWeb.values) {
            for (accountID in account.accounts.values) {
                if (id == accountID)
                    return cuenta
            }
        }
        return uncheckedCast(null)
    }*/

    fun getWebAccounts(): Collection<AccountWeb> {
        return accountsWeb.values
    }

    fun getAccountByName(pseudo: String): AccountWeb? {
        for (account in accountsWeb.values)
            if (account.name.equals(pseudo))
                return account
        return uncheckedCast(null)
    }

    //endregion

    //region Jugadores data
    fun getPlayers(): Collection<Player> {
        return players.values
    }

    fun addPlayer(player: Player) {
        players.put(player.getId(), player)
    }

    fun getPlayerByName(name: String): Player? {
        for (player in players.values)
            if (player.getName().equals(name, true))
                return player
        return null
    }

    fun getPlayer(id: Int): Player? {
        return uncheckedCast(players.get(id))
    }

    fun getTitres(): Map<Int, Titre> {
        return titres
    }

    fun getQuickSets(): Map<Int, QuickSets> {
        return QuickSets
    }

    fun getSetsById(id: Int): QuickSets? {
        return uncheckedCast(QuickSets.get(id))
    }

    fun getSetByPersoIDandNB(persoid: Int, nb: Int): QuickSets? {
        for (set in QuickSets.values) {
            if(set.nb == nb && set.playerId == persoid){
                return set
            }
        }
        return uncheckedCast(null)
    }

    fun getSetsByPlayer(persoid: Int): List<QuickSets> {
        return QuickSets.values.stream().filter { set -> set.playerId == persoid }.collect(Collectors.toList())
    }

    fun getTitreById(id: Int): Titre? {
        return uncheckedCast(titres.get(id))
    }

    fun getTemplateById(id: Int): ObjectTemplate? {
        return uncheckedCast(ObjTemplates.get(id))
    }

    fun getOnlinePlayers(): List<Player> {
        var playerlist: List<Player> = ArrayList()
        //if(isOnline) {
            playerlist =  players.values.stream().filter { player -> player.isOnline() && player.getGameClient() != null }.collect(Collectors.toList())
        //}
        return playerlist
    }
    //endregion

    //region Mapas data
    fun getMaps(): Collection<GameMap> {
        return maps.values
    }

    fun getMap(id: Short): GameMap? {
        return uncheckedCast(maps.get(id))
    }

    fun addMap(map: GameMap) {
        // Keep Nowel loaded for GM teleport outside Christmas.
        // Seasonal NPCs remain controlled by NpcData and mode.christmas.
        maps.put(map.getId(), map)
    }
    //endregion

    //region Objetos data
    fun getGameObjects(): CopyOnWriteArrayList<GameObject> {
        return CopyOnWriteArrayList(objects.values)
    }

    fun addGameObjectInWorld(gameObject: GameObject) {
        if (gameObject != null) {
            // Si se creado el objeto porque él existía no se el rajoute a los objetos del mundo
            objects.put(gameObject.getGuid(), gameObject)
        }
    }

    fun addGameObject(gameObject: GameObject, toCreate: Boolean) {
        if (gameObject != null) {
            // Si se creado el objeto porque él existía no se el rajoute a los objetos del mundo
            if (toCreate) {
                addGameObjectInWorld(gameObject)
                Database.getStatics().objectData.insert(gameObject)
            }
        }
    }


    fun getGameObject(guid: Long): GameObject? {
        val Obj = objects.get(guid)
        // Reparación de objeto négatif
        if(Obj != null) {
            if (guid < 0 && Obj.getTemplate().getType() != Constant.ITEM_TYPE_DRAGODINDE) {
                val newID = Database.getStatics().objectData.getNextId()
                Obj.setGuid(newID)
                Database.getStatics().objectData.updateID(Obj,guid)
                objects.remove(guid)
                objects.put(newID,Obj)
                if(Obj.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){

                    val petTochange = PetsEntry.get(guid)
                    if(petTochange != null){
                        petTochange.objectId = newID
                        log.info("" + guid + " : corrección de ID : " + newID)
                        Database.getStatics().petData.updateID(petTochange,guid)
                        PetsEntry.remove(guid)
                        PetsEntry.put(newID,petTochange)
                    }
                }
            }
        }
        return uncheckedCast(Obj)
    }

    /** Memory-only removal after a verified Frigost transacción, never SQL. */
    fun forgetQuestObjectInMemory(id: Long) {
        feature.frigost.quests.QuestPersistenceFence.assertExclusive()
        this.objects.remove(id)
    }

    fun removeGameObject(id: Long) {
        if(objects.containsKey(id))
            objects.remove(id)
        Database.getStatics().objectData.delete(id)
    }
    //endregion

    fun getSpells(): Map<Int, Spell> {
        return spells
    }

    fun getObjectsTemplates(): Map<Int, ObjectTemplate> {
        return ObjTemplates
    }

    fun getAnswers(): Map<Int, NpcAnswer> {
        return answers
    }

    fun getMounts(): Map<Int, Mount> {
        return Dragodindes
    }

    fun getAreas(): Map<Int, Area> {
        return areas
    }

    fun getSubAreas(): Map<Int, SubArea> {
        return subAreas
    }

    fun getGuilds(): Map<Int, Guild> {
        return Guildes
    }

    fun getMountparks(): Map<Short, MountPark> {
        return mountPark
    }

    fun getTrunks(): Map<Int, Trunk> {
        return trunks
    }

    fun getCollectors(): Map<Int, Collector> {
        return collectors
    }

    fun getHouses(): Map<Int, House> {
        return Houses
    }

    fun getPrisms(): Map<Int, Prism> {
        return Prismes
    }

    fun getExtraMonsters(): MutableMap<Int, MutableMap<String, MutableMap<String, Int>>> {
        return extraMonstre
    }
    /**
     * fin region *
     */

    fun createWorld() {
        logger.info("Cargando datos..")
        val time = System.currentTimeMillis()
        val minaLogger = LoggerFactory.getLogger("org.apache.mina") as Logger
        if(minaLogger!=null)
        {
            minaLogger.setLevel(Level.ERROR)
        }

        Database.getStatics().serverData.loggedZero()
        logger.debug("El reinicio de los jugadores conectados realizado correctamente.")
        val hikariLogger = LoggerFactory.getLogger("com.zaxxer.hikari") as Logger
        if(hikariLogger!=null)
        {
            hikariLogger.setLevel(Level.ERROR)
        }

        Database.getStatics().worldEntityData.load(null)
        logger.debug("El id máximo de todas las entidades calculado correctamente.")
        logger.debug("Cargando plantilla de mascotas...")
        Database.getDynamics().petTemplateData.load()
        logger.debug("... " + Pets.size +" plantillas de mascotas cargadas correctamente.")
        logger.debug("Cargando comandos de administración...")
        Database.getStatics().commandData.load(null)
        logger.debug("... " + Command.commands.size +" comandos de administración cargados correctamente.")
        logger.debug("Cargando grupos de administración...")
        Database.getStatics().groupData.load(null)
        logger.debug("... " + Group.getGroups().size +" grupos de administración cargados correctamente.")
        logger.debug("Cargando mensajes informativos ...")
        Database.getStatics().pubData.load(null)
        logger.debug("... " + WorldPub.pubs.size +" mensajes informativos cargados correctamente.")
        logger.debug("Cargando encarnaciones ...")
        Database.getDynamics().fullMorphData.load()
        logger.debug("... " + fullmorphs.size +" encarnaciones cargadas correctamente.")
        logger.debug("Cargando monstruos extra ...")
        Database.getDynamics().extraMonsterData.load()
        logger.debug("... " + extraMonstre.size +" monstruos extra cargados correctamente.")
        logger.debug("Cargando experiencias de niveles ...")
        Database.getDynamics().experienceData.load()
        logger.debug("... " + experiences.size +" experiencias de niveles cargadas correctamente.")
        logger.debug("Cargando plantillas de hechizos (valor Retro) ...")
        Database.getDynamics().spellData.load()
        logger.debug("... "+ spells.size + " plantillas de hechizos cargadas correctamente.")
        logger.debug("Cargando grados de hechizos (valor Retro) ...")
        Database.getDynamics().spellGradeData.load()
        logger.debug("... "+ spellsgrades.size + " grados de hechizos cargados correctamente.")
        logger.debug("Cargando plantillas de disparadores de hechizos (valor Retro) ...")
        Database.getDynamics().triggerSpellEffectData.load()
        logger.debug("... "+ spellstriggers.size + " plantillas de disparadores de hechizos cargadas correctamente.")
        logger.debug("Cargando efectos de hechizos (valor Retro) ...")
        Database.getDynamics().spellEffectData.load()
        logger.debug("... Todos los efectos de hechizos cargados correctamente.")
        logger.debug("Affecting Type to SpellGrade ...")
        for (Sg in spellsgrades.values) {
            Sg.setTypeSwitchSpellEffects()
        }

        logger.debug("... Todos los SpellGrade han sido tipados correctamente.")
        logger.debug("Cargando plantillas de monstruos ...")
        Database.getDynamics().monsterData.load()
        logger.debug("... "+ MobTemplates.size +" plantillas de monstruos cargadas correctamente.")
        logger.debug("Cargando plantillas de objetos ...")
        Database.getDynamics().objectTemplateData.load()
        logger.debug("... "+ ObjTemplates.size +" plantillas de objetos cargadas correctamente.")
        logger.debug("... "+Boutique.items.size+" objetos de tienda cargados correctamente.")
        logger.debug("Cargando objetos ya generados...")
        Database.getStatics().objectData.load()
        logger.debug("... "+ objects.size +" objetos generados cargados correctamente.")
        logger.debug("Cargando plantillas de NPC ...")
        Database.getDynamics().npcTemplateData.load()
        logger.debug("... "+ npcsTemplate.size+ " plantillas de NPC cargadas correctamente.")
        logger.debug("Cargando preguntas de los NPC ...")
        Database.getDynamics().npcQuestionData.load()
        logger.debug("... "+ questions.size +" Preguntas de los NPC cargadas correctamente.")
        logger.debug("Cargando respuestas de los NPC ...")
        Database.getDynamics().npcAnswerData.load()
        logger.debug("... "+ answers.size +" Respuestas de los NPC cargadas correctamente.")
        logger.debug("Cargando objetivos de misión ...")
        Database.getDynamics().questObjectiveData.load()
        logger.debug("... "+ QuestObjectif.getQuestObjectifList().size +" objetivos de misión cargados correctamente.")
        logger.debug("Cargando pasos de misión ...")
        Database.getDynamics().questStepData.load()
        logger.debug("... "+ QuestStep.getQuestStepList().size +" pasos de misión cargados correctamente.")
        logger.debug("Cargando datos de misiones ...")
        Database.getDynamics().questData.load()
        logger.debug("... "+ Quest.getQuestList().size +" datos de misiones cargados correctamente.")
        logger.debug("Adding Quest data to NPC ...")
        Database.getDynamics().npcTemplateData.loadQuest()
        logger.debug("... Todas las misiones han sido añadidas a los PNJ.")
        Database.getDynamics().prismData.load()
        logger.debug("Los prismas cargados correctamente.")
        val modernClassCount = Database.getStatics().modernClassRegistryData.load()
        logger.debug("El registro de clases modernas cargado correctamente: " + modernClassCount + " classes.")
        val modernSpellSourceCount = Database.getStatics().modernSpellSourceData.load()
        logger.debug("El catálogo fuente moderno cargado correctamente: " + modernSpellSourceCount + " spells (132 Portal + 22 Roublard).")
        val modernSpellRankCount = Database.getStatics().modernSpellRankData.load()
        logger.debug("El catálogo de rangos moderno cargado correctamente: " + modernSpellRankCount + " physical ranks.")
        val modernSpellLegacyBridgeCount = Database.getStatics().modernSpellLegacyBridgeData.load()
        logger.debug("El puente de hechizos legacy moderno cargado correctamente: " + modernSpellLegacyBridgeCount + " aliases.")
        Database.getStatics().classeData.load()
        logger.debug("Las clases estáticas cargadas correctamente.")
        Database.getStatics().areaData.load()
        logger.debug("Los datos de áreas estáticas cargados correctamente.")
        Database.getDynamics().areaData.load()
        logger.debug("Los datos de áreas dinámicas cargados correctamente.")
        Database.getStatics().subAreaData.load()
        logger.debug("Los datos de subáreas estáticas cargados correctamente.")
        Database.getDynamics().subAreaData.load()
        logger.debug("Los datos de subáreas dinámicas cargados correctamente.")
        Database.getDynamics().interactiveDoorData.load()
        logger.debug("Las plantillas de puertas interactivas cargadas correctamente.")
        Database.getDynamics().interactiveObjectData.load()
        logger.debug("Las plantillas de objetos interactivos cargados correctamente.")
        Database.getDynamics().craftData.load()
        logger.debug("Los crafteos cargados correctamente.")
        Database.getDynamics().jobData.load()
        logger.debug("Los oficios cargados correctamente.")
        Database.getDynamics().objectSetData.load()
        logger.debug("Las panoplias cargadas correctamente.")
        Database.getDynamics().mapData.load()
        logger.debug("Los mapas cargados correctamente.")
        Database.getDynamics().scriptedCellData.load()
        logger.debug("Las celdas scripteadas cargadas correctamente.")
        Database.getDynamics().endFightActionData.load()
        logger.debug("Las acciones de fin de combate cargadas correctamente.")
        Database.getDynamics().npcData.load()
        logger.debug("La colocación de personajes no jugadores realizada correctamente.")
        Database.getStatics().petData.load()
        logger.debug("Las mascotas cargadas correctamente.")
        Database.getDynamics().objectActionData.load()
        logger.debug("Las acciones de objetos cargadas correctamente.")
        Database.getDynamics().dropData.load()
        logger.debug("Los drops cargados correctamente.")
        logger.debug("Las monturas cargadas correctamente.")
        Database.getDynamics().animationData.load()
        logger.debug("Las animaciones cargadas correctamente.")
        if(Config.INSTANCE.AZURIOM) {
            logger.debug("Cargando cuentas web ...")
            Database.getSites().accountWebData.load()
            logger.debug("... "+ accountsWeb.size+ " cuentas web cargadas correctamente.")
        }

        logger.debug("Cargando cuentas de juego ...")
        Database.getStatics().accountData.load()
        logger.debug("... "+accounts.size+" cuentas de juego cargadas correctamente.")
        if(Config.INSTANCE.AZURIOM) {
            Database.getSites().accountWebData.syncGameAccountWithWebAccount()
            logger.debug("Vinculación entre GameAccount y WebAccount realizada correctamente.")
        }

        logger.debug("Cargando jugadores ...")
        Database.getStatics().playerData.load()
        logger.debug(""+ players.size+" jugadores cargados correctamente.")
        logger.debug("Cargando misiones de jugadores ...")
        Database.getStatics().questPlayerData.loadAll()
        logger.debug("Las misiones de jugadores cargadas correctamente.")
        Database.getDynamics().guildMemberData.load()
        logger.debug("Los gremios y sus miembros cargados correctamente.")
        Database.getStatics().titleData.load()
        logger.debug("Los títulos cargados correctamente.")
        Database.getStatics().getSetsData()!!.load()
        logger.debug("Los sets cargados correctamente.")
        Database.getDynamics().tutorialData.load()
        logger.debug("Los tutoriales cargados correctamente.")
        Database.getStatics().mountParkData.load()
        logger.debug("Los cercados estáticos de monturas cargados correctamente.")
        Database.getDynamics().mountParkData.load()
        logger.debug("Los cercados dinámicos de monturas cargados correctamente.")
        Database.getDynamics().collectorData.load()
        logger.debug("Los recaudadores cargados correctamente.")
        Database.getStatics().houseData.load()
        logger.debug("Las casas estáticas cargadas correctamente.")
        Database.getDynamics().houseData.load()
        logger.debug("Las casas dinámicas cargadas correctamente.")
        Database.getStatics().trunkData.load()
        logger.debug("Los cofres estáticos cargados correctamente.")
        Database.getDynamics().trunkData.load()
        logger.debug("Los cofres dinámicos cargados correctamente.")
        // El démarrage del mundo ya no elimina automáticamente las cuentas o gremios inactivos.
        // El limpieza de referencias orphelines casas/cofres es conservado porque él no repose sobria el antigüedad de un jugador.
        clearInactiveHousesTrunk()
        Database.getDynamics().zaapData.load()
        logger.debug("Los zaaps cargados correctamente.")
        Database.getDynamics().zaapiData.load()
        logger.debug("Los zappys cargados correctamente.")
        Database.getDynamics().challengeData.load()
        logger.debug("Los desafíos cargados correctamente.")
        Database.getDynamics().hdvData.load()
        logger.debug("Los mercadillos cargados correctamente.")
        Database.getDynamics().hdvObjectData.load()
        logger.debug("Los objetos de mercadillos cargados correctamente.")
        Database.getDynamics().dungeonData.load()
        logger.debug("Las mazmorras cargadas correctamente.")
        Database.getDynamics().runeData.load(null)
        logger.debug("Las runas cargadas correctamente.")
        loadExtraMonster()
        logger.debug("Los monstruos extra añadidos a los mapas correctamente.")
        loadMonsterOnMap()
        logger.debug("Los grupos de monstruos añadidos a los mapas correctamente.")
        Database.getDynamics().gangsterData.load()
        logger.debug("Los gangsters añadidos a los mapas correctamente.")
        logger.debug("Initialization of the dungeon : Dragon Pig.")
        PigDragon.initialize()
        logger.debug("Inicialización de la mazmorra : Laberinto del Minotoror.")
        Minotoror.initialize()
        logger.debug("Initialization of the dungeon : Hotomani.")
        Hotomani.initialize()
        logger.debug("Initialization of the dungeons : Gladiatrool.")
        feature.gladiatrool.GladiaRuntime.initialize(java.nio.file.Paths.get("gladiatrool").toAbsolutePath().normalize())
        Gladiatrool.initialize()
        logger.debug("Initialisation de la boutique IG.")
        Boutique.initPacket()
        Database.getStatics().serverData.updateTime(time)
        logger.info("Todos los datos cargados correctamente a las " + SimpleDateFormat("dd/MM/yyyy - HH:mm:ss", Locale.FRANCE).format(Date()) + " in " + SimpleDateFormat("mm", Locale.FRANCE).format((System.currentTimeMillis() - time)) + " min " + SimpleDateFormat("ss", Locale.FRANCE).format((System.currentTimeMillis() - time)) + " s.")
        if(Config.INSTANCE.AZURIOM) {
            logger.debug("Inicializando conexión con Azuriom.")
            AzuriomCommands(2333).start()
        }

        if(Config.INSTANCE.DISCORD_BOT) {
            bot.start()
            logger.debug("Inicializando conexión con Discord.")
        }

        sendWebhookInformationsServeur("¡El servidor de juego ahora es accesible!")
        clearDoubleMountDupplication()
        if(Config.INSTANCE.LOG){
            logger.setLevel(Level.ALL)
        }
        else{
            logger.setLevel(Level.DEBUG)
        }
    }


    // El juntos de función ci debajo concierne el limpieza automático
    private fun clearDoubleMountDupplication() {
        for (DD in objects.values) {
            if(DD.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE){
                var dupplication = false
                val idDD = -1*DD.getStats().getEffect(Constant.STATS_DD_ID)
                if(idDD == 0){
                    dupplication = true
                    log.debug("DD " + idDD + " - ID non valide")
                }

                if(!dupplication) {
                    val RealMount = World.world.getMountById(idDD)
                    if (RealMount == null) {
                        dupplication = true
                        log.info("DD " + idDD + " - no encontrada")
                    }

                    if(!dupplication) {
                        for (test in World.world.getMountparks().values) {
                            if (test.getListOfRaising().contains(idDD)) {
                                dupplication = true
                                log.info("DD " + idDD + " - ya en el cercado")
                            }
                            if (test.etable.contains(RealMount)) {
                                log.info("DD " + idDD + " - ya en el establo")
                                dupplication = true
                            }
                        }
                    }
                    if(!dupplication) {
                        for (player in World.world.getPlayers()) {
                            if (player.getMount() == RealMount){
                                log.info("DD " + idDD + " - ya equipada")
                                dupplication = true
                            }
                        }
                    }
                }
                if(dupplication){
                    // El marcador conserva el enlace certificado -> Mount a fin de permitir el diagnostic y una reparación ciblée.
                    DD.getTxtStat().put(EffectConstant.EFFECTID_INVALID_MOUNT,"1")
                    DD.setModification()
                } else if(DD.getTxtStat().get(EffectConstant.EFFECTID_INVALID_MOUNT) != null) {
                    // Un certificado redevenu cohérent puede ser réutilisé después de los validations servidor normales.
                    DD.getTxtStat().remove(EffectConstant.EFFECTID_INVALID_MOUNT)
                    DD.setModification()
                }
            }
        }

    }

    fun checkIfDDAlreadySomeWhereElse(idDD: Int): Boolean {
        val RealMount = World.world.getMountById(idDD)
        if (RealMount == null) {
            return false
        }

        for (test in World.world.getMountparks().values) {
            if (test.getListOfRaising().contains(idDD)) {
                log.info("DD " + idDD + " - ya en el cercado")
                return true
            }
            if (test.etable.contains(RealMount)) {
                log.info("DD " + idDD + " - ya en el establo")
                return true
            }
        }

        for (player in World.world.getPlayers()) {
            if (player.getMount() == RealMount){
                log.info("DD " + idDD + " - ya equipada")
                return true
            }
        }
        return false
    }

    // El juntos de función ci debajo concierne el limpieza automático
    private fun clearInactiveHousesTrunk() {
        if(!houseToClear.isEmpty()) {
            for (house in houseToClear) {
                for (trunk in Trunk.getTrunksByHouse(house)) {
                    for (itemID in trunk.getObject().keys) {
                        World.world.removeGameObject(itemID)
                    }
                    (trunk.getObject() as MutableMap<Long, GameObject>).clear()
                    trunk.kamas = 0 //Retirada kamas
                    trunk.key = "-" //ResetPass
                    trunk.ownerId = 0 //ResetOwner
                    Database.getDynamics().trunkData.update(trunk)
                }
            }
        }
    }

    private fun clearInactiveAccounts() {
        var accountCleared = 0
        val playerCleared = 0
        val currentDate = LocalDate.now()
        val UnUsedDate = currentDate.minus(Constant.AUTO_CLEAN_MONTH.toLong(), ChronoUnit.MONTHS)
        val MaximumDate = UnUsedDate.atStartOfDay(ZoneId.systemDefault())
        val ids = ArrayList<Int>()
        val allAccounts = ArrayList<Account>()
        allAccounts.addAll(accounts.values)
        for (account in allAccounts) {
            if (Config.INSTANCE.AUTO_CLEAN) {
                if (Config.INSTANCE.AZURIOM) {
                    val wA = account.webAccount
                    if (wA != null) {
                        val timeStamp = wA.lastConnectionDate
                        if (timeStamp != null) {
                            val insant = timeStamp.toInstant()
                            // Convertir el Instant en ZonedDateTime
                            val zonedDateTimeFromMysql = insant.atZone(ZoneId.systemDefault())
                            if (zonedDateTimeFromMysql.isBefore(MaximumDate)) {
                                if (wA.getRole() != 1) {
                                    log.info("La cuenta " + account.name + " debe eliminarse pero no se hará por ser Donador o superior")
                                } else {
                                    //if (perso.getGroupe() == null) {
                                    val now = LocalDateTime.now()
                                    val firstDate = now.toLocalDate()
                                    val UnUsedDate3 = firstDate.plusMonths(-(Constant.AUTO_CLEAN_MONTH.toLong()))
                                    val dateactuelle = account.lastConnectionDate
                                    val datecreation = LocalDate.parse(account.creationDate!!)
                                    if(!dateactuelle.isEmpty()) {
                                        val table = dateactuelle.javaSplit("~")
                                        val lastConnection = LocalDate.parse(table[0] + "-" + table[1] + "-" + table[2])
                                        if (lastConnection.isBefore(UnUsedDate3)) {
                                            log.info("La cuenta " + account.name + " va a ser eliminado por llevar sin conectarse más de " + Constant.AUTO_CLEAN_MONTH + " mois :" + zonedDateTimeFromMysql + " / Última conexión al juego " + lastConnection)
                                            fullClearAccount(account)
                                            accountCleared++
                                        }
                                    }
                                    else {
                                        //World.world.sendWebhookInformationsServeur("Le compte **" + account.pseudo + "** eliminado porque nunca se conectó y fue creado hace más de " + Constant.AUTO_CLEAN_MONTH + " mois :" + datecreation)
                                        log.info("La cuenta " + account.pseudo + " debe eliminarse porque la cuenta nunca se conectó y fue creada hace más de " + Constant.AUTO_CLEAN_MONTH + " mois : " + datecreation)
                                        fullClearAccount(account)
                                        accountCleared++
                                    }
                                    //}
                                }
                            }
                        } else {
                            log.info("Extrañamente no hay última conexión a la cuenta Web " + wA.name)
                        }
                    } else {

                        //if (perso.getGroupe() == null) {
                            val now = LocalDateTime.now()
                            val firstDate = now.toLocalDate()
                            val UnUsedDate3 = firstDate.plusMonths(-(Constant.AUTO_CLEAN_MONTH.toLong()))
                            val dateactuelle = account.lastConnectionDate
                            val datecreation = LocalDate.parse(account.creationDate!!)
                            if(!dateactuelle.isEmpty()) {
                                val table = dateactuelle.javaSplit("~")
                                val lastConnection = LocalDate.parse(table[0] + "-" + table[1] + "-" + table[2])
                                //println("Sin cuenta Web asociada a la cuenta " + account.name + " última conexión en juego " + lastConnection)
                                if (lastConnection.isBefore(UnUsedDate3)) {
                                    //World.world.sendWebhookInformationsServeur("Le compte **" + account.pseudo + "** eliminado por llevar sin conectarse más de " + Constant.AUTO_CLEAN_MONTH + " mois :" + lastConnection)
                                    log.info("La cuenta " + account.pseudo + " debe eliminarse porque la cuenta lleva sin usarse más de " + Constant.AUTO_CLEAN_MONTH + " meses : Última conexión al juego " + lastConnection)
                                    fullClearAccount(account)
                                    accountCleared++
                                }
                            }
                            else{
                                if(datecreation.isBefore(UnUsedDate3)){
                                    //World.world.sendWebhookInformationsServeur("Le compte **" + account.pseudo + "** eliminado porque nunca se conectó y fue creado hace más de " + Constant.AUTO_CLEAN_MONTH + " mois :" + datecreation)
                                    log.info("La cuenta " + account.pseudo + " debe eliminarse porque la cuenta nunca se conectó y fue creada hace más de " + Constant.AUTO_CLEAN_MONTH + " mois : " + datecreation)
                                    fullClearAccount(account)
                                    accountCleared++
                                }
                            }


                        //}
                    }
                }

            }

        }

        log.info("" + accountCleared + " comptes purgés")
        log.info("" + playerCleared + " personnages purgés")
    }

    private fun fullClearAccount(account: Account): Map<String, Int> {
        val clearance = HashMap<String, Int>()
        // Se elimina todos los jugadores associés al cuenta y sus dépences
        val nb = clearAllPlayerFromAccount(account)
        clearance.put("Players",nb)
        // Se elimina todas los dépences enlazado al cuenta (Banco, Casa ??, Cofre ??, )
        clearAccountBank(account)
        clearance.put("BankObj",nb)
        // Se elimina el enlace con el site Web
        if (Config.INSTANCE.AZURIOM && account.webAccount != null) {
            Database.getSites().accountWebData.delete(account.id)
        }

        // En very last se elimina en bdd
        Database.getStatics().accountData.delete(account)
        // Se elimina también de la lista mundo
        accounts.remove(account.id)
        return clearance
    }

    private fun clearAllPlayerFromAccount(account: Account): Int {
        var i = 0
        // Crear una copia del mapa original
        val copiedMap = HashMap(account.players)
        // Eliminar las entradas una por una de la copia
        val iterator = copiedMap.entries.iterator()
        while (iterator.hasNext()) {
            val entry = iterator.next()
            log.info("Eliminación del personaje " + entry.value.getName() + " porque está vinculado a la cuenta")
            World.sendWebhookInformations(Config.INSTANCE.DISCORD_CHANNEL_INFO!!,"El personaje "+entry.value.getName()+" eliminado porque lleva más de 9 meses sin conectarse.",entry.value )
            account.deletePlayer(entry.value.getId())
            (account.players as MutableMap).remove(entry.value.getId())
            i++
        }
        return i
    }

    private fun clearAccountBank(account: Account): Int {
        var nbObj = 0
        // Se elimina los objetos en la banco
        for (obj in account.bank) {
            if(obj.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){
                World.world.removePets(obj.getGuid())
            }
            World.world.removeGameObject(obj.getGuid())
            nbObj++
        }

        // Se elimina la banco
        Database.getDynamics().bankData.remove(account.id)
        return nbObj
    }

    fun addExtraMonster(idMob: Int, superArea: String, subArea: String, chances: Int) {
        val map = HashMap<String, MutableMap<String, Int>>()
        val _map = HashMap<String, Int>()
        _map.put(subArea, chances)
        map.put(superArea, _map)
        extraMonstre.put(idMob, map)
    }

    fun getExtraMonsterOnMap(): Map<Int, GameMap> {
        return extraMonstreOnMap
    }

    fun loadExtraMonster() {
        val mapPossible = ArrayList<GameMap>()
        for (i in extraMonstre.entries) {
            try {
                val map = i.value
                for (areaChances in map.entries) {
                    var chances: Int = 0
                    for (_e in areaChances.value.entries) {
                        val _c = _e.value
                        if (_c != null && _c != -1)
                            chances = _c
                    }
                    if (!areaChances.key.equals("")) {// Si la superArea no es null
                        for (ar in areaChances.key.javaSplit(",")) {
                            val Area = areas.get(Integer.parseInt(ar))
                            for (Map in Area!!.getMaps()) {
                                if (Map == null)
                                    continue
                                if (Map.haveMobFix())
                                    continue
                                if (!Map.isPossibleToPutMonster())
                                    continue
                                if (chances != null)
                                    Map.addMobExtra(i.key, chances)
                                else if (!mapPossible.contains(Map))
                                    mapPossible.add(Map)
                            }
                        }
                    }
                    if (areaChances.value != null) // Si el área no es null
                    {
                        for (area in areaChances.value.entries) {
                            val areas = area.key
                            for (sub in areas.javaSplit(",")) {
                                var subArea: SubArea? = null
                                try {
                                    subArea = subAreas.get(Integer.parseInt(sub))!!
                                } catch (e: Exception) {
                                    log.error("Error en loadExtraMonster", e)
                                }
                                if (subArea == null)
                                    continue
                                for (Map in subArea.maps) {
                                    if (Map == null)
                                        continue
                                    if (Map.haveMobFix())
                                        continue
                                    if (!Map.isPossibleToPutMonster())
                                        continue
                                    if (chances != null)
                                        Map.addMobExtra(i.key, chances)
                                    if (!mapPossible.contains(Map))
                                        mapPossible.add(Map)
                                }
                            }
                        }
                    }
                }
                if (mapPossible.size <= 0) {
                    throw Exception(" no se encontró ningún mapa para el monstruo extra " + i.key +".")
                } else {
                    var randomMap: GameMap? = null
                    if (mapPossible.size == 1)
                        randomMap = mapPossible.get(0)
                    else
                        randomMap = mapPossible.get(Formulas.getRandomValue(0, mapPossible.size - 1))
                    if (randomMap == null)
                        throw Exception("el mapa aleatorio es nulo.")
                    if (getMonstre(i.key) == null)
                        throw Exception("la plantilla del monstruo extra no es válida (id : " + i.key + ").")
                    if (randomMap.loadExtraMonsterOnMap(i.key))
                        extraMonstreOnMap.put(i.key, randomMap)
                    else
                        throw Exception("a empty mobs group or invalid monster.")
                }
                mapPossible.clear()
            } catch (e: Exception) {
                log.error("Error en loadExtraMonster", e)
                mapPossible.clear()
                logger.error("Error al intentar colocar el monstruo extra, causado por : " + e.message)
            }
        }
    }

    fun getGroupFix(map: Int, cell: Int): Map<String, String> {
        return uncheckedCast(mobsGroupsFix.get("$map;$cell"))
    }

    fun addGroupFix(str: String, mob: String, Time: Int) {
        mobsGroupsFix.put(str, HashMap())
        mobsGroupsFix.get(str)!!.put("groupData", mob)
        mobsGroupsFix.get(str)!!.put("timer", Time.toString())
    }

    fun loadMonsterOnMap() {
        if(Config.INSTANCE.HEROIC) {
            Database.getDynamics().heroicMobsGroups.load()
        }
        maps.values.stream().filter { map -> map != null }.forEach { map ->
            try {
                map.loadMonsterOnMap()
            } catch (e: Exception) {
                logger.error("Error al intentar colocar el monstruo en el mapa id " + map.getId() + ".", e)
            }
         }
    }

    fun getArea(areaID: Int): Area? {
        return uncheckedCast(areas.get(areaID))
    }


    fun getSubArea(areaID: Int): SubArea? {
        return uncheckedCast(subAreas.get(areaID))
    }

    fun addArea(area: Area) {
        areas.put(area.id, area)
    }

    fun addClasse(classe: Classe) {
        Classes.put(classe.id, classe)
    }


    fun addSubArea(SA: SubArea) {
        subAreas.put(SA.id, SA)
    }

    fun getSousZoneStateString(): String {
        var str = ""
        var first = false
        for (subarea in subAreas.values) {
            if (!subarea.conquistable)
                continue
            if (first)
                str += "|"
            str += "" + subarea.id + ";" + subarea.alignement
            first = true
        }
        return str
    }

    fun addNpcAnswer(rep: NpcAnswer) {
        answers.put(rep.id, rep)
    }

    fun delNpcAnswer(rep: NpcAnswer) {
        answers.remove(rep.id, rep)
    }

    fun getNpcAnswer(guid: Int): NpcAnswer? {
        return uncheckedCast(answers.get(guid))
    }

    fun getBalanceArea(area: Area, alignement: Int): Double {
        var cant = 0
        for (subarea in subAreas.values) {
            if (subarea.area == area
                    && subarea.alignement == alignement)
                cant++
        }
        if (cant == 0)
            return 0.0
        return Math.rint(((1000 * cant / (area.getSubAreas().size)) / 10).toDouble())
    }

    fun getBalanceWorld(alignement: Int): Double {
        var cant = 0
        for (subarea in subAreas.values) {
            if (subarea.alignement == alignement)
                cant++
        }

        if (cant == 0)
            return 0.0
        return Math.rint(((10 * cant / 4) / 10).toDouble())
    }

    fun getBalanceWorldPercent(alignement: Int): Double {
        var i = 0.0
        var tot = 0.0
        for (subarea in subAreas.values) {
            if (subarea.alignement != 0){
                tot++
                if (subarea.alignement == alignement) {
                    i++
                }
            }
        }

        val ratio = (i).toDouble() / tot * 100
        return Math.floor(ratio)
    }

    fun getBalanceWorldNew(alignement: Int): Double {
        var i = 0.0
        var tot = 0.0
        var totfull = subAreas.size
        var nonValue = 0
        for (subarea in subAreas.values) {
            if (subarea.alignement != 0){
                tot++
                if (subarea.alignement == alignement) {
                    i++
                }
            }
            else{
                nonValue++
            }
        }

        val ratio = (i).toDouble() / tot
        val distance = ratio - 0.5
        val factor = 100 * (1 - 4 * Math.pow(distance.toDouble(), 2.0))
        if (tot == 0.0 || factor < 0.0 || i == 0.0)
            return 0.0
        return Math.floor(factor)
    }

    fun getConquestBonusNew(player: Player?): Double {
        if(player == null) return 1.0
        if(player.get_align().toInt() == 0) return 1.0
        if(player.getCurMap().getSubArea()!!.alignement == player.get_align().toInt()) {
            if(player.is_showWings()) {
                val factor = (100 + (getBalanceWorldNew(player.get_align().toInt()) * (1.0 + ((Math.rint((player.getGrade() / 2.5) + 1)) * 4)/100)) ) / 100
                if (factor < 1.0) return 1.0
                return factor
            }
            return 1.0
        }
        else {
            return 1.0
        }
    }

    fun getConquestBonus(player: Player?): Double {
        if(player == null) return 1.0
        if(player.get_align().toInt() == 0) return 1.0
        val factor = 1 + (getBalanceWorld(player.get_align().toInt()) * Math.rint((player.getGrade() / 2.5) + 1)) / 100
        if(factor < 1) return 1.0
        return factor
    }

    fun getExpLevelSize(): Int {
        return experiences.size
    }

    fun addExpLevel(lvl: Int, exp: ExpLevel) {
        experiences.put(lvl, exp)
    }

    fun addNPCQuestion(quest: NpcQuestion) {
        questions.put(quest.id, quest)
    }

    fun getNPCQuestion(guid: Int): NpcQuestion? {
        return uncheckedCast(questions.get(guid))
    }

    fun getNPCTemplate(guid: Int): NpcTemplate? {
        return uncheckedCast(npcsTemplate.get(guid))
    }

    fun addNpcTemplate(temp: NpcTemplate) {
        npcsTemplate.put(temp.id, temp)
    }

    fun removePlayer(player: Player) {
        if (player.getGuild() != null) {
            if (player.getGuild()!!.getPlayers().size <= 1) {
                removeGuild(player.getGuild()!!.id)
            } else if (player.getGuildMember()!!.rank == 1) {
                val curMaxRight = 0
                var leader: Player? = null
                for (newLeader in player.getGuild()!!.getPlayers()) {
                    if(leader == null){
                        leader = newLeader
                    }
                    if (newLeader != player && newLeader.getGuildMember()!!.rights < curMaxRight) {
                        leader = newLeader
                    }
                }

                player.getGuild()!!.removeMember(player)
                if(leader != null) {
                    val toChange = leader.getGuildMember()
                    toChange!!.setAllRights(1,(-1).toByte(),1,leader)
                }
            } else {
                player.getGuild()!!.removeMember(player)
            }
        }
        if(player.getWife() != 0) {
            val wife = getPlayer(player.getWife())
            if(wife != null) {
                wife.setWife(0)
            }
        }
        val qps = player.getQuestPerso()
        for (qp in qps.values) {
            qp.removeQuestPlayer()
        }

        deletePlayerMountAndObj(player)
        SuppressPerso(player.getId())
        player.removeFromDDB()
        players.remove(player.getId())
    }

    fun deletePlayerMountAndObj(player: Player) {
        val mountIterator = World.world.getMounts().values.iterator()
        while (mountIterator.hasNext()) {
            val mount = mountIterator.next()
            if (mount.getOwner() == player.getId()) {
                for (obj in mount.getObjects().values) {
                    World.world.removeGameObject(obj.getGuid())
                }

                // Elimina la montura en la base de dadas
                Database.getStatics().mountData.delete(mount.getId())
                // Elimina la montura de la collection en usando el iterator
                (mountIterator as MutableIterator<Mount>).remove()
                // Desconecta la montura del jugador
                player.setMount(uncheckedCast<Mount>(null))
            }
        }
    }

    fun unloadPerso(perso: Player) {
        unloadPerso(perso.getId()) //UnLoad del personaje+objeto
        players.remove(perso.getId())
    }

    fun getPersoXpMin(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl > getExpLevelSize())
            _lvl = getExpLevelSize()
        if (_lvl < 1)
            _lvl = 1
        return experiences.get(_lvl)!!.perso
    }

    fun getPersoXpMax(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl >= getExpLevelSize())
            _lvl = (getExpLevelSize() - 1)
        if (_lvl <= 1)
            _lvl = 1
        return experiences.get(_lvl + 1)!!.perso
    }

    fun getTourmenteursXpMax(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl >= getExpLevelSize())
            _lvl = (getExpLevelSize() - 1)
        if (_lvl <= 1)
            _lvl = 1
        return experiences.get(_lvl + 1)!!.tourmenteurs
    }

    fun getBanditsXpMin(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl > getExpLevelSize())
            _lvl = getExpLevelSize()
        if (_lvl < 1)
            _lvl = 1
        return experiences.get(_lvl)!!.bandits
    }

    fun getBanditsXpMax(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl >= getExpLevelSize())
            _lvl = (getExpLevelSize() - 1)
        if (_lvl <= 1)
            _lvl = 1
        return experiences.get(_lvl + 1)!!.bandits
    }


    fun addSort(sort: Spell) {
        spells.put(sort.spellID, sort)
    }

    fun addSortGrade(sort: SpellGrade) {
        spellsgrades.put("" + sort.spellID + "_" + sort.level, sort)
    }

    fun getSort(id: Int): Spell? {
        return uncheckedCast(spells.get(id))
    }



    fun getSpellbyName(name: String): Spell? {
        for (s in this.spells.values) {
            if(s.name.equals(name))
                return s
        }
        return uncheckedCast(null)
    }

    fun addEffectTrigger(trigger: EffectTrigger) {
        spellstriggers.put(trigger.getTriggerID(), trigger)
    }

    fun getEffectTrigger(id: Int): EffectTrigger? {
        return uncheckedCast(spellstriggers.get(id))
    }

    fun addObjTemplate(obj: ObjectTemplate) {
        ObjTemplates.put(obj.getId(), obj)
    }

    fun getObjTemplate(id: Int): ObjectTemplate? {
        return uncheckedCast(ObjTemplates.get(id))
    }

    fun getEtherealWeapons(level: Int): ArrayList<ObjectTemplate> {
        val array = ArrayList<ObjectTemplate>()
        val levelMin = if (level - 5 < 0) 0 else level - 5
        val levelMax = level + 5
        getObjectsTemplates().values.stream().filter { objectTemplate -> objectTemplate != null && objectTemplate.getStrTemplate().contains("32c#")
                && (levelMin < objectTemplate.getLevel() && objectTemplate.getLevel() < levelMax) && objectTemplate.getType() != 93 }.forEach(array::add)
        return array
    }

    fun addMobTemplate(id: Int, mob: Monster) {
        MobTemplates.put(id, mob)
    }

    fun getMonstre(id: Int): Monster? {
        return uncheckedCast(MobTemplates.get(id))
    }

    fun getMonstres(): Collection<Monster> {
        return MobTemplates.values
    }


    fun getStatOfAlign(): String {
        var ange = 0
        var demon = 0
        var total = 0
        for (i in getPlayers()) {
            if (i == null)
                continue
            if (i.get_align().toInt() == 1)
                ange++
            if (i.get_align().toInt() == 2)
                demon++
            total++
        }
        ange = ange / total
        demon = demon / total
        if (ange > demon)
            return "Los Brakmarianos están actualmente en minoría, ¿puedo proponerte unirte a las filas Brakmarianas?"
        else if (demon > ange)
            return "Los Bontarianos están actualmente en minoría, ¿puedo proponerte unirte a las filas Bontarianas?"
        else if (demon == ange)
            return " Ninguna milicia está actualmente en minoría, ¿puedo proponerte unirte a una milicia al azar?"
        return "Undefined"
    }

    fun addIOTemplate(IOT: InteractiveObjectTemplate) {
        IOTemplate.put(IOT.id, IOT)
    }

    fun getMountById(id: Int): Mount {
        var mount = Dragodindes.get(id)
        if(mount == null) {
            Database.getStatics().mountData.load(id)
            mount = Dragodindes.get(id)
        }
        return uncheckedCast(mount)
    }

    fun addMount(mount: Mount) {
        Dragodindes.put(mount.getId(), mount)
    }

    fun removeMount(id: Long) {
        (Dragodindes as java.util.Map<Any, Mount>).remove(id)
    }

    fun addTutorial(tutorial: Tutorial) {
        Tutorial.put(tutorial.id, tutorial)
    }

    fun getTutorial(id: Int): Tutorial? {
        return uncheckedCast(Tutorial.get(id))
    }

    fun getExpLevel(lvl: Int): ExpLevel? {
        return uncheckedCast(experiences.get(lvl))
    }

    fun getIOTemplate(id: Int): InteractiveObjectTemplate? {
        return uncheckedCast(IOTemplate.get(id))
    }

    fun getMetier(id: Int): Job? {
        return uncheckedCast(Jobs.get(id))
    }

    fun addJob(metier: Job) {
        Jobs.put(metier.id, metier)
    }

    fun addCraft(id: Int, m: ArrayList<Couple<Int, Int>>) {
        Crafts.put(id, m)
    }

    fun getCraft(i: Int): ArrayList<Couple<Int, Int>> {
        return uncheckedCast(Crafts.get(i))
    }

    fun addFullMorph(morphID: Int, name: String, gfxID: Int, spells: String, args: Array<String>?) {
        if (fullmorphs.get(morphID) != null)
            return

        fullmorphs.put(morphID, HashMap())
        fullmorphs.get(morphID)!!.put("name", name)
        fullmorphs.get(morphID)!!.put("gfxid", "" + gfxID)
        fullmorphs.get(morphID)!!.put("spells", spells)
        if (args != null) {
            fullmorphs.get(morphID)!!.put("vie", args[0])
            fullmorphs.get(morphID)!!.put("pa", args[1])
            fullmorphs.get(morphID)!!.put("pm", args[2])
            fullmorphs.get(morphID)!!.put("vitalite", args[3])
            fullmorphs.get(morphID)!!.put("sagesse", args[4])
            fullmorphs.get(morphID)!!.put("terre", args[5])
            fullmorphs.get(morphID)!!.put("feu", args[6])
            fullmorphs.get(morphID)!!.put("eau", args[7])
            fullmorphs.get(morphID)!!.put("air", args[8])
            fullmorphs.get(morphID)!!.put("initiative", args[9])
            fullmorphs.get(morphID)!!.put("stats", args[10])
            fullmorphs.get(morphID)!!.put("donjon", args[11])
            if(Constant.isGladiatroolMorph(morphID)){
                fullmorphs.get(morphID)!!.put("do", args[12])
                fullmorphs.get(morphID)!!.put("doper", args[13])
                fullmorphs.get(morphID)!!.put("invo", args[14])
                fullmorphs.get(morphID)!!.put("esPA", args[15])
                fullmorphs.get(morphID)!!.put("esPM", args[16])
                fullmorphs.get(morphID)!!.put("resiNeu", args[17])
                fullmorphs.get(morphID)!!.put("resiTer", args[18])
                fullmorphs.get(morphID)!!.put("resiFeu", args[19])
                fullmorphs.get(morphID)!!.put("resiEau", args[20])
                fullmorphs.get(morphID)!!.put("resiAir", args[21])
                fullmorphs.get(morphID)!!.put("PO", args[22])
                fullmorphs.get(morphID)!!.put("soin", args[23])
                fullmorphs.get(morphID)!!.put("crit", args[24])
                fullmorphs.get(morphID)!!.put("rfixNeu", "0")
                fullmorphs.get(morphID)!!.put("rfixTer", "0")
                fullmorphs.get(morphID)!!.put("rfixFeu", "0")
                fullmorphs.get(morphID)!!.put("rfixEau", "0")
                fullmorphs.get(morphID)!!.put("rfixAir", "0")
                fullmorphs.get(morphID)!!.put("renvoie", "0")
                fullmorphs.get(morphID)!!.put("dotrap", "0")
                fullmorphs.get(morphID)!!.put("perdotrap", "0")
                fullmorphs.get(morphID)!!.put("dophysique", "0")
            }
        }
    }

    fun getFullMorph(morphID: Int): Map<String, String> {
        return uncheckedCast(fullmorphs.get(morphID))
    }

    fun getObjectByIngredientForJob(list: ArrayList<Int>, ingredients: Map<Int, Int>): Int {
        if (list == null)
            return -1
        for (tID in list) {
            val craft = getCraft(tID)
            if (craft == null)
                continue
            if (craft.size != ingredients.size)
                continue
            var ok = true
            for (c in craft) {
                if ((ingredients.get(c.first).toString() + " ") != (c.second.toString() + " ")) //si ingredient no presente o mala cantidad
                    ok = false
            }
            if (ok)
                return tID
        }
        return -1
    }



    fun addItemSet(itemSet: ObjectSet) {
        ItemSets.put(itemSet.id, itemSet)
    }

    fun getItemSet(tID: Int): ObjectSet? {
        return uncheckedCast(ItemSets.get(tID))
    }

    fun getItemSetNumber(): Int {
        return 250
    }

    fun getMapByPosInArray(mapX: Int, mapY: Int): ArrayList<GameMap> {
        val i = ArrayList<GameMap>()
        for (map in maps.values)
            if (map.getX() == mapX && map.getY() == mapY)
                i.add(map)
        return i
    }

    fun getMapByPosInArrayPlayer(mapX: Int, mapY: Int, player: Player): ArrayList<GameMap> {
        return maps.values.stream().filter { map -> map != null && map.getSubArea() != null && player.getCurMap().getSubArea() != null }.filter { map -> map.getX() == mapX && map.getY() == mapY && map.getSubArea()!!.area!!.superArea == player.getCurMap().getSubArea()!!.area!!.superArea }.collect(Collectors.toCollection(::ArrayList))
    }

    fun addGuild(g: Guild, save: Boolean) {
        Guildes.put(g.id, g)
        if (save)
            Database.getStatics().guildData.add(g)
    }

    fun guildNameIsUsed(name: String): Boolean {
        for (g in Guildes.values)
            if (g.name.equals(name, true))
                return true
        return false
    }

    fun guildEmblemIsUsed(emb: String): Boolean {
        for (g in Guildes.values) {
            if (g.emblem.equals(emb))
                return true
        }
        return false
    }

    fun getGuild(i: Int): Guild {
        var guild = Guildes.get(i)
        if(guild == null) {
            Database.getStatics().guildData.load(i)
            guild = Guildes.get(i)
        }
        return uncheckedCast(guild)
    }

    fun getGuildByName(name: String): Int {
        for (g in Guildes.values) {
            if (g.name.equals(name, true))
                return g.id
        }
        return -1
    }

    fun getGuildXpMax(_lvl_: Int): Long {
        var _lvl = _lvl_
        if (_lvl >= 200)
            _lvl = 199
        if (_lvl <= 1)
            _lvl = 1
        return experiences.get(_lvl + 1)!!.guilde
    }

    fun ReassignAccountToChar(account: Account) {
        Database.getStatics().playerData.loadByAccountId(account.id)
        players.values.stream().filter { player -> player.getAccID() == account.id }.forEach { player -> player.setAccount(account) }
    }

    /*public void ReassignAccountWebToAccount(AccountWeb accountweb) {
        Database.getStatics().accountData!!.loadByAccountWebId(accountweb.id)
        accounts.values.stream().filter { account -> account.getAccWebID() == accountweb.id }.forEach { account -> account.setWebaccount(accountweb) }
    }*/

    fun getZaapCellIdByMapId(i: Short): Int {
        for (zaap in Constant.ZAAPS.entries) {
            if (zaap.key == i.toInt())
                return zaap.value
        }
        return -1
    }

    fun getEncloCellIdByMapId(i: Short): Int {
        val map = getMap(i)
        if(map != null && map.getMountPark() != null && map.getMountPark()!!.cell > 0)
            return map.getMountPark()!!.cell
        return -1
    }

    fun delDragoByID(getId: Long) {
        (Dragodindes as java.util.Map<Any, Mount>).remove(getId)
    }

    fun removeGuild(id: Int) {
        this.getHouseManager().removeHouseGuild(id)
        GameMap.removeMountPark(id)
        Collector.removeCollector(id)
        Guildes.remove(id)
        Database.getDynamics().guildMemberData.deleteAll(id)
        Database.getStatics().guildData.delete(id)
    }

    fun unloadPerso(g: Int) {
        val toRem = players.get(g)
        if (!toRem!!.getItems().isEmpty())
            for (curObj in toRem.getItems().entries)
                objects.remove(curObj.key)
    }

    fun SuppressPerso(g: Int) {
        val toRem = players.get(g)
        if (!toRem!!.getItems().isEmpty()) {
            for (curObj in toRem.getItems().entries) {
                if(curObj.value.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){
                    World.world.removePets(curObj.key)
                }
                World.world.removeGameObject(curObj.key)
            }
        }

        if(!toRem.getStoreItems().isEmpty()){
            for (curObj in toRem.getStoreItems().entries) {
                World.world.removeGameObject(curObj.key)
            }
        }
    }

    fun newObjet(id: Long, template: Int, qua: Int, pos: Int, stats: String, puit: Int, rarity: Int, mimibiote: Int): GameObject? {
        if (getObjTemplate(template) == null) {
            return uncheckedCast(null)
        }

        if (template == 8378) {
            return Fragment(id, stats)
        } else if (getObjTemplate(template)!!.getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_ARCHI || getObjTemplate(template)!!.getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE || getObjTemplate(template)!!.getType() == Constant.ITEM_TYPE_PIERRE_AME_PLEINE_BOSS) {
            return SoulStone(id, qua, template, pos, stats)
        } else if (getObjTemplate(template)!!.getType() == 24 && (Constant.isCertificatDopeuls(getObjTemplate(template)!!.getId()) || getObjTemplate(template)!!.getId() == 6653)) {
            try {
                val txtStat = HashMap<Int, String>()
                txtStat.put(Constant.STATS_DATE, stats.substring(3) + "")
                return GameObject(id, template, qua, Constant.ITEM_POS_NO_EQUIPED, Stats(false, null), ArrayList<Effect>(), HashMap<Int, Int>(), txtStat, puit, rarity, mimibiote)
            } catch (e: Exception) {
                log.error("Error en newObjet", e)
                return GameObject(id, template, qua, pos, stats, 0,rarity, -1)
            }
        }
        else {
            return GameObject(id, template, qua, pos, stats, 0,rarity, mimibiote)
        }
    }

    fun getChangeHdv(): Map<Int, Int> {
        val changeHdv = HashMap<Int, Int>()
        changeHdv.put(8753, 8759) // HDV Annimaux
        changeHdv.put(4607, 4271) // HDV Alquimistas
        changeHdv.put(4622, 4216) // HDV Bijoutiers
        changeHdv.put(4627, 4232) // HDV Bricoleurs
        changeHdv.put(5112, 4178) // HDV Leñadores
        changeHdv.put(4562, 4183) // HDV Cordonniers
        changeHdv.put(8754, 8760) // HDV Bibliothèque
        changeHdv.put(5317, 4098) // HDV Forgerons
        changeHdv.put(4615, 4247) // HDV Pescadores
        changeHdv.put(4646, 4262) // HDV Recursos
        changeHdv.put(8756, 8757) // HDV Forjamagia
        changeHdv.put(4618, 4174) // HDV Sculpteurs
        changeHdv.put(4588, 4172) // HDV Tailleurs
        changeHdv.put(8482, 10129) // HDV Almas
        changeHdv.put(4595, 4287) // HDV Carniceros
        changeHdv.put(4630, 2221) // HDV Panaderos
        changeHdv.put(5311, 4179) // HDV Mineros
        changeHdv.put(4629, 4299) // HDV Campesinos
        changeHdv.put(-1, 1) // HDV Global
        return changeHdv
    }

    // Utilisé deux fois. Pour tous les modes HDV dans la fonction getHdv ci-dessous et dans le mode Vente de GameClient.java
    fun changeHdv(map: Int): Int {
        var map_ = map
        val changeHdv = getChangeHdv()
        if (changeHdv.containsKey(map)) {
            map_ = changeHdv.get(map_)!!
        }
        return map_
    }

    fun getHdv(map: Int): Hdv? {
        if(Hdvs.get(changeHdv(map)) != null){
            return uncheckedCast(Hdvs.get(changeHdv(map)))
        }
        else{
            return uncheckedCast(Hdvs.get(-1))
        }
    }

    fun getHdvs(): Collection<Hdv> {
        return Hdvs.values
    }

    @Synchronized
fun getNextObjectHdvId(): Int {
        nextObjectHdvId++
        return nextObjectHdvId
    }

    @Synchronized
fun setNextObjectHdvId(id: Int) {
        nextObjectHdvId = id
    }

    @Synchronized
fun getNextLineHdvId(): Int {
        nextLineHdvId++
        return nextLineHdvId
    }

    fun addHdvItem(compteID: Int, hdvID: Int, toAdd: HdvEntry) {
        if (hdvsItems.get(compteID) == null) //Si el cuenta no es en la memoire
            hdvsItems.put(compteID, HashMap()) //Añadido del cuenta clave:compteID y un nuevo Mapa<hdvID,objetos<>>
        if (hdvsItems.get(compteID)!!.get(hdvID) == null)
            hdvsItems.get(compteID)!!.put(hdvID, ArrayList())
        hdvsItems.get(compteID)!!.get(hdvID)!!.add(toAdd)
    }



    fun removeHdvItem(compteID: Int, hdvID: Int, toDel: HdvEntry) {
        hdvsItems.get(compteID)!!.get(hdvID)!!.remove(toDel)
    }

    fun addHdv(toAdd: Hdv) {
        Hdvs.put(toAdd.hdvId, toAdd)
    }

    fun getMyItems(compteID: Int): Map<Int, ArrayList<HdvEntry>> {
        if (hdvsItems.get(compteID) == null)//Si el cuenta no es en la memoire
            hdvsItems.put(compteID, HashMap()) //Añadido del cuenta clave:compteID y un nuevo Mapa<hdvID,objetos
        return uncheckedCast(hdvsItems.get(compteID))
    }

    fun getObjTemplates(): Collection<ObjectTemplate> {
        return ObjTemplates.values
    }

    fun priestRequest(boy: Player, girl: Player, asked: Player) {
        if(boy.getSexe() == 0 && girl.getSexe() == 1) {
            val map = boy.getCurMap()
            if (boy.getWife() != 0) {// 0 : mujer or 1 = homme
                boy.setBlockMovement(false)
                SocketManager.GAME_SEND_MESSAGE_TO_MAP(map, boy.getName() + " ya está casado !", Config.INSTANCE.colorMessage)
                return
            }
            if (girl.getWife() != 0) {
                boy.setBlockMovement(false)
                SocketManager.GAME_SEND_MESSAGE_TO_MAP(map, girl.getName() + " ya está casado !", Config.INSTANCE.colorMessage)
                return
            }
            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(map, "", -1, "Sacerdote", asked.getName() + " ¿aceptas casarte con " + (if (asked.getSexe() == 1) girl else boy).getName() + " ?")
            SocketManager.GAME_SEND_WEDDING(map, 617, (if (boy == asked) boy.getId() else girl.getId()), (if (boy == asked) girl.getId() else boy.getId()), -1)
        }
    }


    fun wedding(boy: Player, girl: Player, isOK: Int) {
        if (isOK > 0) {
            SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(boy.getCurMap(), "", -1, "Sacerdote", "Declaro " + boy.getName() + " y " + girl.getName() + " unidos por los lazos sagrados del matrimonio.")
            boy.setWife(girl.getId())
            girl.setWife(boy.getId())
        } else {
            SocketManager.GAME_SEND_Im_PACKET_TO_MAP(boy.getCurMap(), "048;" + boy.getName() + "~" + girl.getName())
        }
        boy.setisOK(0)
        boy.setBlockMovement(false)
        girl.setisOK(0)
        girl.setBlockMovement(false)
    }

    fun getAnimation(AnimationId: Int): Animation? {
        return uncheckedCast(Animations.get(AnimationId))
    }

    fun addAnimation(animation: Animation) {
        Animations.put(animation.id, animation)
    }

    fun addHouse(house: House) {
        Houses.put(house.id, house)
    }

    fun getHouse(id: Int): House? {
        return uncheckedCast(Houses.get(id))
    }

    fun addCollector(Collector: Collector) {
        collectors.put(Collector.id, Collector)
    }

    fun getCollector(CollectorID: Int): Collector? {
        return uncheckedCast(collectors.get(CollectorID))
    }

    fun addTrunk(trunk: Trunk) {
        trunks.put(trunk.id, trunk)
    }

    fun getTrunk(id: Int): Trunk? {
        return uncheckedCast(trunks.get(id))
    }

    fun addMountPark(mp: MountPark) {
        mountPark.put(mp.map.getId(), mp)
    }

    fun getMountPark(): Map<Short, MountPark> {
        return mountPark
    }

    fun parseMPtoGuild(GuildID: Int): String {
        val G = getGuild(GuildID)
        val enclosMax = (Math.floor(G.lvl.toDouble()).toInt().toByte() / 10)
        val packet = StringBuilder()
        packet.append(enclosMax)
        for (mp in mountPark.entries) {
            if (mp.value.guild != null
                    && mp.value.guild!!.id == GuildID) {
                packet.append("|").append(mp.value.map.getId()).append(";").append(mp.value.size).append(";").append(mp.value.maxObject) // Número de objetos para el último
                if (mp.value.getListOfRaising().size > 0) {
                    packet.append(";")
                    var primero = false
                    for (id in mp.value.getListOfRaising()) {
                        val dd = getMountById(id)
                        if (dd != null) {
                            if (primero)
                                packet.append(",")
                            packet.append(dd.getColor()).append(",").append(dd.getName()).append(",")
                            if (getPlayer(dd.getOwner()) == null)
                                packet.append("Sin maestro")
                            else
                                packet.append(getPlayer(dd.getOwner())!!.getName())
                            primero = true
                        }
                    }
                }
            }
        }
        return packet.toString()
    }

    fun totalMPGuild(GuildID: Int): Int {
        var i = 0
        for (mp in mountPark.entries)
            if (mp.value.guild != null && mp.value.guild!!.id == GuildID)
                i++
        return i
    }

    fun clearInactiveGuilds() {
        val i = 0
        val now = LocalDateTime.now()
        val firstDate = now.toLocalDate()
        val UnUsedDate = firstDate.plusMonths(-Constant.AUTO_CLEAN_MONTH.toLong())
        val Test = Guildes
        val ids = ArrayList<Int>()
        for (guild in Test.entries) {
            var isInactifGuild = true
            var hasMeneur = false
            val Members = guild.value.getPlayers()
            if(Members.size != 0){
                for (player in Members) {
                    val dateactuelle = guild.value.getMember(player.getId())!!.lastCo
                    val table = dateactuelle!!.javaSplit("~")
                    val lastConnection =LocalDate.parse(table[0]+"-"+table[1]+"-"+table[2])
                    val test = player.getGuildMember()
                    if(test != null && test.rank == 1){
                        if(!hasMeneur)
                            hasMeneur = true
                    }

                    if(test!!.rank != 1 && test.rights == 1){
                        test.setAllRights(test.rank, (test.getXpGive()).toByte(), 29694, test.player) //1 => Meneur (Todos derechos)
                        log.info("Se resetean los derechos de "+test.player.getName()+" porque derecho 1 pero no es líder")
                    }


                    if(lastConnection.isAfter(UnUsedDate) ){
                        isInactifGuild = false
                        //break 
                    }

                    if(!isInactifGuild && hasMeneur)
                        break
                }
            }

            if(isInactifGuild){
                log.info("El gremio " + guild.value.name +" está inactivo, se elimina")
                sendWebhookInformationsServeur("Eliminación del gremio **" + guild.value.name +"** car vide")
                ids.add(guild.value.id)
            }

            if(!hasMeneur && !isInactifGuild){

                var higherRank: GuildMember? = null
                for (gmember in guild.value.getMembers()) {
                    if(higherRank == null)
                        higherRank = gmember
                    if((gmember.rank < higherRank.rank) && gmember.rank != 0 ){
                        higherRank=gmember
                    }
                }

                if(higherRank != null) {
                    sendWebhookInformationsServeur("Nouveau meneur '**" + higherRank.player.getName() + "**' para el gremio **"+  higherRank.guild.name+ "**")
                    higherRank.setAllRights(1, (0).toByte(), 1, higherRank.player) //1 => Meneur (Todos derechos)
                }

            }
        }

        for (id in ids) {
            World.world.removeGuild(id)
        }


    }

    fun addChallenge(chal: String) {
        if (!Challenges.toString().isEmpty())
            Challenges.append(";")
        Challenges.append(chal)
    }

    @Synchronized
fun addPrisme(Prisme: Prism) {
        Prismes.put(Prisme.id, Prisme)
    }

    fun getClasse(id: Int): Classe? {
        return uncheckedCast(Classes.get(id))
    }
    fun getPrisme(id: Int): Prism? {
        return uncheckedCast(Prismes.get(id))
    }

    fun removePrisme(id: Int) {
        Prismes.remove(id)
    }

    fun AllPrisme(): Collection<Prism>? {
        if (Prismes.size > 0)
            return Prismes.values
        return uncheckedCast(null)
    }

    fun PrismesGeoposition(alignement: Int): String {
        var str = ""
        var isfirst = true
        var subareas = 0
        // Count
        var demonsubArea = 0
        var angesubArea = 0
        var demonArea = 0
        var angeArea = 0
        var totareasConquest = 0
        var neutralsubArea = 0
        for (subarea in subAreas.values) {
            if (!subarea.conquistable)
                continue
            if(subarea.alignement == 1) {
                angesubArea++
            }
            else if(subarea.alignement == 2){
                demonsubArea++
            }
            else {
                neutralsubArea++
            }
        }

        for (subarea in subAreas.values) {
            if (!subarea.conquistable)
                continue
            if (!isfirst)
                str += ";"
            str += "" + subarea.id + "," + (if (subarea.alignement == 0) -1 else subarea.alignement) + ",0,"
            if (getPrisme(subarea.prismId) == null)
                str += "0,1"
            else
                str += "" + (if (subarea.prismId == 0) 0 else getPrisme(subarea.prismId)!!.map) + ",1"
            isfirst = false
            subareas++
        }


        for (area in areas.values) {
            if(!area.canbeCapturable)
                continue
            totareasConquest++
            if (area.getAlignement() == 1)
                angeArea++
            else if (area.getAlignement() == 2)
                demonArea++
        }

        if (alignement == 1)
            str += "|" + angeArea
        else if (alignement == 2)
            str += "|" + demonArea
        str += "|" + totareasConquest + "|"
        isfirst = true
        for (area in areas.values) {
            if(!area.canbeCapturable)
                continue
            if (area.getAlignement() == 0)
                continue
            if (!isfirst)
                str += ";"
            str += "" + area.id + "," + area.getAlignement() + ",1," + (if (area.prismId == 0) 0 else 1)
            isfirst = false
        }

        if (alignement == 1) {
            str = "" + angesubArea + "|" + subareas + "|" + (subareas - (angesubArea + demonsubArea)) + "|" + str
        }
        else if (alignement == 2) {
            str = "" + demonsubArea + "|" + subareas + "|" + (subareas - (angesubArea + demonsubArea)) + "|" + str
        }
        return str
    }

    fun showPrismes(perso: Player) {
        for (subarea in subAreas.values) {
            if (subarea.alignement == 0)
                continue
            SocketManager.GAME_SEND_am_ALIGN_PACKET_TO_SUBAREA(perso, "" + subarea.id + "|" + subarea.alignement + "|1")
        }
    }

    @Synchronized
fun getNextIDPrisme(): Int {
        var max = -102
        for (a in Prismes.keys)
            if (a < max)
                max = a
        return max - 3
    }

    fun getHouseWithInMap(mapID: Short): House? {
        for (casa in Houses.values) {
            if (casa.getHouseMaps().contains(mapID)) {
                return uncheckedCast(casa)
            }
        }
        return uncheckedCast(null)
    }

    fun addPets(pets: Pet) {
        Pets.put(pets.templateId, pets)
    }

    fun getPets(Tid: Int): Pet? {
        return uncheckedCast(Pets.get(Tid))
    }

    fun getPets(): Collection<Pet>? {
        return Pets.values
    }

    fun addPetsEntry(pets: PetEntry) {
        PetsEntry.put(pets.objectId, pets)
    }

    fun getPetsEntry(guid: Long): PetEntry? {
        return uncheckedCast(PetsEntry.get(guid))
    }

    fun removePetsEntry(guid: Long): PetEntry {
        return uncheckedCast(PetsEntry.remove(guid))
    }

    fun removePets(guid: Long) {
        val pet = World.world.getPetsEntry(guid)
        if(pet != null) {
            World.world.removePetsEntry(guid)
            Database.getStatics().petData.delete(guid)
        }
    }


    fun getChallengeFromConditions(sevEnn: Boolean, sevAll: Boolean, bothSex: Boolean, EvenEnn: Boolean, MoreEnn: Boolean, hasCaw: Boolean, hasChaf: Boolean, hasRoul: Boolean, hasArak: Boolean, isBoss: Int, ecartLvlPlayer: Boolean, hasArround: Boolean, hasDisciple: Boolean, isSolo: Boolean): String {
        val toReturn = StringBuilder()
        var isFirst = true
        var isGood = false
        var cond: Int = 0
        for (chal in Challenges.toString().javaSplit(";")) {
            if (!isFirst && isGood)
                toReturn.append(";")
            isGood = true
            val id = Integer.parseInt(chal.javaSplit(",")[0])
            cond = Integer.parseInt(chal.javaSplit(",")[4])
            //Necessite varios enemigos
            if (((cond and 1) == 1) && !sevEnn)
                isGood = false
            //Necessite varios aliados
            if ((((cond shr 1) and 1) == 1) && !sevAll)
                isGood = false
            //Necessite los dos sexes
            if ((((cond shr 2) and 1) == 1) && !bothSex)
                isGood = false
            //Necessite un número pair de enemigos
            if ((((cond shr 3) and 1) == 1) && !EvenEnn)
                isGood = false
            //Ya no cessite de enemigos que de aliados
            if ((((cond shr 4) and 1) == 1) && !MoreEnn)
                isGood = false
            //Jardinier
            if (!hasCaw && (id == 7))
                isGood = false
            //Fossoyeur
            if (!hasChaf && (id == 12))
                isGood = false
            //Casino Royal
            if (!hasRoul && (id == 14))
                isGood = false
            //Araknophile
            if (!hasArak && (id == 15))
                isGood = false
            //Los mulas primero
            if (!ecartLvlPlayer && (id == 48))
                isGood = false
            //Contre un boss de mazmorra
            if (isBoss != -1 && id == 5)
                isGood = false
            //Hardi
            if (!hasArround && id == 36)
                isGood = false
            //Manos limpia
            //TODO Debug este chall
            if (/*!hasDisciple && */id == 19)
                isGood = false
            when (id) {
                47, 46, 45, 44 ->
                    if (isSolo)
                        isGood = false
            }

            when (isBoss) {
                1045 ->//Kimbo
                    when (id) {
                        37, 8, 1, 2 ->
                            isGood = false
                    }
                1072,//Tynril
                1085,//Tynril
                1086,//Tynril
                1087 ->//Tynril
                    when (id) {
                        36, 20 ->
                            isGood = false
                    }
                1071 ->//Rasboul Majeur
                    when (id) {
                        9, 22, 17, 47 ->
                            isGood = false
                    }
                780 ->//Skeunk
                    when (id) {
                        35, 25, 4, 32, 3, 31, 34 ->
                            isGood = false
                    }
                113 ->//DC
                    when (id) {
                        12, 15, 7, 41 ->
                            isGood = false
                    }
                612 ->//Maestro pandore
                    when (id) {
                        20, 37 ->
                            isGood = false
                    }
                478,//Bworker
                568,//Tanukoui san
                940 ->//Rata blanco
                    when (id) {
                        20 ->
                            isGood = false
                    }
                1188 ->//Blop multi
                    when (id) {
                        20, 46, 44 ->
                            isGood = false
                    }

                865,//Grozila
                866 ->//Grasmera
                    when (id) {
                        31, 32 ->
                            isGood = false
                    }

            }
            if (isGood)
                toReturn.append(chal)
            isFirst = false
        }
        return toReturn.toString()
    }

    fun verifyClone(p: Player) {
        if (p.getCurCell() != null && p.getFight() == null) {
            if (p.getCurCell()!!.getPlayers().contains(p)) {
                p.getCurCell()!!.removePlayer(p)
                Database.getStatics().playerData.update(p)
            }
        }
        if (p.isOnline())
            Database.getStatics().playerData.update(p)
    }

    fun getRandomChallenge(nombreChal: Int, challenges: String): ArrayList<String> {
        val MovingChals = ";1;2;8;36;37;39;40;" // Challenges de déplacements incompatibles
        var hasMovingChal = false
        val TargetChals = ";3;4;10;25;31;32;34;35;38;42;" // aquellos que ciblent
        var hasTargetChal = false
        val SpellChals = ";5;6;9;11;19;20;24;41;" // aquellos que obligan é lanzador especialmente
        var hasSpellChal = false
        val KillerChals = ";28;29;30;44;45;46;48;" // aquellos que dicen que debe matar
        var hasKillerChal = false
        val HealChals = ";18;43;" // aquellos que empéchent de curar
        var hasHealChal = false
        var compteur = 0
        var i = 0
        val toReturn = ArrayList<String?>()
        var chal: String? = null
        //toReturn.add("31,20,20,5")
        while (compteur < 100 && toReturn.size < nombreChal) {
            compteur++
            i = Formulas.getRandomValue(1, challenges.javaSplit(";").size)
            chal = challenges.javaSplit(";")[i - 1] // desafío al azar en la lista

            if (!toReturn.contains(chal))// si el desafío no y etaitaún no
            {
                if (MovingChals.contains(";" + chal.javaSplit(",")[0] + ";"))// si appartient a una lista
                    if (!hasMovingChal)// y que ningún de la lista no a ete elegido ya
                    {
                        hasMovingChal = true
                        toReturn.add(chal)
                        continue
                    } else
                        continue
                if (TargetChals.contains(";" + chal.javaSplit(",")[0] + ";"))
                    if (!hasTargetChal) {
                        hasTargetChal = true
                        toReturn.add(chal)
                        continue
                    } else
                        continue
                if (SpellChals.contains(";" + chal.javaSplit(",")[0] + ";"))
                    if (!hasSpellChal) {
                        hasSpellChal = true
                        toReturn.add(chal)
                        continue
                    } else
                        continue
                if (KillerChals.contains(";" + chal.javaSplit(",")[0] + ";"))
                    if (!hasKillerChal) {
                        hasKillerChal = true
                        toReturn.add(chal)
                        continue
                    } else
                        continue
                if (HealChals.contains(";" + chal.javaSplit(",")[0] + ";"))
                    if (!hasHealChal) {
                        hasHealChal = true
                        toReturn.add(chal)
                        continue
                    } else
                        continue
                toReturn.add(chal)
            }
            compteur++
        }
        return uncheckedCast(toReturn)
    }

    fun getCollectorByMap(id: Int): Collector? {

        for (Collector in getCollectors().entries) {
            val map = getMap(Collector.value.map)
            if (map!!.getId().toInt() == id) {
                return Collector.value
            }
        }
        return uncheckedCast(null)
    }

    fun reloadPlayerGroup() {
        GameServer.getClients().stream()
                .filter { client -> client != null && client.getPlayer() != null }
                .forEach { client -> Database.getStatics().playerData.reloadGroup(client.getPlayer()) }
    }

    fun reloadDrops() {
        try{
            Database.getDynamics().dropData.reload()
        }
       catch (e: Exception){
            //println("IciBase" + e)
       }
    }

    fun loadDropsBlackItem() {
        //Database.getDynamics().dropData!!.reload()
        val percents = ArrayList<Double>()
        percents.add(0.1)
        percents.add(0.12)
        percents.add(0.14)
        percents.add(0.16)
        percents.add(0.18)
        for (i in 10..180 step 10){
            val finalI = i
            val arrayBlackItem = ArrayList<ObjectTemplate>()
            val arrayMonstre = ArrayList<Monster>()
            try {
            getObjectsTemplates().values.stream().filter { objectTemplate -> objectTemplate != null && objectTemplate.getPanoId() == -1 && !objectTemplate.getStrTemplate().contains("32c#") && (!objectTemplate.getStrTemplate().isEmpty()) && !objectTemplate.getName().contains("Polyk")
                    && (objectTemplate.getLevel() >= finalI && objectTemplate.getLevel()<= finalI+9) && ArrayUtils.contains( Constant.ITEM_TYPE_OBJ_BLACK, objectTemplate.getType() )  && !isDropable(objectTemplate.getId()) && !ArrayUtils.contains(Constant.ITEMS_EXCLUDE_DROP,objectTemplate.getId())  }.forEach(arrayBlackItem::add)
            }
            catch (e: Exception){
                //println("aquí item" + e)
            }

            try {
               getMonstres().stream().filter { monster -> monster != null && ! (ArrayUtils.contains(Constant.FILTER_MONSTRE_SPE, monster.getType())) && ! (ArrayUtils.contains(Constant.EXCLUDE_MOBID_TODROP, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty())
                       && (getLvlMoyenMonstre(monster) >= finalI && getLvlMoyenMonstre(monster) <= finalI + 9) }.forEach(arrayMonstre::add)
           }
           catch (e: Exception){
                //println("aquí monstruo" + e)
           }

            if(arrayMonstre.size == 0){
                var k =1
                do {
                    val finalK = k
                    getMonstres().stream().filter { monster -> monster != null && ! (ArrayUtils.contains(Constant.FILTER_MONSTRE_SPE, monster.getType()))  && ! (ArrayUtils.contains(Constant.EXCLUDE_MOBID_TODROP, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty())
                            && (getLvlMoyenMonstre(monster) >= finalI && getLvlMoyenMonstre(monster) <= finalI + 9+ finalK) }.forEach(arrayMonstre::add)
                    k++
                }
                while(arrayMonstre.size<1)
            }
            //int rapport =  (Math.ceil((float)arrayBlackItem.size).toInt()/(arrayMonstre.size)).toFloat()
            var l =0
            var hasreset =false
            for (item in arrayBlackItem) {
                val Mob = arrayMonstre.get(l)
                var action = -1
                var condition = ""
                if(item.getLevel() > 175 && item.getLevel() <=180){
                     action = 10
                     condition = "1"
                }
                else if(item.getLevel() > 180){
                    action = 10
                    condition = "2"
                }
                val drop = World.Drop(item.getId(), percents, 0, action, -1, condition,false,true,false)
                Mob.addDrop(drop)
                l++
                if(l>=arrayMonstre.size){
                    l=0
                    hasreset =true
                }
                //println("")
            }

            if(l<arrayMonstre.size && !hasreset){
                var p =0
                for (x in l until arrayMonstre.size){
                    val Mob = arrayMonstre.get(x)
                    val item = arrayBlackItem.get(p)
                    var action = -1
                    var condition = ""
                    if(item.getLevel() > 175 && item.getLevel() <=180){
                        action = 10
                        condition = "1"
                    }
                    else if(item.getLevel() > 180){
                        action = 10
                        condition = "2"
                    }
                    val drop = World.Drop(item.getId(), percents, 0, action, -1, condition,false,true,false)
                    Mob.addDrop(drop)
                    p++
                    if(p>=arrayBlackItem.size){
                        p=0
                    }
                }
            }



        }
    }

    fun isDropable(id: Int): Boolean {
        val isdropable =false
        getMonstres()
        for (monstre in getMonstres()) {
            val drops = monstre.getDrops()
            for (drop in drops) {
                if(id == drop.getObjectId())
                    return true
            }
        }

        return isdropable
    }

    fun getLvlMoyenMonstre(monstre: Monster): Int {
        var levelmoyen = monstre.getGrade(3)!!.getLevel()
        if(levelmoyen<5){
            levelmoyen=5
        }
        if(levelmoyen>180){
            levelmoyen=180
        }
        return levelmoyen
    }

    fun reloadEndFightActions() {
        Database.getDynamics().endFightActionData.reload()
    }

    fun reloadNpcs() {
        Database.getDynamics().npcTemplateData.reload()
        questions.clear()
        Database.getDynamics().npcQuestionData.load()
        answers.clear()
        Database.getDynamics().npcAnswerData.load()
    }

    fun reloadHouses() {
        Houses.clear()
        Database.getStatics().houseData.load()
        Database.getDynamics().houseData.load()
    }

    fun reloadTrunks() {
        trunks.clear()
        Database.getStatics().trunkData.load()
        Database.getDynamics().trunkData.load()
    }

    fun reloadTitres() {
        titres.clear()
        Database.getStatics().titleData.load()
    }

    fun reloadMaps() {
        Database.getDynamics().mapData.reload()
    }

    fun reloadMountParks(i: Int) {
        Database.getStatics().mountParkData.reload(i)
        Database.getDynamics().mountParkData.reload(i)
    }

    fun reloadMonsters() {
        Database.getDynamics().monsterData.reload()
    }

    fun reloadQuests() {
        Database.getDynamics().questData.load()
    }

    fun reloadObjectsActions() {
        Database.getDynamics().objectActionData.reload()
    }

    fun reloadSpells() {
        Database.getDynamics().spellData.load()
    }

    fun reloadItems() {
        Database.getDynamics().objectTemplateData.load()
    }

    fun addSeller(player: Player) {
        if (player.getStoreItems().isEmpty())
            return

        val map = player.getCurMap().getId()
        if (Seller.get(map) == null) {
            val players = ArrayList<Int>()
            players.add(player.getId())
            Seller.put(map, players)
        } else {
            val players = ArrayList<Int>()
            players.add(player.getId())
            players.addAll(Seller.get(map)!!)
            Seller.remove(map)
            Seller.put(map, players)
        }
    }

    fun getSeller(map: Short): Collection<Int>? {
        return uncheckedCast(Seller.get(map))
    }

    fun removeSeller(player: Int, map: Short) {
        if(getSeller(map) != null)
            Seller.get(map)!!.remove(player)
    }

    /*public double getPwrPerEffet(int effect) {
        var r = 0.0
        when (effect) {
            EffectConstant.STATS_ADD_PA ->
                r = 100.0
            EffectConstant.STATS_ADD_PM2 ->
                r = 90.0
            EffectConstant.STATS_ADD_VIE ->
                r = 0.25
            EffectConstant.STATS_MULTIPLY_DOMMAGE ->
                r = 100.0
            EffectConstant.STATS_ADD_CC ->
                r = 30.0
            Constante.STATS_ADD_PO ->
                r = 51.0
            Constante.STATS_ADD_FORC ->
                r = 1.0
            Constante.STATS_ADD_AGIL ->
                r = 1.0
            Constante.STATS_ADD_PA2 ->
                r = 100.0
            Constante.STATS_ADD_DOMA2, Constante.STATS_ADD_DOMA ->
                r = 20.0
            Constante.STATS_ADD_EC ->
                r = 1.0
            Constante.STATS_ADD_CHAN ->
                r = 1.0
            Constante.STATS_ADD_SAGE ->
                r = 3.0
            Constante.STATS_ADD_VITA ->
                r = 0.25
            Constante.STATS_ADD_INTE ->
                r = 1.0
            Constante.STATS_ADD_PM ->
                r = 90.0
            Constante.STATS_ADD_PERDOM ->
                r = 2.0
            Constante.STATS_ADD_PDOM ->
                r = 2.0
            Constante.STATS_ADD_PODS ->
                r = 0.25
            Constante.STATS_ADD_AFLEE ->
                r = 1.0
            Constante.STATS_ADD_MFLEE ->
                r = 1.0
            Constante.STATS_ADD_INIT ->
                r = 0.1
            Constante.STATS_ADD_PROS ->
                r = 3.0
            Constante.STATS_ADD_SOIN ->
                r = 20.0
            Constante.STATS_CREATURE ->
                r = 30.0
            Constante.STATS_ADD_RP_TER ->
                r = 6.0
            Constante.STATS_ADD_RP_EAU ->
                r = 6.0
            Constante.STATS_ADD_RP_AIR ->
                r = 6.0
            Constante.STATS_ADD_RP_FEU ->
                r = 6.0
            Constante.STATS_ADD_RP_NEU ->
                r = 6.0
            Constante.STATS_TRAPDOM ->
                r = 15.0
            Constante.STATS_TRAPPER ->
                r = 2.0
            Constante.STATS_ADD_R_FEU ->
                r = 2.0
            Constante.STATS_ADD_R_NEU ->
                r = 2.0
            Constante.STATS_ADD_R_TER ->
                r = 2.0
            Constante.STATS_ADD_R_EAU ->
                r = 2.0
            Constante.STATS_ADD_R_AIR ->
                r = 2.0
            Constante.STATS_ADD_RP_PVP_TER ->
                r = 6.0
            Constante.STATS_ADD_RP_PVP_EAU ->
                r = 6.0
            Constante.STATS_ADD_RP_PVP_AIR ->
                r = 6.0
            Constante.STATS_ADD_RP_PVP_FEU ->
                r = 6.0
            Constante.STATS_ADD_RP_PVP_NEU ->
                r = 6.0
            Constante.STATS_ADD_R_PVP_TER ->
                r = 2.0
            Constante.STATS_ADD_R_PVP_EAU ->
                r = 2.0
            Constante.STATS_ADD_R_PVP_AIR ->
                r = 2.0
            Constante.STATS_ADD_R_PVP_FEU ->
                r = 2.0
            Constante.STATS_ADD_R_PVP_NEU ->
                r = 2.0
        }
        return r
    }

    fun getOverPerEffet(effect: Int): Double {
        var r = 0.0
        when (effect) {
            Constante.STATS_ADD_PA ->
                r = 0.0
            Constante.STATS_ADD_PM2 ->
                r = 404.0
            Constante.STATS_ADD_VIE ->
                r = 404.0
            Constante.STATS_MULTIPLY_DOMMAGE ->
                r = 0.0
            Constante.STATS_ADD_CC ->
                r = 3.0
            Constante.STATS_ADD_PO ->
                r = 0.0
            Constante.STATS_ADD_FORC ->
                r = 101.0
            Constante.STATS_ADD_AGIL ->
                r = 101.0
            Constante.STATS_ADD_PA2 ->
                r = 0.0
            Constante.STATS_ADD_DOMA2, Constante.STATS_ADD_DOMA ->
                r = 5.0
            Constante.STATS_ADD_EC ->
                r = 0.0
            Constante.STATS_ADD_CHAN ->
                r = 101.0
            Constante.STATS_ADD_SAGE ->
                r = 33.0
            Constante.STATS_ADD_VITA ->
                r = 404.0
            Constante.STATS_ADD_INTE ->
                r = 101.0
            Constante.STATS_ADD_PM ->
                r = 0.0
            Constante.STATS_ADD_PERDOM ->
                r = 50.0
            Constante.STATS_ADD_PDOM ->
                r = 50.0
            Constante.STATS_ADD_PODS ->
                r = 404.0
            Constante.STATS_ADD_AFLEE ->
                r = 0.0
            Constante.STATS_ADD_MFLEE ->
                r = 0.0
            Constante.STATS_ADD_INIT ->
                r = 1010.0
            Constante.STATS_ADD_PROS ->
                r = 33.0
            Constante.STATS_ADD_SOIN ->
                r = 5.0
            Constante.STATS_CREATURE ->
                r = 3.0
            Constante.STATS_ADD_RP_TER ->
                r = 16.0
            Constante.STATS_ADD_RP_EAU ->
                r = 16.0
            Constante.STATS_ADD_RP_AIR ->
                r = 16.0
            Constante.STATS_ADD_RP_FEU ->
                r = 16.0
            Constante.STATS_ADD_RP_NEU ->
                r = 16.0
            Constante.STATS_TRAPDOM ->
                r = 6.0
            Constante.STATS_TRAPPER ->
                r = 50.0
            Constante.STATS_ADD_R_FEU ->
                r = 50.0
            Constante.STATS_ADD_R_NEU ->
                r = 50.0
            Constante.STATS_ADD_R_TER ->
                r = 50.0
            Constante.STATS_ADD_R_EAU ->
                r = 50.0
            Constante.STATS_ADD_R_AIR ->
                r = 50.0
            Constante.STATS_ADD_RP_PVP_TER ->
                r = 16.0
            Constante.STATS_ADD_RP_PVP_EAU ->
                r = 16.0
            Constante.STATS_ADD_RP_PVP_AIR ->
                r = 16.0
            Constante.STATS_ADD_RP_PVP_FEU ->
                r = 16.0
            Constante.STATS_ADD_RP_PVP_NEU ->
                r = 16.0
            Constante.STATS_ADD_R_PVP_TER ->
                r = 50.0
            Constante.STATS_ADD_R_PVP_EAU ->
                r = 50.0
            Constante.STATS_ADD_R_PVP_AIR ->
                r = 50.0
            Constante.STATS_ADD_R_PVP_FEU ->
                r = 50.0
            Constante.STATS_ADD_R_PVP_NEU ->
                r = 50.0
        }
        return r
    }*/

    fun getTauxObtentionIntermediaire(bonus: Double, b1: Boolean, b2: Boolean): Double {
        var taux = bonus
        // 100.0 + 2*(30.0 + 2*10.0) => true true
        // 30.0 + 2*(10.0 + 2*3.0) => true false
        // 10.0 + 2*(3.0 + 2*1.0) => true true
        if (b1) {
            if (bonus == 100.0)
                taux += 2.0 * getTauxObtentionIntermediaire(30.0, true, b2)
            if (bonus == 30.0)
                taux += 2.0 * getTauxObtentionIntermediaire(10.0, (!b2), b2) // Si b2 es false entonces se calculera 2*3.0 en 10.0
            if (bonus == 10.0)
                taux += 2.0 * getTauxObtentionIntermediaire(3.0, (b2), b2) // Si b2 es true entonces se calculera aprés
            else if (bonus == 3.0)
                taux += 2.0 * getTauxObtentionIntermediaire(1.0, false, b2)
        }

        return taux
    }

    fun getMetierByMaging(idMaging: Int): Int {
        var mId = -1
        when (idMaging) {
            43 -> // FM Dagas
                mId = 17
            44 -> // FM Epées
                mId = 11
            45 -> // FM Martillos
                mId = 14
            46 -> // FM Palas
                mId = 20
            47 -> // FM Hachas
                mId = 31
            48 -> // FM Arcos
                mId = 13
            49 -> // FM Varitas
                mId = 19
            50 -> // FM Bétons
                mId = 18
            62 -> // Cordo
                mId = 15
            63 -> // Jaillo
                mId = 16
            64 -> // Costu
                mId = 27
        }
        return mId
    }

    fun getTempleByClasse(classe: Int): Int {
        var temple = -1
        when (classe) {
            Constant.CLASS_FECA -> // féca
                temple = 1554
            Constant.CLASS_OSAMODAS -> // osa
                temple = 1546
            Constant.CLASS_ENUTROF -> // énu
                temple = 1470
            Constant.CLASS_SRAM -> // sram
                temple = 6926
            Constant.CLASS_XELOR -> // xelor
                temple = 1469
            Constant.CLASS_ECAFLIP -> // éca
                temple = 1544
            Constant.CLASS_ENIRIPSA -> // éni
                temple = 6928
            Constant.CLASS_IOP -> // iop
                temple = 1549
            Constant.CLASS_CRA -> // cra
                temple = 1558
            Constant.CLASS_SADIDA -> // sadi
                temple = 1466
            Constant.CLASS_SACRIEUR -> // sacri
                temple = 6949
            Constant.CLASS_PANDAWA -> // panda
                temple = 8490
        }
        return temple
    }







    fun sendMessageToAll(message: String) {
        TimerWaiter.addNext(Runnable { World.world.getOnlinePlayers().stream()
                        .filter { player -> player != null && player.getGameClient() != null && player.isOnline() }
                        .forEach { player -> player.sendMessage(message) } },
                10, TimeUnit.SECONDS)
    }

    fun getPotentialBlackItem(level_: Int, fightdifficulty: Int): ArrayList<ObjectTemplate> {
        var level = level_
        val array = ArrayList<ObjectTemplate>()
        var boostdiff = 0
        when (fightdifficulty){
            // World.java:3244-3245: `case 0: break;` (no comparte cuerpo con el 1; boostdiff se queda como estaba)
            0 -> {}
            1 ->
                boostdiff = 5
            2 ->
                boostdiff = 10
            else ->
                boostdiff = 0
        }
        if(level>=175){
            level=175
        }
        val levelMin = if (level - 5 <= 1) 2 else level - 5
        val levelMax = level + 5 + boostdiff
        getObjectsTemplates().values.stream().filter { objectTemplate -> objectTemplate != null && objectTemplate.getPanoId() == -1 && !objectTemplate.getStrTemplate().contains("32c#") && !objectTemplate.getName().contains("Polyk")
                && (levelMin <= objectTemplate.getLevel() && objectTemplate.getLevel() <= levelMax) && ArrayUtils.contains( Constant.ITEM_TYPE_OBJ_BLACK, objectTemplate.getType() )   }.forEach(array::add)
        return array
    }

    fun getPotentialMount(level_: Int, fightdifficulty: Int): Drop {
        val level = level_
        var boostdiff = 1
        when (fightdifficulty){
            // World.java:3244-3245: `case 0: break;` (no comparte cuerpo con el 1; boostdiff se queda como estaba)
            0 -> {}
            1 ->
                boostdiff = 5
            2 ->
                boostdiff = 10
            3 ->
                boostdiff = 15
            4 ->
                boostdiff = 20
            else ->
                boostdiff = 1
        }
        var runesfinal: Drop? = null
        if(1 <= level && level <= 100 ){
            runesfinal = Drop(17197, 0.1*boostdiff, 0,false)
        }
        else if(100 < level && level <= 150 ){

            runesfinal = Drop(17198, 0.075*boostdiff, 0,false)
        }
        else if(150 < level && level <= 180 ){

            runesfinal = Drop(17199, 0.05*boostdiff, 0,false)
        }
        else if(180 < level){
            runesfinal = Drop(17200, 0.025*boostdiff, 0,false)
        }
        else{
            runesfinal = Drop(17197, 0.1*boostdiff, 0,false)
        }

        return runesfinal
    }

    fun getPotentialRuneReini(level_: Int, fightdifficulty: Int): Drop {
        val level = level_
        var boostdiff = 1
        when (fightdifficulty){
            // World.java:3244-3245: `case 0: break;` (no comparte cuerpo con el 1; boostdiff se queda como estaba)
            0 -> {}
            1 ->
                boostdiff = 5
            2 ->
                boostdiff = 10
            3 ->
                boostdiff = 15
            4 ->
                boostdiff = 20
            else ->
                boostdiff = 1
        }
        var runesfinal: Drop? = null
        if(1 <= level && level <= 100 ){
            runesfinal = Drop(17197, 0.1*boostdiff, 0,false)
        }
        else if(100 < level && level <= 150 ){

            runesfinal = Drop(17198, 0.075*boostdiff, 0,false)
        }
        else if(150 < level && level <= 180 ){

            runesfinal = Drop(17199, 0.05*boostdiff, 0,false)
        }
        else if(180 < level){
            runesfinal = Drop(17200, 0.025*boostdiff, 0,false)
        }
        else{
            runesfinal = Drop(17197, 0.1*boostdiff, 0,false)
        }

        return runesfinal
    }

    fun getPlayerPerName(nombre: String): Player {
        var p: Player? = null
        for (player in players.values) {
            if(player.getName().equals(nombre))
            {
                p = player
            }
        }
        return uncheckedCast(p)
    }

    fun addTitre(titre: Titre) {
        titres.put(titre.id, titre)
    }

    fun addSets(set: QuickSets) {
        QuickSets.put(set.id, set)
    }

    // PARA LA GESTIÓN DE REBOOT
    fun reboot(launch: Int, min: Int) {
        var time = 30
        var OffOn = 0
        try {
            OffOn = launch
            time = min
        } catch (e: Exception) {
            // ok
        }


        if (OffOn == 1 && isTimerStart() )// pide de demarer el reboot
        {
            //println("Reboot deja en cours")
        } else if (OffOn == 1 && !isTimerStart()) {
            if (time <= 5) {
                for (player in World.world.getOnlinePlayers()) {
                    player.sendServerMessage(Lang.get(player, 14))
                    player.send("M13")
                }
                Main.INSTANCE.fightAsBlocked = true
            }
            setTimer(createTimer(time))
            getTimer().start()
            setTimerStart(true)
            var timeMSG = "minutes"
            if (time <= 1)
                timeMSG = "minute"
            SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;" + time + " " + timeMSG)
        } else if (OffOn == 0 && isTimerStart() ) {
            getTimer().stop()
            setTimerStart(false)
            for (player in World.world.getOnlinePlayers()) {
                player.sendServerMessage("El mantenimiento ha sido cancelado, el servidor ya no se reiniciará.")
                player.sendServerMessage(Lang.get(player, 15))
            }
            Main.INSTANCE.fightAsBlocked = false
        } else if (OffOn == 0 && !isTimerStart() ) {
            //println("No hay ningún reinicio en marcha.")
        }
    }

    fun isTimerStart(): Boolean {
        return timerStart
    }

    fun setTimerStart(timerStart: Boolean) {
        this.timerStart = timerStart
    }

    fun getTimer(): Timer {
        return uncheckedCast(timer)
    }

    fun setTimer(timer: Timer) {
        this.timer = timer
    }

    fun createTimer(timer: Int): Timer {
        sendWebhookInformationsServeur("Un reinicio ha sido programado en "+timer+ " minutes.")
        val action = object : ActionListener {
            var time = timer
            override fun actionPerformed(event: ActionEvent) {
                time = time - 1
                if (time == 1)
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;" + time + " minute")
                else
                    SocketManager.GAME_SEND_Im_PACKET_TO_ALL("115;" + time + " minutes")
                if (time <= 0) Main.INSTANCE.stop("Shutdown by WebSite or DiscordBot")
            }
        }
        return Timer(60000, action)
    }

    fun getMobgradeBetweenLvl(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && ! (ArrayUtils.contains(Constant.FILTER_MONSTRE_SPE, monster.getType())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty()) && (monster.getAlign() == -1)
                && ! (ArrayUtils.contains(Constant.BOSS_ID, monster.getId())) && ! (ArrayUtils.contains(Constant.EXCEPTION_HOTOMANI_MONSTRES, monster.getId())) && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }

    fun getMobgradeBetweenLvlGladia(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && ! (org.apache.commons.lang.ArrayUtils.contains(Constant.FILTER_MONSTRE_SPE, monster.getType())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty()) && (monster.getAlign() == -1)
                && ! (org.apache.commons.lang.ArrayUtils.contains(Constant.BOSS_ID, monster.getId())) && ! (org.apache.commons.lang.ArrayUtils.contains(Constant.EXCEPTION_GLADIATROOL_MONSTRES, monster.getId())) && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }

    fun getArchiMobgradeBetweenLvl(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && (ArrayUtils.contains(Constant.MONSTRE_TYPE_ARCHI, monster.getType())) && ! (ArrayUtils.contains(Constant.EXCEPTION_HOTOMANI_ARCHI, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty())
                && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }

    fun getArchiMobgradeBetweenLvlGladia(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && (org.apache.commons.lang.ArrayUtils.contains(Constant.MONSTRE_TYPE_ARCHI, monster.getType())) && ! (org.apache.commons.lang.ArrayUtils.contains(Constant.EXCEPTION_GLADIATROOL_ARCHI, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty())
                && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }


    fun getBossMobgradeBetweenLvl(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && (ArrayUtils.contains(Constant.BOSS_ID, monster.getId())) && ! (ArrayUtils.contains(Constant.EXCEPTION_HOTOMANI_BOSS, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty()) && (monster.getAlign() == -1)
                && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }

    fun getBossMobgradeBetweenLvlGladia(min: Int, max: Int): ArrayList<Monster.MobGrade> {
        val arrayMonstre = ArrayList<Monster>()
        val arrayMobgrade = ArrayList<Monster.MobGrade>()
        getMonstres().stream().filter { monster -> monster != null && (ArrayUtils.contains(Constant.BOSS_ID, monster.getId())) && ! (ArrayUtils.contains(Constant.EXCEPTION_GLADIATROOL_BOSS, monster.getId())) && ! (monster.getGrade(1)!!.getSpells().keys.isEmpty()) && (monster.getAlign() == -1)
                && (getLvlMax(monster) >= min && getLvlMax(monster) < max) }.forEach(arrayMonstre::add)
        for (mob in arrayMonstre) {
            arrayMobgrade.add(mob.getGrade(5)!!)
        }
        return arrayMobgrade
    }


    fun getLvlMax(monstre: Monster): Int {
        val levelmoyen = monstre.getGrade(5)!!.getLevel()
        return levelmoyen
    }

    fun removeAccount(guid: Int) {
            accounts.remove(guid)
    }

    fun updateGameObject(obj: GameObject) {

    }

    class Drop {
        private var objectId = 0
        private var ceil = 0
        private var action = 0
        private var level = 0
        private var condition: String? = null
        private var percents: ArrayList<Double>? = null
        private var localPercent = 0.0
        private var isOnAllMob = false
        private var isBlackitem = false
        private var isNoPPInfluence = false

        constructor(objectId: Int, percents: ArrayList<Double>?, ceil: Int, action: Int, level: Int, condition: String?, isOnAllMob: Boolean, isBlackitem: Boolean, isNoPPInfluence: Boolean) {
            this.objectId = objectId
            this.percents = percents
            this.ceil = ceil
            this.action = action
            this.level = level
            this.condition = condition
            this.isOnAllMob = isOnAllMob
            this.isBlackitem = isBlackitem
            this.isNoPPInfluence= isNoPPInfluence
        }

        constructor(objectId: Int, percent: Double, ceil: Int, isNoPPInfluence: Boolean) {
            this.objectId = objectId
            this.localPercent = percent
            this.ceil = ceil
            this.action = -1
            this.level = -1
            this.condition = ""
            this.isOnAllMob=false
            this.isBlackitem=false
            this.isNoPPInfluence=isNoPPInfluence
        }

        fun getObjectId(): Int {
            return objectId
        }

        fun getisOnAllMob(): Boolean {
            return isOnAllMob
        }

        fun getCeil(): Int {
            return ceil
        }

        fun getAction(): Int {
            return action
        }

        fun isBlackitem(): Boolean {
            return isBlackitem
        }

        fun isNoPPInfluence(): Boolean {
            return isNoPPInfluence
        }

        fun setNoPPInfluence(value: Boolean) {
             this.isNoPPInfluence = value
        }

        fun getLevel(): Int {
            return level
        }

        fun getCondition(): String {
            return uncheckedCast(condition)
        }

        fun getLocalPercent(): Double {
            return localPercent
        }

        fun setLocalPercent(localPercent: Double) {
            this.localPercent = localPercent
        }

        fun copy(grade: Int): Drop? {
            val drop = Drop(this.objectId, null, this.ceil, this.action, this.level, this.condition,this.isOnAllMob,this.isBlackitem,this.isNoPPInfluence)
            if(this.percents == null) return uncheckedCast(null)
            if(this.percents!!.isEmpty()) return uncheckedCast(null)
            try {
                if (this.percents!!.get(grade - 1) == null) return uncheckedCast(null)
                drop.localPercent = this.percents!!.get(grade - 1)
            } catch (ignored: IndexOutOfBoundsException) { return uncheckedCast(null); }
            return drop
        }

        fun getPercentbyGrade(Grade: Int): Double {
            val percent = percents!!.get(Grade -1)
            return percent
        }
    }

    fun getCasaDentroPorMapa(mapaID: Short): House? {
        for (casa in Houses.values) {
            if (casa.getHouseMaps().contains(mapaID)) {
                return uncheckedCast(casa)
            }
        }
        return uncheckedCast(null)
    }

    // Los campos siguen la nulabilidad de los argumentos de tipo: el constructor siempre
    // los asigna (World.java: Couple(L s, R i)). Couple<Short, String?> sigue admitiendo null.
    class Couple<L, R>(@JvmField var first: L, @JvmField var second: R)


    class ExpLevel {
        @JvmField var perso: Long = 0
        @JvmField var metier = 0
        @JvmField var mount = 0
        @JvmField var pvp = 0
        @JvmField var guilde: Long = 0
        @JvmField var tourmenteurs: Long = 0
        @JvmField var bandits: Long = 0

        constructor(c: Long, m: Int, d: Int, p: Int, t: Long, b: Long) {
            perso = c
            metier = m
            this.mount = d
            pvp = p
            guilde = perso * 10
            tourmenteurs = t
            bandits = b
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

