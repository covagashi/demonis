package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import hdv.Hdv

import java.sql.SQLException

class HdvData(dataSource: HikariDataSource) : AbstractDAO<Hdv>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Hdv): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `hdvs` ORDER BY id ASC")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addHdv(
                    Hdv(
                        RS.getInt("map"), RS.getFloat("sellTaxe"), RS.getShort("sellTime"),
                        RS.getShort("accountItem"), RS.getShort("lvlMax"), RS.getString("categories")
                    )
                )
            }
            close(result)
        } catch (e: SQLException) {
            super.sendError("HdvData load", e)
        } finally {
            close(result)
        }
    }
}
