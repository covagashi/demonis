package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import client.Account
import database.dynamics.AbstractDAO
import feature.hdv.HdvSaleRuntime

import java.sql.PreparedStatement
import java.sql.SQLException

class BankData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun add(guid: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("INSERT INTO banks(`id`, `kamas`, `items`) VALUES (?, 0, '')")
            p!!.setInt(1, guid)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("BankData add", e)
        } finally {
            close(p)
        }
        return false
    }

    fun update(acc: Account) {
        synchronized(acc) {
            HdvSaleRuntime.requireBankAvailable(acc)
            var p: PreparedStatement? = null
            try {
                p = getPreparedStatement("UPDATE `banks` SET `kamas` = ?, `items` = ? WHERE `id` = ?")
                p!!.setLong(1, acc.bankKamas)
                p.setString(2, acc.parseBankObjectsToDB())
                p.setInt(3, acc.id)
                execute(p)
            } catch (e: SQLException) {
                super.sendError("BankData update", e)
            } finally {
                close(p)
            }
        }
    }

    fun remove(guid: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `banks` WHERE `id` = ?")
            p!!.setInt(1, guid)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("BankData delete", e)
        } finally {
            close(p)
        }
    }

    fun get(guid: Int): String? {
        var get: String? = null
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `banks` WHERE id = '$guid'")
            val RS = result!!.resultSet
            if (RS!!.next()) {
                get = RS.getLong("kamas").toString() + "@" + RS.getString("items")
            }
        } catch (e: SQLException) {
            super.sendError("BankData getWaitingAccount", e)
        } finally {
            super.close(result)
        }
        return get
    }
}
