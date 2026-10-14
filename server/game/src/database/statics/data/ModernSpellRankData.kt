/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellRankData.java
Descripción: Carga desde la base login los rangos modernos, cuyos 366 grados physiques Dofus Portal de seis clases reconstruites.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import feature.modernclass.ModernSpellRankCatalog

import java.sql.ResultSet
import java.sql.SQLException
import java.util.ArrayList

class ModernSpellRankData(dataSource: HikariDataSource) : AbstractDAO<ModernSpellRankCatalog.Rank>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(rank: ModernSpellRankCatalog.Rank): Boolean {
        return false
    }

    fun load(): Int {
        val query = "SELECT source_spell_id,rank_index,source_spell_level_id,unlock_level,ap_cost,range_min,range_max," +
                "critical_rate,casts_per_turn,casts_per_target,cooldown,line_only,diagonal_only,line_of_sight,modifiable_range " +
                "FROM demonis_modern_spell_rank ORDER BY source_spell_id,rank_index"
        val ranks = ArrayList<ModernSpellRankCatalog.Rank>()
        try {
            getData(query).use { result ->
                if (result == null) {
                    throw IllegalStateException("Lectura SQL de los rangos modernos imposible.")
                }
                val rs = result.resultSet
                while (rs.next()) {
                    ranks.add(
                        ModernSpellRankCatalog.Rank(
                            rs.getInt("source_spell_id"),
                            rs.getInt("rank_index"),
                            rs.getInt("source_spell_level_id"),
                            rs.getInt("unlock_level"),
                            getNullableInt(rs, "ap_cost"),
                            getNullableInt(rs, "range_min"),
                            getNullableInt(rs, "range_max"),
                            rs.getString("critical_rate"),
                            getNullableInt(rs, "casts_per_turn"),
                            getNullableInt(rs, "casts_per_target"),
                            getNullableInt(rs, "cooldown"),
                            getNullableBoolean(rs, "line_only"),
                            getNullableBoolean(rs, "diagonal_only"),
                            getNullableBoolean(rs, "line_of_sight"),
                            getNullableBoolean(rs, "modifiable_range")
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            sendError("ModernSpellRankData load", e)
            throw IllegalStateException("Los rangos modernos no han podido cargarse.", e)
        }
        ModernSpellRankCatalog.initialize(ranks)
        return ranks.size
    }

    @Throws(SQLException::class)
    private fun getNullableInt(rs: ResultSet, column: String): Int? {
        val value = rs.getInt(column)
        return if (rs.wasNull()) null else value
    }

    @Throws(SQLException::class)
    private fun getNullableBoolean(rs: ResultSet, column: String): Boolean? {
        val value = rs.getBoolean(column)
        return if (rs.wasNull()) null else value
    }
}
