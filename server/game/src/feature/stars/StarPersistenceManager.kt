package feature.stars

import area.map.GameMap
import database.Database
import entity.monster.Monster
import game.world.World
import kernel.Config
import java.sql.Timestamp
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.stars.StarPersistenceManager")

object StarPersistenceManager {

    private const val STAR_INTERVAL_MS = 30L * 60L * 1000L

    private var nextSaveAt: Long = 0

    @Synchronized
    fun initialize() {
        if (!Config.INSTANCE.STAR_PERSISTENCE_ENABLED || Config.INSTANCE.HEROIC) {
            return
        }

        ensureTable()
        restore()
        scheduleNextSave()
        log.info("[v1.5.0] Monster star persistence ready.")
    }

    @Synchronized
    fun update() {
        if (!Config.INSTANCE.STAR_PERSISTENCE_ENABLED || Config.INSTANCE.HEROIC) {
            return
        }

        val now = System.currentTimeMillis()
        if (now >= nextSaveAt) {
            saveSnapshot()
            scheduleNextSave()
        }
    }

    @Synchronized
    fun shutdown() {
        if (Config.INSTANCE.STAR_PERSISTENCE_ENABLED) {
            saveSnapshot()
        }
    }

    private fun scheduleNextSave() {
        nextSaveAt = System.currentTimeMillis() + Math.max(1, Config.INSTANCE.STAR_PERSISTENCE_SAVE_MINUTES) * 60000L
    }

    private fun ensureTable() {
        val sql = "CREATE TABLE IF NOT EXISTS `demonis_mob_group_stars` (" +
            "`map_id` SMALLINT NOT NULL," +
            "`group_id` INT NOT NULL," +
            "`cell_id` INT NOT NULL," +
            "`is_fixed` TINYINT(1) NOT NULL DEFAULT 0," +
            "`group_data` TEXT NOT NULL," +
            "`signature` VARCHAR(255) NOT NULL," +
            "`star_bonus` SMALLINT NOT NULL DEFAULT 0," +
            "`saved_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
            "PRIMARY KEY (`map_id`,`group_id`)," +
            "KEY `idx_demonis_stars_fixed` (`map_id`,`cell_id`,`is_fixed`)" +
            ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.execute(sql)
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Star persistence table init failed: " + e.message)
        }
    }

    private fun restore() {
        val savedGroups = loadSavedGroups()
        if (savedGroups.isEmpty()) {
            return
        }

        val now = System.currentTimeMillis()
        val dynamicByMap = HashMap<Short, MutableList<SavedGroup>>()

        for (saved in savedGroups) {
            saved.starBonus = progressStar(saved.starBonus, saved.savedAt, now)
            if (saved.fixed) {
                restoreFixed(saved)
            } else {
                dynamicByMap.getOrPut(saved.mapId) { ArrayList() }.add(saved)
            }
        }

        for (entry in dynamicByMap.entries) {
            val map = World.world.getMap(entry.key) ?: continue

            val dynamicIds = ArrayList<Int>()
            for (current in map.getMobGroups().entries) {
                if (current.value != null && !current.value.isFix()) {
                    dynamicIds.add(current.key)
                }
            }
            for (id in dynamicIds) {
                map.getMobGroups().remove(id)
            }

            val usedIds = HashSet(map.getMobGroups().keys)
            for (saved in entry.value) {
                val groupId = reserveRestoredGroupId(map, usedIds, saved.groupId)

                val group = Monster.MobGroup(
                    groupId,
                    saved.cellId,
                    saved.groupData,
                    "",
                    saved.starBonus.toShort()
                )
                group.setIsFix(false)
                map.respawnGroup(group)
            }
        }
    }

    // Npcs and monstruo grupos share the cliente's actor namespace. Saved grupo
    // Ids can predate newly installed Npcs, so restoring only against grupos
    // makes the cliente reuse a monstruo sprite for un NPC with the same ID.
    @JvmStatic
    fun reserveRestoredGroupId(map: GameMap, usedIds: MutableSet<Int>, requestedId: Int): Int {
        var id = if (requestedId < 0) requestedId else -1
        while (usedIds.contains(id) || map.getNpcs().containsKey(id)) {
            if (id == Int.MIN_VALUE) {
                throw IllegalStateException("Sin ID de actor de mapa negativo libre")
            }
            id--
        }
        usedIds.add(id)
        return id
    }

    private fun restoreFixed(saved: SavedGroup) {
        val map = World.world.getMap(saved.mapId) ?: return

        for (group in map.getMobGroups().values) {
            if (group == null || !group.isFix() || group.getCellId() != saved.cellId || !group.canGainStarBonus()) {
                continue
            }

            val currentSignature = buildSignature(buildGroupData(group))
            if (saved.signature != currentSignature) {
                continue
            }

            group.setStarBonus(saved.starBonus)
            return
        }
    }

    private fun progressStar(starBonus: Int, savedAt: Long, now: Long): Int {
        if (starBonus < 0) {
            return starBonus
        }
        val elapsed = Math.max(0L, now - savedAt)
        val increments = elapsed / STAR_INTERVAL_MS
        val progressed = starBonus + increments * 20L
        return Math.min(200L, progressed).toInt()
    }

    private fun loadSavedGroups(): MutableList<SavedGroup> {
        val result = ArrayList<SavedGroup>()
        val sql = "SELECT `map_id`,`group_id`,`cell_id`,`is_fixed`,`group_data`,`signature`,`star_bonus`,`saved_at` FROM `demonis_mob_group_stars`"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery(sql).use { rs ->
                        while (rs.next()) {
                            val savedAt = rs.getTimestamp("saved_at")
                            result.add(SavedGroup(
                                rs.getShort("map_id"),
                                rs.getInt("group_id"),
                                rs.getInt("cell_id"),
                                rs.getBoolean("is_fixed"),
                                rs.getString("group_data"),
                                rs.getString("signature"),
                                rs.getInt("star_bonus"),
                                savedAt?.time ?: System.currentTimeMillis()
                            ))
                        }
                    }
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Star persistence load failed: " + e.message)
        }

        return result
    }

    @Synchronized
    fun saveSnapshot() {
        val deleteSql = "DELETE FROM `demonis_mob_group_stars`"
        val insertSql = "INSERT INTO `demonis_mob_group_stars` " +
            "(`map_id`,`group_id`,`cell_id`,`is_fixed`,`group_data`,`signature`,`star_bonus`,`saved_at`) VALUES (?,?,?,?,?,?,?,NOW())"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                val previousAutoCommit = connection.autoCommit
                connection.autoCommit = false

                try {
                    connection.createStatement().use { delete ->
                        connection.prepareStatement(insertSql).use { insert ->
                            delete.executeUpdate(deleteSql)

                            for (map in World.world.getMaps()) {
                                if (map == null) {
                                    continue
                                }

                                for (group in map.getMobGroups().values) {
                                    if (group == null || !group.canGainStarBonus()) {
                                        continue
                                    }

                                    val groupData = buildGroupData(group)
                                    if (groupData.isEmpty()) {
                                        continue
                                    }

                                    insert.setShort(1, map.getId())
                                    insert.setInt(2, group.getId())
                                    insert.setInt(3, group.getCellId())
                                    insert.setBoolean(4, group.isFix())
                                    insert.setString(5, groupData)
                                    insert.setString(6, buildSignature(groupData))
                                    insert.setInt(7, group.getStarBonus())
                                    insert.addBatch()
                                }
                            }

                            insert.executeBatch()
                            connection.commit()
                        }
                    }
                } catch (e: Exception) {
                    connection.rollback()
                    throw e
                } finally {
                    connection.autoCommit = previousAutoCommit
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Star persistence save failed: " + e.message)
        }
    }

    private fun buildGroupData(group: Monster.MobGroup): String {
        val values = ArrayList<String>()
        for (grade in group.getMobs().values) {
            if (grade == null || !grade.hasTemplate()) {
                continue
            }
            values.add(grade.template.getId().toString() + "," + grade.getLevel() + "," + grade.getLevel())
        }
        Collections.sort(values)
        return values.joinToString(";")
    }

    private fun buildSignature(groupData: String): String {
        val templateIds = ArrayList<Int>()

        for (value in groupData.javaSplit(";")) {
            val trimmed = value.trim()
            if (trimmed.isEmpty()) {
                continue
            }

            val parts = trimmed.split(",", limit = 2)
            try {
                templateIds.add(Integer.parseInt(parts[0].trim()))
            } catch (ignored: NumberFormatException) {
                return ""
            }
        }

        Collections.sort(templateIds)
        val values = ArrayList<String>()
        for (templateId in templateIds) {
            values.add(templateId.toString())
        }
        return values.joinToString(";")
    }

    private class SavedGroup(
        val mapId: Short,
        val groupId: Int,
        val cellId: Int,
        val fixed: Boolean,
        val groupData: String,
        val signature: String,
        var starBonus: Int,
        val savedAt: Long
    )
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

