package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.MountPark
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class MountParkData(dataSource: HikariDataSource) : AbstractDAO<MountPark>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(MP: MountPark): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `mountpark_data` SET  `owner`=?, `guild`=?, `price` =?, `data` =?, `enclos` =?, `ObjetPlacer`=?, `durabilite`=? WHERE `mapid`=?")
            p!!.setInt(1, MP.owner)
            p.setInt(2, MP.guild?.id ?: -1)
            p.setInt(3, MP.price)
            p.setString(4, MP.parseEtableToString())
            p.setString(5, MP.parseRaisingToString())
            p.setString(6, MP.stringObject)
            p.setString(7, MP.stringObjDurab)
            p.setInt(8, MP.map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("Mountpark_dataData update", e)
        } finally {
            close(p)
        }
        return false
    }

    /**
     * Persiste el estado de el cercado y de el étable en exposant réellement el fallo SQL a el llamando.
     */
    fun updateSafe(MP: MountPark): Boolean {
        val query = "UPDATE `mountpark_data` SET `owner`=?, `guild`=?, `price`=?, `data`=?, `enclos`=?, `ObjetPlacer`=?, `durabilite`=? WHERE `mapid`=?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, MP.owner)
                    p.setInt(2, MP.guild?.id ?: -1)
                    p.setInt(3, MP.price)
                    p.setString(4, MP.parseEtableToString())
                    p.setString(5, MP.parseRaisingToString())
                    p.setString(6, MP.stringObject)
                    p.setString(7, MP.stringObjDurab)
                    p.setInt(8, MP.map.id.toInt())
                    return p.executeUpdate() == 1
                }
            }
        } catch (e: SQLException) {
            super.sendError("Mountpark_dataData updateSafe", e)
            return false
        }
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * from mountpark_data")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("mapid"))
                if (map == null)
                    continue

                val MP = World.world.mountPark[map.id]
                if (MP == null)
                    continue

                val owner = RS.getInt("owner")
                var guild = RS.getInt("guild")
                guild = if (World.world.getGuild(guild) != null) guild else -1
                val price = RS.getInt("price")
                val data = RS.getString("data")
                var enclos = RS.getString("enclos")
                var objetPlacer = RS.getString("ObjetPlacer")
                var durabilite = RS.getString("durabilite")

                enclos = if (enclos == " ") "" else enclos
                objetPlacer = if (objetPlacer == " ") "" else objetPlacer
                durabilite = if (durabilite == " ") "" else durabilite

                MP.setData(owner, guild, price, data, objetPlacer, durabilite, enclos)
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("Mountpark_dataData load", e)
        } finally {
            close(result)
        }
        return nbr
    }

    fun exist(mountPark: MountPark) {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `mountpark_data` WHERE `mapid` = '" + mountPark.map.id + "';")
            val RS = result!!.resultSet
            if (!RS!!.next()) {
                this.insert(mountPark)
            }
        } catch (e: SQLException) {
            super.sendError("Mountpark_dataData load", e)
        } finally {
            close(result)
        }
    }

    fun insert(mountPark: MountPark) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement(
                "INSERT INTO `mountpark_data` (`mapid`, `owner`, `guild`, `price`, `data`, `enclos`, `ObjetPlacer`, `durabilite`) " +
                        "VALUES (?, ?, ?, ?, '', '', '', '')"
            )
            p!!.setInt(1, mountPark.map.id.toInt())
            p.setInt(2, 0)
            p.setInt(3, -1)
            p.setInt(4, mountPark.priceBase)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Mountpark insert", e)
        } finally {
            close(p)
        }
    }

    fun reload(i: Int) {
        var result: Result? = null
        try {
            result = getData("SELECT * from mountpark_data")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("mapid"))
                if (map == null)
                    continue
                if (RS.getShort("mapid").toInt() != i)
                    continue

                val MP = World.world.mountPark[map.id]
                if (MP == null)
                    continue
                val owner = RS.getInt("owner")
                val guild = RS.getInt("guild")
                val price = RS.getInt("price")
                val data = RS.getString("data")
                val enclos = RS.getString("enclos")
                val objetPlacer = RS.getString("ObjetPlacer")
                val durabilite = RS.getString("durabilite")
                MP.setData(owner, guild, price, data, objetPlacer, durabilite, enclos)
            }
        } catch (e: SQLException) {
            super.sendError("Mountpark_dataData reload", e)
        } finally {
            close(result)
        }
    }
}
