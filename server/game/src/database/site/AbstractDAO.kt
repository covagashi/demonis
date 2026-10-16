package database.site

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import database.DAO
import database.Database
import kernel.Main
import org.slf4j.LoggerFactory

import java.sql.*

private val log = LoggerFactory.getLogger("database.site.AbstractDAO")

abstract class AbstractDAO<T>(protected var dataSource: HikariDataSource) : DAO<T> {

    protected val locker = Any()
    protected var logger: Logger = LoggerFactory.getLogger(AbstractDAO::class.java.toString() + " - [siteBDD]") as Logger

    init {
        logger.setLevel(Level.ERROR)
    }

    protected fun getData(query: String): Result? {
        synchronized(locker) {
            var query = query
            try {
                dataSource.connection.use { connection ->
                    connection.createStatement(ResultSet.TYPE_SCROLL_INSENSITIVE, ResultSet.CONCUR_UPDATABLE).use { statement ->

                        if (!query.endsWith(";")) {
                            query = "$query;"
                        }

                        val resultSet = statement.executeQuery(query)
                        logger.debug("Petición SQL ejecutada correctamente {}", query)

                        return Result(connection, statement, resultSet)
                    }
                }
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$query", e)
                return null
            }
        }
    }

    @Throws(SQLException::class)
    protected fun getPreparedStatement(query: String): PreparedStatementWrapper {
        try {
            val connection = dataSource.connection
            val preparedStatement = connection.prepareStatement(query)
            return PreparedStatementWrapper(connection, preparedStatement)
        } catch (e: SQLException) {
            log.error("Error en getPreparedStatement", e)
            logger.error("No se puede obtener conexión al datasource", e)
            dataSource.close()
            if (!Database.getSites().initializeConnection())
                Main.INSTANCE.stop("statics prepared statement failed")
            throw e
        }
    }

    fun execute(statementWrapper: PreparedStatementWrapper) {
        synchronized(locker) {
            try {
                statementWrapper.use { wrapper ->
                    val statement = wrapper.preparedStatement
                    statement.execute()
                    logger.debug("Petición SQL ejecutada correctamente {}", statement.toString())
                }
            } catch (e: SQLException) {
                log.error("Error en execute", e)
                logger.error("No se puede ejecutar la petición SQL :" + statementWrapper.preparedStatement.toString(), e)
            }
        }
    }

    fun executeUpdate(statementWrapper: PreparedStatementWrapper) {
        synchronized(locker) {
            try {
                statementWrapper.use { wrapper ->
                    val statement = wrapper.preparedStatement
                    val affectedRows = statement.executeUpdate()
                    logger.debug("Petición SQL ejecutada correctamente, filas afectadas: {}", affectedRows)
                }
            } catch (e: SQLException) {
                log.error("Error en executeUpdate", e)
                logger.error("No se puede ejecutar la petición SQL :" + statementWrapper.preparedStatement.toString(), e)
            }
        }
    }

    protected fun sendError(msg: String, e: Exception) {
        log.error("Error en sendError", e)
        logger.error("Error en la base de datos de sites " + msg + " : " + e.message)
    }

    inner class PreparedStatementWrapper(private val connection: Connection, val preparedStatement: PreparedStatement) :
        AutoCloseable {

        override fun close() {
            try {
                if (!preparedStatement.isClosed) {
                    preparedStatement.close()
                }
                if (!connection.isClosed) {
                    connection.close()
                }
            } catch (e: SQLException) {
                log.error("Error en close", e)
            }
        }
    }

    inner class Result(private val connection: Connection, private val statement: Statement, val resultSet: ResultSet) :
        AutoCloseable {

        override fun close() {
            try {
                if (!resultSet.isClosed) {
                    resultSet.close()
                }
                if (!statement.isClosed) {
                    statement.close()
                }
                if (!connection.isClosed) {
                    connection.close()
                }
            } catch (e: SQLException) {
                log.error("Error en close", e)
            }
        }
    }
}
