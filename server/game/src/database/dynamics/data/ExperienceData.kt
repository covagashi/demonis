package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Main

import java.sql.SQLException

class ExperienceData(dataSource: HikariDataSource) : AbstractDAO<World.ExpLevel>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: World.ExpLevel): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from experience")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addExpLevel(
                    RS.getInt("lvl"),
                    World.ExpLevel(
                        RS.getLong("perso"), RS.getInt("metier"), RS.getInt("dinde"),
                        RS.getInt("pvp"), RS.getLong("tourmenteurs"), RS.getLong("bandits")
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("ExperienceData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }
}
