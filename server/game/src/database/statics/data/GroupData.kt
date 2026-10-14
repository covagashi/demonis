package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import command.administration.Group
import database.statics.AbstractDAO
import kernel.Main

import java.sql.SQLException

class GroupData(dataSource: HikariDataSource) : AbstractDAO<Group>(dataSource) {

    override fun load(obj: Any?) {
        val query = "SELECT * FROM `administration.groups`;"
        try {
            getData(query).use { result ->
                val RS = result!!.resultSet

                while (RS.next()) {
                    Group(RS.getInt("id"), RS.getString("name"), RS.getBoolean("isPlayer"), RS.getString("commands"))
                }
            }
        } catch (e: SQLException) {
            super.sendError("GroupData load", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    override fun update(obj: Group): Boolean {
        return false
    }
}
