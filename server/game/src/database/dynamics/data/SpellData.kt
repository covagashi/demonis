package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import fight.spells.Spell
import game.world.World
import kernel.Main

import java.sql.PreparedStatement
import java.sql.SQLException

class SpellData(dataSource: HikariDataSource) : AbstractDAO<Spell>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Spell): Boolean {
        return false
    }

    fun updateType(spell: Spell?): Boolean {
        if (spell == null) {
            super.sendError("SpellData update", Exception("spell is null"))
            return false
        }

        var p: PreparedStatement? = null
        try {
            p = getPreparedStatement("UPDATE `spell` SET `type`= ? WHERE `spell`.`id` = ? LIMIT 1")
            p!!.setInt(1, spell.type)
            p.setInt(2, spell.spellID)
            execute(p)
        } catch (e: Exception) {
            super.sendError("PlayerData update", e)
        } finally {
            close(p)
        }
        return true
    }

    fun load() {
        var result: Result? = null
        try {
            result = getData("SELECT  * from spells")
            val RS = result!!.resultSet
            var modif = false
            while (RS!!.next()) {
                val id = RS.getInt("id")
                var spell: Spell? = null
                if (World.world.getSort(id) != null) {
                    spell = World.world.getSort(id)
                    spell!!.setInfos(RS.getInt("sprite"), RS.getString("spriteinfo"), RS.getInt("type"), RS.getInt("duration"))
                    modif = true
                } else {
                    spell = Spell(id, RS.getString("name"), RS.getInt("sprite"), RS.getString("spriteinfo"), RS.getInt("type"), RS.getInt("duration"))
                    World.world.addSort(spell)
                }
            }
            /*if (modif)
                for (Monster monster : World.world.getMonstres())
                    monster.getGrades().values().forEach(Monster.MobGrade::refresh);*/
        } catch (e: SQLException) {
            super.sendError("SortData load", e)
            Main.INSTANCE.stop("SortData load")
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
