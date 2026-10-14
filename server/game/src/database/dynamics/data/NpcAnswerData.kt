package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.npc.NpcAnswer
import game.world.World
import kernel.Main
import other.Action

import java.sql.PreparedStatement
import java.sql.SQLException

class NpcAnswerData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM npc_reponses_actions")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("ID")
                val type = RS.getInt("type")
                val args = RS.getString("args")
                if (World.world.getNpcAnswer(id) == null)
                    World.world.addNpcAnswer(NpcAnswer(id))
                World.world.getNpcAnswer(id)!!.addAction(Action(type, args, "", null))
            }
        } catch (e: SQLException) {
            super.sendError("Npc_reponses_actionData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun add(repID: Int, type: Int, args: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `npc_reponses_actions` WHERE `ID` = ? AND `type` = ?")
            p!!.setInt(1, repID)
            p.setInt(2, type)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Npc_reponses_actionData add", e)
        } finally {
            close(p)
        }
        try {
            p = getPreparedStatement("INSERT INTO `npc_reponses_actions` VALUES (?,?,?)")
            p!!.setInt(1, repID)
            p.setInt(2, type)
            p.setString(3, args)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Npc_reponses_actionData add", e)
        } finally {
            close(p)
        }
        return false
    }
}
