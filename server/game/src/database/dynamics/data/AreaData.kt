package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.Area
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class AreaData(dataSource: HikariDataSource) : AbstractDAO<Area>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(area: Area): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `area_data` SET `alignement` = ?, `Prisme` = ? WHERE id = ?")
            p!!.setInt(1, area.getAlignement())
            p.setInt(2, area.prismId)
            p.setInt(3, area.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Area_dataData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from area_data")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val alignement = RS.getInt("alignement")
                val prisme = RS.getInt("Prisme")
                val A = World.world.getArea(id)

                if (A != null) {
                    A.setAlignement(alignement)
                    A.prismId = prisme
                }
            }
        } catch (e: SQLException) {
            super.sendError("Area_dataData load", e)
        } finally {
            close(result)
        }
    }
}
