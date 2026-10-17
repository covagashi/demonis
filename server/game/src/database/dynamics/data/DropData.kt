package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import entity.monster.Monster
import game.world.World

import java.sql.PreparedStatement
import java.sql.SQLException
import java.util.ArrayList

class DropData(dataSource: HikariDataSource) : AbstractDAO<World.Drop>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: World.Drop): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from drops")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val MT: Monster? = World.world.getMonstre(RS.getInt("monsterId"))
                // Upstream 1.8.102 (DropData.java:34-36).
                if (feature.runeshield.RuneShieldSystem.isRuneShield(RS.getInt("objectId"))
                        && (!feature.runeshield.RuneShieldSystem.config().enabled || !feature.runeshield.RuneShieldSystem.config().dropEnabled
                        || MT == null || RS.getInt("monsterId") <= 0)) continue
                if (World.world.getObjTemplate(RS.getInt("objectId")) != null && MT != null) {
                    var action = RS.getString("action")
                    var condition = ""

                    if (action != "-1" && action != "1"
                        && action.contains(":")
                    ) {
                        condition = action.javaSplit(":")[1]
                        action = action.javaSplit(":")[0]
                    }
                    val percents = ArrayList<Double>()
                    percents.add(RS.getDouble("percentGrade1"))
                    percents.add(RS.getDouble("percentGrade2"))
                    percents.add(RS.getDouble("percentGrade3"))
                    percents.add(RS.getDouble("percentGrade4"))
                    percents.add(RS.getDouble("percentGrade5"))
                    // Upstream 1.8.102 (DropData.java:52-56): eligibility still comes from the explicit
                    // native SQL row. The Web policy controls rate and group PP for runic rows only.
                    val runic = feature.runeshield.RuneShieldSystem.isRuneShield(RS.getInt("objectId"))
                    if (runic) java.util.Collections.fill(percents, feature.runeshield.RuneShieldSystem.config().defaultDropPercent)
                    val prospecting = if (runic) feature.runeshield.RuneShieldSystem.config().dropMinProspecting else RS.getInt("ceil")

                    MT.addDrop(
                        World.Drop(
                            RS.getInt("objectId"), percents, prospecting, Integer.parseInt(action),
                            RS.getInt("level"), condition, false, false, false
                        )
                    )
                } else {
                    if (MT == null && RS.getInt("monsterId") == 0) {
                        var action = RS.getString("action")
                        var condition = ""

                        if (action != "-1" && action != "1"
                            && action.contains(":")
                        ) {
                            condition = action.javaSplit(":")[1]
                            action = action.javaSplit(":")[0]
                        }
                        val percents = ArrayList<Double>()
                        percents.add(RS.getDouble("percentGrade1"))
                        percents.add(RS.getDouble("percentGrade2"))
                        percents.add(RS.getDouble("percentGrade3"))
                        percents.add(RS.getDouble("percentGrade4"))
                        percents.add(RS.getDouble("percentGrade5"))
                        val drop = World.Drop(
                            RS.getInt("objectId"), percents, RS.getInt("ceil"), Integer.parseInt(action),
                            RS.getInt("level"), condition, true, false, false
                        )
                        World.world.getMonstres().stream().filter { monster -> monster != null }
                            .forEach { monster -> monster.addDrop(drop) }
                    }
                }
            }
            World.world.loadDropsBlackItem()
        } catch (e: SQLException) {
            super.sendError("DropData load", e)
        } finally {
            close(result)
        }
    }

    fun insertDrop(monsterID: Int, objID: Int, pp: Int, taux: Double, action: String, objName: String, mobName: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `drops` WHERE `monsterId` = ? AND `objectId` = ?")
            p!!.setInt(1, monsterID)
            p.setInt(2, objID)
            execute(p)
            close(p)
        } catch (e: SQLException) {
            super.sendError("DropData insertDrop DELETE", e)
        }
        var p2: PreparedStatement? = null
        try {
            p2 = getPreparedStatement("INSERT INTO `drops` (`monsterName`, `monsterId`, `objectName`, `objectId`, `percentGrade1`, `percentGrade2`, `percentGrade3`, `percentGrade4`, `percentGrade5`, `ceil`, `action`, `level`) VALUES (?,?,?,?,?,?,?,?,?,?,?,-1);")
            p2!!.setString(1, mobName)
            p2.setInt(2, monsterID)
            p2.setString(3, objName)
            p2.setInt(4, objID)
            p2.setDouble(5, taux)
            p2.setDouble(6, taux)
            p2.setDouble(7, taux)
            p2.setDouble(8, taux)
            p2.setDouble(9, taux)
            p2.setInt(10, pp)
            p2.setString(11, action)
            execute(p2)
            return true
        } catch (e: SQLException) {
            super.sendError("DropData insertDrop INSERT", e)
        } finally {
            close(p2)
        }
        return false
    }

    fun deleteDrop(objID: Int, monsterID: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `drops` WHERE `monsterId` = ? AND `objectId` = ?")
            p!!.setInt(1, monsterID)
            p.setInt(2, objID)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("DropData deleteDrop", e)
        } finally {
            close(p)
        }
        return false
    }

    fun reload() {
        World.world.getMonstres().stream().filter { m -> m != null }.filter { m -> m.drops != null }
            .forEach { m -> m.drops.clear() }
        load()

        //World.world.loadDropsBlackItem();
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

