package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.MountPark
import database.Database
import database.statics.AbstractDAO
import game.world.World

import java.sql.SQLException

class MountParkData(dataSource: HikariDataSource) : AbstractDAO<MountPark>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(MP: MountPark): Boolean {
        val query = "UPDATE `mountpark_data` SET `cellMount` =?, `cellPorte`=?, `cellEnclos`=? WHERE `mapid`=?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, MP.mountcell)
                    p.setInt(2, MP.door)
                    p.setString(3, MP.parseStringCellObject())
                    p.setInt(4, MP.map.id.toInt())
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("Mountpark_dataData update", e)
        }
        return false
    }

    fun load(): Int {
        var nbr = 0
        val query = "SELECT * from mountpark_data"
        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val map = World.world.getMap(RS.getShort("mapid"))
                        if (map == null)
                            continue
                        val MP = MountPark(
                            map, RS.getInt("cellid"), RS.getInt("size"), RS.getInt("priceBase"),
                            RS.getInt("cellMount"), RS.getInt("cellporte"), RS.getString("cellEnclos"), RS.getInt("sizeObj")
                        )
                        World.world.addMountPark(MP)
                        Database.getDynamics().mountParkData!!.exist(MP)
                        nbr++
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("Mountpark_dataData load", e)
        }
        return nbr
    }

    fun reload(i: Int) {
        val query = "SELECT * from mountpark_data"
        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val map = World.world.getMap(RS.getShort("mapid"))
                        if (map == null || RS.getShort("mapid").toInt() != i)
                            continue
                        if (!World.world.mountPark.containsKey(RS.getShort("mapid"))) {
                            val MP = MountPark(
                                map, RS.getInt("cellid"), RS.getInt("size"), RS.getInt("priceBase"),
                                RS.getInt("cellMount"), RS.getInt("cellporte"), RS.getString("cellEnclos"), RS.getInt("sizeObj")
                            )
                            World.world.addMountPark(MP)
                        } else {
                            World.world.mountPark.get(RS.getShort("mapid"))!!.setInfos(
                                map, RS.getInt("cellid"), RS.getInt("size"), RS.getInt("cellMount"),
                                RS.getInt("cellporte"), RS.getString("cellEnclos"), RS.getInt("sizeObj")
                            )
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("Mountpark_dataData reload", e)
        }
    }
}
