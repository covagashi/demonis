package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Config

import java.sql.PreparedStatement
import java.sql.SQLException

class NpcData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * from npcs")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("mapid"))
                if (map == null) continue
                if (!Config.INSTANCE.NOEL && RS.getInt("npcid") == 795) continue
                map.addNpc(RS.getInt("npcid"), RS.getShort("cellid").toInt(), RS.getInt("orientation"))
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("NpcData load", e)
        } finally {
            close(result)
        }
        return nbr
    }

    fun delete(m: Int, c: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM npcs WHERE mapid = ? AND cellid = ?")
            p!!.setInt(1, m)
            p.setInt(2, c)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("NpcData delete", e)
        } finally {
            close(p)
        }
        return false
    }

    fun addOnMap(m: Int, id: Int, c: Int, o: Int, mo: Boolean): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("INSERT INTO `npcs` VALUES (?,?,?,?,?)")
            p!!.setInt(1, m)
            p.setInt(2, id)
            p.setInt(3, c)
            p.setInt(4, o)
            p.setBoolean(5, mo)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("NpcData addOnMap", e)
        } finally {
            close(p)
        }
        return false
    }
}
