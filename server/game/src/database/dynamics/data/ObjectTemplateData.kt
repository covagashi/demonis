package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import game.world.World
import kernel.Boutique
import kernel.Main
import `object`.ObjectTemplate

import java.sql.PreparedStatement
import java.sql.SQLException

class ObjectTemplateData(dataSource: HikariDataSource) : AbstractDAO<ObjectTemplate>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: ObjectTemplate): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * FROM item_template;")
            val RS = result!!.resultSet
            Boutique.items.clear()
            while (RS!!.next()) {
                if (World.world.getObjTemplate(RS.getInt("id")) != null) {
                    World.world.getObjTemplate(RS.getInt("id"))!!.setInfos(
                        RS.getString("statsTemplate"), RS.getString("name"), RS.getInt("type"), RS.getInt("level"),
                        RS.getInt("pod"), RS.getInt("prix"), RS.getInt("panoplie"), RS.getString("conditions"),
                        RS.getString("armesInfos"), RS.getInt("sold"), RS.getInt("avgPrice"), RS.getInt("points"),
                        RS.getInt("newPrice"), RS.getInt("boutique")
                    )

                    if (RS.getInt("boutique") != 0) {
                        Boutique.items.remove(World.world.getObjTemplate(RS.getInt("id")))
                        Boutique.items.add(
                            ObjectTemplate(
                                RS.getInt("id"), RS.getString("statsTemplate"), RS.getString("name"), RS.getInt("type"),
                                RS.getInt("level"), RS.getInt("pod"), RS.getInt("prix"), RS.getInt("panoplie"),
                                RS.getString("conditions"), RS.getString("armesInfos"), RS.getInt("sold"),
                                RS.getInt("avgPrice"), RS.getInt("points"), RS.getInt("newPrice"), RS.getInt("boutique")
                            )
                        )
                    }
                } else {
                    World.world.addObjTemplate(
                        ObjectTemplate(
                            RS.getInt("id"), RS.getString("statsTemplate"), RS.getString("name"), RS.getInt("type"),
                            RS.getInt("level"), RS.getInt("pod"), RS.getInt("prix"), RS.getInt("panoplie"),
                            RS.getString("conditions"), RS.getString("armesInfos"), RS.getInt("sold"),
                            RS.getInt("avgPrice"), RS.getInt("points"), RS.getInt("newPrice"), RS.getInt("boutique")
                        )
                    )
                    if (RS.getInt("boutique") != 0) {
                        Boutique.items.add(
                            ObjectTemplate(
                                RS.getInt("id"), RS.getString("statsTemplate"), RS.getString("name"), RS.getInt("type"),
                                RS.getInt("level"), RS.getInt("pod"), RS.getInt("prix"), RS.getInt("panoplie"),
                                RS.getString("conditions"), RS.getString("armesInfos"), RS.getInt("sold"),
                                RS.getInt("avgPrice"), RS.getInt("points"), RS.getInt("newPrice"), RS.getInt("boutique")
                            )
                        )
                    }
                }
            }
        } catch (e: SQLException) {
            super.sendError("Item_templateData load", e)
            Main.INSTANCE.stop("unknown")
        } finally {
            close(result)
        }
    }

    fun saveAvgprice(template: ObjectTemplate?) {
        if (template == null)
            return
        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `item_template` SET sold = ?,avgPrice = ? WHERE id = ?")
            p!!.setLong(1, template.sold)
            p.setInt(2, template.avgPrice)
            p.setInt(3, template.id)
            execute(p)
        } catch (e: SQLException) {
            super.sendError("Item_templateData saveAvgprice", e)
        } finally {
            close(p)
        }
    }
}
