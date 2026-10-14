package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Main
import `object`.ObjectAction

import java.sql.SQLException

class ObjectActionData(dataSource: HikariDataSource) : AbstractDAO<ObjectAction>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: ObjectAction): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * FROM objectsactions")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("template")
                val type = RS.getString("type")
                val args = RS.getString("args")
                if (World.world.getObjTemplate(id) == null)
                    continue
                World.world.getObjTemplate(id)!!.addAction(ObjectAction(type, args, ""))
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("ObjectsactionData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
        return nbr
    }

    fun reload(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * FROM objectsactions")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("template")
                val type = RS.getString("type")
                val args = RS.getString("args")
                if (World.world.getObjTemplate(id) == null)
                    continue
                World.world.getObjTemplate(id)!!.getOnUseActions().clear()
                World.world.getObjTemplate(id)!!.addAction(ObjectAction(type, args, ""))
                nbr++
            }
            close(result)
        } catch (e: SQLException) {
            super.sendError("ObjectsactionData reload", e)
        } finally {
            close(result)
        }
        return nbr
    }
}
