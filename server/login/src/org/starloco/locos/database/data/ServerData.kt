package org.starloco.locos.database.data

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.database.AbstractDAO
import org.starloco.locos.`object`.Server
import org.slf4j.LoggerFactory

import java.sql.SQLException

class ServerData(dataSource: HikariDataSource) : AbstractDAO<Server>(dataSource) {

    init {
        logger = LoggerFactory.getLogger("factory.Server") as Logger
        logger.setLevel(Level.OFF)
    }

    override fun load(obj: Any?): Server? {
        try {
            val query = "SELECT * FROM servers;"
            val result = super.getData(query)
            val resultSet = result!!.resultSet

            while (resultSet!!.next())
                Server(resultSet.getInt("id"), resultSet.getString("key"), resultSet.getInt("isSubscriberServer"))

            close(result)
            logger.debug("Servidores cargados correctamente")
        } catch (e: SQLException) {
            logger.debug("No se puede cargar el servidor")
        }
        return null
    }

    override fun update(obj: Server): Boolean {
        // TODO Auto-generated método stub
        return false
    }
}
