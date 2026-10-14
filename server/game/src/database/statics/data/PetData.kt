package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.statics.AbstractDAO
import entity.pet.PetEntry
import game.world.World

import java.sql.SQLException

class PetData(dataSource: HikariDataSource) : AbstractDAO<PetEntry>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(pets: PetEntry): Boolean {
        val query = "UPDATE `world.entity.pets` SET `lastEatDate` = ?, `quantityEat` = ?, `pdv` = ?, `corpulence` = ?, `isEPO` = ? WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, pets.lastEatDate)
                    p.setInt(2, pets.quaEat)
                    p.setInt(3, pets.pdv)
                    p.setInt(4, pets.corpulence)
                    p.setInt(5, if (pets.isEupeoh) 1 else 0)
                    p.setLong(6, pets.objectId)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("PetData update", e)
        }
        return false
    }

    fun updateID(pets: PetEntry, oldID: Long): Boolean {
        val query = "UPDATE `world.entity.pets` SET `id` = ? WHERE `id` = ?;"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, pets.objectId)
                    p.setLong(2, oldID)
                    executeUpdate(p)
                    return true
                }
            }
        } catch (e: SQLException) {
            super.sendError("PetData update", e)
        }
        return false
    }


    fun load(): Int {
        val query = "SELECT * FROM `world.entity.pets`;"
        var count = 0
        try {
            getData(query).use { result ->
                val RS = result!!.resultSet
                while (RS.next()) {
                    count++
                    World.world.addPetsEntry(
                        PetEntry(
                            RS.getLong("id"), RS.getInt("template"), RS.getLong("lastEatDate"),
                            RS.getInt("quantityEat"), RS.getInt("pdv"), RS.getInt("corpulence"),
                            (RS.getInt("isEPO") == 1)
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            super.sendError("PetData load", e)
        }
        return count
    }

    fun add(id: Long, lastEatDate: Long, template: Int) {
        val query = "INSERT INTO `world.entity.pets`(`id`, `template`, `lastEatDate`, `quantityEat`, `pdv`, `corpulence`, `isEPO`) VALUES (?, ?, ?, ?, ?, ?, ?);"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, id)
                    p.setInt(2, template)
                    p.setLong(3, lastEatDate)
                    p.setInt(4, 0)
                    p.setInt(5, 10)
                    p.setInt(6, 0)
                    p.setInt(7, 0)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("PetData add", e)
        }
    }

    fun delete(id: Long) {
        val query = "DELETE FROM `world.entity.pets` WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    p.setLong(1, id)
                    executeUpdate(p)
                }
            }
        } catch (e: SQLException) {
            super.sendError("PetData delete", e)
        }
    }

    fun getNextId(): Long {
        return Database.getStatics().worldEntityData!!.getNextPetId()
    }
}
