/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: Database.java
Descripción: Inicializa los bases Game/Login y la base Web uniquement cuando el intégration Azuriom es activa.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package database

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.DynamicsDatabase
import database.site.SitesDatabase
import database.statics.StaticsDatabase
import kernel.Config
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.Database")

object Database {
    private val dynamics = DynamicsDatabase()
    private val statics = StaticsDatabase()
    private val sites = SitesDatabase()

    @JvmStatic
    fun launchDatabase(): Boolean {
        if (!statics.initializeConnection() || !dynamics.initializeConnection()) {
            return false
        }

        // La base Web no es requise que cuando el intégration Azuriom es activa.
        return !Config.INSTANCE.AZURIOM || sites.initializeConnection()
    }

    @JvmStatic
    fun getDynamics(): DynamicsDatabase {
        return dynamics
    }

    @JvmStatic
    fun getStatics(): StaticsDatabase {
        return statics
    }

    @JvmStatic
    fun getSites(): SitesDatabase {
        return sites
    }

    @JvmStatic
    fun tryConnection(dataSource: HikariDataSource): Boolean {
        try {
            val connection = dataSource.connection
            connection.close()
            return true
        } catch (e: Exception) {
            log.error("Error en tryConnection", e)
            return false
        }
    }
}
