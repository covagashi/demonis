package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import fight.spells.SpellGrade
import game.world.World
import kernel.Main

import java.sql.SQLException
import java.util.ArrayList
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.dynamics.data.SpellGradeData")

class SpellGradeData(dataSource: HikariDataSource) : AbstractDAO<SpellGrade>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: SpellGrade): Boolean {
        return false
    }

    fun load() {
        var result: Result? = null
        try {

            result = getData("SELECT * from spells_grade")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                val spellid = RS.getInt("spellID")
                val gradeid = RS.getInt("gradeID")
                val ForbiddenStates = ArrayList<Int>()
                val forbiddenStates = RS.getString("statesForbidden")
                if (forbiddenStates != null && forbiddenStates.trim().isNotEmpty()) {
                    for (forbiddenState in forbiddenStates.javaSplit(";")) {
                        val state = forbiddenState.trim()
                        if (state.isNotEmpty()) {
                            ForbiddenStates.add(Integer.parseInt(state))
                        }
                    }
                }

                val spellgrade = SpellGrade(
                    spellid, gradeid, RS.getInt("paCost"), RS.getInt("poMin"), RS.getInt("poMax"),
                    RS.getInt("ratioCC"), RS.getInt("ratioEC"), RS.getBoolean("isLine"), RS.getBoolean("needLOS"),
                    RS.getBoolean("needEmptyC"), RS.getBoolean("isPoModif"), RS.getInt("maxByTurn"),
                    RS.getInt("maxByTarget"), RS.getInt("CD"), RS.getInt("lvlLearn"), RS.getBoolean("endTurn"),
                    ForbiddenStates, RS.getInt("stateNeed")
                )
                World.world.addSortGrade(spellgrade)

                val spell = World.world.getSort(spellid)
                if (spell != null) {
                    spell.addSortStats(gradeid, spellgrade)
                } else {
                    log.info("Hechizo $spellid no encontrado para añadir su SpellGrade")
                }
            }
        } catch (e: SQLException) {
            super.sendError("SpellGrades load", e)
            Main.INSTANCE.stop("SpellGrades load")
        } finally {
            close(result)
        }
    }



}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

