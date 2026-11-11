/*
Versión: 1.0.68
Author: Demonis contributor
Script/File: Config.java
Descripción: Carga la configuración Game, el modo Azuriom y el activación global de el agresión automático de grupos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package kernel;

import java.io.File;
import java.io.FileInputStream;
import java.util.Properties;

/**
 * Configuración del servidor de juego.
 *
 * Remplace l'ancien couple Kotlin Config.kt / ConfigReader.kt (lib konfig).
 * Les valeurs sont lues depuis config.properties, une variable d'environnement
 * pudiendo sobrecargar una clave (comportement konfig "EnvironmentVariables overriding").
 *
 * Recordatorio konfig : el nombre de propiedad Kotlin con de underscores se convierte una clave
 * avec des tirets (percent_exo -> rate.percent-exo). Le camelCase est conservé.
 * Les clés ci-dessous sont donc celles du fichier config.properties.
 */
class Config private constructor() {

    private val props = Properties()

    val startTime: Long = System.currentTimeMillis()

    var LOG: Boolean = false
    var AUTO_CLEAN: Boolean = false
    var AZURIOM: Boolean = false
    var LINUX: Boolean = false
    var HALLOWEEN: Boolean = false
    var NOEL: Boolean = false
    var HEROIC: Boolean = false
    var DISCORD_BOT: Boolean = false
    var DISCORD_WH: Boolean = false
    var HDV_GLOBAL: Boolean = false

    var NAVIGATION_EDGE_ENABLED: Boolean = false
    var AUTOPILOT_ENABLED: Boolean = false
    var AUTOPILOT_MAX_MAPS: Int = 0
    /** Cuentas conectadas a la vez en el game desde una misma IP (Pippop, 4-nov-2026); 0 = sin límite. */
    var MAX_ACCOUNTS_PER_IP: Int = 0

    /** Sprint 40: los grupos lanzan combate por distancia (`options.monsterAggro`, apagada). */
    var MONSTER_AGGRESSION_ENABLED: Boolean = false
    /** Sprint 40: agresión entre jugadores en el mapa (`options.playerAggression`, apagada). */
    var PLAYER_AGGRESSION_ENABLED: Boolean = false

    /** Sprint 42: donaciones por Ko-fi (`docs/donaciones.md`). Sin token, el webhook contesta 503. */
    var DONATIONS_ENABLED: Boolean = false
    var KOFI_TOKEN: String = ""
    var KOFI_URL: String = ""
    var DONATIONS_POINTS_PER_EURO: Int = 0
    var DONATIONS_HTTP_PORT: Int = 0

    /** Sprints 44 y 45: Kolizeum 1 contra 1 con fantasmas y liga mensual (`docs/pvp-fantasma.md`). */
    var LEAGUE_ENABLED: Boolean = false
    var LEAGUE_QUEUE_WAIT_SECONDS: Int = 0
    var LEAGUE_ATTACKS_PER_DAY: Int = 0
    var LEAGUE_DEFENSES_PER_DAY: Int = 0
    var LEAGUE_MIN_LEVEL: Int = 0
    // Solo para pruebas en local: deja emparejar en vivo dos clientes con la misma IP.
    var LEAGUE_SAME_IP_ALLOWED: Boolean = false

    var WORLD_BOTS_ENABLED: Boolean = false
    var WORLD_BOTS_MAX_GLOBAL: Int = 0
    var WORLD_BOTS_MAX_PER_MAP: Int = 0
    var WORLD_BOTS_MIN_ACTION_SECONDS: Int = 0
    var WORLD_BOTS_MAX_ACTION_SECONDS: Int = 0
    var WORLD_BOTS_INTERMAP_PERCENT: Int = 0
    var WORLD_BOTS_ALLOWED_MAPS: String? = null

    var AUTO_HDV_ENABLED: Boolean = false
    var AUTO_HDV_MAX_OFFERS: Int = 0
    var AUTO_HDV_INTERVAL_SECONDS: Int = 0
    var AUTO_HDV_BATCH_SIZE: Int = 0
    var AUTO_HDV_PRICE_MIN_COEFFICIENT: Double = 0.0
    var AUTO_HDV_PRICE_MAX_COEFFICIENT: Double = 0.0
    var AUTO_HDV_MIN_LEVEL: Int = 0
    var AUTO_HDV_MAX_LEVEL: Int = 0
    var AUTO_HDV_TTL_MINUTES: Int = 0
    var AUTO_HDV_ALLOWED_CATEGORIES: String? = null
    var AUTO_HDV_STACKABLE_TYPES: String? = null
    var AUTO_HDV_JET_RANDOM_WEIGHT: Int = 0
    var AUTO_HDV_JET_PERFECT_WEIGHT: Int = 0
    var AUTO_HDV_JET_OVER_WEIGHT: Int = 0
    var AUTO_HDV_OVER_MIN_PERCENT: Double = 0.0
    var AUTO_HDV_OVER_MAX_PERCENT: Double = 0.0
    var AUTO_HDV_DOFUS_CHANCE_PERCENT: Double = 0.0
    var AUTO_HDV_REQUIRE_MARKET_HISTORY: Boolean = false
    var AUTO_HDV_EXO_CHANCE_PERCENT: Double = 0.0
    var AUTO_HDV_EXO_STOCK_PERCENT: Double = 0.0
    var AUTO_HDV_PET_MIN_PERCENT: Int = 0
    var AUTO_HDV_PET_MAX_PERCENT: Int = 0

    var DUAL_CLASS_ENABLED: Boolean = false
    var DUAL_CLASS_FORBIDDEN_PAIRS: String? = null

    var STAR_PERSISTENCE_ENABLED: Boolean = false
    var STAR_PERSISTENCE_SAVE_MINUTES: Int = 0

    var TEAM_MATCH: Boolean = false
    var DEATH_MATCH: Boolean = false
    var AUTO_EVENT: Boolean = false
    var AUTO_REBOOT: Boolean = false
    var ALL_ZAAP: Boolean = false
    var ALL_EMOTE: Boolean = false

    var isSaving = false
    // Upstream 1.14.8 (Config.java:94): lo leen el exchange y el hilo de apagado.
    @Volatile
    var isRunning = false

    var ENCRYPT_PACKET: Boolean = false
    var TIME_PER_EVENT: Short = 0

    var START_MAP: Int = 0
    var START_CELL: Int = 0
    var RATE_KAMAS: Int = 0
    var RATE_DROP: Int = 0
    var RATE_HONOR: Int = 0
    var RATE_JOB: Int = 0
    var RATE_XP: Double = 0.0
    var RATE_FM: Int = 0
    var PERCENT_EXO: Int = 0

    var DISCORD_KEY: String? = null
    var DISCORD_CHANNEL_COMMAND: String? = null
    var DISCORD_CHANNEL_EVENT: String? = null
    var DISCORD_CHANNEL_LOG: String? = null
    var DISCORD_CHANNEL_INFO: String? = null
    var DISCORD_CHANNEL_FAILLE: String? = null

    var PRIX_CHANGEMENT_CLASSE: Int = 0
    var PRIX_CHANGEMENT_COULEUR: Int = 0
    var PRIX_CHANGEMENT_PSEUDO: Int = 0

    var exchangePort: Int = 0
    var gamePort: Int = 0

    /** Dirección en la que escucha el game; vacía, todas (sprint 43: `127.0.0.1` en la VPS, tras la pasarela). */
    var gameListen: String = ""
    var exchangeIp: String? = null
    var loginHostDB: String? = null
    var loginPortDB: Int = 0
    var loginNameDB: String? = null
    var loginUserDB: String? = null
    var loginPassDB: String? = null

    var siteHostDB: String? = null
    var sitePortDB: Int = 0
    var siteNameDB: String? = null
    var siteUserDB: String? = null
    var sitePassDB: String? = null

    var hostDB: String? = null
    var portDB: Int = 0
    var nameDB: String? = null
    var userDB: String? = null
    var passDB: String? = null
    var ip: String? = null

    var SERVER_ID: Int = 0
    var SERVER_KEY: String? = null
    var SERVER_NAME: String? = null
    var SERVER_VER: String? = null

    var url: String = "http://127.0.0.1"
    var startMessage: String? = null
    var colorMessage: String = "B9121B"

    var subscription: Boolean = false

    var startKamas: Long = 0
    var startLevel: Int = 0

    init {
        load()

        this.LOG = bool("mode.log")
        // La eliminación automático de cuentas/personajes inactivos es desactivada.
        // Los suppressions explicites de administration quedan indépendantes de este ajuste.
        this.AUTO_CLEAN = false
        this.AZURIOM = bool("mode.azuriom")
        this.LINUX = bool("mode.linux")
        this.HALLOWEEN = bool("mode.halloween")
        this.NOEL = bool("mode.christmas")
        this.HEROIC = bool("mode.heroic")
        this.DISCORD_BOT = bool("mode.discordBot")
        this.DISCORD_WH = bool("mode.discordWebhooks")
        this.HDV_GLOBAL = bool("mode.hdvGlobal")

        this.NAVIGATION_EDGE_ENABLED = boolOrDefault("navigation.edge.enabled", true)
        this.AUTOPILOT_ENABLED = boolOrDefault("autopilot.enabled", true)
        this.AUTOPILOT_MAX_MAPS = intOrDefault("autopilot.maxMaps", 250)
        this.MAX_ACCOUNTS_PER_IP = intOrDefault("options.maxAccountsPerIp", 3)

        this.MONSTER_AGGRESSION_ENABLED = boolOrDefault("options.monsterAggro", feature.aggression.Aggression.DEFAULT_MONSTER_AGGRO)
        this.PLAYER_AGGRESSION_ENABLED = boolOrDefault("options.playerAggression", feature.aggression.Aggression.DEFAULT_PLAYER_AGGRESSION)

        this.DONATIONS_ENABLED = boolOrDefault("donations.enabled", false)
        this.KOFI_TOKEN = strOrDefault("donations.kofi.token", "")
        this.KOFI_URL = strOrDefault("donations.kofi.url", "")
        this.DONATIONS_POINTS_PER_EURO = intOrDefault("donations.points_per_euro", feature.donations.Donations.DEFAULT_POINTS_PER_EURO)
        this.DONATIONS_HTTP_PORT = intOrDefault("donations.http.port", feature.donations.Donations.DEFAULT_HTTP_PORT)

        this.LEAGUE_ENABLED = boolOrDefault("league.enabled", false)
        this.LEAGUE_QUEUE_WAIT_SECONDS = intOrDefault("league.queue.wait_seconds", feature.league.League.DEFAULT_WAIT_SECONDS)
        this.LEAGUE_ATTACKS_PER_DAY = intOrDefault("league.attacks.per_day", feature.league.League.DEFAULT_ATTACKS_PER_DAY)
        this.LEAGUE_DEFENSES_PER_DAY = intOrDefault("league.defenses.per_day", feature.league.League.DEFAULT_DEFENSES_PER_DAY)
        this.LEAGUE_MIN_LEVEL = intOrDefault("league.min_level", feature.league.League.DEFAULT_MIN_LEVEL)
        this.LEAGUE_SAME_IP_ALLOWED = boolOrDefault("league.same_ip_allowed", false)

        this.WORLD_BOTS_ENABLED = boolOrDefault("bots.world.enabled", true)
        this.WORLD_BOTS_MAX_GLOBAL = intOrDefault("bots.world.maxGlobal", 20)
        this.WORLD_BOTS_MAX_PER_MAP = intOrDefault("bots.world.maxPerMap", 2)
        this.WORLD_BOTS_MIN_ACTION_SECONDS = intOrDefault("bots.world.minActionSeconds", 8)
        this.WORLD_BOTS_MAX_ACTION_SECONDS = intOrDefault("bots.world.maxActionSeconds", 30)
        this.WORLD_BOTS_INTERMAP_PERCENT = intOrDefault("bots.world.intermapPercent", 20)
        this.WORLD_BOTS_ALLOWED_MAPS = strOrDefault("bots.world.allowedMaps", "")

        this.AUTO_HDV_ENABLED = boolOrDefault("hdv.auto.enabled", true)
        this.AUTO_HDV_MAX_OFFERS = intOrDefault("hdv.auto.maxOffers", 100)
        this.AUTO_HDV_INTERVAL_SECONDS = intOrDefault("hdv.auto.intervalSeconds", 60)
        this.AUTO_HDV_BATCH_SIZE = intOrDefault("hdv.auto.batchSize", 5)
        this.AUTO_HDV_PRICE_MIN_COEFFICIENT = dblOrDefault("hdv.auto.priceMinCoefficient", 0.80)
        this.AUTO_HDV_PRICE_MAX_COEFFICIENT = dblOrDefault("hdv.auto.priceMaxCoefficient", 1.20)
        this.AUTO_HDV_MIN_LEVEL = intOrDefault("hdv.auto.minLevel", 1)
        this.AUTO_HDV_MAX_LEVEL = intOrDefault("hdv.auto.maxLevel", 200)
        this.AUTO_HDV_TTL_MINUTES = intOrDefault("hdv.auto.ttlMinutes", 1440)
        this.AUTO_HDV_ALLOWED_CATEGORIES = strOrDefault("hdv.auto.allowedCategories", "*")
        this.AUTO_HDV_STACKABLE_TYPES = strOrDefault("hdv.auto.stackableTypes", "12,15,26,33,34,35,36,38,39,40,41,42,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,62,63,64,65,66,68,69,70,71,78,79,84,90,95,96,98,103,105,106,107,108,109,110,111")
        this.AUTO_HDV_JET_RANDOM_WEIGHT = intOrDefault("hdv.auto.jetRandomWeight", 70)
        this.AUTO_HDV_JET_PERFECT_WEIGHT = intOrDefault("hdv.auto.jetPerfectWeight", 25)
        this.AUTO_HDV_JET_OVER_WEIGHT = intOrDefault("hdv.auto.jetOverWeight", 5)
        this.AUTO_HDV_OVER_MIN_PERCENT = dblOrDefault("hdv.auto.overMinPercent", 5.0)
        this.AUTO_HDV_OVER_MAX_PERCENT = dblOrDefault("hdv.auto.overMaxPercent", 15.0)
        this.AUTO_HDV_DOFUS_CHANCE_PERCENT = dblOrDefault("hdv.auto.dofusChancePercent", 0.10)
        this.AUTO_HDV_REQUIRE_MARKET_HISTORY = boolOrDefault("hdv.auto.requireMarketHistory", true)
        this.AUTO_HDV_EXO_CHANCE_PERCENT = Math.max(0.0, Math.min(1.0, dblOrDefault("hdv.auto.exoChancePercent", 0.10)))
        this.AUTO_HDV_EXO_STOCK_PERCENT = Math.max(0.0, Math.min(1.0, dblOrDefault("hdv.auto.exoStockPercent", 0.10)))
        this.AUTO_HDV_PET_MIN_PERCENT = intOrDefault("hdv.auto.petMinPercent", 50)
        this.AUTO_HDV_PET_MAX_PERCENT = intOrDefault("hdv.auto.petMaxPercent", 100)

        this.DUAL_CLASS_ENABLED = boolOrDefault("dualclass.enabled", true)
        this.DUAL_CLASS_FORBIDDEN_PAIRS = strOrDefault("dualclass.forbiddenPairs", "")

        this.STAR_PERSISTENCE_ENABLED = boolOrDefault("stars.persistence.enabled", true)
        this.STAR_PERSISTENCE_SAVE_MINUTES = intOrDefault("stars.persistence.saveMinutes", 5)

        this.TEAM_MATCH = bool("options.teamMatch")
        this.DEATH_MATCH = bool("options.deathMatch")
        this.AUTO_EVENT = bool("options.event.active")
        this.AUTO_REBOOT = bool("options.autoReboot")
        this.ALL_ZAAP = bool("options.allZaap")
        this.ALL_EMOTE = bool("options.allEmote")

        this.ENCRYPT_PACKET = bool("options.encryptPacket")
        this.TIME_PER_EVENT = intVal("options.event.timePerEvent").toShort()

        this.START_MAP = intVal("options.start.map")
        this.START_CELL = intVal("options.start.cell")
        this.RATE_KAMAS = intVal("rate.kamas")
        this.RATE_DROP = intVal("rate.farm")
        this.RATE_HONOR = intVal("rate.honor")
        this.RATE_JOB = intVal("rate.job")
        this.RATE_XP = dbl("rate.xp")
        this.RATE_FM = intVal("rate.fm")
        this.PERCENT_EXO = intVal("rate.percent-exo")

        this.DISCORD_KEY = str("discord.key")
        this.DISCORD_CHANNEL_COMMAND = str("discord.channelId.command")
        this.DISCORD_CHANNEL_EVENT = str("discord.channelId.event")
        this.DISCORD_CHANNEL_LOG = str("discord.channelId.log")
        this.DISCORD_CHANNEL_INFO = str("discord.channelId.info")
        this.DISCORD_CHANNEL_FAILLE = str("discord.channelId.faille")

        this.PRIX_CHANGEMENT_CLASSE = intVal("prix.prix-changement-classe")
        this.PRIX_CHANGEMENT_COULEUR = intVal("prix.prix-changement-couleur")
        this.PRIX_CHANGEMENT_PSEUDO = intVal("prix.prix-changement-pseudo")

        this.exchangePort = intVal("exchange.port")
        this.gamePort = intVal("server.port")
        this.gameListen = strOrDefault("server.listen", "")
        this.exchangeIp = str("exchange.host")
        this.loginHostDB = str("database.login.host")
        this.loginPortDB = intVal("database.login.port")
        this.loginNameDB = str("database.login.name")
        this.loginUserDB = str("database.login.user")
        this.loginPassDB = str("database.login.pass")

        this.siteHostDB = str("database.site.host")
        this.sitePortDB = intVal("database.site.port")
        this.siteNameDB = str("database.site.name")
        this.siteUserDB = str("database.site.user")
        this.sitePassDB = str("database.site.pass")

        this.hostDB = str("database.game.host")
        this.portDB = intVal("database.game.port")
        this.nameDB = str("database.game.name")
        this.userDB = str("database.game.user")
        this.passDB = str("database.game.pass")
        this.ip = str("server.host")

        this.SERVER_ID = intVal("server.id")
        this.SERVER_KEY = str("server.key")
        this.SERVER_NAME = str("server.name")
        this.SERVER_VER = str("server.version")

        this.subscription = bool("options.subscription")

        this.startKamas = lng("options.start.kamas")
        this.startLevel = intVal("options.start.level")

        this.startMessage = str("options.start.message")
    }

    private fun load() {
        try {
            FileInputStream(File("config.properties")).use { `in` -> props.load(`in`) }
        } catch (e: Exception) {
            throw RuntimeException("Imposible cargar config.properties", e)
        }
    }

    /** Sobrecarga posible por variable de entorno (clave en MAYÚSCULAS, '.' y '-' -> '_'). */
    private fun raw(key: String): String {
        val env = System.getenv(key.uppercase().replace('.', '_').replace('-', '_'))
        if (env != null) return env
        val v = props.getProperty(key)
        if (v == null) {
            throw RuntimeException("config.properties : clave ausente '$key'")
        }
        return v.trim()
    }

    private fun str(key: String): String {
        return raw(key)
    }

    private fun intVal(key: String): Int {
        return raw(key).toInt()
    }

    private fun lng(key: String): Long {
        return raw(key).toLong()
    }

    private fun dbl(key: String): Double {
        return raw(key).toDouble()
    }

    private fun bool(key: String): Boolean {
        return raw(key).toBoolean()
    }

    private fun rawOrDefault(key: String, defaultValue: String): String {
        val env = System.getenv(key.uppercase().replace('.', '_').replace('-', '_'))
        if (env != null) return env.trim()
        val value = props.getProperty(key)
        return value?.trim() ?: defaultValue
    }

    private fun strOrDefault(key: String, defaultValue: String): String {
        return rawOrDefault(key, defaultValue)
    }

    private fun intOrDefault(key: String, defaultValue: Int): Int {
        try {
            return rawOrDefault(key, defaultValue.toString()).toInt()
        } catch (ignored: NumberFormatException) {
            return defaultValue
        }
    }

    private fun dblOrDefault(key: String, defaultValue: Double): Double {
        try {
            return rawOrDefault(key, defaultValue.toString()).toDouble()
        } catch (ignored: NumberFormatException) {
            return defaultValue
        }
    }

    private fun boolOrDefault(key: String, defaultValue: Boolean): Boolean {
        return rawOrDefault(key, defaultValue.toString()).toBoolean()
    }

    companion object {
        @JvmField
        val INSTANCE = Config()
    }
}
