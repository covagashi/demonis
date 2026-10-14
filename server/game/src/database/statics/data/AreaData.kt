package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import area.Area
import database.statics.AbstractDAO
import game.world.World

import java.sql.SQLException

class AreaData(dataSource: HikariDataSource) : AbstractDAO<Area>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(area: Area): Boolean {
        return false
    }

    fun load() {
        val query = "SELECT * FROM area_data"
        try {
            getData(query).use { result ->
                result!!.resultSet.use { RS ->
                    while (RS.next()) {
                        val area = Area(RS.getInt("id"), RS.getInt("superarea"))
                        World.world.addArea(area)
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("AreaData load", e)
        }
    }
}
