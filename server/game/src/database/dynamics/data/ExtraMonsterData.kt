package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException

class ExtraMonsterData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from extra_monster")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addExtraMonster(
                    RS.getInt("idMob"), RS.getString("superArea"),
                    RS.getString("subArea"), RS.getInt("chances")
                )
            }
        } catch (e: SQLException) {
            super.sendError("Extra_monsterData load", e)
        } finally {
            close(result)
        }
    }
}
