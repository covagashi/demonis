package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import job.maging.Rune

import java.sql.SQLException

class RuneData(dataSource: HikariDataSource) : AbstractDAO<Rune>(dataSource) {

    override fun load(obj: Any?) {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM runes")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                Rune(RS.getShort("id").toInt(), RS.getFloat("weight"), RS.getByte("bonus"))
            }
        } catch (e: SQLException) {
            super.sendError("RuneData load", e)
        } finally {
            close(result)
        }
    }

    override fun update(obj: Rune): Boolean {
        return false
    }
}
