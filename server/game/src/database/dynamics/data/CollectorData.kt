package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import client.Player
import database.dynamics.AbstractDAO
import entity.Collector
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class CollectorData(dataSource: HikariDataSource) : AbstractDAO<Collector>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(P: Collector): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `percepteurs` SET `objets` = ?,`kamas` = ?,`xp` = ? WHERE guid = ?")
            p!!.setString(1, P.parseItemCollector())
            p.setLong(2, P.kamas)
            p.setLong(3, P.xp)
            p.setInt(4, P.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("PercepteurData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * from percepteurs")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("mapid"))
                if (map == null)
                    continue

                var perso: Player? = null
                val poseur_id = RS.getInt("poseur_id")
                if (poseur_id > 0) {
                    perso = World.world.getPlayer(poseur_id)
                }

                val date = RS.getString("date")
                var time: Long = 0
                if (date != null && date != "") {
                    time = date.toLong()
                }

                World.world.addCollector(
                    Collector(
                        RS.getInt("guid"), RS.getShort("mapid"), RS.getInt("cellid"), RS.getByte("orientation"),
                        RS.getInt("guild_id"), RS.getShort("N1"), RS.getShort("N2"), perso, time,
                        RS.getString("objets"), RS.getLong("kamas"), RS.getLong("xp")
                    )
                )
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("PercepteurData load", e)
        } finally {
            close(result)
        }
        return nbr
    }

    fun delete(id: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM percepteurs WHERE guid = ?")
            p!!.setInt(1, id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("PercepteurData delete", e)
        } finally {
            close(p)
        }
        return false
    }

    fun add(
        guid: Int, mapid: Int, guildID: Int, poseur_id: Int,
        date: Long, cellid: Int, o: Int, N1: Short, N2: Short
    ): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("INSERT INTO `percepteurs` VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
            p!!.setInt(1, guid)
            p.setInt(2, mapid)
            p.setInt(3, cellid)
            p.setInt(4, o)
            p.setInt(5, guildID)
            p.setInt(6, poseur_id)
            p.setString(7, date.toString())
            p.setShort(8, N1)
            p.setShort(9, N2)
            p.setString(10, "")
            p.setLong(11, 0)
            p.setLong(12, 0)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("PercepteurData add", e)
        } finally {
            close(p)
        }
        return false
    }

    fun getId(): Int {
        var result: Result? = null
        var i = -50//Para evitar los conflits con touts otro NPC
        try {
            result = getData("SELECT `guid` FROM `percepteurs` ORDER BY `guid` ASC LIMIT 0 , 1")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                i = RS.getInt("guid") - 1
            }
        } catch (e: SQLException) {
            super.sendError("PercepteurData getId", e)
        } finally {
            close(result)
        }
        if (i >= -9999)
            i = -10000

        return i
    }
}
