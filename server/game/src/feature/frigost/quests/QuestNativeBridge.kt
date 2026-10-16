package feature.frigost.quests

import client.Player
import common.SocketManager
import database.Database
import game.world.World
import `object`.GameObject
import `object`.entity.SoulStone
import quest.QuestPlayer
import java.util.*
import javax.sql.DataSource
import feature.frigost.quests.QuestTransactionStore.Item
import feature.frigost.quests.QuestTransactionStore.ItemChange
import feature.frigost.quests.QuestTransactionStore.Mutation
import feature.frigost.quests.QuestTransactionStore.Receipt
import client.parseObjetsToDB
import client.addXp

/** Native estado reconciliation. Candidate must be installed WITH its guardar hooks. */
class QuestNativeBridge(private val store: QuestTransactionStore, private val source: DataSource) {

    companion object {
        @JvmStatic
        fun snapshot(obj: GameObject): Item {
            val i = Item(); i.id = obj.guid; i.template = obj.template.id; i.quantity = obj.quantity; i.position = obj.position
            i.stats = obj.parseToSave(); i.puit = obj.puit; i.rarity = obj.rarity; i.mimibiote = obj.mimibiote; return i
        }

        @JvmStatic
        fun rebuild(i: Item): GameObject {
            if (World.world.getObjTemplate(i.template) == null) throw IllegalStateException("Mapped item template missing")
            if (QuestSouls.fullTemplate(i.template)) return SoulStone(i.id, i.quantity, i.template, i.position, i.stats!!, i.puit, i.rarity, i.mimibiote)
            // The string constructor calls parseStringToStats(..., true), which
            // writes SQL. Use the native in-memory constructor and no-saving parsea.
            // Preserve the saved effect order. Stats() uses HashMap, whereas the
            // native objeto factory uses this insertion-ordered constructor.
            val obj = GameObject(i.id, i.template, i.quantity, i.position, client.other.Stats(false, null), ArrayList(), HashMap(), HashMap(), i.puit, i.rarity, i.mimibiote)
            obj.parseStringToStats(i.stats ?: "", false); return obj
        }

        private fun same(a: Item, b: Item): Boolean = a.id == b.id && a.template == b.template && a.quantity == b.quantity && a.position == b.position && a.puit == b.puit && a.rarity == b.rarity && a.mimibiote == b.mimibiote && a.stats == b.stats
        private fun ids(changes: List<ItemChange>): Set<Long> { val ids = HashSet<Long>(); for (c in changes) ids.add(if (c.before != null) c.before!!.id else c.after!!.id); return ids }
        private fun inventoryIds(text: String?): Set<Long> { val ids = HashSet<Long>(); if (text == null) throw IllegalStateException("Null inventory"); for (part in text.javaSplit("|")) if (!part.isEmpty() && !ids.add(part.toLong())) throw IllegalStateException("Duplicate inventory ID"); return ids }
        private fun requirePlayerLock(p: Player?) { if (p == null || !Thread.holdsLock(p)) throw IllegalStateException("Player serialization required") }
    }

    /** Must ejecuta outside combate/exchange and under the jugador monitor. */
    @Throws(Exception::class)
    fun saveBefore(p: Player) {
        requirePlayerLock(p)
        if (QuestPersistenceFence.unsafe(p.getId()) || !feature.achievements.AchievementRuntime.allowSave(p)) throw IllegalStateException("Unreconciled character")
        Database.getStatics().playerData.update(p); verifyPlayer(p)
    }

    @Throws(Exception::class)
    fun commit(p: Player, m: Mutation): Receipt {
        requirePlayerLock(p)
        if (m.player != p.getId() || m.account != p.getAccID()) throw IllegalArgumentException("Wrong character")
        if (QuestPersistenceFence.unsafe(p.getId())) throw IllegalStateException("Previous commit unresolved")
        val ids = ids(m.items!!)
        QuestPersistenceFence.exclusive().use { lease ->
            QuestPersistenceFence.begin(p.getId(), ids)
            try {
                val r = store.apply(m)
                if (r.pending) reconcileLocked(p, store.pending(p.getId()))
                else verifyPlayer(p)
                QuestPersistenceFence.end(p.getId(), ids); notifyPlayer(p, r); return r
            } catch (failure: Exception) {
                // Cierre/rollback of apply's JDBC connection has completed before
                // this fresh lee. Never reissue the resource mutation here.
                try {
                    val pending = store.pending(p.getId())
                    if (!pending.isEmpty()) reconcileLocked(p, pending)
                    else { verifyPlayer(p); verifyItems(m.items!!, true) }
                    QuestPersistenceFence.end(p.getId(), ids)
                } catch (uncertain: Exception) { failure.addSuppressed(uncertain) }
                throw failure
            }
        }
    }

    /** Login llamadas this before allowing paquetes or ordinary personaje saves. */
    @Throws(Exception::class)
    fun recover(p: Player) {
        synchronized(p) {
            QuestPersistenceFence.exclusive().use { lease ->
                val pending = store.pending(p.getId())
                if (pending.isEmpty()) {
                    if (QuestPersistenceFence.unsafe(p.getId())) throw IllegalStateException("Missing reconciliation evidence")
                    return
                }
                val affected = HashSet<Long>(); for (r in pending) affected.addAll(ids(r.items!!))
                QuestPersistenceFence.begin(p.getId(), affected); reconcileLocked(p, pending); QuestPersistenceFence.end(p.getId(), affected); notifyPlayer(p, pending[0])
            }
        }
    }

    @Throws(Exception::class)
    private fun reconcileLocked(p: Player, pending: List<Receipt>) {
        if (pending.size != 1) throw IllegalStateException("Expected one pending operation per character")
        val r = pending[0]
        if (r.player != p.getId() || r.inventory == null) throw IllegalStateException("Incomplete reconciliation receipt")
        var xp: Long; var kamas: Long; var inventory: String
        source.connection.use { c ->
            c.prepareStatement("SELECT xp,kamas,objets FROM players WHERE id=? AND account=?").use { s ->
                s.setInt(1, p.getId()); s.setInt(2, p.getAccID())
                s.executeQuery().use { q ->
                    if (!q.next()) throw IllegalStateException("Character missing"); xp = q.getLong(1); kamas = q.getLong(2); inventory = q.getString(3)
                }
            }
        }
        if (xp != r.xp || kamas != r.kamas || inventoryIds(inventory) != inventoryIds(r.inventory)) throw IllegalStateException("Committed character changed before reconciliation")
        verifyItems(r.items!!, false)
        // Preserve every unaffected objeto and its subclass. Only misión-owned
        // changes are replaced; old references from background saves are retired.
        for (change in r.items!!) {
            val finalItem = change.after; val id = if (change.before != null) change.before!!.id else finalItem!!.id
            val old = p.getItems()[id]; QuestPersistenceFence.retire(old)
            val worldOld = World.world.getGameObject(id); QuestPersistenceFence.retire(worldOld)
            if (finalItem == null) {
                p.getItems().remove(id); World.world.forgetQuestObjectInMemory(id)
            } else {
                // Planned objetos have verificado ordinary native templates. Mascotas,
                // mounts, souls and other extra-tabla entities need their own
                // atomic adapter and must not enter this generic ruta.
                val obj = rebuild(finalItem)
                if (obj.template == null || !same(snapshot(obj), finalItem)) throw IllegalStateException("Native item round-trip mismatch")
                World.world.addGameObjectInWorld(obj); p.getItems()[id] = obj
            }
        }
        if (inventoryIds(p.parseObjetsToDB()) != inventoryIds(inventory)) throw IllegalStateException("Native inventory identity mismatch")
        if (r.quest > 0) reloadJournal(p, r.quest)
        p.setExp(xp); p.setKamas(kamas); p.addXp(0)
        QuestPersistenceFence.reconciling(true)
        try { Database.getStatics().playerData.update(p); verifyPlayer(p) } finally { QuestPersistenceFence.reconciling(false) }
        verifyItems(r.items!!, false); store.reconciled(p.getId(), r.key!!)
    }

    private fun notifyPlayer(p: Player, receipt: Receipt) {
        // Network/UI delivery is not the transacción acknowledgement. A cerrado
        // socket must never leave a successfully reconciled personaje blocked.
        if (!p.isOnline()) return
        try {
            for (ch in receipt.items!!) {
                if (ch.after == null) SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(p, ch.before!!.id)
                else { val obj = p.getItems()[ch.after!!.id]; if (ch.before == null) SocketManager.GAME_SEND_OAKO_PACKET(p, obj!!) else SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(p, obj!!) }
            }
            SocketManager.GAME_SEND_STATS_PACKET(p); SocketManager.GAME_SEND_Ow_PACKET(p)
        } catch (delivery: RuntimeException) { org.slf4j.LoggerFactory.getLogger("DemonisFrigost").warn("Quest committed; client refresh deferred until reconnect") }
    }

    @Throws(Exception::class)
    private fun reloadJournal(p: Player, quest: Int) {
        source.connection.use { c ->
            c.prepareStatement("SELECT n.id,n.finish,n.stepsValidation FROM `world.entity.players.quests` n JOIN demonis_frigost_quest_state f ON f.native_row_id=n.id AND f.quest_id=n.quest AND f.player_id=n.player WHERE n.player=? AND n.quest=?").use { s ->
                s.setInt(1, p.getId()); s.setInt(2, quest)
                s.executeQuery().use { r ->
                    if (!r.next()) throw IllegalStateException("Committed native journal missing")
                    val q = QuestPlayer(r.getInt(1), quest, r.getBoolean(2), p.getId(), r.getString(3))
                    if (q.quest == null || q.player !== p) throw IllegalStateException("Native journal mapping missing")
                    p.addQuestPerso(q); if (r.next()) throw IllegalStateException("Duplicate native journal")
                }
            }
        }
    }

    @Throws(Exception::class)
    private fun verifyPlayer(p: Player) {
        source.connection.use { c ->
            c.prepareStatement("SELECT xp,kamas,objets,level,capital,spellboost,prestige,prestige_xp,prestige_accounted_xp FROM players WHERE id=? AND account=?").use { s ->
                s.setInt(1, p.getId()); s.setInt(2, p.getAccID())
                s.executeQuery().use { r ->
                    val v = p.getPrestigeProgress()
                    if (!r.next() || r.getLong(1) != p.getExp() || r.getLong(2) != p.getKamas() || inventoryIds(r.getString(3)) != inventoryIds(p.parseObjetsToDB()) || r.getInt(4) != p.getLevel() || r.getInt(5) != p.get_capital() || r.getInt(6) != p.get_spellPts() || r.getInt(7) != v.rank || r.getLong(8) != v.xp || r.getLong(9) != v.accountedXp) throw IllegalStateException("Native/Prestige save not confirmed")
                }
            }
        }
    }

    @Throws(Exception::class)
    private fun verifyItems(changes: List<ItemChange>, before: Boolean) {
        source.connection.use { c ->
            c.prepareStatement("SELECT template,quantity,position,stats,puit,rarity,mimibiote FROM `world.entity.objects` WHERE id=?").use { s ->
                for (ch in changes) {
                    val expected = if (before) ch.before else ch.after
                    val id = if (ch.before != null) ch.before!!.id else ch.after!!.id
                    s.setLong(1, id)
                    s.executeQuery().use { r ->
                        val exists = r.next()
                        if (expected == null) { if (exists) throw IllegalStateException("Deleted/new object identity mismatch") }
                        else {
                            if (!exists) throw IllegalStateException("Committed item missing")
                            val actual = Item(); actual.id = id; actual.template = r.getInt(1); actual.quantity = r.getInt(2); actual.position = r.getInt(3); actual.stats = r.getString(4); actual.puit = r.getInt(5); actual.rarity = r.getInt(6); actual.mimibiote = r.getInt(7)
                            if (!same(actual, expected)) throw IllegalStateException("Committed item changed")
                        }
                    }
                }
            }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

