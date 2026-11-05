package org.starloco.locos.database

import com.zaxxer.hikari.HikariConfig
import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.database.data.AccountData
import org.starloco.locos.database.data.PlayerData
import org.starloco.locos.database.data.ServerData
import org.starloco.locos.database.data.WorldEntityData
import org.starloco.locos.kernel.Config
import org.starloco.locos.kernel.Main

import ch.qos.logback.classic.Logger
import org.slf4j.LoggerFactory

class Database {
    //connection
    private var dataSource: HikariDataSource? = null
    //data
    var accountData: AccountData? = null
        private set
    var playerData: PlayerData? = null
        private set
    var serverData: ServerData? = null
        private set
    var worldEntityData: WorldEntityData? = null
        private set

    /** Conexión del pool (la devuelve quien la pide, con `use`); la usa el registro web. */
    fun connection(): java.sql.Connection = dataSource!!.connection

    fun initializeData() {
        this.accountData = AccountData(dataSource!!)
        this.playerData = PlayerData(dataSource!!)
        this.serverData = ServerData(dataSource!!)
        this.worldEntityData = WorldEntityData(dataSource!!)
    }

    fun initializeConnection() {
        logger.trace("Reading database config")
        val config = HikariConfig()

        config.dataSourceClassName = "com.mysql.cj.jdbc.MysqlDataSource"
        config.addDataSourceProperty("characterEncoding", "utf8")
        config.addDataSourceProperty("serverName", Config.host)
        config.addDataSourceProperty("port", Config.port)
        config.addDataSourceProperty("databaseName", Config.databaseName)
        config.addDataSourceProperty("user", Config.user)
        config.addDataSourceProperty("password", Config.pass)

        dataSource = HikariDataSource(config)
        if (!testConnection(dataSource!!)) {
            logger.error("Verifica tu usuario, contraseña y conexión a la base de datos")
            Main.exit()
            return
        }
        logger.info("Conexión a la base de datos establecida")
        this.initializeData()
    }

    private fun testConnection(dataSource: HikariDataSource): Boolean {
        try {
            val connection = dataSource.connection
            connection.close()
            return true
        } catch (e: Exception) {
            return false
        }
    }

    companion object {
        private val logger = LoggerFactory.getLogger(Database::class.java) as Logger
    }
}
