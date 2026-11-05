package org.starloco.locos.database.data

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.database.AbstractDAO
import org.starloco.locos.`object`.Account
import org.slf4j.LoggerFactory

import java.sql.ResultSet
import java.sql.SQLException

class AccountData(source: HikariDataSource) : AbstractDAO<Account>(source) {

    init {
        logger = LoggerFactory.getLogger("factory.Account") as Logger
    }

    override fun load(id: Any?): Account? {
        var account: Account? = null
        try {
            var query = "SELECT * FROM accounts WHERE guid = $id"
            val result = super.getData(query)
            account = loadFromResultSet(result!!.resultSet)
            close(result)
            if (account != null) {
                query = ("UPDATE accounts SET reload_needed = 0 WHERE guid = "
                        + id)
                super.execute(query)
            }
            logger.debug("Cuenta con id {} cargada correctamente", id)
        } catch (e: Exception) {
            logger.error("No se puede cargar la cuenta con guid$id", e)
        }
        return account
    }

    fun load(name: String): Account? {
        var account: Account? = null
        try {
            var query = "SELECT * FROM accounts WHERE account = '$name';"
            val result = super.getData(query)
            account = loadFromResultSet(result!!.resultSet)
            close(result)
            if (account != null) {
                query = ("UPDATE accounts SET reload_needed = 0 WHERE guid = '"
                        + account.UUID + "';")
                super.execute(query)
                logger.debug("Cuenta con nombre {} cargada correctamente", name)
            } else {
                logger.debug("Account with name {} failed to load", name)
            }
        } catch (e: Exception) {
            logger.error("No se puede cargar la cuenta con nombre $name", e)
        }
        return account
    }

    override fun update(obj: Account): Boolean {
        try {
            val baseQuery = ("UPDATE accounts SET account = '"
                    + obj.name + "', banned = '"
                    // La columna es tinyint: el Java escribía 'true'/'false', que MariaDB estricto
                    // rechaza (falla todo el UPDATE) y MySQL no estricto guardaba siempre como 0.
                    + (if (obj.isBanned) 1 else 0) + "', bannedTime = '"
                    + obj.bannedTime + "', " + " pass = '" + obj.pass + "',"
                    + " pseudo = '" + obj.pseudo + "'," + " question = '"
                    + obj.question + "'," + " logged = '" + obj.state
                    + "'," + " subscribe = '" + obj.getSubscribe() + "'"
                    + " WHERE guid = '" + obj.UUID + "';")

            val statement = getPreparedStatement(baseQuery)
            execute(statement)

            return true
        } catch (e: Exception) {
            logger.error("SQL ERROR, trying rollback", e)
        }
        return false
    }

    /** Guarda el hash de una cuenta que seguía con la contraseña en claro (migración perezosa, T8a). */
    fun updatePass(guid: Int, hash: String) {
        try {
            val statement = getPreparedStatement("UPDATE accounts SET pass = ? WHERE guid = ?") ?: return
            statement.setString(1, hash)
            statement.setInt(2, guid)
            execute(statement)
        } catch (e: SQLException) {
            logger.error("No se puede guardar el hash de la cuenta $guid", e)
        }
    }

    fun exist(nickname: String): String? {
        var name: String? = null
        try {
            val query = ("SELECT * FROM accounts WHERE pseudo = '" + nickname
                    + "';")
            val result = super.getData(query)
            if (result!!.resultSet!!.next())
                name = result.resultSet!!.getString("account")
            close(result)
            logger.debug("Account with pseudo {} exist", nickname)
        } catch (e: Exception) {
            logger.error("No se puede cargar la cuenta con pseudo como {}$nickname", e)
        }
        return name
    }

    fun resetLogged(guid: Int, server: Int) {
        try {
            var baseQuery = ("UPDATE accounts SET  logged = '0' WHERE guid = '"
                    + guid + "';")
            var statement = getPreparedStatement(baseQuery)
            execute(statement)

            baseQuery = ("UPDATE players SET logged = '0' WHERE server = '"
                    + server + "' AND account = '" + guid + "';")
            statement = getPreparedStatement(baseQuery)
            execute(statement)
        } catch (e: Exception) {
            logger.error("SQL ERROR, trying rollback", e)
        }
    }

    fun isBanned(ip: String): Boolean {
        var banned = false
        try {
            val query = "SELECT * FROM banip WHERE 'ip' LIKE '$ip';"
            val result = super.getData(query)
            val resultSet = result!!.resultSet

            if (resultSet!!.next())
                banned = true

            close(result)
        } catch (e: Exception) {
            logger.error("No se puede saber si la ip {} está baneada", ip)
        }
        return banned
    }

    @Throws(SQLException::class)
    fun loadFromResultSet(resultSet: ResultSet?): Account? {
        if (resultSet!!.next())
            return Account(
                resultSet.getInt("guid"), resultSet.getString("account").lowercase(), resultSet.getString("pass"),
                resultSet.getString("pseudo"), resultSet.getString("question"), resultSet.getByte("logged"),
                resultSet.getLong("subscribe"), resultSet.getByte("banned"), resultSet.getLong("bannedTime")
            )
        return null
    }
}
