package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.GameServer
import game.world.World
import kernel.Main

import java.sql.PreparedStatement
import java.sql.SQLException

class ScriptedCellData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * FROM `scripted_cells`")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val mapId = RS.getShort("MapID")
                val cellId = RS.getInt("CellID")
                val map = World.world.getMap(mapId)
                if (map == null)
                    continue

                val cell = map.getCase(cellId)
                if (cell == null)
                    continue

                when (RS.getInt("EventID")) {
                    1 -> // Parada sobria la casilla (triggers)
                        cell.addOnCellStopAction(RS.getInt("ActionID"), RS.getString("ActionsArgs"), RS.getString("Conditions"), null)

                    else -> GameServer.a("Sin acción conocida" + RS.getInt("EventID"))
                }
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("Scripted_cellData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
        return nbr
    }

    fun update(mapID1: Int, cellID1: Int, action: Int, event: Int, args: String, cond: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("REPLACE INTO `scripted_cells` VALUES (?,?,?,?,?,?)")
            p!!.setInt(1, mapID1)
            p.setInt(2, cellID1)
            p.setInt(3, action)
            p.setInt(4, event)
            p.setString(5, args)
            p.setString(6, cond)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Scripted_cellData update", e)
        } finally {
            close(p)
        }
        return false
    }


    fun delete(mapID: Int, cellID: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `scripted_cells` WHERE `MapID` = ? AND `CellID` = ?")
            p!!.setInt(1, mapID)
            p.setInt(2, cellID)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Scripted_cellData delete", e)
        } finally {
            close(p)
        }
        return false
    }
}
