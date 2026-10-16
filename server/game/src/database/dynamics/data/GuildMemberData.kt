package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import client.Player
import database.dynamics.AbstractDAO
import game.world.World
import feature.modernclass.ModernClassRegistry

import java.sql.PreparedStatement
import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.dynamics.data.GuildMemberData")

class GuildMemberData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM guild_members")
            val RS = result!!.resultSet

            while (RS!!.next()) {
                try {
                    val g = World.world.getGuild(RS.getInt("guild"))
                    if (g != null)
                        g.addMember(
                            RS.getInt("guid"), RS.getInt("rank"), RS.getByte("pxp"), RS.getLong("xpdone"),
                            RS.getInt("rights"), RS.getString("lastConnection").replace("-", "~")
                        )
                } catch (e: Exception) {
                    log.error("Error en load", e)
                }
            }

        } catch (e: SQLException) {
            super.sendError("Guild_memberData load", e)
        } finally {
            close(result)
        }
    }

    fun delete(id: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `guild_members` WHERE `guid` = ?")
            p!!.setInt(1, id)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Guild_memberData delete", e)
        } finally {
            close(p)
        }
    }

    fun deleteAll(id: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `guild_members` WHERE `guild` = ?")
            p!!.setInt(1, id)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Guild_memberData deleteAll", e)
        } finally {
            close(p)
        }
    }

    fun update(player: Player) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("REPLACE INTO `guild_members` VALUES(?,?,?,?,?,?,?,?,?,?,?)")
            val gm = player.guildMember
            if (gm == null) {
                log.info("Extraño, parece que GuildMember es null")
                return
            }
            p!!.setInt(1, gm.getPlayerId())
            p.setInt(2, gm.guild.id)
            p.setString(3, player.name)
            p.setInt(4, gm.getLvl())
            var gfx = gm.getGfx()
            if (gfx > 121 || gfx < 10)
                gfx = ModernClassRegistry.getPlayerGfxId(player.classe, player.sexe)
            p.setInt(5, gfx)
            p.setInt(6, gm.rank)
            p.setLong(7, gm.xpGave)
            p.setInt(8, gm.getXpGive())
            p.setInt(9, gm.rights)
            p.setInt(10, gm.getAlign())
            p.setString(11, gm.lastCo)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Guild_memberData update", e)
        } finally {
            close(p)
        }
    }

    fun isPersoInGuild(guid: Int): Int {
        var result: Result? = null
        var guildId = -1
        try {
            result = getData(
                "SELECT guild FROM `guild_members` WHERE guid="
                        + guid
            )
            val GuildQuery = result!!.resultSet
            val found = GuildQuery!!.first()
            if (found)
                guildId = GuildQuery.getInt("guild")
        } catch (e: SQLException) {
            super.sendError("Guild_memberData isPersoInGuild", e)
        } finally {
            close(result)
        }
        return guildId
    }

    fun isPersoInGuild(name: String): IntArray {
        var result: Result? = null
        var guildId = -1
        var guid = -1
        try {
            result = getData(
                "SELECT guild,guid FROM `guild_members` WHERE name='"
                        + name + "'"
            )
            val GuildQuery = result!!.resultSet
            val found = GuildQuery!!.first()
            if (found) {
                guildId = GuildQuery.getInt("guild")
                guid = GuildQuery.getInt("guid")
            }
        } catch (e: SQLException) {
            super.sendError("Guild_memberData isPersoInGuild", e)
        } finally {
            close(result)
        }
        val toReturn = intArrayOf(guid, guildId)
        return toReturn
    }
}
