package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.Trunk
import database.Database
import database.statics.AbstractDAO
import game.world.World
import kernel.Main

import java.sql.SQLException

class TrunkData(dataSource: HikariDataSource) : AbstractDAO<Trunk>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(t: Trunk): Boolean {
        return false
    }

    fun load(): Int {
        val query = "SELECT * from coffres"
        var nbr = 0
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val trunk = Trunk(RS.getInt("id"), RS.getInt("id_house"), RS.getShort("mapid"), RS.getInt("cellid"))
                        World.world.addTrunk(trunk)
                        Database.getDynamics().trunkData!!.exist(trunk)
                        nbr++
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("CoffreData load", e)
        }
        return nbr
    }

    fun insert(trunk: Trunk) {
        val query = "INSERT INTO `coffres` (`id`, `id_house`, `mapid`, `cellid`) VALUES (?, ?, ?, ?)"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { statement ->
                    statement.setInt(1, trunk.id)
                    statement.setInt(2, trunk.houseId)
                    statement.setInt(3, trunk.mapId.toInt())
                    statement.setInt(4, trunk.cellId)
                    executeUpdate(statement)

                    Database.getDynamics().trunkData!!.insert(trunk)
                }
            }
        } catch (e: SQLException) {
            sendError("Inserción de cofre", e)
        }
    }

    fun getNextId(): Int {
        val query = "SELECT MAX(id) AS max FROM `coffres`"
        var guid = -1
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    if (RS.first()) {
                        guid = RS.getInt("max") + 1
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("CoffreData getNextId", e)
            Main.INSTANCE.stop(e.message ?: "unknown")
        }
        return guid
    }
}
