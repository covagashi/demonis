package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.pet.Pet
import game.world.World

import java.sql.SQLException

class PetTemplateData(dataSource: HikariDataSource) : AbstractDAO<Pet>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Pet): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var i = 0
        try {
            result = getData("SELECT * from pets")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                i++
                World.world.addPets(
                    Pet(
                        RS.getInt("TemplateID"), RS.getInt("Type"), RS.getString("Gap"), RS.getString("StatsUp"),
                        RS.getInt("Max"), RS.getInt("Gain"), RS.getInt("DeadTemplate"), RS.getInt("Epo"),
                        RS.getInt("ChenilCertificat"), RS.getString("jet")
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("PetData load", e)
        } finally {
            close(result)
        }
        return i
    }
}
