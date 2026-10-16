package database.site

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.site.data.AccountWebData
import kernel.Config
import kernel.Main
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.site.SitesDatabase")

class SitesDatabase {
    //connection
    lateinit var dataSource: HikariDataSource
        private set

    //data
    lateinit var accountWebData: AccountWebData
        private set

    private fun initializeData() {
        this.accountWebData = AccountWebData(this.dataSource)

    }

    fun initializeConnection(): Boolean {
        try {
            logger.setLevel(Level.ERROR)
            logger.trace("Reading database config")

            val config = HikariConfig()
            config.dataSourceClassName = "org.mariadb.jdbc.MySQLDataSource"
            config.addDataSourceProperty("serverName", Config.INSTANCE.siteHostDB)
            config.addDataSourceProperty("port", Config.INSTANCE.sitePortDB)
            config.addDataSourceProperty("databaseName", Config.INSTANCE.siteNameDB)
            config.addDataSourceProperty("user", Config.INSTANCE.siteUserDB)
            config.addDataSourceProperty("password", Config.INSTANCE.sitePassDB)
            config.maximumPoolSize = 10 // Ajustez en función de vuestros besoins
            config.minimumIdle = 2
            config.isAutoCommit = true // AutoCommit, es guay

            this.dataSource = HikariDataSource(config)

            if (!Database.tryConnection(this.dataSource)) {
                logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
                Main.INSTANCE.stop("intento de conexión de site fallido")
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

    companion object {
        private val logger: Logger = LoggerFactory.getLogger(SitesDatabase::class.java) as Logger
    }
}
