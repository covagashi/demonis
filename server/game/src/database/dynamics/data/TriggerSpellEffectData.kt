package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import fight.spells.EffectTrigger
import fight.spells.Spell
import game.world.World
import kernel.Main

import java.sql.PreparedStatement
import java.sql.SQLException

class TriggerSpellEffectData(dataSource: HikariDataSource) : AbstractDAO<EffectTrigger>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: EffectTrigger): Boolean {
        return false
    }


    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT  * from spells_effect_triggers")
            val RS4 = result!!.resultSet
            while (RS4!!.next()) {
                val id = RS4.getInt("trigger_id")
                var trigger: EffectTrigger? = null
                if (World.world.getEffectTrigger(id) != null) {
                    trigger = World.world.getEffectTrigger(id)
                    trigger!!.setInfos(RS4.getString("effects_triggering"), RS4.getInt("target"), RS4.getInt("isunbuffable"), RS4.getString("description"))
                } else {
                    trigger = EffectTrigger(id, RS4.getString("effects_triggering"), RS4.getInt("target"), RS4.getInt("isunbuffable"), RS4.getString("description"))
                    World.world.addEffectTrigger(trigger)
                }
            }
            close(result)

        } catch (e: SQLException) {
            super.sendError("TriggerSpellEffectData load", e)
            Main.INSTANCE.stop("loading TriggerSpellEffectData")
        } finally {
            close(result)
        }
    }

    fun updateOnHitEffect(spell: Spell?, trigger: Int, onHitTrigger: Int, effectID: Int): Boolean {
        if (spell == null) {
            super.sendError("SpellData update", Exception("spell is null"))
            return false
        }

        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `spells_effect` SET `trigger`= ?, `onHitTrigger`= ? WHERE `spellID` = ? && `effectID` = ?")
            p!!.setInt(1, trigger)
            p.setInt(2, onHitTrigger)
            p.setInt(3, spell.spellID)
            p.setInt(4, effectID)
            execute(p)
        } catch (e: Exception) {
            super.sendError("PlayerData update", e)
        } finally {
            close(p)
        }
        return true
    }

    fun updateTargetEffect(spell: Spell?, target: Int, effectID: Int): Boolean {
        if (spell == null) {
            super.sendError("SpellData update", Exception("spell is null"))
            return false
        }

        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `spells_effect` SET `effectTarget`= ? WHERE `spellID` = ? && `effectID` = ?")
            p!!.setInt(1, target)
            p.setInt(2, spell.spellID)
            p.setInt(3, effectID)
            execute(p)
        } catch (e: Exception) {
            super.sendError("PlayerData update", e)
        } finally {
            close(p)
        }
        return true
    }
}
