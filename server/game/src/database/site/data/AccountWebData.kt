package database.site.data

import ch.qos.logback.classic.Level
import client.Account
import client.AccountWeb
import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.site.AbstractDAO
import game.world.World

import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.site.data.AccountWebData")

class AccountWebData(source: HikariDataSource) : AbstractDAO<AccountWeb>(source) {

    init {
        logger.setLevel(Level.ERROR)
    }

    override fun load(accountid: Any?) {
        val query = "SELECT * from users where id = $accountid"
        try {
            super.getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val test = World.world.getWebAccount(RS.getInt("id"))
                        if (test == null) {
                            if (RS.getString("name").contains("Deleted")) continue
                            if (RS.getString("email").isEmpty()) continue

                            val C = AccountWeb(
                                RS.getInt("id"), RS.getString("email").lowercase(), RS.getString("name"),
                                RS.getInt("is_banned"), RS.getString("last_login_ip"), RS.getTimestamp("last_login_at"),
                                RS.getInt("money"), RS.getInt("role_id")
                            )
                            World.world.addWebAccount(C)
                        }
                    }
                } else {
                    log.info("Sin cuenta web asociada a " + accountid)
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountWebData load by account id", e)
        }
    }

    fun loadWebAccountFromGameAccount(account: Account?) {
        if (account == null) {
            return
        }

        val query = "SELECT * from users RIGHT JOIN dofus129_in_game_web_account_relations on dofus129_in_game_web_account_relations.azuriom_id = users.id WHERE dofus129_in_game_web_account_relations.dofus_id = " + account.id
        try {
            super.getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        var test = World.world.getWebAccount(RS.getInt("id"))
                        if (test == null) {
                            if (RS.getString("name").contains("Deleted")) continue
                            if (RS.getString("email").isEmpty()) continue

                            test = AccountWeb(
                                RS.getInt("id"), RS.getString("email").lowercase(), RS.getString("name"),
                                RS.getInt("is_banned"), RS.getString("last_login_ip"), RS.getTimestamp("last_login_at"),
                                RS.getInt("money"), RS.getInt("role_id")
                            )
                            World.world.addWebAccount(test)
                        }
                        test.addAccount(account)
                        account.setWebaccount(test)
                    }
                } else {
                    log.info("Sin cuenta web asociada a " + account.id)
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountWebData loadWebAccountFromGameAccount", e)
        }
    }

    override fun update(obj: AccountWeb): Boolean {
        return false
    }

    fun load() {
        val query = "SELECT * from users"
        try {
            super.getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getString("email") == null) continue
                        if (RS.getString("name").contains("Deleted")) continue

                        val a = AccountWeb(
                            RS.getInt("id"), RS.getString("email").lowercase(), RS.getString("name"),
                            RS.getInt("is_banned"), RS.getString("last_login_ip"), RS.getTimestamp("last_login_at"),
                            RS.getInt("money"), RS.getInt("role_id")
                        )
                        World.world.addWebAccount(a)
                    }
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountWebData load", e)
        }
    }

    fun syncGameAccountWithWebAccount() {
        val query = "SELECT * from dofus129_in_game_web_account_relations"
        try {
            super.getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getInt("azuriom_id") == 0 || RS.getInt("dofus_id") == 0) continue

                        var test = World.world.getWebAccount(RS.getInt("azuriom_id"))
                        if (test == null) {
                            load(RS.getInt("azuriom_id"))
                            test = World.world.getWebAccount(RS.getInt("azuriom_id"))
                            if (test == null) {
                                // Cuenta Web no encontrado o eliminado para cuenta Game
                                continue
                            }
                        }

                        var a = World.world.getAccount(RS.getInt("dofus_id"))
                        if (a == null) {
                            Database.getStatics().accountData.load(RS.getInt("dofus_id"))
                            a = World.world.getAccount(RS.getInt("dofus_id"))
                            if (a == null) {
                                log.info("Cuenta Game no encontrada o eliminada para cuenta azuriom :" + RS.getInt("azuriom_id"))
                                continue
                            }
                        }
                        test.addAccount(a)
                        a.setWebaccount(test)
                    }
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountWebData syncGameAccountWithWebAccount", e)
        }
    }

    fun delete(accountID: Int): Boolean {
        val query = "DELETE from dofus129_in_game_web_account_relations WHERE dofus_id = $accountID"
        try {
            getPreparedStatement(query).use { wrapper ->
                executeUpdate(wrapper)
                return true
            }
        } catch (e: SQLException) {
            super.sendError("AccountWebData delete", e)
        }
        return false
    }

    /** Puntos  */
    fun loadPoints(user: Int): Int {
        return Database.getSites().accountWebData.loadPointsWithUsersDb(user)
    }

    fun loadRole(user: Int): Int {
        return Database.getSites().accountWebData.loadRoleWithUsersDb(user)
    }

    fun updatePoints(id: Int, points: Int) {
        Database.getSites().accountWebData.updatePointsWithoutUsersDb(id, points)
    }

    fun updatePointsWithoutUsersDb(id: Int, points: Int) {
        val query = "UPDATE users SET money = ? WHERE id = ?"
        try {
            getPreparedStatement(query).use { wrapper ->
                val p = wrapper.preparedStatement
                p.setInt(1, points)
                p.setInt(2, id)
                executeUpdate(wrapper)
            }
        } catch (e: SQLException) {
            super.sendError("AccountWebData updatePoints", e)
        }
    }

    fun loadRoleWithUsersDb(accountID: Int): Int {
        val query = "SELECT role_id FROM users WHERE id = $accountID"
        try {
            super.getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        return RS.getInt("role_id")
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountWebData loadRoleWithUsersDb", e)
        }
        return 1 // Valor por defecto si ninguna dada no es encontrada o en caso de error
    }

    fun loadPointsWithUsersDb(accountID: Int): Int {
        val query = "SELECT money FROM users WHERE id = ?"
        try {
            dataSource.connection.use { connection ->
                connection.prepareStatement(query).use { statement ->
                    statement.setInt(1, accountID)

                    statement.executeQuery().use { resultSet ->
                        if (resultSet.next()) {
                            return resultSet.getInt("money")
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountWebData loadPointsWithUsersDb", e)
        }
        return 0
    }
}
