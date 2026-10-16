package database.statics

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import database.DAO
import org.slf4j.LoggerFactory

import java.sql.*

private val log = LoggerFactory.getLogger("database.statics.AbstractDAO")

abstract class AbstractDAO<T>(protected var dataSource: HikariDataSource) : DAO<T> {

    protected val locker = Any()
    protected var logger: Logger = LoggerFactory.getLogger(AbstractDAO::class.java.toString() + " - [staticBDD]") as Logger

    init {
        logger.setLevel(Level.ERROR)
    }

    protected fun getData(query: String): Result? {
        synchronized(locker) {
            var query = query
            try {
                dataSource.connection.use { connection ->
                    connection.createStatement(ResultSet.TYPE_FORWARD_ONLY, ResultSet.CONCUR_READ_ONLY).use { statement ->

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

    fun execute(statement: PreparedStatement) {
        synchronized(locker) {
            try {
                statement.use { stmt ->
                    stmt.execute()
                    logger.debug("Petición SQL ejecutada correctamente {}", stmt)
                }
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$statement", e)
            }
        }
    }

    fun executeUpdate(statement: PreparedStatement) {
        synchronized(locker) {
            try {
                statement.use { stmt ->
                    val affectedRows = stmt.executeUpdate()
                    logger.debug("Petición SQL ejecutada correctamente, filas afectadas: {}", affectedRows)
                }
            } catch (e: SQLException) {
                logger.error("No se puede ejecutar la petición SQL :$statement", e)
            }
        }
    }

    protected fun sendError(msg: String, e: Exception) {
        log.error("Error en sendError", e)
        logger.error("Error en la base de datos estática " + msg + " : " + e.message)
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
                logger.error("Error al cerrar ResultSet, Statement o Connection", e)
            }
        }
    }
}
