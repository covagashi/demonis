package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO

import java.sql.SQLException

/**
 * Creado por Locos el 15/09/2015.
 */
class WorldEntityData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    private var nextObjectId: Long = 0
    private var nextPetId: Long = 0
    private var nextMountId = 0
    private var nextQuestId = 0
    private var nextGuildId = 0

    init {
        this.load(null)
    }

    override fun load(obj: Any?) {
        try {
            getData("SELECT MIN(id) AS min FROM `world.entity.mounts`;").use { result ->
                val RS = result!!.resultSet
                if (RS.next()) {
                    this.nextMountId = RS.getInt("min")
                } else {
                    this.nextMountId = -1
                }
            }
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        }

        try {
            getData("SELECT MAX(id) AS max FROM `world.entity.objects`;").use { result ->
                val RS = result!!.resultSet
                if (RS.next()) {
                    this.nextObjectId = RS.getLong("max")
                } else {
                    this.nextObjectId = 1
                }
            }
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        }

        try {
            getData("SELECT MAX(id) AS max FROM `world.entity.players.quests`;").use { result ->
                val RS = result!!.resultSet
                if (RS.next()) {
                    this.nextQuestId = RS.getInt("max")
                } else {
                    this.nextQuestId = 1
                }
            }
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        }

        try {
            getData("SELECT MAX(id) AS max FROM `world.entity.guilds`;").use { result ->
                val RS = result!!.resultSet
                if (RS.next()) {
                    this.nextGuildId = RS.getInt("max")
                } else {
                    this.nextGuildId = 1
                }
            }
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        }

        try {
            getData("SELECT MAX(id) AS max FROM `world.entity.pets`;").use { result ->
                val RS = result!!.resultSet
                if (RS.next()) {
                    this.nextPetId = RS.getLong("max")
                } else {
                    this.nextPetId = 1
                }
            }
        } catch (e: SQLException) {
            logger.error("WorldEntityData load", e)
        }
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    @Synchronized
    fun getNextMountId(): Int {
        return --nextMountId
    }

    // TODO : A cambiar se puede intentar pedir a la base de generar el nouvel ID para evitar los ID no único
    @Synchronized
    fun getNextObjectId(): Long {
        /*int nextObjectId = -1;
        try {
            Result result = getData("SELECT nextval('object_id_seq') FROM `sequence_table`;");
            ResultSet RS = result.resultSet;
            if (RS.next()) {
                nextObjectId = RS.getInt(1);
            }
            this.nextObjectId = nextObjectId;
        } catch (SQLException e) {
            e.printStackTrace();
            return ++this.nextObjectId;
            // Gestionar el error
        }
        return nextObjectId;*/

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
    fun getNextPetId(): Long {
        return ++nextPetId
    }
}
