package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.npc.NpcTemplate
import game.world.World
import kernel.Main
import quest.Quest

import java.sql.PreparedStatement
import java.sql.SQLException

class NpcTemplateData(dataSource: HikariDataSource) : AbstractDAO<NpcTemplate>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(npc: NpcTemplate): Boolean {
        var i = ""
        var first = true
        for (obj in npc.getAllItem()) {
            if (first)
                i += obj.id
            else
                i += "," + obj.id
            first = false
        }
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE npc_template SET `ventes` = ? WHERE `id` = ?")
            p!!.setString(1, i)
            p.setInt(2, npc.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Npc_templateData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateNPCSkin(npc: NpcTemplate): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE npc_template SET `gfxID` = ?, `scaleX` = ?, `scaleY` = ?, `sex` = ?, `color1` = ?, `color2` = ?, `color3` = ?, `accessories` = ?  WHERE `id` = ?")
            p!!.setInt(1, npc.id)
            p.setInt(2, npc.scaleX)
            p.setInt(3, npc.scaleY)
            p.setInt(4, npc.sex)
            p.setInt(5, npc.color1)
            p.setInt(6, npc.color2)
            p.setInt(7, npc.color3)
            p.setString(8, npc.accessories)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Npc_templateData updateSkin", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM npc_template")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val bonusValue = RS.getInt("bonusValue")
                val gfxID = RS.getInt("gfxID")
                val scaleX = RS.getInt("scaleX")
                val scaleY = RS.getInt("scaleY")
                val sex = RS.getInt("sex")
                val color1 = RS.getInt("color1")
                val color2 = RS.getInt("color2")
                val color3 = RS.getInt("color3")
                val access = RS.getString("accessories")
                val extraClip = RS.getInt("extraClip")
                val customArtWork = RS.getInt("customArtWork")
                val initQId = RS.getString("initQuestion")
                val ventes = RS.getString("ventes")
                val quests = RS.getString("quests")
                val exchanges = RS.getString("exchanges")
                World.world.addNpcTemplate(
                    NpcTemplate(
                        id, bonusValue, gfxID, scaleX, scaleY, sex, color1, color2, color3, access,
                        extraClip, customArtWork, initQId, ventes, quests, exchanges,
                        RS.getString("path"), RS.getByte("informations")
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("Npc_templateData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun loadQuest() {
        var result: Result? = null
        try {
            result = getData("SELECT id, quests FROM npc_template")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val quests = RS.getString("quests")
                if (quests.equals("", ignoreCase = true))
                    continue
                val nt = World.world.getNPCTemplate(id)
                if (nt == null)
                    continue
                val q = Quest.getQuestById(Integer.parseInt(quests))
                if (q == null)
                    continue
                nt.quest = q
            }
        } catch (e: Exception) {
            super.sendError("Npc_templateData loadQuest", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun reload() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM npc_template")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                if (World.world.getNPCTemplate(RS.getInt("id")) == null) {
                    val id = RS.getInt("id")
                    val bonusValue = RS.getInt("bonusValue")
                    val gfxID = RS.getInt("gfxID")
                    val scaleX = RS.getInt("scaleX")
                    val scaleY = RS.getInt("scaleY")
                    val sex = RS.getInt("sex")
                    val color1 = RS.getInt("color1")
                    val color2 = RS.getInt("color2")
                    val color3 = RS.getInt("color3")
                    val access = RS.getString("accessories")
                    val extraClip = RS.getInt("extraClip")
                    val customArtWork = RS.getInt("customArtWork")
                    val initQId = RS.getString("initQuestion")
                    val ventes = RS.getString("ventes")
                    val quests = RS.getString("quests")
                    val exchanges = RS.getString("exchanges")
                    World.world.addNpcTemplate(
                        NpcTemplate(
                            id, bonusValue, gfxID, scaleX, scaleY, sex, color1, color2, color3, access,
                            extraClip, customArtWork, initQId, ventes, quests, exchanges,
                            RS.getString("path"), RS.getByte("informations")
                        )
                    )
                } else {
                    val id = RS.getInt("id")
                    val bonusValue = RS.getInt("bonusValue")
                    val gfxID = RS.getInt("gfxID")
                    val scaleX = RS.getInt("scaleX")
                    val scaleY = RS.getInt("scaleY")
                    val sex = RS.getInt("sex")
                    val color1 = RS.getInt("color1")
                    val color2 = RS.getInt("color2")
                    val color3 = RS.getInt("color3")
                    val access = RS.getString("accessories")
                    val extraClip = RS.getInt("extraClip")
                    val customArtWork = RS.getInt("customArtWork")
                    val initQId = RS.getString("initQuestion")
                    val ventes = RS.getString("ventes")
                    val quests = RS.getString("quests")
                    val exchanges = RS.getString("exchanges")
                    World.world.getNPCTemplate(RS.getInt("id"))!!.setInfos(
                        id, bonusValue, gfxID, scaleX, scaleY, sex, color1, color2, color3, access,
                        extraClip, customArtWork, initQId, ventes, quests, exchanges,
                        RS.getString("path"), RS.getByte("informations")
                    )
                }

            }
        } catch (e: SQLException) {
            super.sendError("Npc_templateData reload", e)
        } finally {
            close(result)
        }
    }
}
