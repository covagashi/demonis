package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.House
import database.statics.AbstractDAO
import game.world.World

import java.sql.SQLException

class HouseData(dataSource: HikariDataSource) : AbstractDAO<House>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(h: House): Boolean {
        return false
    }

    fun load(): Int {
        var nbr = 0
        val query = "SELECT * from houses"
        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val map = World.world.getMap(RS.getShort("map_id"))
                        if (map == null)
                            continue
                        World.world.addHouse(
                            House(
                                RS.getInt("id"), RS.getShort("map_id"), RS.getInt("cell_id"), RS.getInt("mapid"),
                                RS.getInt("caseid"), RS.getString("houseMaps"), RS.getLong("saleBase")
                            )
                        )
                        nbr++
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("HouseData load", e)
            nbr = 0
        }
        return nbr
    }
}
