package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO

import java.sql.PreparedStatement
import java.sql.SQLException

class GiftData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun create(guid: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement(
                "INSERT INTO gifts(`id`, `objects`) VALUES ('"
                        + guid + "', '');"
            )
            execute(p!!)
            return true
        } catch (e: SQLException) {
            super.sendError("GiftData create", e)
        } finally {
            close(p)
        }
        return false
    }

    fun existByAccount(guid: Int): Boolean {
        var exist = false
        var result: Result? = null
        try {
            result = getData(
                "SELECT * FROM gifts WHERE id = '" + guid
                        + "'"
            )
            val RS = result!!.resultSet
            if (RS!!.next()) {
                exist = (RS.getInt("id") > 0)
            }
        } catch (e: SQLException) {
            super.sendError("GiftData existByAccount", e)
        } finally {
            super.close(result)
        }
        return exist
    }

    fun getByAccount(guid: Int): String? {
        var result: Result? = null
        var gift: String? = null
        try {
            result = getData(
                "SELECT * FROM gifts WHERE id = '" + guid
                        + "';"
            )
            val RS = result!!.resultSet
            if (RS!!.next()) {
                gift = RS.getString("objects")
            }
        } catch (e: SQLException) {
            super.sendError("GiftData getByAccount", e)
        } finally {
            super.close(result)
        }
        return gift
    }

    fun update(acc: Int, objects: String) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `gifts` SET `objects` = ? WHERE `id` = ?")
            p!!.setString(1, objects)
            p.setInt(2, acc)
            execute(p!!)
        } catch (e: SQLException) {
            super.sendError("GiftData update", e)
        } finally {
            close(p)
        }
    }
}
