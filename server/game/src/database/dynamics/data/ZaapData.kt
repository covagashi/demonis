package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import kernel.Constant

import java.sql.SQLException

class ZaapData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var i = 0
        try {
            result = getData("SELECT mapID, cellID from zaaps")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                Constant.ZAAPS[RS.getInt("mapID")] = RS.getInt("cellID")
                i++
            }
        } catch (e: SQLException) {
            super.sendError("ZaapData load", e)
        } finally {
            close(result)
        }
        return i
    }
}
