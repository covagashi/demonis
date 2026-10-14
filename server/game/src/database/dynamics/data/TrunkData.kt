package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.House
import area.map.entity.Trunk
import client.Player
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class TrunkData(dataSource: HikariDataSource) : AbstractDAO<Trunk>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(t: Trunk): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `coffres` SET `kamas`=?, `object`=? WHERE `id`=?")
            p!!.setLong(1, t.kamas)
            p.setString(2, t.parseTrunkObjetsToDB())
            p.setInt(3, t.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("CoffreData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * from coffres")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                var objects = RS.getString("object")
                objects = if (objects == null || objects == " ") "" else objects
                val kamas = RS.getInt("kamas")
                val owner_id = RS.getInt("owner_id")
                val key = RS.getString("key")
                val t = World.world.getTrunk(id)
                if (t == null) continue
                t.setObjects(objects)
                t.kamas = kamas.toLong()
                t.ownerId = owner_id
                t.key = key
                nbr++
            }
        } catch (e: SQLException) {
            super.sendError("CoffreData load", e)
        } finally {
            close(result)
        }
        return nbr
    }

    fun exist(trunk: Trunk) {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `coffres` WHERE `id` = '" + trunk.id + "';")
            val RS = result!!.resultSet
            if (!RS!!.next()) {
                this.insert(trunk)
            }
        } catch (e: SQLException) {
            super.sendError("CoffreData load", e)
        } finally {
            close(result)
        }
    }

    fun update(player: Player, house: House) {
        var p: PreparedStatement? = null

        for (trunk in Trunk.getTrunksByHouse(house)) {
            if (trunk.ownerId != player.accID) {
                trunk.ownerId = player.accID
                trunk.key = "-"

                try {
                    p = getPreparedStatement("UPDATE `coffres` SET `owner_id`=?, `key`='-' WHERE `id`=?")
                    p!!.setInt(1, player.accID)
                    p.setInt(2, trunk.id)
                    execute(p)
                } catch (e: SQLException) {
                    super.sendError("CoffreData update", e)
                } finally {
                    close(p)
                }
            }
        }
    }


    fun insert(trunk: Trunk) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement(
                "INSERT INTO `coffres` (`id`, `object`, `kamas`, `key`, `owner_id`) " +
                        "VALUES (?, ?, ?, ?, ?)"
            )
            p!!.setInt(1, trunk.id)
            p.setString(2, "")
            p.setInt(3, 0)
            p.setString(4, "-")
            p.setInt(5, trunk.ownerId)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Inserción de cofre", e)
        } finally {
            close(p)
        }
    }

    fun updateCode(P: Player, t: Trunk, packet: String) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `coffres` SET `key`=? WHERE `id`=? AND owner_id=?")
            p!!.setString(1, packet)
            p.setInt(2, t.id)
            p.setInt(3, P.accID)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("CoffreData updateCode", e)
        } finally {
            close(p)
        }
    }
}
