/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellSourceData.java
Descripción: Carga 154 définitions modernos : 132 hechizos Dofus Portal actifs para los seis clases reconstruites y 22 hechizos Roublard históricos inchangés.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import feature.modernclass.ModernSpellSourceCatalog

import java.sql.SQLException
import java.util.ArrayList

class ModernSpellSourceData(dataSource: HikariDataSource) : AbstractDAO<ModernSpellSourceCatalog.Definition>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(definition: ModernSpellSourceCatalog.Definition): Boolean {
        return false
    }

    fun load(): Int {
        val query = "SELECT source_spell_id,demonis_spell_id,demonis_class_id,class_name,source_version," +
                "source_position,support_status,runtime_enabled FROM demonis_modern_spell_definition " +
                "WHERE demonis_class_id IN (21,22,23,24,25,26,27) " +
                "AND source_position BETWEEN 1 AND 22 " +
                "AND demonis_spell_id IS NOT NULL " +
                "ORDER BY demonis_class_id,source_position,source_spell_id"
        val definitions = ArrayList<ModernSpellSourceCatalog.Definition>()
        try {
            getData(query).use { result ->
                if (result == null) {
                    throw IllegalStateException("Lectura SQL del catálogo fuente moderno imposible.")
                }
                val rs = result.resultSet
                while (rs.next()) {
                    val demonisSpellId = if (rs.getObject("demonis_spell_id") == null) null else rs.getInt("demonis_spell_id")
                    definitions.add(
                        ModernSpellSourceCatalog.Definition(
                            rs.getInt("source_spell_id"),
                            demonisSpellId,
                            rs.getInt("demonis_class_id"),
                            rs.getString("class_name"),
                            rs.getString("source_version"),
                            rs.getInt("source_position"),
                            rs.getString("support_status"),
                            rs.getBoolean("runtime_enabled")
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            sendError("ModernSpellSourceData load", e)
            throw IllegalStateException("El catálogo fuente moderno no ha podido cargarse.", e)
        }
        ModernSpellSourceCatalog.initialize(definitions)
        return definitions.size
    }
}
