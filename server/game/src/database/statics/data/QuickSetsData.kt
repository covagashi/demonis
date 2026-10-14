package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import game.world.World
import other.QuickSets

import java.sql.SQLException

class QuickSetsData(dataSource: HikariDataSource) : AbstractDAO<QuickSets>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(set: QuickSets): Boolean {
        val query = "UPDATE `sets` SET `name` = ?, `objects`=?, `icon`= ?, `playerId`= ?, `nb`= ? WHERE `id`= ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, set.name)
                    p.setString(2, set.objects)
                    p.setInt(3, set.icon)
                    p.setInt(4, set.playerId)
                    p.setInt(5, set.nb)
                    p.setInt(6, set.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData update", e)
            return false
        }
    }

    fun load() {
        try {
            getData("SELECT * FROM `sets`;").use { result ->
                val RS = result!!.resultSet
                while (RS.next()) {
                    val set = QuickSets(
                        RS.getInt("id"), RS.getInt("playerId"), RS.getInt("nb"),
                        RS.getString("name"), RS.getString("objects"), RS.getInt("icon")
                    )
                    World.world.addSets(set)
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData load", e)
        }
    }

    fun getNextId(): Int {
        var guid = 0
        try {
            getData("SELECT id FROM sets ORDER BY id DESC LIMIT 1").use { result ->
                val RS = result!!.resultSet
                if (!RS.first())
                    guid = 1
                else
                    guid = RS.getInt("id") + 1
            }
        } catch (e: SQLException) {
            super.sendError("SetsData getNextId", e)
        }
        return guid
    }

    fun add(set: QuickSets): Boolean {
        val query = "INSERT INTO sets( `id` ,`playerId`, `nb`, `name`, `objects`, `icon`) VALUES (?,?,?,?,?,?)"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, set.id)
                    p.setInt(2, set.playerId)
                    p.setInt(3, set.nb)
                    p.setString(4, set.name)
                    p.setString(5, set.objects)
                    p.setInt(6, set.icon)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData add", e)
        }
        return false
    }

    fun delete(set: QuickSets): Boolean {
        val query = "DELETE FROM sets WHERE id = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, set.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData delete", e)
        }
        return false
    }

    fun deletebyPerso(set: QuickSets): Boolean {
        val query = "DELETE FROM sets WHERE playerid = ? and nb = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, set.playerId)
                    p.setInt(2, set.nb)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData deletebyPerso", e)
        }
        return false
    }

    fun updateInfos(set: QuickSets): Boolean {
        val query = "UPDATE `sets` SET `name` = ?, `objects`=?, `icon`= ? WHERE `id`= ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setString(1, set.name)
                    p.setString(2, set.objects)
                    p.setInt(3, set.icon)
                    p.setInt(4, set.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("SetsData updateInfos", e)
        }
        return false
    }


}
