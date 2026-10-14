package feature.frigost.quests

import java.sql.*
import java.util.*
import javax.sql.DataSource
import com.fasterxml.jackson.databind.ObjectMapper

/**
 * One transacción for misión estado, native diario, inventario and recompensas.
 * The adapter must serialize the jugador's operations and inhibit legacy saves
 * from before commit until reconciliation. This class never sends paquetes and
 * never accepts a cliente-supplied Mutation.
 */
class QuestTransactionStore {
    class Tables(players: String, objects: String, nativeQuests: String, state: String, receipts: String) {
        @JvmField val players: String = q(players)
        @JvmField val objects: String = q(objects)
        @JvmField val nativeQuests: String = q(nativeQuests)
        @JvmField val state: String = q(state)
        @JvmField val receipts: String = q(receipts)

        companion object {
            @JvmStatic
            fun production(): Tables = Tables("players", "world.entity.objects", "world.entity.players.quests", "demonis_frigost_quest_state", "demonis_frigost_receipt")
        }
    }

    class Item {
        @JvmField var id: Long = 0
        @JvmField var template: Int = 0
        @JvmField var quantity: Int = 0
        @JvmField var position: Int = -1
        @JvmField var puit: Int = 0
        @JvmField var rarity: Int = 0
        @JvmField var mimibiote: Int = -1
        @JvmField var stats: String? = ""

        fun copy(): Item {
            val x = Item()
            x.id = id; x.template = template; x.quantity = quantity; x.position = position
            x.puit = puit; x.rarity = rarity; x.mimibiote = mimibiote; x.stats = stats
            return x
        }
    }

    class ItemChange {
        @JvmField var before: Item? = null
        @JvmField var after: Item? = null
    }

    class Mutation {
        @JvmField var player: Int = 0
        @JvmField var account: Int = 0
        @JvmField var quest: Int = 0
        @JvmField var nativeRowId: Int = 0
        @JvmField var key: String? = null
        @JvmField var expectedInventory: String? = null
        @JvmField var nativeCompletedSteps: String? = ""
        @JvmField var expectedXp: Long = 0
        @JvmField var expectedKamas: Long = 0
        @JvmField var xpDelta: Long = 0
        @JvmField var kamasDelta: Long = 0
        @JvmField var expectedRevision: Long = -1
        @JvmField var next: QuestFlow.State? = null
        @JvmField var items: MutableList<ItemChange>? = ArrayList()
    }

    class Receipt {
        @JvmField var replay: Boolean = false
        @JvmField var pending: Boolean = false
        @JvmField var player: Int = 0
        @JvmField var quest: Int = 0
        @JvmField var key: String? = null
        @JvmField var xp: Long = 0
        @JvmField var kamas: Long = 0
        @JvmField var state: QuestFlow.State? = null
        @JvmField var inventory: String? = null
        @JvmField var items: MutableList<ItemChange>? = ArrayList()
    }

    class Progress {
        @JvmField var nativeRowId: Int = 0
        @JvmField var state: QuestFlow.State? = null
    }

    class OutcomeUnknown : SQLException("Resultado del commit incierto: reconcilia la clave de operación existente antes de reintentar", "40003")

    fun interface FaultPoint {
        @Throws(SQLException::class)
        fun hit(stage: String)
    }

    private val source: DataSource
    private val t: Tables
    private val fault: FaultPoint

    constructor(source: DataSource) : this(source, Tables.production(), FaultPoint { })

    constructor(source: DataSource, tables: Tables, fault: FaultPoint) {
        this.source = source
        this.t = tables
        this.fault = fault
    }

    /** DDL is migration-owned; never implicitly CREATE or ALTER at player login. */
    @Throws(SQLException::class)
    fun verifyStorage() {
        source.connection.use { c ->
            for (name in Arrays.asList(t.players, t.objects, t.nativeQuests, t.state, t.receipts)) {
                c.prepareStatement("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?").use { s ->
                    s.setString(1, name.substring(1, name.length - 1))
                    s.executeQuery().use { r ->
                        if (!r.next() || !"InnoDB".equals(r.getString(1), ignoreCase = true)) throw SQLException("El almacenamiento transaccional de misiones no está listo")
                    }
                }
            }
        }
    }

    @Throws(Exception::class)
    fun apply(m: Mutation): Receipt {
        validate(m)
        val inventory = inventoryAfter(m)
        val xp = Math.addExact(m.expectedXp, m.xpDelta)
        val kamas = Math.addExact(m.expectedKamas, m.kamasDelta)
        if (xp < 0 || kamas < 0) throw IllegalArgumentException("Negative resulting resources")
        source.connection.use { c ->
            c.autoCommit = false
            var commitAttempted = false
            try {
                // Jugador fila is the common lock order for every misión and shop.
                val dbXp: Long
                val dbKamas: Long
                val dbInventory: String?
                c.prepareStatement("SELECT account,xp,kamas,objets FROM " + t.players + " WHERE id=? FOR UPDATE").use { s ->
                    s.setInt(1, m.player)
                    s.executeQuery().use { r ->
                        if (!r.next() || r.getInt(1) != m.account) throw IllegalStateException("Player ownership mismatch")
                        dbXp = r.getLong(2); dbKamas = r.getLong(3); dbInventory = r.getString(4)
                    }
                }
                val previous = receipt(c, m.player, m.key)
                if (previous != null) {
                    previous.replay = true
                    c.rollback()
                    return previous
                }
                c.prepareStatement("SELECT operation_key FROM " + t.receipts + " WHERE player_id=? AND pending_reconcile=1 LIMIT 1").use { s ->
                    s.setInt(1, m.player)
                    s.executeQuery().use { r -> if (r.next()) throw IllegalStateException("Previous operation must be reconciled first") }
                }
                if (dbXp != m.expectedXp || dbKamas != m.expectedKamas || !Objects.equals(dbInventory, m.expectedInventory)) throw IllegalStateException("Player snapshot changed")
                if (m.quest > 0) checkState(c, m)
                fault.hit("locked")
                for (item in m.items!!) writeItem(c, item)
                fault.hit("items")
                c.prepareStatement("UPDATE " + t.players + " SET xp=?,kamas=?,objets=? WHERE id=? AND account=?").use { s ->
                    s.setLong(1, xp); s.setLong(2, kamas); s.setString(3, inventory); s.setInt(4, m.player); s.setInt(5, m.account); one(s.executeUpdate())
                }
                if (m.quest > 0) {
                    val next = m.next!!
                    val state = JSON.writeValueAsString(next)
                    val sql = if (m.expectedRevision < 0) "INSERT INTO " + t.state + " (state_json,revision,cycle,native_row_id,player_id,quest_id) VALUES (?,?,?,?,?,?)" else "UPDATE " + t.state + " SET state_json=?,revision=?,cycle=?,native_row_id=? WHERE player_id=? AND quest_id=?"
                    c.prepareStatement(sql).use { s ->
                        s.setString(1, state); s.setLong(2, next.revision); s.setInt(3, next.cycle); s.setInt(4, m.nativeRowId); s.setInt(5, m.player); s.setInt(6, m.quest); one(s.executeUpdate())
                    }
                    writeNative(c, m)
                }
                fault.hit("state")
                val r = Receipt()
                r.player = m.player; r.quest = m.quest; r.key = m.key; r.pending = true; r.xp = xp; r.kamas = kamas; r.state = m.next; r.inventory = inventory; r.items = m.items
                c.prepareStatement("INSERT INTO " + t.receipts + " (player_id,operation_key,quest_id,receipt_json,pending_reconcile,created_at) VALUES (?,?,?,?,1,?)").use { s ->
                    s.setInt(1, m.player); s.setString(2, m.key); s.setInt(3, m.quest); s.setString(4, JSON.writeValueAsString(r)); s.setLong(5, System.currentTimeMillis()); one(s.executeUpdate())
                }
                fault.hit("receipt")
                commitAttempted = true
                c.commit()
                fault.hit("afterCommit")
                return r
            } catch (ex: Exception) {
                if (commitAttempted) throw OutcomeUnknown()
                try {
                    c.rollback()
                } catch (failedRollback: SQLException) {
                    throw OutcomeUnknown()
                }
                throw ex
            }
        }
    }

    @Throws(Exception::class)
    fun pending(player: Int): MutableList<Receipt> {
        val result = ArrayList<Receipt>()
        source.connection.use { c ->
            c.prepareStatement("SELECT receipt_json FROM " + t.receipts + " WHERE player_id=? AND pending_reconcile=1 ORDER BY created_at,operation_key").use { s ->
                s.setInt(1, player)
                s.executeQuery().use { r -> while (r.next()) result.add(JSON.readValue(r.getString(1), Receipt::class.java)) }
            }
        }
        return result
    }

    @Throws(Exception::class)
    fun load(player: Int, quest: Int): QuestFlow.State? {
        source.connection.use { c ->
            c.prepareStatement("SELECT state_json FROM " + t.state + " WHERE player_id=? AND quest_id=?").use { s ->
                s.setInt(1, player); s.setInt(2, quest)
                s.executeQuery().use { r -> return if (r.next()) JSON.readValue(r.getString(1), QuestFlow.State::class.java) else null }
            }
        }
    }

    @Throws(Exception::class)
    fun loadAll(player: Int): MutableMap<Int, Progress> {
        val result = LinkedHashMap<Int, Progress>()
        source.connection.use { c ->
            c.prepareStatement("SELECT quest_id,native_row_id,state_json FROM " + t.state + " WHERE player_id=? ORDER BY quest_id").use { s ->
                s.setInt(1, player)
                s.executeQuery().use { r ->
                    while (r.next()) {
                        val p = Progress()
                        p.nativeRowId = r.getInt(2)
                        p.state = JSON.readValue(r.getString(3), QuestFlow.State::class.java)
                        if (p.state!!.quest != r.getInt(1)) throw IllegalStateException("Stored quest identity mismatch")
                        result.put(r.getInt(1), p)
                    }
                }
            }
        }
        return result
    }

    /** Llamada only after the adapter has rebuilt memory AND verified its persisted guardar. */
    @Throws(SQLException::class)
    fun reconciled(player: Int, key: String) {
        source.connection.use { c ->
            c.prepareStatement("UPDATE " + t.receipts + " SET pending_reconcile=0 WHERE player_id=? AND operation_key=? AND pending_reconcile=1").use { s ->
                s.setInt(1, player); s.setString(2, key); one(s.executeUpdate())
            }
        }
    }

    @Throws(Exception::class)
    private fun receipt(c: Connection, player: Int, key: String?): Receipt? {
        c.prepareStatement("SELECT receipt_json,pending_reconcile FROM " + t.receipts + " WHERE player_id=? AND operation_key=?").use { s ->
            s.setInt(1, player); s.setString(2, key)
            s.executeQuery().use { r ->
                if (!r.next()) return null
                val out = JSON.readValue(r.getString(1), Receipt::class.java)
                out.pending = r.getBoolean(2)
                return out
            }
        }
    }

    @Throws(SQLException::class)
    private fun checkState(c: Connection, m: Mutation) {
        c.prepareStatement("SELECT revision,native_row_id FROM " + t.state + " WHERE player_id=? AND quest_id=? FOR UPDATE").use { s ->
            s.setInt(1, m.player); s.setInt(2, m.quest)
            s.executeQuery().use { r ->
                val exists = r.next()
                if (if (m.expectedRevision < 0) exists else (!exists || r.getLong(1) != m.expectedRevision || r.getInt(2) != m.nativeRowId)) throw IllegalStateException("Quest snapshot changed")
            }
        }
    }

    @Throws(SQLException::class)
    private fun writeNative(c: Connection, m: Mutation) {
        val exists: Boolean
        c.prepareStatement("SELECT quest,player FROM " + t.nativeQuests + " WHERE id=? FOR UPDATE").use { s ->
            s.setInt(1, m.nativeRowId)
            s.executeQuery().use { r ->
                exists = r.next()
                if (exists && (r.getInt(1) != m.quest || r.getInt(2) != m.player)) throw IllegalStateException("Native quest row collision")
            }
        }
        if ((m.expectedRevision < 0) == exists) throw IllegalStateException("Unexpected native quest row state")
        val sql = if (exists) "UPDATE " + t.nativeQuests + " SET quest=?,finish=?,player=?,stepsValidation=? WHERE id=?" else "INSERT INTO " + t.nativeQuests + " (quest,finish,player,stepsValidation,id) VALUES (?,?,?,?,?)"
        c.prepareStatement(sql).use { s ->
            s.setInt(1, m.quest); s.setInt(2, if (m.next!!.status == QuestFlow.Status.COMPLETE) 1 else 0); s.setInt(3, m.player); s.setString(4, m.nativeCompletedSteps); s.setInt(5, m.nativeRowId); one(s.executeUpdate())
        }
    }

    @Throws(SQLException::class)
    private fun writeItem(c: Connection, change: ItemChange) {
        val before = change.before
        val after = change.after
        val id = if (before != null) before.id else after!!.id
        c.prepareStatement("SELECT template,quantity,position,stats,puit,rarity,mimibiote FROM " + t.objects + " WHERE id=? FOR UPDATE").use { s ->
            s.setLong(1, id)
            s.executeQuery().use { r ->
                val exists = r.next()
                if (if (before == null) exists else !exists) throw IllegalStateException("Item identity collision or missing row")
                if (before != null && (r.getInt(1) != before.template || r.getInt(2) != before.quantity || r.getInt(3) != before.position || !Objects.equals(r.getString(4), before.stats) || r.getInt(5) != before.puit || r.getInt(6) != before.rarity || r.getInt(7) != before.mimibiote)) throw IllegalStateException("Item snapshot changed")
            }
        }
        if (after == null) {
            c.prepareStatement("DELETE FROM " + t.objects + " WHERE id=?").use { s -> s.setLong(1, id); one(s.executeUpdate()) }
        } else if (before != null) {
            c.prepareStatement("UPDATE " + t.objects + " SET quantity=? WHERE id=?").use { s -> s.setInt(1, after.quantity); s.setLong(2, id); one(s.executeUpdate()) }
        } else {
            c.prepareStatement("INSERT INTO " + t.objects + " (id,template,quantity,position,stats,puit,rarity,mimibiote) VALUES (?,?,?,?,?,?,?,?)").use { s ->
                s.setLong(1, id); s.setInt(2, after.template); s.setInt(3, after.quantity); s.setInt(4, after.position); s.setString(5, after.stats); s.setInt(6, after.puit); s.setInt(7, after.rarity); s.setInt(8, after.mimibiote); one(s.executeUpdate())
            }
        }
    }

    companion object {
        private val JSON = ObjectMapper()

        private fun validate(m: Mutation) {
            val key = m.key
            val items = m.items
            if (m.player <= 0 || m.account <= 0 || key == null || !key.matches(Regex("[A-Za-z0-9:._/-]{1,160}")) || m.expectedXp < 0 || m.expectedKamas < 0 || m.xpDelta < 0 || items == null || items.size > 1000 || m.expectedInventory == null) throw IllegalArgumentException("Invalid transaction")
            if (m.quest < 0 || m.quest == 0 && m.next != null) throw IllegalArgumentException("Invalid quest identity")
            val next = m.next
            if (m.quest > 0 && (m.nativeRowId <= 0 || next == null || next.quest != m.quest || next.cycle <= 0 || m.expectedRevision < -1 || next.revision != m.expectedRevision + 1)) throw IllegalArgumentException("Invalid next quest revision")
            if (m.nativeCompletedSteps == null || !m.nativeCompletedSteps!!.matches(Regex("[0-9;]*"))) throw IllegalArgumentException("Invalid native journal")
            val ids = HashSet<Long>()
            for (ch in items) {
                if (ch == null || ch.before == null && ch.after == null) throw IllegalArgumentException("Empty item change")
                for (i in Arrays.asList(ch.before, ch.after)) if (i != null) {
                    val follower = ch.before == null && i === ch.after && i.position == 24 && i.quantity == 1 && m.quest > 0 && next != null && next.status == QuestFlow.Status.COMPLETE && QuestFollowerTemplates.gfx(i.template) > 0
                    if (i.id <= 0 || i.template <= 0 || i.quantity <= 0 || i.position != -1 && !follower && !QuestCosmeticMutation.permits(m, ch, i) || i.stats == null) throw IllegalArgumentException("Invalid or equipped item")
                }
                val a = ch.before
                val b = ch.after
                if (!ids.add(if (a != null) a.id else b!!.id)) throw IllegalArgumentException("Duplicate item mutation")
                if (a != null && b != null && (a.id != b.id || a.template != b.template || a.puit != b.puit || a.rarity != b.rarity || a.mimibiote != b.mimibiote || a.stats != b.stats)) throw IllegalArgumentException("Item identity/effects cannot be rewritten by quest rewards")
            }
        }

        private fun inventoryAfter(m: Mutation): String {
            val ids = LinkedHashSet<Long>()
            for (part in m.expectedInventory!!.javaSplit("|")) {
                if (part.isEmpty()) continue
                val id = java.lang.Long.parseLong(part)
                if (id <= 0 || !ids.add(id)) throw IllegalArgumentException("Corrupt inventory IDs")
            }
            for (ch in m.items!!) {
                if (ch.before != null && !ids.contains(ch.before!!.id)) throw IllegalArgumentException("El objeto no pertenece a este personaje")
                if (ch.before == null && !ids.add(ch.after!!.id)) throw IllegalArgumentException("New GUID already owned")
                if (ch.after == null) ids.remove(ch.before!!.id)
            }
            val out = StringBuilder()
            for (id in ids) out.append(id).append('|')
            return out.toString()
        }

        private fun q(id: String?): String {
            if (id == null || !id.matches(Regex("[A-Za-z0-9_.]+"))) throw IllegalArgumentException("Invalid table identifier")
            return "`" + id + "`"
        }

        @Throws(SQLException::class)
        private fun one(n: Int) {
            if (n != 1) throw SQLException("Expected exactly one affected row")
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

