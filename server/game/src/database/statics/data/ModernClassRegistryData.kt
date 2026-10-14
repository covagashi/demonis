/*
Versión: 1.0.121-r36
Author: Demonis contributor
Script/File: ModernClassRegistryData.java
Descripción: Carga la fuente de vérité de métadonnées de clases modernos desde demonis_modern_class_registry antes del carga de personajes.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import feature.modernclass.ModernClassRegistry

import java.sql.SQLException
import java.util.ArrayList

class ModernClassRegistryData(dataSource: HikariDataSource) : AbstractDAO<ModernClassRegistry.Definition>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(definition: ModernClassRegistry.Definition): Boolean {
        return false
    }

    fun load(): Int {
        val query = "SELECT demonis_class_id,source_breed_id,class_name,asset_key,visual_fallback_class_id," +
                "mechanic_key,source_provider,source_version,source_reference_version,source_url," +
                "progression_model,is_active,display_order,data_status,boost_vita,boost_sage,boost_force," +
                "boost_intel,boost_chance,boost_agi FROM demonis_modern_class_registry " +
                "WHERE is_active=1 ORDER BY display_order,demonis_class_id"
        val definitions = ArrayList<ModernClassRegistry.Definition>()
        try {
            getData(query).use { result ->
                if (result == null) {
                    throw IllegalStateException("Lectura SQL del registro moderno imposible.")
                }
                val rs = result.resultSet
                while (rs.next()) {
                    definitions.add(
                        ModernClassRegistry.Definition(
                            rs.getInt("demonis_class_id"),
                            rs.getInt("source_breed_id"),
                            rs.getString("class_name"),
                            rs.getString("asset_key"),
                            rs.getInt("visual_fallback_class_id"),
                            rs.getString("mechanic_key"),
                            rs.getString("source_provider"),
                            rs.getString("source_version"),
                            rs.getString("source_reference_version"),
                            rs.getString("source_url"),
                            rs.getString("progression_model"),
                            rs.getBoolean("is_active"),
                            rs.getInt("display_order"),
                            rs.getString("data_status"),
                            rs.getString("boost_vita"),
                            rs.getString("boost_sage"),
                            rs.getString("boost_force"),
                            rs.getString("boost_intel"),
                            rs.getString("boost_chance"),
                            rs.getString("boost_agi")
                        )
                    )
                }
            }
        } catch (e: SQLException) {
            sendError("ModernClassRegistryData load", e)
            throw IllegalStateException("El registro moderno no ha podido cargarse.", e)
        }
        ModernClassRegistry.initialize(definitions)
        return definitions.size
    }
}
