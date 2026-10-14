package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import `object`.ObjectSet

import java.sql.SQLException

class ObjectSetData(dataSource: HikariDataSource) : AbstractDAO<ObjectSet>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: ObjectSet): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from itemsets")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addItemSet(ObjectSet(RS.getInt("id"), RS.getString("items"), RS.getString("bonus")))
            }
            close(result)
        } catch (e: SQLException) {
            super.sendError("ItemsetData load", e)
        } finally {
            close(result)
        }
    }
}
