package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import fight.spells.Effect
import game.world.World
import kernel.Main

import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.dynamics.data.SpellEffectData")

class SpellEffectData(dataSource: HikariDataSource) : AbstractDAO<Effect>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Effect): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {

            result = getData("SELECT  * from spells_effect")
            val RS = result!!.resultSet

            while (RS!!.next()) {
                val spellid = RS.getInt("spellID")
                val gradeid = RS.getInt("gradeID")

                val se2 = Effect(
                    RS.getInt("effectID"), spellid, gradeid, RS.getInt("min"), RS.getInt("max"), RS.getInt("args"),
                    RS.getString("area"), RS.getInt("chance"), RS.getInt("turn"), RS.getBoolean("isCCeffect"),
                    RS.getString("jet"), RS.getInt("effectTarget"), RS.getInt("trigger"), RS.getInt("onHitTrigger")
                )
                val spellG = World.world.getSort(spellid)!!.getSpellGrade(gradeid)
                if (spellG != null) {
                    spellG.addEffectSpell(se2)
                } else {
                    log.info("Spellgrade $gradeid no encontrado para el hechizo $spellid para añadir un efecto")
                }
            }
        } catch (e: SQLException) {
            super.sendError("SpellEffect load", e)
            Main.INSTANCE.stop("SpellEffect load")
        } finally {
            close(result)
        }
    }


}
