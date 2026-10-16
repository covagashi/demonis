package database.dynamics

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import org.slf4j.LoggerFactory
import database.DAO
import database.Database
import kernel.Main

import java.sql.*

private val log = LoggerFactory.getLogger("database.dynamics.AbstractDAO")

abstract class AbstractDAO<T>(protected var dataSource: HikariDataSource) : DAO<T> {

    protected val locker = Any()
    protected var logger: Logger = LoggerFactory.getLogger(AbstractDAO::class.java.toString() + " - [DynamicBDD]") as Logger

    init {
        logger.setLevel(Level.ERROR)
    }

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

    protected fun execute(statement: PreparedStatement) {
        synchronized(locker) {
            var connection: Connection? = null
            try {
                connection = statement.connection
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
                val statement = connection.createStatement(ResultSet.TYPE_SCROLL_INSENSITIVE, ResultSet.CONCUR_UPDATABLE)
                val result = Result(connection, statement.executeQuery(query))
                logger.debug("Petición SQL ejecutada correctamente {}", query)
                return result
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$query", e)
            }
            return null
        }
    }

    @Throws(SQLException::class)
    protected fun getPreparedStatement(query: String): PreparedStatement? {
        try {
            val connection = dataSource.connection
            return connection.prepareStatement(query)
        } catch (e: SQLException) {
            logger.error("No se puede obtener conexión al datasource de cuentas en espera", e)
            dataSource.close()
            if (!Database.getDynamics().initializeConnection())
                Main.INSTANCE.stop("PreparedStatement failed")
            return null
        }
    }

    protected fun close(statement: PreparedStatement?) {
        if (statement == null)
            return
        try {
            if (!statement.isClosed) {
                statement.clearParameters()
                statement.close()
            }
        } catch (e: Exception) {
            logger.error("No se puede cerrar el statement", e)
        }
    }

    protected fun close(connection: Connection?) {
        if (connection == null)
            return
        try {
            if (!connection.isClosed) {
                connection.close()
                logger.trace("{} released", connection)
            }
        } catch (e: Exception) {
            logger.error("No se puede cerrar la conexión", e)
        }
    }

    protected fun close(statement: Statement?) {
        if (statement == null)
            return
        try {
            if (!statement.isClosed)
                statement.close()
        } catch (e: Exception) {
            logger.error("No se puede cerrar el statement", e)
        }
    }

    protected fun close(resultSet: ResultSet?) {
        if (resultSet == null)
            return
        try {
            if (!resultSet.isClosed)
                resultSet.close()
        } catch (e: Exception) {
            logger.error("No se puede cerrar el resultSet", e)
        }
    }

    protected fun close(result: Result?) {
        if (result != null) {
            if (result.resultSet != null)
                close(result.resultSet)
            if (result.connection != null)
                close(result.connection)
            logger.trace("Connection {} has been released", result.connection)
        }
    }

    protected fun sendError(msg: String, e: Exception) {
        log.error("Error en sendError", e)
        logger.error("Error en la base de datos dinámica " + msg + " : " + e.message)
    }

    protected inner class Result(@JvmField val connection: Connection?, @JvmField val resultSet: ResultSet?)
}
