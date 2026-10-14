/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: ModernSpellLegacyBridgeData.java
Descripción: Carga los 154 correspondencias entra alias Demonis y identificadores internes estables de définitions modernos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import feature.modernclass.ModernSpellLegacyBridgeCatalog

import java.sql.SQLException
import java.util.ArrayList

class ModernSpellLegacyBridgeData(dataSource: HikariDataSource) : AbstractDAO<ModernSpellLegacyBridgeCatalog.Entry>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(entry: ModernSpellLegacyBridgeCatalog.Entry): Boolean {
        return false
    }

    fun load(): Int {
        val query = "SELECT legacy_spell_id,source_spell_id,demonis_class_id,source_position,bridge_status,runtime_enabled " +
                "FROM demonis_modern_spell_legacy_bridge ORDER BY demonis_class_id,source_position"
        val entries = ArrayList<ModernSpellLegacyBridgeCatalog.Entry>()
        try {
            getData(query).use { result ->
                if (result == null) {
                    throw IllegalStateException("Lectura SQL del puente legacy moderno imposible.")
                }
                val rs = result.resultSet
                while (rs.next()) {
                    entries.add(
                        ModernSpellLegacyBridgeCatalog.Entry(
                            rs.getInt("legacy_spell_id"),
                            rs.getInt("source_spell_id"),
                            rs.getInt("demonis_class_id"),
                            rs.getInt("source_position"),
                            rs.getString("bridge_status"),
                            rs.getBoolean("runtime_enabled")
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            sendError("ModernSpellLegacyBridgeData load", e)
            throw IllegalStateException("El puente legacy moderno no ha podido cargarse.", e)
        }
        ModernSpellLegacyBridgeCatalog.initialize(entries)
        return entries.size
    }
}
