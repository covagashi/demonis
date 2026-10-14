package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Main
import other.Action

import java.sql.PreparedStatement
import java.sql.SQLException

class EndFightActionData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * FROM endfight_action")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("map"))
                if (map == null)
                    continue
                map.addEndFightAction(
                    RS.getInt("fighttype"),
                    Action(RS.getInt("action"), RS.getString("args"), RS.getString("cond"), null)
                )
                nbr++
            }
            return nbr
        } catch (e: SQLException) {
            super.sendError("Endfight_actionData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
        return nbr
    }

    fun reload(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * FROM endfight_action")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("map"))
                if (map == null)
                    continue
                map.delAllEndFightAction()
                map.addEndFightAction(
                    RS.getInt("fighttype"),
                    Action(RS.getInt("action"), RS.getString("args"), RS.getString("cond"), null)
                )
                nbr++
            }
            return nbr
        } catch (e: SQLException) {
            super.sendError("Endfight_actionData reload", e)
        } finally {
            close(result)
        }
        return nbr
    }

    fun add(mapID: Int, type: Int, Aid: Int, args: String, cond: String): Boolean {
        if (!delete(mapID, type, Aid))
            return false

        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("INSERT INTO `endfight_action` VALUES (?,?,?,?,?)")
            p!!.setInt(1, mapID)
            p.setInt(2, type)
            p.setInt(3, Aid)
            p.setString(4, args)
            p.setString(5, cond)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Endfight_actionData add", e)
        } finally {
            close(p)
        }
        return false
    }

    fun delete(mapID: Int, type: Int, aid: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `endfight_action` WHERE map = ? AND " + "fighttype = ? AND " + "action = ?")
            p!!.setInt(1, mapID)
            p.setInt(2, type)
            p.setInt(3, aid)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Endfight_actionData delete", e)
        } finally {
            close(p)
        }
        return false
    }
}
