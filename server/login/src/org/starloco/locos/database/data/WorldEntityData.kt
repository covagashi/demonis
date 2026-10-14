package org.starloco.locos.database.data

import com.zaxxer.hikari.HikariDataSource
import org.starloco.locos.database.AbstractDAO

import java.sql.SQLException

/**
 * Creado por Locos el 15/09/2015.
 */
class WorldEntityData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {
    private var nextObjectId: Long = 0
    private var nextMountId = 0
    private var nextQuestId = 0
    private var nextGuildId = 0
    private var nextPetId = 0

    init {
        this.load(null)
    }

    override fun load(obj: Any?): Any? {
        var result: Result? = null
        try {
            result = getData("SELECT MIN(id) AS min FROM `world.entity.mounts`;")
            val RS = result!!.resultSet
            if (RS!!.next()) this.nextMountId = RS.getInt("min")
            else this.nextMountId = -1
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        } finally {
            close(result)
        }
        try {
            result = getData("SELECT MAX(id) AS max FROM `world.entity.objects`;")
            val RS = result!!.resultSet
            if (RS!!.next()) this.nextObjectId = RS.getLong("max")
            else this.nextObjectId = 1
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        } finally {
            close(result)
        }
        try {
            result = getData("SELECT MAX(id) AS max FROM `world.entity.players.quests`;")
            val RS = result!!.resultSet
            if (RS!!.next()) this.nextQuestId = RS.getInt("max")
            else this.nextQuestId = 1
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        } finally {
            close(result)
        }
        try {
            result = getData("SELECT MAX(id) AS max FROM `world.entity.guilds`;")
            val RS = result!!.resultSet
            if (RS!!.next()) this.nextGuildId = RS.getInt("max")
            else this.nextGuildId = 1
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        } finally {
            close(result)
        }
        try {
            result = getData("SELECT MAX(id) AS max FROM `world.entity.pets`;")
            val RS = result!!.resultSet
            if (RS!!.next()) this.nextPetId = RS.getInt("max")
            else this.nextPetId = 1
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        } finally {
            close(result)
        }

        return null
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    @Synchronized
    fun getNextMountId(): Int {
        return --nextMountId
    }

    @Synchronized
    fun getNextObjectId(): Long {
        return ++nextObjectId
    }

    @Synchronized
    fun getNextQuestPlayerId(): Int {
        return ++nextQuestId
    }

    @Synchronized
    fun getNextGuildId(): Int {
        return ++nextGuildId
    }

    @Synchronized
    fun getNextPetId(): Int {
        return ++nextPetId
    }
}
