package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import kernel.Config

import java.sql.SQLException

class ServerData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun updateTime(time: Long) {
        val query = "UPDATE servers SET `uptime` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, time)
                    p.setInt(2, Config.INSTANCE.SERVER_ID)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("ServerData updateTime", e)
        }
    }

    fun loggedZero() {
        val query = "UPDATE players SET `logged` = 0 WHERE `server` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, Config.INSTANCE.SERVER_ID)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("ServerData loggedZero", e)
        }
    }
}
