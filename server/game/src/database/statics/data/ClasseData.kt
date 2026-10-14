/*
Versión: 1.0.121-r36
Author: Demonis contributor
Script/File: ClasseData.java
Descripción: Carga las clases Retro desde clases y projette los curvas modernos desde el registre moderno autoritaire antes construcción de objetos Clase.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / MariaDB 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database.statics.data

import client.Classe
import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import feature.modernclass.ModernClassRegistry
import game.world.World

import java.sql.SQLException

class ClasseData(dataSource: HikariDataSource) : AbstractDAO<Classe>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(classe: Classe): Boolean {
        return false
    }

    fun load(): Int {
        var numero = 0
        val query = "SELECT * from classes"

        try {
            getData(query).use { result ->
                if (result != null) {
                    val rs = result.resultSet
                    while (rs.next()) {
                        val classId = rs.getInt("id")
                        val modern = ModernClassRegistry.getDefinition(classId)
                        val name = modern?.name ?: rs.getString("name")
                        val boostVita = modern?.boostVita ?: rs.getString("boostVita")
                        val boostSage = modern?.boostSage ?: rs.getString("boostSage")
                        val boostForce = modern?.boostForce ?: rs.getString("boostForce")
                        val boostIntel = modern?.boostIntel ?: rs.getString("boostIntel")
                        val boostChance = modern?.boostChance ?: rs.getString("boostChance")
                        val boostAgi = modern?.boostAgi ?: rs.getString("boostAgi")

                        if (ModernClassRegistry.isExpectedModernClassId(classId) && modern == null) {
                            throw IllegalStateException("Clase moderna presente en classes pero ausente del registro : $classId")
                        }
                        World.world.addClasse(
                            Classe(
                                classId, name,
                                rs.getString("gfxs"), rs.getString("size"), rs.getInt("mapInit"),
                                rs.getInt("cellInit"), rs.getInt("pdv"), boostVita, boostSage,
                                boostForce, boostIntel, boostChance, boostAgi,
                                rs.getString("statsInit"), rs.getString("sorts")
                            )
                        )
                        numero++
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("ClasseData load", e)
        }
        return numero
    }
}
