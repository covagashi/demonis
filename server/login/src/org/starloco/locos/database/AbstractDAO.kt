package org.starloco.locos.database

import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.kernel.Main
import org.slf4j.LoggerFactory

import java.sql.*

abstract class AbstractDAO<T> protected constructor(private val dataSource: HikariDataSource) : DAO<T> {

    private val locker = Any()
    protected var logger: Logger = LoggerFactory.getLogger("test") as Logger

    protected fun execute(query: String) {
        synchronized(locker) {
            var connection: Connection? = null
            var statement: Statement? = null
            try {
                connection = dataSource.connection
                statement = connection.createStatement()
                statement.execute(query)
                logger.debug("Petición SQL ejecutada correctamente {}", query)
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$query", e)
            } finally {
                close(statement)
                close(connection)
            }
        }
    }

    protected fun execute(statement: PreparedStatement?) {
        synchronized(locker) {
            var connection: Connection? = null
            try {
                connection = statement!!.connection
                statement.execute()
                logger.debug("Petición SQL ejecutada correctamente {}", statement.toString())
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :" + statement.toString(), e)
            } finally {
                close(statement)
                close(connection)
            }
        }
    }

    protected fun getData(query: String): Result? {
        synchronized(locker) {
            var query = query
            var connection: Connection? = null
            try {
                if (!query.endsWith(";"))
                    query = "$query;"
                connection = dataSource.connection
                val statement = connection.createStatement()
                val result = Result(connection, statement.executeQuery(query))
                logger.debug("Petición SQL ejecutada correctamente {}", query)
                return result
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$query", e)
            }
            return null
        }
    }

    protected fun getPreparedStatement(query: String): PreparedStatement? {
        try {
            val connection = dataSource.connection
            return connection.prepareStatement(query)
        } catch (e: SQLException) {
            logger.error("No se puede obtener conexión al datasource", e)
            dataSource.close()
            Main.database.initializeConnection()
            return null
        }
    }

    fun close(statement: PreparedStatement?) {
        if (statement == null)
            return
        try {
            statement.clearParameters()
            statement.close()
        } catch (e: Exception) {
            logger.error("No se puede cerrar el statement", e)
        }
    }

    fun close(connection: Connection?) {
        if (connection == null)
            return
        try {
            connection.close()
            logger.trace("{} released", connection)
        } catch (e: Exception) {
            logger.error("No se puede cerrar la conexión", e)
        }
    }

    fun close(statement: Statement?) {
        if (statement == null)
            return
        try {
            statement.close()
        } catch (e: Exception) {
            logger.error("No se puede cerrar el statement", e)
        }
    }

    protected fun close(result: Result?) {
        if (result != null) {
            try {
                if (result.resultSet != null)
                    result.resultSet.close()
                if (result.connection != null)
                    result.connection.close()
                logger.trace("Connection {} has been released", result.connection)
            } catch (e: SQLException) {
                logger.error("No se puede cerrar el resultado")
            }
        }
    }

    protected inner class Result(@JvmField val connection: Connection?, @JvmField val resultSet: ResultSet?)
}
