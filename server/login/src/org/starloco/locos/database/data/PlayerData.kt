package org.starloco.locos.database.data

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.database.AbstractDAO
import org.starloco.locos.`object`.Account
import org.starloco.locos.`object`.Player
import org.starloco.locos.`object`.Server
import org.slf4j.LoggerFactory

import java.sql.PreparedStatement
import java.sql.SQLException
import java.util.ArrayList
import java.util.HashMap

class PlayerData(dataSource: HikariDataSource) : AbstractDAO<Player>(dataSource) {

    init {
        logger = LoggerFactory.getLogger("factory.player") as Logger
        logger.setLevel(Level.OFF)
    }

    override fun load(obj: Any?): Player? {
        try {
            if (obj is Account) {
                val result = getData(
                    "SELECT * FROM players WHERE account = "
                            + obj.UUID
                )
                val resultSet = result!!.resultSet
                while (resultSet!!.next()) {
                    obj.addPlayer(Player(resultSet.getInt("id"), resultSet.getInt("server"), resultSet.getInt("groupe")))
                }
                close(result)
                logger.info("Players load for account {}", obj.UUID)
            }
        } catch (e: Exception) {
            logger.error("No se pueden cargar los jugadores de la cuenta {}", (obj as Account).UUID, e)
        }
        return null
    }

    override fun update(obj: Player): Boolean {
        // TODO Auto-generated método stub
        return false
    }

    fun loadAllPlayersByAccountId(
        notServer: Int, account: Int
    ): MutableMap<Server?, ArrayList<Int>> {
        val maps: MutableMap<Server?, ArrayList<Int>> = HashMap()
        try {
            val result = getData(
                "SELECT id,server FROM players WHERE account = '"
                        + account + "' AND NOT server = '" + notServer + "';"
            )
            val resultSet = result!!.resultSet

            while (resultSet!!.next()) {
                val server = Server.servers[resultSet.getInt("server")]
                val guid = resultSet.getInt("id")

                if (maps[server] == null) {
                    val array = ArrayList<Int>()
                    array.add(guid)
                    maps[server] = array
                } else {
                    maps[server]!!.add(guid)
                }
            }

            close(result)
            logger.info("Players load for account {}", account)
        } catch (e: SQLException) {
            logger.error("No se pueden cargar los jugadores de la cuenta {}", account, e)
        }
        return maps
    }

    fun isLogged(account: Account): Int {
        var logged = 0
        try {
            val result = getData(
                "SELECT * FROM players WHERE account = "
                        + account.UUID
            )
            val resultSet = result!!.resultSet
            while (resultSet!!.next()) {
                if (resultSet.getInt("logged") == 1)
                    logged = resultSet.getInt("server")
            }
            close(result)
            logger.info("Players load for account {}", account.UUID)
        } catch (e: Exception) {
            logger.error("No se pueden cargar los jugadores de la cuenta {}", account.UUID, e)
        }
        return logged
    }

    fun setState(account: Account) {
        try {
            val baseQuery = ("UPDATE players SET logged = '" + 0
                    + "' WHERE account = '" + account.UUID + "';")
            val statement: PreparedStatement? = getPreparedStatement(baseQuery)
            execute(statement)
            logger.info("Cambio de estado para la cuenta {}", account.UUID)
        } catch (e: Exception) {
            logger.error("Imposible cambiar el estado de la cuenta {}", account.UUID, e)
        }
    }
}
