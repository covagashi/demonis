package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import game.world.World
import other.Titre

import java.sql.SQLException

class TitleData(dataSource: HikariDataSource) : AbstractDAO<TitleData>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: TitleData): Boolean {
        return false
    }

    fun load() {
        val query = "SELECT * FROM `titre`;"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val titre = Titre(RS.getInt("id"), RS.getString("name"), RS.getInt("prix"), RS.getString("conditions"))
                        World.world.addTitre(titre)
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("TitleData load", e)
        }
    }

}
