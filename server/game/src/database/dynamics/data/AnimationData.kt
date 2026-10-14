package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import area.map.entity.Animation
import database.dynamics.AbstractDAO
import game.world.World

import java.sql.SQLException

class AnimationData(dataSource: HikariDataSource) : AbstractDAO<Animation>(dataSource) {

    override fun load(obj: Any?) {
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT * from animations")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                World.world.addAnimation(
                    Animation(
                        RS.getInt("guid"), RS.getInt("id"), RS.getString("nom"),
                        RS.getInt("area"), RS.getInt("action"), RS.getInt("size")
                    )
                )
            }
        } catch (e: SQLException) {
            super.sendError("AnimationData load", e)
        } finally {
            close(result)
        }
    }

    override fun update(obj: Animation): Boolean {
        return false
    }
}
