package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import quest.QuestObjectif

import java.sql.SQLException

class QuestObjectiveData(dataSource: HikariDataSource) : AbstractDAO<QuestObjectif>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: QuestObjectif): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `quest_objectifs`;")
            val loc1 = result!!.resultSet
            QuestObjectif.getQuestObjectifList().clear()
            while (loc1!!.next()) {
                val qObjectif = QuestObjectif(
                    loc1.getInt("id"), loc1.getInt("xp"), loc1.getInt("kamas"),
                    loc1.getString("item"), loc1.getString("action")
                )
                QuestObjectif.addQuestObjectif(qObjectif)
            }
            close(result)
        } catch (e: SQLException) {
            super.sendError("QuestObjectifData load", e)
        } finally {
            close(result)
        }
    }
}
