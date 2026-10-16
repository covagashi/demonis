package feature.hdv

import client.Account
import client.Player
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import game.world.World
import hdv.Hdv
import hdv.HdvEntry
import kernel.Config
import `object`.GameObject
import java.util.*
import java.util.concurrent.*
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import client.parseObjetsToDB

/** HDV-only orchestration; native prices, stacking predicate and packets retained. */
object HdvSaleRuntime {
    private val LOG = LoggerFactory.getLogger("DemonisHdvSales")
    private val BLOCKED_BANKS: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    private val PENDING: MutableMap<Int, Pending> = ConcurrentHashMap()

    @JvmStatic
    fun store(): HdvSaleStore = HdvSaleStore(Database.getDynamics().dataSource, Config.INSTANCE.nameDB, Config.INSTANCE.loginNameDB)

    @JvmStatic
    fun validateStorage() {
        try {
            Database.getDynamics().dataSource.connection.use { c ->
                c.prepareStatement("SELECT COUNT(*) FROM information_schema.TABLES WHERE ENGINE='InnoDB' AND ((TABLE_SCHEMA=? AND TABLE_NAME IN ('banks','hdvs_items','demonis_hdv_sales','demonis_hdv_history_meta')) OR (TABLE_SCHEMA=? AND TABLE_NAME IN ('players','world.entity.objects')))").use { p ->
                    p.setString(1, Config.INSTANCE.nameDB); p.setString(2, Config.INSTANCE.loginNameDB)
                    p.executeQuery().use { r -> if (!r.next() || r.getInt(1) != 6) throw java.sql.SQLException("HDV transactional storage migration missing") }
                }
                store().coveredSince()
                c.createStatement().use { s -> s.executeQuery("SELECT item_type,market_kind,item_stats FROM demonis_hdv_sales LIMIT 0").close() }
            }
        } catch (e: java.sql.SQLException) {
            throw IllegalStateException("Almacenamiento de historial HDV no listo; aplica la migración en frío verificada antes de iniciar el juego", e)
        }
    }

    @JvmStatic
    fun requireBankAvailable(account: Account) {
        feature.maging.ModernFmRuntime.requireBankAvailable(account)
        if (BLOCKED_BANKS.contains(account.id)) throw IllegalStateException("HDV bank settlement awaiting reconciliation")
    }

    private class Pending {
        var hdv: Hdv? = null
        var entry: HdvEntry? = null
        var seller: Account? = null
        var offered: GameObject? = null
        var stack: GameObject? = null
        var sale: HdvSaleStore.Sale? = null
        var ids: Set<Long>? = null
    }

    private fun snapshot(obj: GameObject): HdvSaleStore.Item {
        val i = HdvSaleStore.Item(); i.id = obj.guid; i.template = obj.template.getId(); i.quantity = obj.quantity; i.position = obj.position; i.stats = obj.parseToSave(); i.puit = obj.puit; i.rarity = obj.rarity; i.mimibiote = obj.mimibiote; return i
    }

    @JvmStatic
    fun buy(hdv: Hdv, entry: HdvEntry, buyer: Player): Boolean {
        if (!Thread.holdsLock(hdv)) throw IllegalStateException("HDV lock required")
        val seller = if (entry.owner < 0) null else World.world.getAccount(entry.owner)
        if (entry.owner >= 0 && seller == null) return false
        val accountLock = seller ?: buyer.getAccount()
        synchronized(buyer) { synchronized(accountLock) {
            if (entry.buy || buyer.getKamas() < entry.price || QuestPersistenceFence.unsafe(buyer.getId()) || !feature.achievements.AchievementRuntime.allowSave(buyer)) return false
            var p: Pending? = null; var committed = false
            try {
                QuestPersistenceFence.exclusive().use {
                    if (seller != null) requireBankAvailable(seller)
                    val pending = Pending(); p = pending; pending.hdv = hdv; pending.entry = entry; pending.seller = seller; pending.offered = entry.gameObject
                    if (pending.offered == null || buyer.getItems().containsKey(pending.offered!!.guid)) return false
                    if (feature.rarity.ItemRarity.tier(pending.offered!!.rarity) == 0) for (obj in buyer.getItems().values) if (World.world.getConditionManager().stackIfSimilar2(obj, pending.offered!!, true)) { pending.stack = obj; break }
                    // Native saves are verified again by the transaction's snapshots;
                    // their historical boolean resultado alone is not trusted.
                    Database.getStatics().playerData.update(buyer)
                    Database.getStatics().objectData.update(pending.offered)
                    if (pending.stack != null) Database.getStatics().objectData.update(pending.stack)
                    val v = HdvSaleStore.Sale(); pending.sale = v
                    v.key = entry.saleKey; v.buyer = buyer.getId(); v.buyerAccount = buyer.getAccID(); v.seller = entry.sellerPlayer; v.sellerAccount = entry.owner; v.map = entry.hdvId; v.price = entry.price; v.amount = entry.getAmount(false).toInt()
                    v.buyerBefore = buyer.getKamas(); v.bankBefore = seller?.bankKamas ?: 0; v.offered = snapshot(pending.offered!!); v.stack = if (pending.stack == null) null else snapshot(pending.stack!!)
                    v.name = pending.offered!!.template.getName(); if (v.name!!.length > 255) v.name = v.name!!.substring(0, 255)
                    v.itemType = pending.offered!!.template.getType()
                    v.marketKind = if (v.itemType == 18) "pet" else if (AutoHdvRules.fullSoul(v.itemType)) "capture" else if (v.itemType == 97) "mount" else if (AutoHdvRules.exotic(pending.offered!!.template.getStrTemplate(), v.offered!!.stats)) "exo" else "normal"
                    v.inventoryBefore = buyer.parseObjetsToDB(); v.inventoryAfter = if (pending.stack == null) v.inventoryBefore + pending.offered!!.guid + "|" else v.inventoryBefore
                    v.finalQuantity = if (pending.stack == null) pending.offered!!.quantity else Math.min(99999, Math.addExact(pending.stack!!.quantity, pending.offered!!.quantity))
                    val ids = HashSet<Long>(); pending.ids = ids; ids.add(pending.offered!!.guid); if (pending.stack != null) ids.add(pending.stack!!.guid)
                    entry.buy = true; QuestPersistenceFence.begin(buyer.getId(), ids); PENDING.put(buyer.getId(), pending)
                    if (seller != null) BLOCKED_BANKS.add(seller.id)
                    try { store().settle(v); committed = true } catch (failure: Exception) {
                        // Never retry settlement after an uncertain commit; use a
                        // fresh connection to inspect the durable receipt instead.
                        LOG.warn("HDV settlement needs confirmation", failure)
                        committed = store().confirmed(v)
                    }
                    resolve(buyer, pending, committed)
                }
                if (committed) notifySale(buyer, p!!); return committed
            } catch (e: Exception) {
                LOG.error("Compra HDV no confirmada; sin reintento automático de pago", e)
                if (p != null && PENDING.containsKey(buyer.getId())) {
                    buyer.sendMessage("Compra HDV pendiente de verificación. Reconecta este personaje antes de reintentar.")
                    buyer.getGameClient()?.kick()
                }
                return false
            }
        } }
    }

    private fun resolve(buyer: Player, p: Pending, committed: Boolean) {
        QuestPersistenceFence.assertExclusive()
        if (committed) {
            if (p.stack == null) { p.offered!!.publishHdvState(p.sale!!.finalQuantity, -1); buyer.getItems().put(p.offered!!.guid, p.offered!!) }
            else {
                p.stack!!.publishHdvState(p.sale!!.finalQuantity, p.sale!!.stack!!.position)
                QuestPersistenceFence.retire(p.offered); World.world.forgetQuestObjectInMemory(p.offered!!.guid)
            }
            buyer.setKamas(p.sale!!.buyerAfter())
            if (p.seller != null) p.seller!!.publishHdvBank(p.sale!!.bankAfter())
            // The SQL offer has already been removed in the transacción.
            // Elimina only the in-memory listing here, never another SQL elimina.
            if (!p.hdv!!.delEntry(p.entry) && p.hdv!!.getAllEntry().any { it === p.entry }) throw IllegalStateException("Committed listing memory reconciliation failed")
        } else p.entry!!.buy = false
        QuestPersistenceFence.end(buyer.getId(), p.ids!!)
        if (p.seller != null) BLOCKED_BANKS.remove(p.seller!!.id); PENDING.remove(buyer.getId())
    }

    private fun notifySale(buyer: Player, p: Pending) {
        try {
            p.offered!!.template.newSold(p.sale!!.offered!!.quantity, p.sale!!.price)
            Database.getDynamics().objectTemplateData.saveAvgprice(p.offered!!.template)
            kernel.Logging.getInstance().write("Object", "BuyHdv : " + buyer.getName() + " : compra de " + p.sale!!.name + " x" + p.sale!!.offered!!.quantity + " proveniente de la cuenta " + (p.seller?.name ?: "undefined"))
            SocketManager.GAME_SEND_STATS_PACKET(buyer)
            if (p.stack == null) SocketManager.GAME_SEND_OAKO_PACKET(buyer, p.offered!!) else SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(buyer, p.stack!!)
            SocketManager.GAME_SEND_Ow_PACKET(buyer)
            if (p.seller != null && p.seller!!.currentPlayer != null) SocketManager.GAME_SEND_Im_PACKET(p.seller!!.currentPlayer!!, "065;" + p.sale!!.price + "~" + p.sale!!.offered!!.template + "~" + p.sale!!.offered!!.template + "~1")
        } catch (e: RuntimeException) { LOG.warn("HDV committed; notification deferred to reconnect", e) }
    }

    /** Se same-proceso reconnect, final a previously uncertain publicación. */
    @JvmStatic
    fun recover(buyer: Player): Boolean {
        val p = PENDING.get(buyer.getId()) ?: return true
        synchronized(p.hdv!!) { synchronized(buyer) { synchronized(p.seller ?: buyer.getAccount()) {
            try {
                val committed: Boolean
                QuestPersistenceFence.exclusive().use {
                    committed = store().confirmed(p.sale!!); resolve(buyer, p, committed)
                }
                if (committed) notifySale(buyer, p); return true
            } catch (e: Exception) { LOG.error("HDV reconciliation still unavailable", e); buyer.getGameClient()?.kick(); return false }
        } } }
    }
}
