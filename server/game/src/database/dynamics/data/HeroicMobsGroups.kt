package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.GameMap
import database.dynamics.AbstractDAO
import entity.monster.Monster
import game.world.World
import `object`.GameObject

import java.sql.PreparedStatement
import java.sql.SQLException
import java.util.ArrayList

/**
 * Creado por Locos el 15/08/2015.
 */
class HeroicMobsGroups(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `heroic_mobs_groups`;")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val group = Monster.MobGroup(
                    RS.getInt("id"), RS.getInt("cell"), RS.getString("group"),
                    RS.getString("objects"), RS.getShort("stars")
                )
                val map = World.world.getMap(RS.getShort("map"))
                if (map != null)
                    map.respawnGroup(group)
            }
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups load", e)
        } finally {
            close(result)
        }
    }

    fun insert(map: Short, group: Monster.MobGroup, array: ArrayList<GameObject>?) {
        var prepare: PreparedStatement? = null
        try {
            val objects = StringBuilder()
            val groups = StringBuilder()

            if (array != null) {
                array.stream().filter { `object` -> `object` != null }
                    .forEach { `object` -> objects.append(if (objects.toString().isEmpty()) "" else ",").append(`object`.guid) }
            }
            group.mobs.values.stream().filter { monster -> monster != null }
                .forEach { monster ->
                    groups.append(if (groups.toString().isEmpty()) "" else ";")
                        .append(monster.template.id).append(",").append(monster.level).append(",").append(monster.level)
                }

            prepare = getPreparedStatement("INSERT INTO `heroic_mobs_groups` VALUES (?, ?, ?, ?, ?, ?);")
            prepare!!.setInt(1, group.id)
            prepare.setInt(2, map.toInt())
            prepare.setInt(3, group.cellId)
            prepare.setString(4, groups.toString())
            prepare.setString(5, objects.toString())
            prepare.setInt(6, group.starBonus.toInt())
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups insert", e)
        } finally {
            close(prepare)
        }
    }

    fun update(map: Short, group: Monster.MobGroup) {
        var prepare: PreparedStatement? = null
        try {
            val objects = StringBuilder()
            val groups = StringBuilder()
            group.objects!!.stream().filter { `object` -> `object` != null }
                .forEach { `object` -> objects.append(if (objects.toString().isEmpty()) "" else ",").append(`object`.guid) }
            group.mobs.values.stream().filter { monster -> monster != null }
                .forEach { monster ->
                    groups.append(if (groups.toString().isEmpty()) "" else ";")
                        .append(monster.template.id).append(",").append(monster.level).append(",").append(monster.level)
                }

            prepare = getPreparedStatement("UPDATE `heroic_mobs_groups` SET `objects` = ? WHERE `id` = ? AND `map` = ? AND `group` = ?;")
            prepare!!.setString(1, objects.toString())
            prepare.setLong(2, group.id.toLong())
            prepare.setInt(3, map.toInt())
            prepare.setString(4, groups.toString())
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups update", e)
        } finally {
            close(prepare)
        }
    }

    fun delete(map: Short, group: Monster.MobGroup) {
        var prepare: PreparedStatement? = null
        try {
            val groups = StringBuilder()
            group.mobs.values.stream().filter { monster -> monster != null }
                .forEach { monster ->
                    groups.append(if (groups.toString().isEmpty()) "" else ";")
                        .append(monster.template.id).append(",").append(monster.level).append(",").append(monster.level)
                }

            prepare = getPreparedStatement("DELETE FROM `heroic_mobs_groups` WHERE `id` = ? AND `map` = ? AND `group` = ?;")
            prepare!!.setLong(1, group.id.toLong())
            prepare.setInt(2, map.toInt())
            prepare.setString(3, groups.toString())
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups delete", e)
        } finally {
            close(prepare)
        }
    }

    fun deleteAll() {
        var prepare: PreparedStatement? = null
        try {
            prepare = getPreparedStatement("DELETE FROM `heroic_mobs_groups`;")
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups deleteAll", e)
        } finally {
            close(prepare)
        }
    }

    fun loadFix() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM `heroic_mobs_groups_fix`;")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val objects = ArrayList<GameObject>()
                for (value in RS.getString("objects").javaSplit(",")) {
                    val `object` = World.world.getGameObject(java.lang.Long.parseLong(value))
                    if (`object` != null)
                        objects.add(`object`)
                }
                GameMap.fixMobGroupObjects[RS.getInt("map").toString() + "," + RS.getInt("cell")] = objects
            }
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups loadFix", e)
        } finally {
            close(result)
        }
    }

    fun insertFix(map: Short, group: Monster.MobGroup, array: ArrayList<GameObject>) {
        var prepare: PreparedStatement? = null
        try {
            val objects = StringBuilder()
            array.stream().filter { `object` -> `object` != null }
                .forEach { `object` -> objects.append(if (objects.toString().isEmpty()) "" else ",").append(`object`.guid) }

            prepare = getPreparedStatement("INSERT INTO `heroic_mobs_groups_fix` VALUES (?, ?, ?, ?)")
            prepare!!.setInt(1, map.toInt())
            prepare.setInt(2, group.cellId)
            prepare.setString(3, World.world.getGroupFix(map.toInt(), group.cellId)["groupData"])
            prepare.setString(4, objects.toString())
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups insertFix", e)
        } finally {
            close(prepare)
        }
    }

    fun updateFix() {
        var prepare: PreparedStatement? = null
        try {
            for ((key, value1) in GameMap.fixMobGroupObjects.entries) {
                val split = key.javaSplit(",")
                val objects = StringBuilder()
                value1.stream().filter { `object` -> `object` != null }
                    .forEach { `object` -> objects.append(if (objects.toString().isEmpty()) "" else ",").append(`object`.guid) }

                prepare = getPreparedStatement("UPDATE `heroic_mobs_groups_fix` SET `objects` = ? WHERE `map` = ? AND `cell` = ? AND `group` = ?;")
                prepare!!.setString(1, objects.toString())
                prepare.setLong(2, Integer.parseInt(split[0]).toLong())
                prepare.setInt(3, Integer.parseInt(split[1]))
                prepare.setString(4, World.world.getGroupFix(Integer.parseInt(split[0]), Integer.parseInt(split[1]))["groupData"])
                execute(prepare!!)
            }
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups updateFix", e)
        } finally {
            close(prepare)
        }
    }

    fun deleteAllFix() {
        var prepare: PreparedStatement? = null
        try {
            prepare = getPreparedStatement("DELETE FROM `heroic_mobs_groups_fix`;")
            execute(prepare!!)
        } catch (e: SQLException) {
            super.sendError("HeroicMobsGroups deleteAllFix", e)
        } finally {
            close(prepare)
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

