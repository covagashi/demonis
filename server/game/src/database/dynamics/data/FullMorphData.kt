package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException

class FullMorphData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `full_morphs`")
            val RS = result!!.resultSet

            while (RS!!.next()) {
                var args: Array<String>? = null
                if (RS.getString("args") != "0") {
                    args = RS.getString("args").javaSplit("@")[1].javaSplit(",").toTypedArray()
                }

                World.world.addFullMorph(RS.getInt("id"), RS.getString("name"), RS.getInt("gfxId"), RS.getString("spells"), args)
            }
        } catch (e: SQLException) {
            super.sendError("Full_morphData load", e)
        } finally {
            close(result)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

