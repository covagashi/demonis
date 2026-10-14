package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.SubArea
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class SubAreaData(dataSource: HikariDataSource) : AbstractDAO<SubArea>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(subarea: SubArea): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `subarea_data` SET `alignement` = ?, `prisme` = ?, `conquistable` = ? WHERE `id` = ?")
            p!!.setInt(1, subarea.alignement)
            p.setInt(2, subarea.prismId)
            p.setInt(3, if (subarea.conquistable) 0 else 1)
            p.setInt(4, subarea.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Subarea_dataData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `subarea_data`;")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val alignement = RS.getInt("alignement")
                val conquistable = RS.getInt("conquistable")
                val prisme = RS.getInt("Prisme")
                val SA = World.world.getSubArea(id)

                if (SA == null) {
                    continue
                }
                SA.setAlignement(alignement)
                SA.prismId = prisme
                SA.setConquistable(conquistable)
            }
        } catch (e: SQLException) {
            super.sendError("Subarea_dataData load", e)
        } finally {
            close(result)
        }
    }
}
