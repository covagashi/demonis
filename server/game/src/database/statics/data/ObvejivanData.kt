package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import `object`.GameObject

import java.sql.SQLException

class ObvejivanData(dataSource: HikariDataSource) : AbstractDAO<GameObject>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: GameObject): Boolean {
        return false
    }

    fun add(obvijevan: GameObject, `object`: GameObject) {
        val query = "INSERT INTO `world.entity.obvijevans`(`id`, `template`) VALUES(?, ?);"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, `object`.guid)
                    p.setInt(2, obvijevan.template.id)
                    executeUpdate(p)
                }
            }
        } catch (e: Exception) {
            sendError("ObvejivanData add", e)
        }
    }

    fun getAndDelete(`object`: GameObject, delete: Boolean): Int {
        val selectQuery = "SELECT * FROM `world.entity.obvijevans` WHERE `id` = ?;"
        val deleteQuery = "DELETE FROM `world.entity.obvijevans` WHERE id = ?;"
        var template = -1

        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(selectQuery).use { p ->
                    p.setLong(1, `object`.guid)
                    p.executeQuery().use { resultSet ->
                        if (resultSet.next()) {
                            template = resultSet.getInt("template")
                            if (delete) {
                                try {
                                    dataSource.connection.use { conn2 ->
                                        conn2.prepareStatement(deleteQuery).use { deletePs ->
                                            deletePs.setLong(1, `object`.guid)
                                            executeUpdate(deletePs)
                                        }
                                    }
                                } catch (e: SQLException) {
                                    sendError("ObvejivanData Delete", e)
                                }
                            }
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("ObvejivanData get", e)
        }
        return template
    }
}
