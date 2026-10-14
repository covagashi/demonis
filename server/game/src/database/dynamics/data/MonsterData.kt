package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.monster.Monster
import game.world.World
import kernel.Main

import java.sql.PreparedStatement
import java.sql.SQLException

class MonsterData(dataSource: HikariDataSource) : AbstractDAO<Monster>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Monster): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM monsters")
            val RS = result!!.resultSet
            while (RS!!.next()) {

                val id = RS.getInt("id")
                //if(id == 1044) continue;
                val name = RS.getString("name")
                val gfxID = RS.getInt("gfxID")
                val align = RS.getInt("align")
                val colors = RS.getString("colors")
                val grades = RS.getString("grades")
                val spells = RS.getString("spells")
                val stats = RS.getString("stats")
                val statsInfos = RS.getString("statsInfos")
                val pdvs = RS.getString("pdvs")
                val pts = RS.getString("points")
                val inits = RS.getString("inits")
                val mK = RS.getInt("minKamas")
                val MK = RS.getInt("maxKamas")
                val IAType = RS.getInt("AI_Type")
                val xp = RS.getString("exps")
                val aggroDistance = RS.getInt("aggroDistance")
                val capturable = RS.getInt("capturable") == 1
                val type = RS.getInt("type")
                val monster = Monster(id, name, gfxID, align, colors, grades, spells, stats, statsInfos, pdvs, pts, inits, mK, MK, xp, IAType, capturable, aggroDistance, type)
                World.world.addMobTemplate(id, monster)
            }

        } catch (e: SQLException) {
            super.sendError("MonsterData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun reload() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM monsters")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val id = RS.getInt("id")
                //if(id == 1044) continue;
                val name = RS.getString("name")
                val gfxID = RS.getInt("gfxID")
                val align = RS.getInt("align")
                val colors = RS.getString("colors")
                val grades = RS.getString("grades")
                val spells = RS.getString("spells")
                val stats = RS.getString("stats")
                val statsInfos = RS.getString("statsInfos")
                val pdvs = RS.getString("pdvs")
                val pts = RS.getString("points")
                val inits = RS.getString("inits")
                val mK = RS.getInt("minKamas")
                val MK = RS.getInt("maxKamas")
                val IAType = RS.getInt("AI_Type")
                val xp = RS.getString("exps")
                val aggroDistance = RS.getInt("aggroDistance")
                val capturable = RS.getInt("capturable") == 1
                val type = RS.getInt("type")

                if (World.world.getMonstre(id) == null) {
                    val monster = Monster(id, name, gfxID, align, colors, grades, spells, stats, statsInfos, pdvs, pts, inits, mK, MK, xp, IAType, capturable, aggroDistance, type)
                    World.world.addMobTemplate(id, monster)
                } else {
                    World.world.getMonstre(id)!!.setInfos(id, name, gfxID, align, colors, grades, spells, stats, statsInfos, pdvs, pts, inits, mK, MK, xp, IAType, capturable, aggroDistance, type)
                }

            }
        } catch (e: SQLException) {
            super.sendError("MonsterData reload", e)
        } finally {
            close(result)
        }
    }

    fun updateMonsterStats(id: Int, stats: String, pdv: String, exp: String, minKamas: String, maxKamas: String, statsInfoBase: String, statsAction: String, statsinit: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE monsters SET stats = ?, pdvs = ?,exps = ? ,minKamas = ?,maxKamas = ?,statsInfos = ?,points = ?,inits = ? WHERE id = ?;")
            p!!.setString(1, stats)
            p.setString(2, pdv)
            p.setString(3, exp)
            p.setString(4, minKamas)
            p.setString(5, maxKamas)
            p.setString(6, statsInfoBase)
            p.setString(7, statsAction)
            p.setString(8, statsinit)
            p.setInt(9, id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MonsterData updateMonsterStats", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateMonsterIA(id: Int, IA: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE monsters SET AI_Type = ? WHERE id = ?;")
            p!!.setInt(1, IA)
            p.setInt(2, id)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MonsterData updateMonsterStats", e)
        } finally {
            close(p)
        }
        return false
    }

}
