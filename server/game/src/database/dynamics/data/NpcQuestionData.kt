package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.npc.NpcQuestion
import game.world.World
import kernel.Main

import java.sql.PreparedStatement
import java.sql.SQLException

class NpcQuestionData(dataSource: HikariDataSource) : AbstractDAO<NpcQuestion>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: NpcQuestion): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `npc_questions` SET `responses` = ?WHERE `ID` = ?")
            p!!.setString(1, obj.anwsers)
            p.setInt(2, obj.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Npc_questionData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateLot() {
        val lot = Integer.parseInt(World.world.getNPCQuestion(1646)!!.args) + 50
        World.world.getNPCQuestion(1646)!!.args = lot.toString()
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement(
                "UPDATE `npc_questions` SET params='"
                        + lot + "' WHERE `id`=1646"
            )
            execute(p!!)
        } catch (e: SQLException) {
            super.sendError("Npc_questionData updateLot", e)
        } finally {
            close(p)
        }
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM npc_questions")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addNPCQuestion(
                    NpcQuestion(
                        RS.getInt("ID"), RS.getString("responses"), RS.getString("params"),
                        RS.getString("cond"), RS.getString("ifFalse")
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("Npc_questionData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }
}
