package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World.Couple
import kernel.Main
import other.Dopeul

import java.sql.SQLException

class DungeonData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM donjons")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                Dopeul.getDonjons()[RS.getInt("map")] = Couple(RS.getInt("npc"), RS.getInt("key"))
            }
        } catch (e: SQLException) {
            super.sendError("DonjonData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun get_all_keys(): String {
        var result: Result? = null
        try {
            result = getData("SELECT key FROM donjons")
            val RS = result!!.resultSet
            var keys = ""
            while (RS!!.next()) {
                val key = Integer.toHexString(RS.getInt("key"))
                keys += (if (keys.isEmpty()) key else ",$key")
            }
            return keys
        } catch (e: SQLException) {
            super.sendError("DonjonData get_all_keys", e)
        } finally {
            close(result)
        }
        return ""
    }
}
