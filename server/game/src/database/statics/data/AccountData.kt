/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: AccountData.java
Descripción: Carga las cuentas Game con o sin relation Web según el modo Azuriom configuré.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import ch.qos.logback.classic.Level
import client.Account
import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.statics.AbstractDAO
import game.world.World
import kernel.Config

import java.sql.SQLException

class AccountData(source: HikariDataSource) : AbstractDAO<Account>(source) {

    init {
        logger.setLevel(Level.ERROR)
    }

    override fun load(id: Any?) {
        val query = "SELECT * FROM accounts WHERE guid = " + id.toString()
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (World.world.getAccount(RS.getInt("guid")) != null) continue

                        val account = Account(
                            RS.getInt("guid"), RS.getString("account").lowercase(), RS.getString("pseudo"),
                            RS.getString("reponse"), (RS.getInt("banned") == 1), RS.getString("lastIP"), RS.getString("lastConnectionDate"),
                            RS.getString("friends"), RS.getString("enemy"), RS.getLong("subscribe"), RS.getLong("muteTime"),
                            RS.getString("mutePseudo"), RS.getString("lastVoteIP"), RS.getString("heurevote"), RS.getInt("vip"),
                            RS.getInt("points"), RS.getString("dateRegister")
                        )
                        World.world.addAccount(account)
                        World.world.ReassignAccountToChar(account)
                        if (Config.INSTANCE.AZURIOM) {
                            if (Config.INSTANCE.AZURIOM) {
                                Database.getSites().accountWebData!!.loadWebAccountFromGameAccount(account)
                            }
                        }
                    }
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountData load id", e)
        }
    }

    fun load() {
        val query = "SELECT * from accounts"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        if (RS.getString("pseudo").isEmpty()) continue
                        val account = Account(
                            RS.getInt("guid"), RS.getString("account").lowercase(), RS.getString("pseudo"),
                            RS.getString("reponse"), (RS.getInt("banned") == 1), RS.getString("lastIP"), RS.getString("lastConnectionDate"),
                            RS.getString("friends"), RS.getString("enemy"), RS.getLong("subscribe"), RS.getLong("muteTime"),
                            RS.getString("mutePseudo"), RS.getString("lastVoteIP"), RS.getString("heurevote"), RS.getInt("vip"),
                            RS.getInt("points"), RS.getString("dateRegister")
                        )
                        World.world.addAccount(account)
                    }
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountData load", e)
        }
    }

    fun getSubscribe(id: Int): Long {
        var subscribe: Long = 0
        val query = "SELECT guid, subscribe FROM accounts WHERE guid = $id"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        subscribe = RS.getLong("subscribe")
                    }
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountData getSubscribe", e)
        }
        return subscribe
    }


    override fun update(acc: Account): Boolean {
        val query = "UPDATE accounts SET banned = ?, friends = ?, enemy = ?, muteTime = ?, mutePseudo = ?, vip = ? WHERE guid = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, if (acc.banned) 1 else 0)
                    statement.setString(2, acc.parseFriendListToDB())
                    statement.setString(3, acc.parseEnemyListToDB())
                    statement.setLong(4, acc.muteTime)
                    statement.setString(5, acc.mutePseudo)
                    statement.setInt(6, acc.vip)
                    statement.setInt(7, acc.id)
                    statement.executeUpdate()
                    return true
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountData update", e)
        }
        return false
    }


    fun updateVip(account: Account) {
        val query = "UPDATE accounts SET `vip` = ? WHERE `guid` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, account.vip)
                    statement.setInt(2, account.id)
                    executeUpdate(statement)
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData updateVip", e)
        }
    }

    fun updateLastConnection(account: Account) {
        val query = "UPDATE accounts SET `lastIP` = ?, `lastConnectionDate` = ? WHERE `guid` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setString(1, account.currentIp)
                    statement.setString(2, account.lastConnectionDate)
                    statement.setInt(3, account.id)
                    executeUpdate(statement)
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData updateLastConnection", e)
        }
    }

    fun setLogged(id: Int, logged: Int) {
        val query = "UPDATE `accounts` SET `logged` = ? WHERE `guid` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, logged)
                    statement.setInt(2, id)
                    executeUpdate(statement)
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData setLogged", e)
        }
    }

    fun updateBannedTime(acc: Account, time: Long): Boolean {
        val query = "UPDATE accounts SET banned = ?, bannedTime = ? WHERE guid = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, if (acc.banned) 1 else 0)
                    statement.setLong(2, time)
                    statement.setInt(3, acc.id)
                    executeUpdate(statement)
                    return true
                }
            }
        } catch (e: Exception) {
            super.sendError("AccountData updateBannedTime", e)
        }
        return false
    }

    fun delete(acc: Account): Boolean {
        val query = "DELETE FROM accounts WHERE guid = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, acc.id)
                    executeUpdate(statement)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData delete", e)
        }
        return false
    }

    /** Puntos  */
    fun loadPoints(user: String): Int {
        return Database.getStatics().accountData!!.loadPointsWithoutUsersDb(user)
    }

    fun updatePoints(id: Int, points: Int) {
        Database.getStatics().accountData!!.updatePointsWithoutUsersDb(id, points)
    }

    fun loadPointsWithoutUsersDb(user: String): Int {
        var points = 0
        val query = "SELECT * from accounts WHERE `account` LIKE '" + user + "'"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.next()) {
                        points = RS.getInt("points")
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData loadPointsWithoutUsersDb", e)
        }
        return points
    }

    fun updatePointsWithoutUsersDb(id: Int, points: Int) {
        val query = "UPDATE accounts SET `points` = ? WHERE `guid` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, points)
                    statement.setInt(2, id)
                    executeUpdate(statement)
                }
            }
        } catch (e: SQLException) {
            super.sendError("AccountData updatePointsWithoutUsersDb", e)
        }
    }

}
