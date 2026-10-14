package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import area.SubArea
import database.statics.AbstractDAO
import game.world.World

import java.sql.SQLException

class SubAreaData(dataSource: HikariDataSource) : AbstractDAO<SubArea>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(subarea: SubArea): Boolean {
        return false
    }

    fun load() {
        val query = "SELECT * FROM `subarea_data`;"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val SA = SubArea(RS.getInt("id"), RS.getInt("area"))
                        World.world.addSubArea(SA)

                        if (SA.area != null) {
                            SA.area.addSubArea(SA) // Se añade la bajo zona a la zona
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("Subarea_dataData load", e)
        }
    }
}
