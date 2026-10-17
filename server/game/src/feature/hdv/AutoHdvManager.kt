/*
Versión: 1.0.121-r117
Author: Demonis contributor
Script/File: AutoHdvManager.kt
Descripción: Alimente los HDV système, conserva los certificados de Dragopavo y aplica la repartición de tiradas 70/25/5 con los guarda-fous oficio validés.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / MariaDB / servidor 64 bits
*/
package feature.hdv

import database.Database
import common.Formulas
import game.world.World
import entity.mount.Mount
import hdv.Hdv
import hdv.HdvEntry
import kernel.Config
import kernel.Constant
import fight.spells.EffectConstant
import `object`.GameObject
import `object`.ObjectTemplate

import java.sql.Statement
import java.sql.Timestamp
import java.util.ArrayList
import java.util.HashSet
import java.util.Random
import org.slf4j.LoggerFactory
import client.addXp

private val log = LoggerFactory.getLogger("feature.hdv.AutoHdvManager")

class AutoHdvManager private constructor() {

    private val random = Random()
    private val eligibleTemplates = ArrayList<ObjectTemplate>()
    private val eligibleDofusTemplates = ArrayList<ObjectTemplate>()
    private val rejectedTemplateIds = HashSet<Int>()
    private var nextGenerationAt: Long = 0
    private var nextCleanupAt: Long = 0
    private var exoStockCount: Int = 0
    // Upstream 1.8.102 (AutoHdvManager.java:45-49): a accumulated expiry backlog must not hold Game's
    // startup/main loop.
    private var orphanCursor = Long.MIN_VALUE

    @Synchronized
    fun initialize() {
        if (!Config.INSTANCE.AUTO_HDV_ENABLED) {
            return
        }

        AutoHdvRules.loadCatalog()
        ensureHdvStorageCapacity()
        ensureMetadataTable()
        val cleanupPending = cleanupExpired()
        cleanupInvalidMountCertificateOffers()
        eligibleTemplates.clear()
        eligibleDofusTemplates.clear()
        rejectedTemplateIds.clear()
        for (template in getEligibleTemplates()) {
            if (isLegitimateDofus(template)) {
                eligibleDofusTemplates.add(template)
            } else {
                eligibleTemplates.add(template)
            }
        }

        if (eligibleTemplates.isEmpty() && eligibleDofusTemplates.isEmpty()) {
            log.info("[v1.5.0] Automatic HDV disabled: no eligible item template.")
            return
        }

        nextGenerationAt = System.currentTimeMillis() + 5000L
        nextCleanupAt = System.currentTimeMillis() + (if (cleanupPending) CLEANUP_RETRY_MILLIS else 60000L)
        log.info("[v1.5.0] Automatic HDV ready: maxOffers="
                + Config.INSTANCE.AUTO_HDV_MAX_OFFERS
                + ", batchSize=" + Config.INSTANCE.AUTO_HDV_BATCH_SIZE
                + ", intervalSeconds=" + Config.INSTANCE.AUTO_HDV_INTERVAL_SECONDS
                + ", regularTemplates=" + eligibleTemplates.size
                + ", dofusTemplates=" + eligibleDofusTemplates.size
                + ", currentSystemOffers=" + countSystemEntries() + ".")
    }

    @Synchronized
    fun update() {
        if (!Config.INSTANCE.AUTO_HDV_ENABLED) {
            return
        }

        val now = System.currentTimeMillis()

        if (now >= nextCleanupAt) {
            // Schedule before work as well: a failure must not become a tight retry loop.
            nextCleanupAt = now + 60000L
            val cleanupPending = cleanupExpired()
            nextCleanupAt = System.currentTimeMillis() + (if (cleanupPending) CLEANUP_RETRY_MILLIS else 60000L)
        }

        if (now < nextGenerationAt) {
            return
        }

        // El próximo ciclo es planifie antes toda generation. Ainsi, mismo si un
        // template inesperado provoca una excepción, la bucle principal no puede
        // retenter la mismo generation todas los 100 ms.
        nextGenerationAt = now + Math.max(10, Config.INSTANCE.AUTO_HDV_INTERVAL_SECONDS) * 1000L

        val current = countSystemEntries()
        val max = Math.max(0, Config.INSTANCE.AUTO_HDV_MAX_OFFERS)
        val batch = Math.min(Math.max(1, Config.INSTANCE.AUTO_HDV_BATCH_SIZE), Math.max(0, max - current))
        if (batch == 0)
            return // No generation: do not traverse a full market just to count exotics.
        exoStockCount = 0
        val seenExotics = HashSet<Long>()
        for (h in World.world.getHdvs()) for (e in h.getAllEntry()) {
            val o = e.gameObject
            if (e.owner == SYSTEM_OWNER && o != null && seenExotics.add(o.getGuid())
                    && AutoHdvRules.exotic(o.getTemplate().getStrTemplate(), o.parseToSave())) exoStockCount++
        }

        for (i in 0 until batch) {
            if (!generateOffer()) {
                break
            }
        }
    }

    private fun generateOffer(): Boolean {
        if (eligibleTemplates.isEmpty() && eligibleDofusTemplates.isEmpty()) {
            return false
        }

        for (attempt in 0 until 25) {
            if (eligibleTemplates.isEmpty()) {
                return false
            }

            val template = chooseOfferTemplate() ?: return false
            val compatible = getCompatibleHdvs(template)
            if (compatible.isEmpty()) {
                continue
            }

            val hdv = compatible.get(random.nextInt(compatible.size))
            val quantity = if (template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) 1 else chooseQuantity(template)
            val amountCode: Byte = if (quantity == 100) 3.toByte() else if (quantity == 10) 2.toByte() else 1.toByte()

            val baseUnitPrice = if (template.getAvgPrice() > 0) template.getAvgPrice() else template.getPrice()
            if (baseUnitPrice <= 0) {
                continue
            }

            val minCoefficient = Math.max(0.01, Config.INSTANCE.AUTO_HDV_PRICE_MIN_COEFFICIENT)
            val maxCoefficient = Math.max(minCoefficient, Config.INSTANCE.AUTO_HDV_PRICE_MAX_COEFFICIENT)
            val coefficient = minCoefficient + (random.nextDouble() * (maxCoefficient - minCoefficient))

            val calculated = Math.round(baseUnitPrice * coefficient * quantity)
            val price = Math.max(1L, Math.min(Integer.MAX_VALUE.toLong(), calculated)).toInt()

            val `object`: GameObject?
            try {
                `object` = createSystemOfferObject(template, quantity)
            } catch (e: RuntimeException) {
                rejectTemplate(template, e)
                continue
            }
            if (`object` == null) {
                rejectTemplate(template, null)
                continue
            }

            try {
                World.world.addGameObject(`object`, true)

                val entry = HdvEntry(
                        World.world.getNextObjectHdvId(),
                        price,
                        amountCode,
                        SYSTEM_OWNER,
                        `object`
                )

                hdv.addEntry(entry, false)
                if (template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                    if (!registerSystemMountCertificateEntry(entry)) {
                        Database.getDynamics().hdvObjectData.deleteSafe(`object`.getGuid())
                        hdv.delEntry(entry)
                        cleanupFailedSystemOfferObject(`object`)
                        log.error("[v1.5.4] Automatic HDV: certificado no publicado porque el metadato de expiración no pudo persistirse.")
                        return false
                    }
                } else {
                    registerSystemEntry(entry)
                }
                return true
            } catch (e: RuntimeException) {
                cleanupFailedSystemOfferObject(`object`)
                rejectTemplate(template, e)
            }
        }

        return false
    }


    private fun rejectTemplate(template: ObjectTemplate?, error: RuntimeException?) {
        if (template == null) {
            return
        }

        val templateId = template.getId()
        val first = rejectedTemplateIds.add(templateId)
        eligibleTemplates.remove(template)
        eligibleDofusTemplates.remove(template)

        if (first) {
            val reason = if (error == null) "createNewItem returned null" else error.javaClass.simpleName
            log.error("[v1.5.0] Automatic HDV template rejected: id="
                    + templateId + ", type=" + template.getType() + ", reason=" + reason + ".")
        }
    }

    private fun getEligibleTemplates(): ArrayList<ObjectTemplate> {
        val result = ArrayList<ObjectTemplate>()
        val allowedCategories = parseIntegerSet(Config.INSTANCE.AUTO_HDV_ALLOWED_CATEGORIES)
        val minLevel = Math.max(0, Config.INSTANCE.AUTO_HDV_MIN_LEVEL)
        val maxLevel = Math.max(minLevel, Config.INSTANCE.AUTO_HDV_MAX_LEVEL)

        for (template in World.world.getObjTemplates()) {
            if (template == null) {
                continue
            }
            if (AutoHdvRules.rejection(template) != null) continue
            if (template.getLevel() < minLevel || template.getLevel() > maxLevel) {
                continue
            }
            val legitimateDofus = isLegitimateDofus(template)

            // Las reglas de selección validées en 1.5.2 quedan prioritaires. Los Alas y
            // Escudos añadidos luego quedan autorizados localement sin ensanchar las reglas globales de commerce.
            if (!legitimateDofus
                    && !Constant.ITEM_TYPE_TO_SELL.contains(template.getType())
                    && template.getType() != Constant.ITEM_TYPE_BOUCLIER
                    && template.getType() != Constant.ITEM_TYPE_AILE) {
                continue
            }
            if (!legitimateDofus && template.getBoutique() != 0) {
                continue
            }
            if (isExplicitlyInternalTemplate(template)) {
                continue
            }
            if (Config.INSTANCE.AUTO_HDV_REQUIRE_MARKET_HISTORY
                    && !legitimateDofus
                    && template.getSold() <= 0
                    && template.getAvgPrice() <= 0) {
                continue
            }
            // Los certificados sauvages suivent un ciclo de capture específico y no deben ser synthétisés por el bot HDV.
            if (template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE
                    && (template.getId() == 7807 || template.getId() == 7809 || template.getId() == 7864)) {
                continue
            }
            // Un certificado système no es admissible que si el servidor conoce exactement la color de Mount correspondante.
            if (template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE
                    && Constant.getMountColorByParchoTemplate(template.getId()) <= 0) {
                rejectedTemplateIds.add(template.getId())
                continue
            }
            // createNewItem() déréférence les données de familier. Certains templates historiques
            // no han ninguna entrada Mascota asociada y provoquent si no un NPE.
            if (template.getType() == Constant.ITEM_TYPE_FAMILIER && World.world.getPets(template.getId()) == null) {
                rejectedTemplateIds.add(template.getId())
                continue
            }
            if (!allowedCategories.isEmpty() && !allowedCategories.contains(template.getType())) {
                continue
            }
            if (template.getPrice() <= 0 && template.getAvgPrice() <= 0) {
                continue
            }
            if (!getCompatibleHdvs(template).isEmpty()) {
                result.add(template)
            }
        }

        return result
    }


    private fun isLegitimateDofus(template: ObjectTemplate?): Boolean {
        return (template != null
                && template.getType() == Constant.ITEM_TYPE_DOFUS
                && LEGITIMATE_DOFUS_TEMPLATE_IDS.contains(template.getId()))
    }

    private fun isExplicitlyInternalTemplate(template: ObjectTemplate): Boolean {
        return AutoHdvRules.internal(template.getId(), template.getName(), template.getStrTemplate(), template.getConditions())
    }

    private fun chooseTemplate(): ObjectTemplate? {
        val dofusChance = Math.max(0.0, Math.min(100.0, Config.INSTANCE.AUTO_HDV_DOFUS_CHANCE_PERCENT))
        if (!eligibleDofusTemplates.isEmpty() && random.nextDouble() * 100.0 < dofusChance) {
            return eligibleDofusTemplates.get(random.nextInt(eligibleDofusTemplates.size))
        }
        if (!eligibleTemplates.isEmpty()) {
            return eligibleTemplates.get(random.nextInt(eligibleTemplates.size))
        }
        return if (eligibleDofusTemplates.isEmpty()) null else eligibleDofusTemplates.get(random.nextInt(eligibleDofusTemplates.size))
    }

    private fun createGeneratedObject(template: ObjectTemplate, quantity: Int): GameObject? {
        if (AutoHdvRules.fullSoul(template.getType())) {
            if (AutoHdvRules.rejection(template) != null) return null
            // Same proven gem grupo and grados, pero native boss capture category (124).
            return AutoHdvRules.createBossCapture(Database.getStatics().objectData.getNextId(), template, quantity)
        }
        if (template.getType() == Constant.ITEM_TYPE_FAMILIER)
            return AutoHdvRules.createPet(template, random, Config.INSTANCE.AUTO_HDV_PET_MIN_PERCENT, Config.INSTANCE.AUTO_HDV_PET_MAX_PERCENT)
        val cap = Math.floor(Math.max(0, Config.INSTANCE.AUTO_HDV_MAX_OFFERS) * Config.INSTANCE.AUTO_HDV_EXO_STOCK_PERCENT / 100.0).toInt()
        if (AutoHdvRules.equipment(template.getType()) && exoStockCount < cap
                && random.nextDouble() * 100.0 < Config.INSTANCE.AUTO_HDV_EXO_CHANCE_PERCENT) {
            val item = template.createNewItem(quantity, false, 1)
            val candidates = AutoHdvRules.exoCandidates(template.getStrTemplate(), item!!.getStats().getEffects())
            if (!candidates.isEmpty()) {
                item.getStats().getEffects().put(candidates.get(random.nextInt(candidates.size)), 1)
                exoStockCount++
            }
            return item
        }
        var randomWeight = Math.max(0, Config.INSTANCE.AUTO_HDV_JET_RANDOM_WEIGHT)
        val perfectWeight = Math.max(0, Config.INSTANCE.AUTO_HDV_JET_PERFECT_WEIGHT)
        val overWeight = Math.max(0, Config.INSTANCE.AUTO_HDV_JET_OVER_WEIGHT)
        var totalWeight = randomWeight + perfectWeight + overWeight
        if (totalWeight <= 0) {
            randomWeight = 1
            totalWeight = 1
        }

        val roll = random.nextInt(totalWeight)
        if (roll < randomWeight) {
            return template.createNewItem(quantity, false, 1)
        }
        if (roll < randomWeight + perfectWeight) {
            return template.createNewItem(quantity, true, 1)
        }

        val `object` = template.createNewItem(quantity, false, 1)
        if (`object` == null || isLegitimateDofus(template)) {
            return `object`
        }
        applyCredibleOver(template, `object`)
        return `object`
    }

    private fun applyCredibleOver(template: ObjectTemplate, `object`: GameObject) {
        val naturalMaximums = template.generateNewStatsFromTemplate(template.getStrTemplate(), true, 1)
        val candidates = ArrayList<Int>()
        for (statId in OVER_ELIGIBLE_STATS) {
            val naturalMaximum = naturalMaximums.get(statId)
            if (naturalMaximum > 0 && `object`.getStats().get(statId) > 0) {
                candidates.add(statId)
            }
        }
        if (candidates.isEmpty()) {
            // Sparse equipment (e.g. a native PA-only ring): one modest basic bonus,
            // inside the existing over branch, without changing the native PA/PM/PO.
            if (AutoHdvRules.equipment(template.getType())) {
                val basic = intArrayOf(118, 119, 123, 126)
                val id = basic[random.nextInt(basic.size)]
                if (!AutoHdvRules.hasEffect(template.getStrTemplate(), id) && `object`.getStats().get(id) == 0)
                    `object`.getStats().getEffects().put(id, 1 + random.nextInt(Math.max(1, Math.min(40, template.getLevel() / 5))))
            }
            return
        }

        val statId = candidates.get(random.nextInt(candidates.size))
        val naturalMaximum = naturalMaximums.get(statId)
        val minPercent = Math.max(0.0, Config.INSTANCE.AUTO_HDV_OVER_MIN_PERCENT)
        val maxPercent = Math.max(minPercent, Config.INSTANCE.AUTO_HDV_OVER_MAX_PERCENT)
        val percent = minPercent + random.nextDouble() * (maxPercent - minPercent)
        val overValue = naturalMaximum + Math.max(1, Math.round(naturalMaximum * percent / 100.0).toInt())

        // Una única línea naturelle es alcance encima de su máximo. Los otros
        // conservent su tirada aleatorio inicial, lo que evita los objetos surboostés en todas partes.
        `object`.getStats().getEffects().put(statId, overValue)
    }

    private fun getCompatibleHdvs(template: ObjectTemplate): ArrayList<Hdv> {
        val result = ArrayList<Hdv>()
        for (hdv in World.world.getHdvs()) {
            if (hdv == null) {
                continue
            }
            if (!hdv.haveCategory(if (AutoHdvRules.fullSoul(template.getType())) 124 else template.getType())) {
                continue
            }
            if (hdv.lvlMax > 0 && template.getLevel() > hdv.lvlMax) {
                continue
            }
            result.add(hdv)
        }
        return result
    }

    private fun chooseQuantity(template: ObjectTemplate): Int {
        val stackableTypes = parseIntegerSet(Config.INSTANCE.AUTO_HDV_STACKABLE_TYPES)
        if (!stackableTypes.contains(template.getType())) {
            return 1
        }

        val roll = random.nextInt(100)
        if (roll < 15) {
            return 100
        }
        if (roll < 50) {
            return 10
        }
        return 1
    }

    private fun parseIntegerSet(value: String?): Set<Int> {
        val result = HashSet<Int>()
        if (value == null || value.trim().isEmpty() || "*" == value.trim()) {
            return result
        }

        for (item in value.javaSplit(",")) {
            try {
                result.add(Integer.parseInt(item.trim()))
            } catch (ignored: NumberFormatException) {
            }
        }
        return result
    }

    /**
     * Verifica la capacidad de la clave primaire de hdvs_items.
     * Una columna TINYINT UNSIGNED plafonne mecánicamente a 255 identificadores.
     * Si ella es auto-incrémentée, ella es ensanchada en INT sin toucher a los dadas.
     */
    private fun ensureHdvStorageCapacity() {
        val inspect = "SELECT `DATA_TYPE`,`COLUMN_TYPE`,`EXTRA` " +
                "FROM `information_schema`.`COLUMNS` " +
                "WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME`='hdvs_items' AND `COLUMN_NAME`='id'"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery(inspect).use { result ->
                        if (!result.next()) {
                            log.error("[v1.5.0] Comprobación automática de almacenamiento HDV: hdvs_items.id no encontrado.")
                            return@use
                        }

                        val dataType = result.getString("DATA_TYPE")
                        val columnType = result.getString("COLUMN_TYPE")
                        val extra = result.getString("EXTRA")
                        val configuredMax = Math.max(0, Config.INSTANCE.AUTO_HDV_MAX_OFFERS)

                        log.info("[v1.5.0] Automatic HDV storage: hdvs_items.id="
                                + columnType + ", maxOffers=" + configuredMax + ".")

                        if (!"tinyint".equals(dataType, ignoreCase = true)) {
                            return@use
                        }

                        if (extra == null || !extra.lowercase().contains("auto_increment")) {
                            log.error("[v1.5.0] Aviso de almacenamiento HDV: hdvs_items.id es TINYINT "
                                    + "pero no es AUTO_INCREMENT; migración automática omitida.")
                            return@use
                        }

                        val unsigned = columnType != null && columnType.lowercase().contains("unsigned")
                        val targetType = if (unsigned) "INT UNSIGNED" else "INT"

                        connection.createStatement().use { alter ->
                            alter.execute("ALTER TABLE `hdvs_items` MODIFY `id` "
                                    + targetType + " NOT NULL AUTO_INCREMENT")
                        }

                        log.info("[v1.5.0] Automatic HDV storage upgraded: hdvs_items.id -> "
                                + targetType + " AUTO_INCREMENT.")
                    }
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Comprobación automática de almacenamiento HDV fallida: " + e.message)
        }
    }

    private fun ensureMetadataTable() {
        val sql = "CREATE TABLE IF NOT EXISTS `demonis_system_hdv_entries` (" +
                "`hdv_entry_id` INT NOT NULL," +
                "`item_id` BIGINT NOT NULL," +
                "`created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP," +
                "`expires_at` TIMESTAMP NOT NULL," +
                "PRIMARY KEY (`hdv_entry_id`)," +
                "KEY `idx_demonis_system_hdv_expire` (`expires_at`)," +
                "KEY `idx_demonis_system_hdv_item` (`item_id`)" +
                ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.execute(sql)
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Automatic HDV metadata init failed: " + e.message)
        }
    }

    private fun registerSystemEntry(entry: HdvEntry) {
        val ttlMinutes = Math.max(5, Config.INSTANCE.AUTO_HDV_TTL_MINUTES)
        val expires = System.currentTimeMillis() + ttlMinutes * 60000L

        val sql = "INSERT INTO `demonis_system_hdv_entries` (`hdv_entry_id`,`item_id`,`expires_at`) VALUES (?,?,?) " +
                "ON DUPLICATE KEY UPDATE `item_id`=VALUES(`item_id`), `expires_at`=VALUES(`expires_at`)"

        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(sql).use { statement ->
                    statement.setInt(1, entry.id)
                    statement.setLong(2, entry.gameObject!!.getGuid())
                    statement.setTimestamp(3, Timestamp(expires))
                    statement.executeUpdate()
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.0] Automatic HDV metadata write failed: " + e.message)
        }
    }

    private fun countSystemEntries(): Int {
        val sql = "SELECT COUNT(*) FROM `demonis_system_hdv_entries`"
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery(sql).use { result ->
                        return if (result.next()) result.getInt(1) else 0
                    }
                }
            }
        } catch (e: Exception) {
            return 0
        }
    }

    // Upstream 1.8.102 (AutoHdvManager.java:574-626): por lotes y con presupuesto de tiempo.
    private fun cleanupExpired(): Boolean {
        val expired = loadMetadataEntries(true)
        // One linear snapshot per batch, instead of one full market scan per item.
        val systemEntries = indexSystemEntries()
        val started = System.nanoTime()
        var processed = 0
        for (systemEntry in expired) {
            if (processed > 0 && System.nanoTime() - started >= CLEANUP_BUDGET_NANOS)
                break
            processed++
            val managed = systemEntries[systemEntry.itemId]
            val memoryEntry = managed?.entry

            if (memoryEntry != null && !matchesMetadata(memoryEntry, systemEntry)) {
                log.error("[v1.5.2] Automatic HDV expired metadata ignored for item id="
                        + systemEntry.itemId + ".")
                deleteMetadataByItemId(systemEntry.itemId)
                continue
            }

            if (managed != null && cleanupExpiredMountCertificateOffer(managed))
                continue // A failed certificate deletion must never fall through to generic cleanup.

            if (managed != null && managed.hdv.delEntry(memoryEntry)) {
                Database.getDynamics().hdvObjectData.delete(memoryEntry!!.gameObject!!.getGuid())

                if (World.world.getGameObject(systemEntry.itemId) != null) {
                    Database.getStatics().objectData.delete(systemEntry.itemId)
                    World.world.removeGameObject(systemEntry.itemId)
                }
            }

            // Una ofrece ausente de la memoria a podido ser comprada : su objeto appartient entonces al jugador y no debe ser eliminado.
            deleteMetadataByItemId(systemEntry.itemId)
        }

        if (!expired.isEmpty())
            return processed < expired.size || expired.size == CLEANUP_BATCH_SIZE
        return removeOrphanMetadata(systemEntries)
    }

    private fun indexSystemEntries(): MutableMap<Long, ManagedMemoryEntry> {
        val entries = HashMap<Long, ManagedMemoryEntry>()
        for (hdv in World.world.getHdvs()) {
            for (entry in hdv.getAllEntry()) {
                if (entry.owner != SYSTEM_OWNER || entry.gameObject == null)
                    continue
                // Preserve the first exact container, including HDV map aliases.
                entries.putIfAbsent(entry.gameObject.getGuid(), ManagedMemoryEntry(hdv, entry))
            }
        }
        return entries
    }

    private fun matchesMetadata(entry: HdvEntry?, metadata: SystemEntry?): Boolean {
        return (entry != null
                && metadata != null
                && entry.owner == SYSTEM_OWNER
                && entry.gameObject != null
                && entry.gameObject.getGuid() == metadata.itemId)
    }

    private fun deleteMetadataByItemId(itemId: Long) {
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(
                        "DELETE FROM `demonis_system_hdv_entries` WHERE `item_id`=?").use { statement ->
                    statement.setLong(1, itemId)
                    statement.executeUpdate()
                }
            }
        } catch (ignored: Exception) {
        }
    }

    // Upstream 1.8.102 (AutoHdvManager.java:646-673): recorrido por cursor, ORPHAN_BATCH_SIZE filas por vez.
    private fun removeOrphanMetadata(systemEntries: Map<Long, ManagedMemoryEntry>): Boolean {
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(
                        "SELECT `hdv_entry_id`,`item_id` FROM `demonis_system_hdv_entries`"
                                + " WHERE `hdv_entry_id`>? ORDER BY `hdv_entry_id` LIMIT " + ORPHAN_BATCH_SIZE).use { statement ->
                    statement.setLong(1, orphanCursor)
                    val orphanItemIds = ArrayList<Long>()
                    var scanned = 0
                    statement.executeQuery().use { result ->
                        while (result.next()) {
                            orphanCursor = result.getLong("hdv_entry_id")
                            scanned++
                            val itemId = result.getLong("item_id")
                            if (!systemEntries.containsKey(itemId))
                                orphanItemIds.add(itemId)
                        }
                    }
                    for (itemId in orphanItemIds)
                        deleteMetadataByItemId(itemId)
                    if (scanned == ORPHAN_BATCH_SIZE)
                        return true
                    orphanCursor = Long.MIN_VALUE
                }
            }
        } catch (e: Exception) {
            log.error("[v1.8.61] Automatic HDV orphan scan deferred: " + e.message)
        }
        return false
    }

    // Versión de upstream 1.8.102 (AutoHdvManager.java, getManagedSystemOfferCount): las métadonnées
    // se cargan una vez en un conjunto. La 1.8.60 hacía una consulta sin índice por cada oferta del
    // sistema y, con el dump (~62.000 ofertas), el recuento del panel tardaba varios minutos.
    @Synchronized
    fun getManagedSystemOfferCount(): Int {
        var count = 0
        val metadataIds = HashSet<Long>()
        for (metadata in loadMetadataEntries(false))
            metadataIds.add(metadata.itemId)
        for (hdv in World.world.getHdvs()) {
            for (entry in hdv.getAllEntry()) {
                if (entry.owner == SYSTEM_OWNER
                        && entry.gameObject != null
                        && metadataIds.contains(entry.gameObject.getGuid())) {
                    count++
                }
            }
        }
        return count
    }

    @Synchronized
    fun cleanupAllManagedSystemOffers(): Int {
        val managedEntries = loadMetadataEntries(false)
        val systemEntries = indexSystemEntries()
        var removed = 0

        for (systemEntry in managedEntries) {
            val managed = systemEntries[systemEntry.itemId]
            val memoryEntry = managed?.entry

            if (memoryEntry == null) {
                // Una métadonnée sin ofrece système activa puede corresponder a un compra ya
                // effectué. Única la métadonnée es eliminada : el objeto nunca es touché.
                deleteMetadataByItemId(systemEntry.itemId)
                continue
            }
            if (!matchesMetadata(memoryEntry, systemEntry)) {
                log.error("[v1.5.2] Automatic HDV cleanup skipped inconsistent item id="
                        + systemEntry.itemId + ".")
                continue
            }

            // IMPORTANTE : usar el conteneur HDV exacto encontrado en memoria.
            // World.getHdv(hdvId) applique changeHdv() et peut rediriger un alias
            // de mapa (ej. 4622 -> 4216) hacia un otro HDV.
            if (!managed.hdv.delEntry(memoryEntry))
                continue

            Database.getDynamics().hdvObjectData.delete(memoryEntry.gameObject!!.getGuid())
            if (World.world.getGameObject(systemEntry.itemId) != null) {
                Database.getStatics().objectData.delete(systemEntry.itemId)
                World.world.removeGameObject(systemEntry.itemId)
            }
            deleteMetadataByItemId(systemEntry.itemId)
            removed++
        }

        removeOrphanMetadata(indexSystemEntries())
        return removed
    }

    private fun hasMetadata(itemId: Long): Boolean {
        val sql = "SELECT 1 FROM `demonis_system_hdv_entries` WHERE `item_id`=? LIMIT 1"
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(sql).use { statement ->
                    statement.setLong(1, itemId)
                    statement.executeQuery().use { result ->
                        return result.next()
                    }
                }
            }
        } catch (e: Exception) {
            return false
        }
    }

    private fun loadMetadataEntries(expiredOnly: Boolean): ArrayList<SystemEntry> {
        val sql = "SELECT `item_id` FROM `demonis_system_hdv_entries`" +
                (if (expiredOnly) " WHERE `expires_at` <= NOW() ORDER BY `expires_at`,`hdv_entry_id` LIMIT " + CLEANUP_BATCH_SIZE else "")
        val entries = ArrayList<SystemEntry>()
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.createStatement().use { statement ->
                    statement.executeQuery(sql).use { result ->
                        while (result.next())
                            entries.add(SystemEntry(result.getLong("item_id")))
                    }
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.2] Automatic HDV metadata read failed: " + e.message)
        }
        return entries
    }

    @Synchronized
    fun shutdown() {
        if (Config.INSTANCE.AUTO_HDV_ENABLED) {
            cleanupExpired()
        }
    }

    private class ManagedMemoryEntry(val hdv: Hdv, val entry: HdvEntry)

    private class SystemEntry(val itemId: Long)

    /**
     * Quita antes del limpieza genérico los certificados système expirés a fin de poder eliminar su Mount asociada en toda seguridad.
     */
    // Upstream 1.8.102 (AutoHdvManager.java:785-812): un certificado por llamada, desde cleanupExpired.
    private fun cleanupExpiredMountCertificateOffer(managed: ManagedMemoryEntry): Boolean {
        val entry = managed.entry
        val `object` = entry.gameObject
        if (`object` == null || `object`.getTemplate() == null
                || `object`.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE) {
            return false
        }
        val hdv = managed.hdv

        // La línea HDV desaparece antes de el objeto a fin que un fallo ultérieur nunca rende el certificado a nuevo achetable.
        if (!Database.getDynamics().hdvObjectData.deleteSafe(`object`.getGuid())) {
            log.error("[v1.5.4] Automatic HDV: certificado de sistema expirado " + `object`.getGuid()
                    + " conservado porque la línea hdvs_items no pudo eliminarse.")
            return true
        }
        hdv.delEntry(entry)

        val objectDeleted = Database.getStatics().objectData.deleteSafe(`object`.getGuid())
        if (objectDeleted) {
            World.world.removeGameObject(`object`.getGuid())
            deleteSystemMountCertificate(`object`)
        } else {
            log.error("[v1.5.4] Automatic HDV: certificado de sistema expirado " + `object`.getGuid()
                    + " retirado del HDV pero conservado en base para diagnóstico ; su Mount no se elimina.")
        }
        cleanupManagedMountCertificateMetadata(entry.id)
        return true
    }

    /**
     * Privilégie un certificado estándar cuando ningún certificado système no es actualmente proposé, luego vuelve a la repartición normal.
     */
    private fun chooseOfferTemplate(): ObjectTemplate? {
        var systemCertificatePresent = false
        for (hdv in World.world.getHdvs()) {
            for (entry in hdv.getAllEntry()) {
                if (entry != null && entry.owner == SYSTEM_OWNER && entry.gameObject != null
                        && entry.gameObject.getTemplate() != null
                        && entry.gameObject.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                    systemCertificatePresent = true
                    break
                }
            }
            if (systemCertificatePresent) {
                break
            }
        }

        if (!systemCertificatePresent) {
            val certificates = ArrayList<ObjectTemplate>()
            for (candidate in eligibleTemplates) {
                if (candidate != null && candidate.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                    certificates.add(candidate)
                }
            }
            if (!certificates.isEmpty()) {
                return certificates.get(random.nextInt(certificates.size))
            }
        }

        return chooseTemplate()
    }

    /**
     * Persiste la métadonnée de expiration de un certificado système y expose réellement el fallo SQL a el llamando.
     */
    private fun registerSystemMountCertificateEntry(entry: HdvEntry): Boolean {
        val ttlMinutes = Math.max(5, Config.INSTANCE.AUTO_HDV_TTL_MINUTES)
        val expires = System.currentTimeMillis() + ttlMinutes * 60000L
        val sql = "INSERT INTO `demonis_system_hdv_entries` (`hdv_entry_id`,`item_id`,`expires_at`) VALUES (?,?,?) " +
                "ON DUPLICATE KEY UPDATE `item_id`=VALUES(`item_id`), `expires_at`=VALUES(`expires_at`)"
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(sql).use { statement ->
                    statement.setInt(1, entry.id)
                    statement.setLong(2, entry.gameObject!!.getGuid())
                    statement.setTimestamp(3, Timestamp(expires))
                    return statement.executeUpdate() > 0
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.4] Automatic HDV: metadato de certificado de sistema no persistido : " + e.message)
            return false
        }
    }

    /**
     * Crea el objeto de una ofrece système. Un certificado de Dragopavo recibe una verdadera Mount persistée antes toda posta en venta.
     */
    private fun createSystemOfferObject(template: ObjectTemplate, quantity: Int): GameObject? {
        if (template.getType() != Constant.ITEM_TYPE_CERTIF_MONTURE) {
            // Los offres ordinarios usan el motor de tiradas histórico : aleatorio, parfait o over crédible.
            return createGeneratedObject(template, quantity)
        }

        val `object` = template.createNewItem(quantity, true, 0) // always Common, no rarity RNG
        if (`object` == null) {
            return null
        }

        val color = Constant.getMountColorByParchoTemplate(template.getId())
        if (color <= 0) {
            return null
        }

        var mount: Mount? = null
        try {
            mount = Mount(color, SYSTEM_MOUNT_OWNER, false)

            // El nivel de la montura système es réellement aleatorio. Los bonus del certificado su luego reconstruits desde esta Mount.
            val targetLevel = Formulas.getRandomValue(5, 100)
            if (targetLevel > mount.getLevel()) {
                val targetExperience = World.world.getExpLevel(targetLevel)!!.mount
                val experienceToAdd = targetExperience - mount.getExp()
                if (experienceToAdd > 0) {
                    mount.addXp(experienceToAdd)
                }
            }

            // Las monturas synthétiques su castrées para no e transformar el stock automático HDV en fuente de élevage ilimitada.
            mount.setCastrated()
            Database.getStatics().mountData.update(mount)
            if (!isSystemMountPersisted(mount)) {
                throw IllegalStateException("Mount de sistema no persistida : " + mount.getId())
            }

            // El certificado muestra exactement los características de la verdadera Mount enlazada, y no las tiradas máximo del template nivel 100.
            `object`.clearStats()
            for (stat in mount.getStats().getMap().entries) {
                if (stat.value != 0) {
                    `object`.getStats().addOneStat(stat.key, stat.value)
                }
            }
            `object`.getStats().addOneStat(Constant.STATS_DD_ID, -mount.getId())
            `object`.getTxtStat().put(Constant.STATS_DD_OWNER, "Demonis")
            `object`.getTxtStat().put(Constant.STATS_DD_NAME, mount.getName())
            return `object`
        } catch (e: RuntimeException) {
            if (mount != null) {
                deleteSystemMountById(mount.getId())
            }
            throw e
        }
    }

    /**
     * Verifica en base que la Mount système existe, appartient encore al système y conserva el estado castré esperado.
     */
    private fun isSystemMountPersisted(mount: Mount?): Boolean {
        if (mount == null) {
            return false
        }
        val sql = "SELECT `owner`,`reproductions` FROM `world.entity.mounts` WHERE `id`=?"
        try {
            Database.getStatics().dataSource.connection.use { connection ->
                connection.prepareStatement(sql).use { statement ->
                    statement.setInt(1, mount.getId())
                    statement.executeQuery().use { result ->
                        return result.next() && result.getLong("owner") == SYSTEM_MOUNT_OWNER.toLong() && result.getInt("reproductions") == -1
                    }
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.4] Automatic HDV: verificación Mount de sistema imposible : " + e.message)
            return false
        }
    }

    /**
     * Lee el enlace certificado hacia Mount desde la stat numérique native STATS_DD_ID.
     */
    private fun getCertificateMountId(certificate: GameObject?): Int {
        if (certificate == null || certificate.getStats() == null) {
            return 0
        }
        val value = certificate.getStats().getEffect(Constant.STATS_DD_ID)
        if (value == 0) {
            return 0
        }

        // Los Ids de Mount Demonis su négatifs. El certificado natif almacena su valor absolue en STATS_DD_ID.
        return if (value > 0) -value else value
    }

    /**
     * Elimina una Mount uniquement si ella appartient encore al cuenta système.
     */
    private fun deleteSystemMountById(mountId: Int): Boolean {
        if (mountId >= 0) {
            return false
        }
        val sql = "DELETE FROM `world.entity.mounts` WHERE `id`=? AND `owner`=?"
        try {
            Database.getStatics().dataSource.connection.use { connection ->
                connection.prepareStatement(sql).use { statement ->
                    statement.setInt(1, mountId)
                    statement.setInt(2, SYSTEM_MOUNT_OWNER)
                    val affected = statement.executeUpdate()

                    // Una insertion SQL puede fallar después de que el constructeur Mount a añadido el instancia en memoria.
                    // La memoria es limpiada en cuanto el instancia appartient al propietario système, aunque ninguna línea SQL no existía.
                    val memoryMount = World.world.getMounts()[mountId]
                    if (memoryMount != null && memoryMount.getOwner() == SYSTEM_MOUNT_OWNER) {
                        World.world.removeMount(mountId.toLong())
                    }
                    return affected == 1
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.4] Automatic HDV: supresión Mount del sistema " + mountId + " imposible : " + e.message)
            return false
        }
    }

    /**
     * Elimina la Mount enlazada a un certificado tanto que ella appartient encore al système.
     */
    private fun deleteSystemMountCertificate(certificate: GameObject) {
        val mountId = getCertificateMountId(certificate)
        if (mountId < 0 && !deleteSystemMountById(mountId)) {
            log.error("[v1.5.4] Automatic HDV: Mount del sistema " + mountId
                    + " conservada para diagnóstico tras expirar el certificado " + certificate.getGuid() + ".")
        }
    }

    /**
     * Limpia un objeto generado cuyo añadido en HDV a échoué, sin toucher a los objetos appartenant a un jugador.
     */
    private fun cleanupFailedSystemOfferObject(`object`: GameObject?) {
        if (`object` == null) {
            return
        }
        Database.getDynamics().hdvObjectData.deleteSafe(`object`.getGuid())
        if (Database.getStatics().objectData.deleteSafe(`object`.getGuid())) {
            World.world.removeGameObject(`object`.getGuid())
        }
        if (`object`.getTemplate() != null && `object`.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
            deleteSystemMountCertificate(`object`)
        }
    }

    /**
     * Limpia la métadonnée de una ofrece système sin depender de helpers privés presentes según la revisión del gestor HDV.
     */
    private fun cleanupManagedMountCertificateMetadata(entryId: Int) {
        try {
            Database.getDynamics().dataSource.connection.use { connection ->
                connection.prepareStatement(
                        "DELETE FROM `demonis_system_hdv_entries` WHERE `hdv_entry_id`=?").use { statement ->
                    statement.setInt(1, entryId)
                    statement.executeUpdate()
                }
            }
        } catch (e: Exception) {
            log.error("[v1.5.4] Automatic HDV: metadato de sistema no limpiado para la oferta "
                    + entryId + " : " + e.message)
        }
    }

    /**
     * Quita uniquement los certificados système incohérents. Los certificados con una verdadera Mount système quedan vendables.
     */
    private fun cleanupInvalidMountCertificateOffers(): Int {
        var removed = 0
        val candidates = ArrayList<HdvEntry>()
        for (hdv in World.world.getHdvs()) {
            for (entry in hdv.getAllEntry()) {
                if (entry != null && entry.owner == SYSTEM_OWNER) {
                    candidates.add(entry)
                }
            }
        }

        for (memoryEntry in candidates) {
            val `object` = memoryEntry.gameObject
            if (`object` == null || `object`.getTemplate() == null
                    || `object`.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE) {
                continue
            }

            val mountId = getCertificateMountId(`object`)
            val mount = if (mountId < 0) World.world.getMountById(mountId) else null
            if (mount != null && mount.getOwner() == SYSTEM_MOUNT_OWNER && isSystemMountPersisted(mount)) {
                continue
            }

            val hdv = World.world.getHdv(memoryEntry.hdvId) ?: continue
            if (!Database.getDynamics().hdvObjectData.deleteSafe(`object`.getGuid())) {
                log.error("[v1.5.4] Automatic HDV: certificado de sistema inválido " + `object`.getGuid()
                        + " no retirado porque la línea hdvs_items no pudo eliminarse.")
                continue
            }

            hdv.delEntry(memoryEntry)
            if (Database.getStatics().objectData.deleteSafe(`object`.getGuid())) {
                World.world.removeGameObject(`object`.getGuid())
            }
            if (mount != null && mount.getOwner() == SYSTEM_MOUNT_OWNER) {
                deleteSystemMountById(mount.getId())
            }
            cleanupManagedMountCertificateMetadata(memoryEntry.id)
            removed++
        }

        if (removed > 0) {
            log.info("[v1.5.4] Automatic HDV: " + removed
                    + " certificado(s) de sistema incoherente(s) neutralizado(s).")
        }
        return removed
    }

    companion object {
        @JvmField
        val INSTANCE = AutoHdvManager()

        @JvmField
        val SYSTEM_OWNER = -1

        @JvmField
        val SYSTEM_MOUNT_OWNER = 0

        // Upstream 1.8.102 (AutoHdvManager.java:45-48).
        private const val CLEANUP_BATCH_SIZE = 100
        private const val ORPHAN_BATCH_SIZE = 200
        private const val CLEANUP_BUDGET_NANOS = 100_000_000L
        private const val CLEANUP_RETRY_MILLIS = 1000L

        private val LEGITIMATE_DOFUS_TEMPLATE_IDS = HashSet<Int>()
        private val OVER_ELIGIBLE_STATS = HashSet<Int>()

        init {
            // Esta lista  contiene que los Dofus effectivement légitimes para la período Retro 1.43.7.
            for (templateId in intArrayOf(694, 737, 739, 972, 6980, 7113, 7754, 8072)) {
                LEGITIMATE_DOFUS_TEMPLATE_IDS.add(templateId)
            }

            // El over automático queda limitado a los seis características naturelles de base.
            // Over classiques uniquement ici ; les exotiques PA/PM/PO ont leur propre plafond.
            for (statId in intArrayOf(
                    EffectConstant.STATS_ADD_FORC, EffectConstant.STATS_ADD_VITA,
                    EffectConstant.STATS_ADD_SAGE, EffectConstant.STATS_ADD_CHAN,
                    EffectConstant.STATS_ADD_AGIL, EffectConstant.STATS_ADD_INTE
            )) {
                OVER_ELIGIBLE_STATS.add(statId)
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

