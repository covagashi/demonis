/*
Versión: 1.0.121-r44
Author: Demonis contributor
Script/File: StaticsDatabase.java
Descripción: Inicializa los DAO estáticos Demonis, cuyo mapping DofusDB, los rangos Unity y el puente de compatibilité de Ids modernos provisoires.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.statics.data.*
import kernel.Config
import kernel.Main
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.statics.StaticsDatabase")

class StaticsDatabase {
    //connection
    lateinit var dataSource: HikariDataSource
        private set

    //data
    lateinit var accountData: AccountData
        private set
    lateinit var areaData: AreaData
        private set
    lateinit var classeData: ClasseData
        private set
    lateinit var modernClassRegistryData: ModernClassRegistryData
        private set
    lateinit var modernSpellSourceData: ModernSpellSourceData
        private set
    lateinit var modernSpellRankData: ModernSpellRankData
        private set
    lateinit var modernSpellLegacyBridgeData: ModernSpellLegacyBridgeData
        private set
    lateinit var banIpData: BanIpData
        private set
    lateinit var commandData: CommandData
        private set
    lateinit var eventData: EventData
        private set
    lateinit var groupData: GroupData
        private set
    lateinit var guildData: GuildData
        private set
    lateinit var houseData: HouseData
        private set
    lateinit var mountData: MountData
        private set
    lateinit var mountParkData: MountParkData
        private set
    lateinit var objectData: ObjectData
        private set
    lateinit var obvejivanData: ObvejivanData
        private set
    lateinit var petData: PetData
        private set
    lateinit var playerData: PlayerData
        private set
    lateinit var pubData: PubData
        private set
    lateinit var questPlayerData: QuestPlayerData
        private set
    lateinit var serverData: ServerData
        private set
    lateinit var subAreaData: SubAreaData
        private set
    lateinit var trunkData: TrunkData
        private set
    lateinit var worldEntityData: WorldEntityData
        private set
    lateinit var titleData: TitleData
        private set
    lateinit var quickSetsData: QuickSetsData
        private set


    private fun initializeData() {
        this.accountData = AccountData(this.dataSource)
        this.commandData = CommandData(this.dataSource)
        this.eventData = EventData(this.dataSource)
        this.playerData = PlayerData(this.dataSource)
        this.classeData = ClasseData(this.dataSource)
        this.modernClassRegistryData = ModernClassRegistryData(this.dataSource)
        this.modernSpellSourceData = ModernSpellSourceData(this.dataSource)
        this.modernSpellRankData = ModernSpellRankData(this.dataSource)
        this.modernSpellLegacyBridgeData = ModernSpellLegacyBridgeData(this.dataSource)
        this.serverData = ServerData(this.dataSource)
        this.banIpData = BanIpData(this.dataSource)
        this.areaData = AreaData(this.dataSource)
        this.subAreaData = SubAreaData(this.dataSource)
        this.guildData = GuildData(this.dataSource)
        this.groupData = GroupData(this.dataSource)
        this.houseData = HouseData(this.dataSource)
        this.trunkData = TrunkData(this.dataSource)
        this.mountData = MountData(this.dataSource)
        this.mountParkData = MountParkData(this.dataSource)
        this.objectData = ObjectData(this.dataSource)
        this.obvejivanData = ObvejivanData(this.dataSource)
        this.pubData = PubData(this.dataSource)
        this.petData = PetData(this.dataSource)
        this.questPlayerData = QuestPlayerData(this.dataSource)
        this.worldEntityData = WorldEntityData(this.dataSource)
        this.titleData = TitleData(this.dataSource)
        this.quickSetsData = QuickSetsData(this.dataSource)
    }

    fun initializeConnection(): Boolean {
        try {
            logger.setLevel(Level.ERROR)
            logger.trace("Reading database config")

            val config = HikariConfig()
            config.dataSourceClassName = "org.mariadb.jdbc.MySQLDataSource"
            config.addDataSourceProperty("serverName", Config.INSTANCE.loginHostDB)
            config.addDataSourceProperty("port", Config.INSTANCE.loginPortDB)
            config.addDataSourceProperty("databaseName", Config.INSTANCE.loginNameDB)
            config.addDataSourceProperty("user", Config.INSTANCE.loginUserDB)
            config.addDataSourceProperty("password", Config.INSTANCE.loginPassDB)
            config.isAutoCommit = true // AutoCommit, es de base
            config.maximumPoolSize = 10 // Ajustez en función de vuestros besoins
            config.minimumIdle = 3

            this.dataSource = HikariDataSource(config)

            if (!Database.tryConnection(this.dataSource)) {
                logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
                Main.INSTANCE.stop("intento de conexión de estáticas fallido")
                return false
            }
            logger.info("Conexión a la base de datos establecida")
            initializeData()
            logger.info("Datos de base de datos cargados")
        } catch (e: Exception) {
            log.error("Error en initializeConnection", e)
            return false
        }
        return true
    }

    fun getSetsData(): QuickSetsData? {
        return quickSetsData
    }

    companion object {
        private val logger: Logger = LoggerFactory.getLogger(StaticsDatabase::class.java) as Logger
    }
}
