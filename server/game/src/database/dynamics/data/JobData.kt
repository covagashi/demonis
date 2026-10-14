package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import job.Job

import java.sql.SQLException

class JobData(dataSource: HikariDataSource) : AbstractDAO<Job>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Job): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from jobs_data")
            val RS = result!!.resultSet
            while (RS!!.next()) {

                var skills = ""
                if (RS.getString("skills") != null)
                    skills = RS.getString("skills")
                World.world.addJob(Job(RS.getInt("id"), RS.getString("tools"), RS.getString("crafts"), skills))
            }
        } catch (e: SQLException) {
            super.sendError("Jobs_dataData load", e)
        } finally {
            close(result)
        }
    }
}
