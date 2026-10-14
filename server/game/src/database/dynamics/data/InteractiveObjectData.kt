package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.InteractiveObject.InteractiveObjectTemplate
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException

class InteractiveObjectData(dataSource: HikariDataSource) : AbstractDAO<InteractiveObjectTemplate>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: InteractiveObjectTemplate): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from interactive_objects_data")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addIOTemplate(
                    InteractiveObjectTemplate(
                        RS.getInt("id"), RS.getInt("respawn"), RS.getInt("duration"),
                        RS.getInt("unknow"), RS.getInt("walkable") == 1
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("Interactive_objects_dataData load", e)
        } finally {
            close(result)
        }
    }
}
