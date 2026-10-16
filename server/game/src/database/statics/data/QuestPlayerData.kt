package database.statics.data

import client.Player
import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import exchange.transfer.DataQueue
import game.world.World
import kernel.Main
import quest.QuestPlayer

import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.statics.data.QuestPlayerData")

class QuestPlayerData(dataSource: HikariDataSource) : AbstractDAO<QuestPlayer>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(qp: QuestPlayer): Boolean {
        if (qp != null && qp.quest != null && feature.frigost.quests.FrigostQuestRuntime.managed(qp.quest.id)) return true

        val query = "UPDATE `world.entity.players.quests` SET `finish` = ?, `stepsValidation` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, if (qp.isFinish) 1 else 0)
                    p.setString(2, qp.getQuestStepString())
                    p.setInt(3, qp.id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData update", e)
        }
        return false

    }

    fun update(questPlayer: QuestPlayer, player: Player) {
        if (questPlayer != null && questPlayer.quest != null && feature.frigost.quests.FrigostQuestRuntime.managed(questPlayer.quest.id)) return

        val query = "UPDATE `world.entity.players.quests` SET `quest`= ?, `finish`= ?, `player` = ?, `stepsValidation` = ? WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, questPlayer.quest!!.id)
                    p.setInt(2, if (questPlayer.isFinish) 1 else 0)
                    p.setInt(3, player.id)
                    p.setString(4, questPlayer.getQuestStepString())
                    p.setInt(5, questPlayer.id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData update", e)
        }

    }

    fun loadAll() {
        val query = "SELECT * FROM `world.entity.players.quests`;"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val playerId = RS.getInt("player")
                        val player = World.world.getPlayer(playerId)
                        if (player != null) {
                            player.addQuestPerso(
                                QuestPlayer(
                                    RS.getInt("id"), RS.getInt("quest"), RS.getInt("finish") == 1,
                                    RS.getInt("player"), RS.getString("stepsValidation")
                                )
                            )
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData loadAll", e)
        }
    }

    fun loadPerso(player: Player) {
        val query = "SELECT * FROM `world.entity.players.quests` WHERE `player` = " + player.id + ";"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        player.addQuestPerso(
                            QuestPlayer(
                                RS.getInt("id"), RS.getInt("quest"), RS.getInt("finish") == 1,
                                RS.getInt("player"), RS.getString("stepsValidation")
                            )
                        )
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData loadPerso", e)
        }
    }

    fun delete(id: Int): Boolean {
        val query = "DELETE FROM `world.entity.players.quests` WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, id)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData delete", e)
        }
        return false
    }

    fun add(questPlayer: QuestPlayer): Boolean {
        val query = "INSERT INTO `world.entity.players.quests` VALUES (?, ?, ?, ?, ?);"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setInt(1, questPlayer.id)
                    p.setInt(2, questPlayer.quest!!.id)
                    p.setInt(3, if (questPlayer.isFinish) 1 else 0)
                    p.setInt(4, questPlayer.player!!.id)
                    p.setString(5, questPlayer.getQuestStepString())
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            sendError("QuestPlayerData add", e)
        }
        return false
    }

    fun getNextId(): Int {
        val queue = DataQueue.Queue<Int>(3.toByte())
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
