/*
Versión: 1.5.1
Author: Demonis contributor
Script/File: PubData.java
Descripción: Carga las publicaciones automáticos y filtre el antigua anuncio de purga de personajes convertida inválido.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Demonis 1.43.7
*/
package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.statics.AbstractDAO
import game.scheduler.entity.WorldPub
import kernel.Config

import java.nio.charset.StandardCharsets
import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.statics.data.PubData")

class PubData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    /**
     * Reparación de chaînes doble-encodées UTF-8 stockées en DB (mojibake tipo
     * "bloqueado" en lugar de "bloqueado"). Symptôme : el `é` (UTF-8 `C3 A9`) a sido
     * interprété en Latin-1 luego ré-codificado en UTF-8 → `C3 83 C2 A9`. Se inverso :
     * se encode la chaîne corriente en Latin-1 (recupera los 2 vrais bytes UTF-8)
     * luego se la redécode en UTF-8.
     * No-op si la chaîne no contiene de marcador mojibake (a / Â).
     */
    private fun fixMojibake(s: String?): String? {
        if (s == null || (s.indexOf('Ã') < 0 && s.indexOf('Â') < 0)) return s
        try {
            return String(s.toByteArray(StandardCharsets.ISO_8859_1), StandardCharsets.UTF_8)
        } catch (e: Exception) {
            return s
        }
    }

    /**
     * Écarte el antigua publicación anunciando una purga periódico de personajes.
     * El limpieza automático de cuentas es desactivado en este lote.
     */
    private fun isLegacyAutoCleanWarning(message: String?): Boolean {
        if (message == null) return false
        val normalized = message.lowercase()
        return normalized.contains("personnages")
                && normalized.contains("mois")
                && normalized.contains("supprim")
    }

    override fun load(obj: Any?) {
        val query = "SELECT * FROM `pubs` WHERE `server` = " + Config.INSTANCE.SERVER_ID + ";"
        try {
            getData(query).use { result ->
                if (result != null && result.resultSet != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val message = fixMojibake(RS.getString("data"))
                        if (isLegacyAutoCleanWarning(message)) {
                            log.info("[Demonis 1.5.1] Publicación de purga automática ignorada.")
                            continue
                        }
                        WorldPub.pubs.add(message!!)
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("PubData load", e)
        }
    }


    override fun update(t: Any): Boolean {
        return false
    }
}
