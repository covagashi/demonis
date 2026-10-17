package database.statics.data

import com.zaxxer.hikari.HikariDataSource
import database.Database
import database.statics.AbstractDAO
import feature.frigost.quests.QuestPersistenceFence
import game.world.World
import kernel.Main
import `object`.GameObject

import java.sql.SQLException
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("database.statics.data.ObjectData")

class ObjectData(dataSource: HikariDataSource) : AbstractDAO<GameObject?>(dataSource) {

    // Upstream 1.8.102 (ObjectData.java:16-29): transacciones del bouclier runique.
    fun commitRuneShieldSkin(operation: java.util.UUID, shield: feature.runeshield.RuneShieldTransaction.Row, state: String): feature.runeshield.RuneShieldTransaction.Outcome {
        QuestPersistenceFence.assertExclusive()
        return feature.runeshield.RuneShieldTransaction.commitSkin(dataSource, operation, shield, state)
    }

    /** Caller owns player/account monitors and exclusive persistence fence. */
    fun commitRuneShield(request: feature.runeshield.RuneShieldTransaction.Request): feature.runeshield.RuneShieldTransaction.Outcome {
        QuestPersistenceFence.assertExclusive()
        return feature.runeshield.RuneShieldTransaction.commit(dataSource, request)
    }

    @Throws(SQLException::class)
    private fun hydrateRunic(row: java.sql.ResultSet, `object`: GameObject?) {
        if (`object` == null) throw SQLException("Unknown object template during hydration")
        `object`.setRuneShieldState(row.getString("rune_shield_state"))
    }

    /** Migration ciblée : seule la position change. -1 = issue SQL inconnue, jamais réessayée.
     * Upstream 1.8.102 (ObjectData.java:32-54). */
    fun migrateSoulPosition(`object`: GameObject?, destination: Int): Int {
        QuestPersistenceFence.assertExclusive()
        if (`object` == null || `object`.getPosition() != 1 || `object`.getTemplate().getType() != 83
                || (destination != 17 && destination != -1)
                || !QuestPersistenceFence.objectAllowed(`object`.getGuid(), `object`)) return 0
        val query = "UPDATE `world.entity.objects` SET `position`=? WHERE `id`=? AND `position`=1 AND `template`=? AND `quantity`=?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { p ->
                    if (!conn.autoCommit) return 0 // Aucun commit implicite sur une connexion transactionnelle.
                    p.setInt(1, destination); p.setLong(2, `object`.getGuid()); p.setInt(3, `object`.getTemplate().getId()); p.setInt(4, `object`.getQuantity())
                    if (p.executeUpdate() != 1) return 0
                    return 1
                }
            }
        } catch (uncertain: SQLException) {
            // Une réponse perdue ne prouve pas l'absence d'écriture. Relecture exacte, sans nouveau UPDATE.
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement("SELECT `position`,`template`,`quantity` FROM `world.entity.objects` WHERE `id`=?").use { p ->
                        p.setLong(1, `object`.getGuid())
                        p.executeQuery().use { r ->
                            if (r.next() && r.getInt("template") == `object`.getTemplate().getId() && r.getInt("quantity") == `object`.getQuantity()) {
                                val actual = r.getInt("position")
                                if (actual == destination) return 1
                                if (actual == 1) return 0
                            }
                        }
                    }
                }
            } catch (unavailable: SQLException) { /* Pas d'écriture compensatoire après résultat inconnu. */ }
            return -1
        }
    }

    fun load() {
        feature.runeshield.RuneShieldSystem.config() // Fail closed at startup, not on the first owned item/drop.
        val query = "SELECT * FROM `world.entity.objects`;"
        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val id = RS.getLong("id")
                        val template = RS.getInt("template")
                        val quantity = RS.getInt("quantity")
                        val position = RS.getInt("position")
                        val stats = RS.getString("stats")
                        val puit = RS.getInt("puit")
                        val rarity = RS.getInt("rarity")
                        val mimibiote = RS.getInt("mimibiote")
                        if (quantity == 0) continue
                        // Upstream 1.8.102 (ObjectData.java:77-79).
                        val loaded = World.world.newObjet(id, template, quantity, position, stats, puit, rarity, mimibiote)
                        hydrateRunic(RS, loaded)
                        World.world.addGameObjectInWorld(loaded!!)
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("ObjectData load", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    override fun load(obj: Any?) {
        val query = "SELECT * FROM `world.entity.objects` WHERE `id` IN (" + obj + ");"
        try {
            getData(query).use { result ->
                if (result != null) {
                    val RS = result.resultSet
                    while (RS.next()) {
                        val id = RS.getLong("id")
                        val template = RS.getInt("template")
                        val quantity = RS.getInt("quantity")
                        val position = RS.getInt("position")
                        val stats = RS.getString("stats")
                        val puit = RS.getInt("puit")
                        val rarity = RS.getInt("rarity")
                        val mimibiote = RS.getInt("mimibiote")
                        if (quantity == 0) continue
                        // Upstream 1.8.102 (ObjectData.java:77-79).
                        val loaded = World.world.newObjet(id, template, quantity, position, stats, puit, rarity, mimibiote)
                        hydrateRunic(RS, loaded)
                        World.world.addGameObjectInWorld(loaded!!)
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("ObjectData load", e)
            Main.INSTANCE.stop("unknown")
        }
    }

    override fun update(`object`: GameObject?): Boolean {
        QuestPersistenceFence.nativeWrite().use { questLease ->
            if (`object` == null || !QuestPersistenceFence.objectAllowed(`object`.guid, `object`)) return false

            if (`object` == null || `object`.template == null)
                return false

            val query = "UPDATE `world.entity.objects` SET `template` = ?, `quantity` = ?, `position` = ?, `puit` = ?, `rarity` = ?, `mimibiote` = ?, `stats` = ?, `rune_shield_state` = ? WHERE `id` = ?;"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setInt(1, `object`.template.id)
                        p.setInt(2, `object`.quantity)
                        p.setInt(3, `object`.position)
                        p.setInt(4, `object`.puit)
                        p.setInt(5, `object`.rarity)
                        p.setInt(6, `object`.mimibiote)
                        p.setString(7, `object`.parseToSave())
                        p.setString(8, `object`.getRuneShieldState())
                        p.setLong(9, `object`.guid)
                        executeUpdate(p)
                        return true
                    }
                }
            } catch (e: SQLException) {
                sendError("ObjectData update", e)
            }
            return false
        }
    }

    fun updateID(`object`: GameObject?, oldID: Long): Boolean {
        QuestPersistenceFence.nativeWrite().use { questLease ->
            if (`object` == null || !QuestPersistenceFence.objectAllowed(oldID, `object`)) return false

            if (`object` == null || `object`.template == null)
                return false

            val query = "UPDATE `world.entity.objects` SET `id` = ? WHERE `id` = ?;"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setLong(1, `object`.guid)
                        p.setLong(2, oldID)
                        executeUpdate(p)
                        Database.getDynamics().hdvObjectData.updateHDVID(`object`, oldID)
                        return true
                    }
                }
            } catch (e: SQLException) {
                sendError("ObjectData update", e)
            }
            return false
        }
    }

    fun insert(`object`: GameObject?) {
        QuestPersistenceFence.nativeWrite().use { questLease ->
            if (`object` != null && !QuestPersistenceFence.objectAllowed(`object`.guid, `object`)) return

            if (`object` == null || `object`.template == null) {
                sendError("ObjectData insert", Exception("Object or template is null"))
                return
            }

            val id = `object`.guid
            val checkResult: Int

            checkResult = existsAndSameTemplate(id, `object`.template.id)
            if (checkResult == 1) { // ID exists and template matches, so actualización
                update(`object`)
            } else {
                if (checkResult == 2) { // ID taken by a different template: pick a fresh id
                    log.info("Extrañamente en un caso de objeto sobrescrito por uno nuevo" + `object`.guid)
                    `object`.setId()
                }
                val query = "INSERT INTO `world.entity.objects`(`id`, `template`, `quantity`, `position`, `stats`, `puit`, `rarity`, `mimibiote`, `rune_shield_state`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
                var attempts = 0
                while (attempts < 5) {
                    attempts++
                    try {
                        dataSource.connection.use { conn ->
                            conn.prepareStatement(query).use { p ->
                                p.setLong(1, `object`.guid)
                                p.setInt(2, `object`.template.id)
                                p.setInt(3, `object`.quantity)
                                p.setInt(4, `object`.position)
                                p.setString(5, `object`.parseToSave())
                                p.setInt(6, `object`.puit)
                                p.setInt(7, `object`.rarity)
                                p.setInt(8, `object`.mimibiote)
                                p.setString(9, `object`.getRuneShieldState())
                                executeUpdate(p)
                            }
                        }
                        break
                    } catch (e: SQLException) {
                        val duplicate = e.message?.contains("Duplicate entry") == true
                        if (!duplicate || attempts >= 5) {
                            sendError("ObjectData insert", e)
                            break
                        }
                        `object`.setId()
                    }
                }
            }
        }
    }

    fun existsAndSameTemplate(id: Long, templateId: Int): Int {
        val query = "SELECT template FROM `world.entity.objects` WHERE `id` = ?"
        try {
            dataSource.connection.use { conn ->
                conn.prepareStatement(query).use { stmt ->
                    stmt.setLong(1, id)
                    stmt.executeQuery().use { rs ->
                        if (rs.next()) {
                            val existingTemplateId = rs.getInt("template")
                            if (existingTemplateId == templateId) {
                                return 1 // ID exists and template matches
                            } else {
                                return 2 // ID exists pero template does not match
                            }
                        }
                    }
                }
            }
        } catch (e: SQLException) {
            sendError("ObjectData existsAndSameTemplate", e)
        }
        return 0 // ID does not exist
    }

    /**
     * Elimina un objeto y vuelve el estado real de el escritura SQL.
     */
    fun deleteSafe(id: Long): Boolean {
        QuestPersistenceFence.nativeWrite().use { questLease ->
            if (!QuestPersistenceFence.deleteAllowed(id)) return false

            val query = "DELETE FROM `world.entity.objects` WHERE id = ?;"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setLong(1, id)
                        return p.executeUpdate() == 1
                    }
                }
            } catch (e: SQLException) {
                sendError("ObjectData deleteSafe", e)
                return false
            }
        }
    }

    fun delete(id: Long) {
        QuestPersistenceFence.nativeWrite().use { questLease ->
            if (!QuestPersistenceFence.deleteAllowed(id)) return

            val query = "DELETE FROM `world.entity.objects` WHERE id = ?;"
            try {
                dataSource.connection.use { conn ->
                    conn.prepareStatement(query).use { p ->
                        p.setLong(1, id)
                        executeUpdate(p)
                    }
                }
            } catch (e: SQLException) {
                sendError("ObjectData delete", e)
            }
        }
    }

    // TODO : cambiar esta gestión de mierda de Ids que sobrescribe ciertos objetos
    fun getNextId(): Long {
        return Database.getStatics().worldEntityData.getNextObjectId()
    }
}
