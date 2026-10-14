package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException

class ChallengeData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from challenge")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addChallenge(
                    RS.getInt("id").toString() + "," + RS.getInt("gainXP") + "," + RS.getInt("gainDrop") + "," + RS.getInt(
                        "gainParMob"
                    ) + "," + RS.getInt("conditions")
                )
            }
        } catch (e: SQLException) {
            super.sendError("ChallengeData load", e)
        } finally {
            close(result)
        }
    }
}
