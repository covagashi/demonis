package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.Prism
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException

class PrismData(dataSource: HikariDataSource) : AbstractDAO<Prism>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(Prisme: Prism): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE prismes SET `level` = ?, `honor` = ?, `area`= ? WHERE `id` = ?")
            p!!.setInt(1, Prisme.level)
            p.setInt(2, Prisme.honor)
            p.setInt(3, Prisme.conquestArea)
            p.setInt(4, Prisme.id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("PrismeData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var numero = 0
        try {
            result = getData("SELECT * from prismes")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addPrisme(
                    Prism(
                        RS.getInt("id"), RS.getInt("alignement"), RS.getInt("level"), RS.getShort("carte"),
                        RS.getInt("celda"), RS.getInt("honor"), RS.getInt("area")
                    )
                )
                numero++
            }
        } catch (e: SQLException) {
            super.sendError("PrismeData load", e)
        } finally {
            close(result)
        }
        return numero
    }

    fun add(Prisme: Prism) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("REPLACE INTO `prismes` VALUES(?,?,?,?,?,?,?)")
            p!!.setInt(1, Prisme.id)
            p.setInt(2, Prisme.alignement)
            p.setInt(3, Prisme.level)
            p.setInt(4, Prisme.map.toInt())
            p.setInt(5, Prisme.cell)
            p.setInt(6, Prisme.conquestArea)
            p.setInt(7, Prisme.honor)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("PrismeData add", e)
        } finally {
            close(p)
        }
    }

    fun delete(id: Int) {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM prismes WHERE id = ?")
            p!!.setInt(1, id)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("PrismeData delete", e)
        } finally {
            close(p)
        }
    }
}
