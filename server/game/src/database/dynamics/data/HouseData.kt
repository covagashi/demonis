package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.House
import client.Player
import database.Database
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.dynamics.data.HouseData")

class HouseData(dataSource: HikariDataSource) : AbstractDAO<House>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(h: House): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `owner_id` = ?,`sale` = ?,`guild_id` = ?,`access` = ?,`key` = ?,`guild_rights` = ? WHERE id = ?")
            p!!.setInt(1, h.ownerId)
            p.setInt(2, h.sale)
            p.setInt(3, h.guildId)
            p.setInt(4, h.access)
            p.setString(5, h.key)
            p.setInt(6, h.guildRights)
            p.setInt(7, h.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("HouseData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun update(id: Int, price: Long): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `sale` = ? WHERE id = ?")
            p!!.setLong(1, price)
            p.setInt(2, id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("HouseData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var nbr = 0
        try {
            result = getData("SELECT * from houses")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                val owner = RS.getInt("owner_id")
                val sale = RS.getInt("sale")
                val guild = RS.getInt("guild_id")
                val access = RS.getInt("access")
                val key = RS.getString("key")
                val guildRights = RS.getInt("guild_rights")
                val house = World.world.getHouse(id)
                if (house == null)
                    continue
                if (owner != 0 && World.world.getAccount(owner) == null) {

                    //(new Exception("La maison " + id
                    //        + " tiene un propietario inexistente.")).printStackTrace();
                    removeHouse(owner, id)
                    val pricebase = World.world.getHouse(id)!!.saleBase.toInt()
                    World.sendWebhookInformationsServeur(
                        "La maison en [" + World.world.getMap(house.houseMapId.toShort())!!.x + "," +
                                World.world.getMap(house.houseMapId.toShort())!!.y + "] ha sido puesto de nuevo en venta."
                    )
                    log.info("La maison en [" + World.world.getMap(house.houseMapId.toShort())!!.x + "," +
                                World.world.getMap(house.houseMapId.toShort())!!.y + "] id : " + id +
                                " puesto de nuevo en venta porque el propietario eliminado tenía un valor de " + pricebase)

                    house.ownerId = 0
                    house.sale = pricebase
                    house.guildId = 0
                    house.access = 0
                    house.key = "-"
                    house.setGuildRightsWithParse(0)
                    World.world.houseToClear.add(house)

                } else {
                    house.ownerId = owner
                    house.sale = sale
                    house.guildId = guild
                    house.access = access
                    house.key = key
                    house.setGuildRightsWithParse(guildRights)
                    nbr++
                }
            }
        } catch (e: SQLException) {
            super.sendError("HouseData load", e)
            nbr = 0
        } finally {
            close(result)
        }
        return nbr
    }

    fun buy(P: Player, h: House) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `sale`='0', `owner_id`=?, `guild_id`='0', `access`='0', `key`='-', `guild_rights`='0' WHERE `id`=?")
            p!!.setInt(1, P.accID)
            p.setInt(2, h.id)
            execute(p)

            h.sale = 0
            h.ownerId = P.accID
            h.guildId = 0
            h.access = 0
            h.key = "-"
            h.guildRights = 0

            Database.getDynamics().trunkData.update(P, h)
        } catch (e: SQLException) {
            super.sendError("HouseData buy", e)
        } finally {
            close(p)
        }
    }

    fun sell(h: House, price: Int) {
        h.sale = price
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `sale`=? WHERE `id`=?")
            p!!.setInt(1, price)
            p.setInt(2, h.id)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("HouseData sell", e)
        } finally {
            close(p)
        }
    }

    fun updateCode(P: Player, h: House, packet: String) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `key`=? WHERE `id`=? AND owner_id=?")
            p!!.setString(1, packet)
            p.setInt(2, h.id)
            p.setInt(3, P.accID)
            execute(p)
            h.key = packet
        } catch (e: SQLException) {
            super.sendError("HouseData updateCode", e)
        } finally {
            close(p)
        }
    }

    fun updateGuild(h: House, GuildID: Int, GuildRights: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `guild_id`=?, `guild_rights`=? WHERE `id`=?")
            p!!.setInt(1, GuildID)
            p.setInt(2, GuildRights)
            p.setInt(3, h.id)
            execute(p)
            h.guildId = GuildID
            h.guildRights = GuildRights
        } catch (e: SQLException) {
            super.sendError("HouseData updateGuild", e)
        } finally {
            close(p)
        }
    }

    fun removeGuild(GuildID: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `guild_rights`='0', `guild_id`='0' WHERE `guild_id`=?")
            p!!.setInt(1, GuildID)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("HouseData removeGuild", e)
        } finally {
            close(p)
        }
    }

    fun removeHouse(OwnerID: Int, houseId: Int) {
        val pricebase: Long = World.world.getHouse(houseId)!!.saleBase
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `houses` SET `owner_id`='0',`guild_rights`='0', `sale`=?, `key`='-', `guild_id`='0' WHERE `owner_id`=? and `id`=?")
            p!!.setLong(1, pricebase)
            p.setInt(2, OwnerID)
            p.setInt(3, houseId)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("HouseData removeGuild", e)
        } finally {
            close(p)
        }
    }
}
