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

class StaticsDatabase {
    //connection
    var dataSource: HikariDataSource? = null
        private set

    //data
    var accountData: AccountData? = null
        private set
    var areaData: AreaData? = null
        private set
    var classeData: ClasseData? = null
        private set
    var modernClassRegistryData: ModernClassRegistryData? = null
        private set
    var modernSpellSourceData: ModernSpellSourceData? = null
        private set
    var modernSpellRankData: ModernSpellRankData? = null
        private set
    var modernSpellLegacyBridgeData: ModernSpellLegacyBridgeData? = null
        private set
    var banIpData: BanIpData? = null
        private set
    var commandData: CommandData? = null
        private set
    var eventData: EventData? = null
        private set
    var groupData: GroupData? = null
        private set
    var guildData: GuildData? = null
        private set
    var houseData: HouseData? = null
        private set
    var mountData: MountData? = null
        private set
    var mountParkData: MountParkData? = null
        private set
    var objectData: ObjectData? = null
        private set
    var obvejivanData: ObvejivanData? = null
        private set
    var petData: PetData? = null
        private set
    var playerData: PlayerData? = null
        private set
    var pubData: PubData? = null
        private set
    var questPlayerData: QuestPlayerData? = null
        private set
    var serverData: ServerData? = null
        private set
    var subAreaData: SubAreaData? = null
        private set
    var trunkData: TrunkData? = null
        private set
    var worldEntityData: WorldEntityData? = null
        private set
    var titleData: TitleData? = null
        private set
    var quickSetsData: QuickSetsData? = null
        private set


    private fun initializeData() {
        this.accountData = AccountData(this.dataSource!!)
        this.commandData = CommandData(this.dataSource!!)
        this.eventData = EventData(this.dataSource!!)
        this.playerData = PlayerData(this.dataSource!!)
        this.classeData = ClasseData(this.dataSource!!)
        this.modernClassRegistryData = ModernClassRegistryData(this.dataSource!!)
        this.modernSpellSourceData = ModernSpellSourceData(this.dataSource!!)
        this.modernSpellRankData = ModernSpellRankData(this.dataSource!!)
        this.modernSpellLegacyBridgeData = ModernSpellLegacyBridgeData(this.dataSource!!)
        this.serverData = ServerData(this.dataSource!!)
        this.banIpData = BanIpData(this.dataSource!!)
        this.areaData = AreaData(this.dataSource!!)
        this.subAreaData = SubAreaData(this.dataSource!!)
        this.guildData = GuildData(this.dataSource!!)
        this.groupData = GroupData(this.dataSource!!)
        this.houseData = HouseData(this.dataSource!!)
        this.trunkData = TrunkData(this.dataSource!!)
        this.mountData = MountData(this.dataSource!!)
        this.mountParkData = MountParkData(this.dataSource!!)
        this.objectData = ObjectData(this.dataSource!!)
        this.obvejivanData = ObvejivanData(this.dataSource!!)
        this.pubData = PubData(this.dataSource!!)
        this.petData = PetData(this.dataSource!!)
        this.questPlayerData = QuestPlayerData(this.dataSource!!)
        this.worldEntityData = WorldEntityData(this.dataSource!!)
        this.titleData = TitleData(this.dataSource!!)
        this.quickSetsData = QuickSetsData(this.dataSource!!)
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

            if (!Database.tryConnection(this.dataSource!!)) {
                logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
                Main.INSTANCE.stop("intento de conexión de estáticas fallido")
                return false
            }
            logger.info("Conexión a la base de datos establecida")
            initializeData()
            logger.info("Datos de base de datos cargados")
        } catch (e: Exception) {
            e.printStackTrace()
            return false
        }
        return true
    }

    fun getSetsData(): QuickSetsData? {
        return quickSetsData
    }

    companion object {
        private var logger: Logger = LoggerFactory.getLogger(StaticsDatabase::class.java) as Logger
    }
}
