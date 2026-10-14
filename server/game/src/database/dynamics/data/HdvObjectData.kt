package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.dynamics.AbstractDAO
import feature.hdv.HdvSaleRuntime
import game.world.World
import hdv.HdvEntry
import `object`.GameObject

import java.sql.PreparedStatement
import java.sql.SQLException

class HdvObjectData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        HdvSaleRuntime.validateStorage()
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `hdvs_items`")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val tempHdv = World.world.getHdv(RS.getInt("map"))
                if (tempHdv == null)
                    continue
                if (World.world.getGameObject(RS.getLong("itemID")) == null) {
                    Database.getDynamics().hdvObjectData!!.delete(RS.getLong("id"))
                    continue
                }
                val entry = HdvEntry(
                    RS.getInt("id"), RS.getInt("price"), RS.getByte("count"),
                    RS.getInt("ownerGuid"), World.world.getGameObject(RS.getLong("itemID"))
                )
                entry.sellerPlayer = RS.getInt("seller_player")
                entry.saleKey = RS.getString("sale_key")
                tempHdv.addEntry(entry, true)
                World.world.setNextObjectHdvId(RS.getInt("id"))
            }
        } catch (e: SQLException) {
            super.sendError("Hdvs_itemsData load", e)
        } finally {
            close(result)
        }
    }

    fun add(toAdd: HdvEntry): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("INSERT INTO `hdvs_items` (`map`,`ownerGuid`,`price`,`count`,`itemID`,`seller_player`,`sale_key`) VALUES(?,?,?,?,?,?,?)")
            p!!.setInt(1, toAdd.hdvId)
            p.setInt(2, toAdd.owner)
            p.setInt(3, toAdd.price)
            p.setInt(4, toAdd.getAmount(false).toInt())
            p.setLong(5, toAdd.gameObject!!.guid)
            p.setInt(6, toAdd.sellerPlayer)
            p.setString(7, toAdd.saleKey)
            execute(p)
            Database.getDynamics().objectTemplateData!!.saveAvgprice(toAdd.gameObject!!.template)
            return true
        } catch (e: SQLException) {
            super.sendError("Hdvs_itemsData add", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateHDVID(`object`: GameObject?, oldID: Long): Boolean {
        if (`object` == null || `object`.template == null)
            return false

        val query = "UPDATE `hdvs_items` SET `itemID` = ? WHERE `itemID` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, `object`.guid)
                    p.setLong(2, oldID)
                    execute(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("ObjectData update", e)
        }
        return false
    }

    /**
     * Elimina una ofrece HDV por identificador de objeto y vuelve el estado real de el escritura SQL.
     */
    fun deleteSafe(id: Long): Boolean {
        val `object` = World.world.getGameObject(id)
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement("DELETE FROM hdvs_items WHERE itemID = ?").use { p ->
                    p.setLong(1, id)
                    if (p.executeUpdate() <= 0) {
                        return false
                    }
                    if (`object` != null && `object`.template != null) {
                        Database.getDynamics().objectTemplateData!!.saveAvgprice(`object`.template)
                    }
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("Hdvs_itemsData deleteSafe", e)
            return false
        }
    }

    fun delete(id: Long) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM hdvs_items WHERE itemID = ?")
            p!!.setLong(1, id)
            execute(p)
            if (World.world.getGameObject(id) != null)
                Database.getDynamics().objectTemplateData!!.saveAvgprice(World.world.getGameObject(id)!!.template)
        } catch (e: SQLException) {
            super.sendError("Hdvs_itemsData delete", e)
        } finally {
            close(p)
        }
    }
}
