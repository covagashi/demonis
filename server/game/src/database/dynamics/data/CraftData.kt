package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException
import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.dynamics.data.CraftData")

class CraftData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from crafts")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val m = ArrayList<World.Couple<Int, Int>>()

                var cont = true
                for (str in RS.getString("craft").javaSplit(";")) {
                    try {
                        val tID = Integer.parseInt(str.javaSplit("*")[0])
                        val qua = Integer.parseInt(str.javaSplit("*")[1])
                        m.add(World.Couple(tID, qua))
                    } catch (e: Exception) {
                        log.error("Error en load", e)
                        cont = false
                    }
                }
                if (!cont) // Se hay eu una error de parsing, se ignora esta recette
                    continue

                World.world.addCraft(RS.getInt("id"), m)
            }
        } catch (e: SQLException) {
            super.sendError("CraftData load", e)
        } finally {
            close(result)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

