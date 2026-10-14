package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO

import java.sql.SQLException

class BanIpData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun add(ip: String): Boolean {
        val query = "INSERT INTO `banip` VALUES (?)"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setString(1, ip)
                    executeUpdate(statement)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("BanipData add", e)
        }
        return false
    }

    fun delete(ip: String): Boolean {
        val query = "DELETE FROM `banip` WHERE `ip` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { ps ->
                    ps.setString(1, ip)
                    executeUpdate(ps)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("BanipData delete", e)
        }
        return false
    }
}
