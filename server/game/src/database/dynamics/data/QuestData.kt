package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import quest.Quest

import java.sql.SQLException

class QuestData(dataSource: HikariDataSource) : AbstractDAO<Quest>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Quest): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `quest_data`;")
            val RS = result!!.resultSet
            Quest.getQuestList().clear()
            while (RS!!.next()) {
                val quest = Quest(
                    RS.getInt("id"), RS.getString("etapes"), RS.getString("objectif"), RS.getInt("npc"),
                    RS.getString("action"), RS.getString("args"), (RS.getInt("deleteFinish") == 1),
                    RS.getString("condition")
                )
                if (quest.npcTemplate != null) {
                    quest.npcTemplate!!.quest = quest
                    quest.npcTemplate!!.extraClip = 4
                }
                Quest.addQuest(quest)
            }
        } catch (e: SQLException) {
            super.sendError("Quest_dataData load", e)
        } finally {
            close(result)
        }
    }
}
