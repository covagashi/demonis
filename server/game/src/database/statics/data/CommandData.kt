package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import command.administration.Command
import database.statics.AbstractDAO
import kernel.Main

import java.sql.SQLException

class CommandData(dataSource: HikariDataSource) : AbstractDAO<Command>(dataSource) {

    override fun load(obj: Any?) {
        val query = "SELECT * FROM `administration.commands`;"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        Command(RS.getInt("id"), RS.getString("command"), RS.getString("args"), RS.getString("description"))
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("CommandData load", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    override fun update(obj: Command): Boolean {
        return false
    }
}
