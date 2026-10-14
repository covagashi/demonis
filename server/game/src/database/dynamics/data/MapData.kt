package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.GameMap
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Constant

import java.sql.PreparedStatement
import java.sql.SQLException

class MapData(dataSource: HikariDataSource) : AbstractDAO<GameMap>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: GameMap): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `places` = ?, `numgroup` = ? WHERE id = ?")
            p!!.setString(1, obj.places)
            p.setInt(2, obj.maxGroupNumb)
            p.setInt(3, obj.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData update", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateGs(map: GameMap): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `numgroup` = ?, `minSize` = ?, `fixSize` = ?, `maxSize` = ? WHERE id = ?")
            p!!.setInt(1, map.maxGroupNumb)
            p.setInt(2, map.minSize.toInt())
            p.setInt(3, map.fixSize.toInt())
            p.setInt(4, map.maxSize.toInt())
            p.setInt(5, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateGs", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateCapabilities(map: GameMap): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `capabilities` = ? WHERE id = ?")
            p!!.setInt(1, map.capabilities)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateForbidden", e)
        } finally {
            close(p)
        }
        return false
    }
    /*public boolean updateForbidden(GameMap map) {
        PreparedStatement p = null;
        try {
            p = getPreparedStatement("UPDATE `maps` SET `forbidden` = ? WHERE id = ?");
            p.setString(1, map.getForbidden());
            p.setInt(2, map.getId());
            execute(p);
            return true;
        } catch (SQLException e) {
            super.sendError("MapData updateForbidden", e);
        } finally {
            close(p);
        }
        return false;
    }*/

    fun updateFightCells(map: GameMap): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `places` = ? WHERE id = ?")
            p!!.setString(1, map.places)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateFightCells", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateMobsNormal(map: GameMap, monsters: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `monsters` = ? WHERE id = ?")
            p!!.setString(1, monsters)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData MobsNormal", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateMonster(map: GameMap, monsters: String): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `monsters` = ? WHERE id = ?")
            p!!.setString(1, monsters)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateMonster", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateMaxNumGroup(map: GameMap, limite: Byte): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `numgroup` = ? WHERE id = ?")
            p!!.setByte(1, limite)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateMaxNumGroup", e)
        } finally {
            close(p)
        }
        return false
    }

    fun updateMaxSizeGroup(map: GameMap, limite: Byte): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `maps` SET `maxSize` = ? WHERE id = ?")
            p!!.setByte(1, limite)
            p.setInt(2, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData updateMaxSizeGroup", e)
        } finally {
            close(p)
        }
        return false
    }

    fun replaceMobFix(mapid: Int, cellid: Int, groupdata: String, timer: Int): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("REPLACE INTO `mobgroups_fix` (mapid,cellid,groupData,Donjon,Salle,Timer) VALUES(?,?,?,'','0',?)")
            p!!.setInt(1, mapid)
            p.setInt(2, cellid)
            p.setString(3, groupdata)
            p.setInt(4, timer)
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData replaceMobFix", e)
        } finally {
            close(p)
        }
        return false
    }

    fun deleteMobGroupFix(map: GameMap): Boolean {
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("DELETE FROM `mobgroups_fix` WHERE `mapid` = ?")
            p!!.setInt(1, map.id.toInt())
            execute(p)
            return true
        } catch (e: SQLException) {
            super.sendError("MapData deleteMobGroupFix", e)
        } finally {
            close(p)
        }
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT  * from maps LIMIT " + Constant.DEBUG_MAP_LIMIT)
            var RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addMap(
                    GameMap(
                        RS.getShort("id"), RS.getString("date"), RS.getByte("width"), RS.getByte("heigth"),
                        RS.getString("key"), RS.getString("places"), RS.getString("mapData"), RS.getString("monsters"),
                        RS.getString("mappos"), RS.getByte("numgroup"), RS.getByte("fixSize"), RS.getByte("minSize"),
                        RS.getByte("maxSize"), RS.getString("forbidden"), RS.getByte("sniffed"), RS.getShort("capabilities"),
                        RS.getInt("musicID"), RS.getInt("ambianceID"), RS.getInt("bgID"), RS.getInt("outDoor"),
                        RS.getInt("maxMerchant")
                    )
                )
            }
            close(result)

            result = getData("SELECT  * from mobgroups_fix")
            RS = result!!.resultSet
            while (RS!!.next()) {
                val c = World.world.getMap(RS.getShort("mapid"))
                if (c == null)
                    continue
                if (c.getCase(RS.getInt("cellid")) == null)
                    continue
                c.addStaticGroup(RS.getInt("cellid"), RS.getString("groupData"), false)
                World.world.addGroupFix(
                    RS.getInt("mapid").toString() + ";" + RS.getInt("cellid"),
                    RS.getString("groupData"), RS.getInt("Timer")
                )
            }
        } catch (e: SQLException) {
            super.sendError("MapData load", e)
        } finally {
            close(result)
        }
    }

    fun reload() {
        var result: Result? = null
        try {
            result = getData(
                "SELECT  * from maps LIMIT "
                        + Constant.DEBUG_MAP_LIMIT
            )
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val map = World.world.getMap(RS.getShort("id"))
                if (map == null) {
                    World.world.addMap(
                        GameMap(
                            RS.getShort("id"), RS.getString("date"), RS.getByte("width"), RS.getByte("heigth"),
                            RS.getString("key"), RS.getString("places"), RS.getString("mapData"), RS.getString("monsters"),
                            RS.getString("mappos"), RS.getByte("numgroup"), RS.getByte("fixSize"), RS.getByte("minSize"),
                            RS.getByte("maxSize"), RS.getString("forbidden"), RS.getByte("sniffed"), RS.getShort("capabilities"),
                            RS.getInt("musicID"), RS.getInt("ambianceID"), RS.getInt("bgID"), RS.getInt("outDoor"),
                            RS.getInt("maxMerchant")
                        )
                    )
                    continue
                }
                map.setInfos(
                    RS.getString("date"), RS.getString("monsters"), RS.getString("mappos"), RS.getByte("numgroup"),
                    RS.getByte("fixSize"), RS.getByte("minSize"), RS.getByte("maxSize"), RS.getString("forbidden")
                )
            }
        } catch (e: SQLException) {
            super.sendError("MapData reload", e)
        } finally {
            close(result)
        }
    }
}
