package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.Tutorial
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Main

import java.sql.SQLException

class TutorialData(dataSource: HikariDataSource) : AbstractDAO<Tutorial>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Tutorial): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM tutoriel")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val start = RS.getString("start")
                val reward = RS.getString("reward1") + "$" +
                        RS.getString("reward2") + "$" +
                        RS.getString("reward3") + "$" +
                        RS.getString("reward4")
                val end = RS.getString("end")
                World.world.addTutorial(Tutorial(id, reward, start, end))
            }
        } catch (e: SQLException) {
            super.sendError("TutorielData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }
}
