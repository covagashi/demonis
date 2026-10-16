package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import exchange.transfer.DataQueue
import game.world.World
import guild.Guild
import kernel.Main

import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.statics.data.GuildData")

class GuildData(dataSource: HikariDataSource) : AbstractDAO<Guild>(dataSource) {

    override fun load(obj: Any?) {
        val query = "SELECT * FROM `world.entity.guilds` WHERE `id` = " + obj + ";"
        try {
            getData(query).use { result ->
                val RS = result!!.resultSet

                while (RS.next()) {
                    val guild = Guild(
                        RS.getInt("id"), RS.getString("name"), RS.getString("emblem"), RS.getInt("lvl"),
                        RS.getLong("xp"), RS.getInt("capital"), RS.getInt("maxCollectors"), RS.getString("spells"),
                        RS.getString("stats"), RS.getLong("date"), RS.getString("announce")
                    )
                    guild.setAnnounce(RS.getString("announce"), RS.getString("announceAuthor"), RS.getLong("announceDate"))
                    guild.setNote(RS.getString("note"), RS.getString("noteAuthor"), RS.getLong("noteDate"))
                    World.world.addGuild(guild, false)
                }
            }
        } catch (e: SQLException) {
            super.sendError("GuildData load", e)
        }
    }

    override fun update(guild: Guild): Boolean {
        val query = "UPDATE `world.entity.guilds` SET `lvl` = ?, `xp` = ?, `capital` = ?, `maxCollectors` = ?, `spells` = ?, `stats` = ?, `announce` = ?, `announceDate` = ?, `announceAuthor` = ?, `note` = ?, `noteDate` = ?, `noteAuthor` = ? WHERE id = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, guild.lvl)
                    p.setLong(2, guild.xp)
                    p.setInt(3, guild.capital)
                    p.setInt(4, guild.nbCollectors)
                    p.setString(5, guild.compileSpell())
                    p.setString(6, guild.compileStats())
                    p.setString(7, guild.getAnnounce())
                    p.setLong(8, guild.getAnnounceDate())
                    p.setString(9, guild.getAnnounceAuthor())
                    p.setString(10, guild.getNote())
                    p.setLong(11, guild.getNoteDate())
                    p.setString(12, guild.getNoteAuthor())
                    p.setInt(13, guild.id)
                    execute(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("GuildData update", e)
        }
        return false
    }

    fun add(guild: Guild) {
        val query = "INSERT INTO `world.entity.guilds` (`id`,`name`,`emblem`,`lvl`,`xp`,`capital`,`maxCollectors`,`spells`,`stats`,`date`,`announce`,`announceDate`,`announceAuthor`,`note`,`noteDate`,`noteAuthor`) VALUES (?,?,?,1,0,0,0,?,?,?,'',0,'','',0,'');"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, guild.id)
                    p.setString(2, guild.name)
                    p.setString(3, guild.emblem)
                    p.setString(4, "462;0|461;0|460;0|459;0|458;0|457;0|456;0|455;0|454;0|453;0|452;0|451;0|")
                    p.setString(5, "176;100|158;1000|124;100|")
                    p.setLong(6, guild.date)
                    execute(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("GuildData add", e)
        }
    }

    fun delete(id: Int) {
        val query = "DELETE FROM `world.entity.guilds` WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, id)
                    execute(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("GuildData delete", e)
        }
    }

    fun getNextId(): Int {
        val queue = DataQueue.Queue<Int>(4.toByte())
        try {
            synchronized(queue) {
                val count = DataQueue.count()
                DataQueue.queues.put(count, queue)
                Main.exchangeClient!!.send("DI" + queue.type + count)
                (queue as java.lang.Object).wait()
            }
        } catch (e: InterruptedException) {
            log.error("Error en getNextId", e)
        }
        return queue.getValue()!!
    }
}
