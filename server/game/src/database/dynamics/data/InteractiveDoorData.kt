package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.InteractiveDoor
import area.map.entity.InteractiveObject.InteractiveObjectTemplate
import database.dynamics.AbstractDAO

import java.sql.SQLException

class InteractiveDoorData(dataSource: HikariDataSource) : AbstractDAO<InteractiveObjectTemplate>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: InteractiveObjectTemplate): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from interactive_doors")
            val RS = result!!.resultSet
            while (RS!!.next())
                InteractiveDoor(
                    RS.getString("maps"), RS.getString("doorsEnable"), RS.getString("doorsDisable"),
                    RS.getString("cellsEnable"), RS.getString("cellsDisable"), RS.getString("requiredCells"),
                    RS.getString("button"), RS.getShort("time")
                )
        } catch (e: SQLException) {
            super.sendError("interactive_doors load", e)
        } finally {
            close(result)
        }
    }
}
