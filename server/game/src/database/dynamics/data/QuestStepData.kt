package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import quest.QuestStep

import java.sql.SQLException

class QuestStepData(dataSource: HikariDataSource) : AbstractDAO<QuestStep>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: QuestStep): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `quest_etapes`")
            val RST = result!!.resultSet
            QuestStep.getQuestStepList().clear()
            while (RST!!.next()) {
                val QE = QuestStep(
                    RST.getInt("id"), RST.getInt("type"), RST.getInt("objectif"), RST.getString("item"),
                    RST.getInt("npc"), RST.getString("monster"), RST.getString("conditions"),
                    RST.getInt("validationType")
                )
                QuestStep.addQuestStep(QE)
            }
        } catch (e: SQLException) {
            super.sendError("Quest_etapeData load", e)
        } finally {
            close(result)
        }
    }
}
