package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.monster.boss.Bandit

import java.sql.PreparedStatement
import java.sql.SQLException

class GangsterData(dataSource: HikariDataSource) : AbstractDAO<Bandit>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Bandit): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `bandits` SET `time` = ?")
            p!!.setLong(1, obj.time)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("BanditData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM bandits")
            val RS = result!!.resultSet
            if (RS!!.next()) {
                Bandit(RS.getString("mobs"), RS.getString("maps"), RS.getLong("time"))
            }
        } catch (e: SQLException) {
            super.sendError("BanditData load", e)
        } finally {
            close(result)
        }
    }
}
