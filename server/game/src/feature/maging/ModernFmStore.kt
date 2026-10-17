package feature.maging

import javax.sql.DataSource
import java.sql.*
import java.util.*
import `object`.GameObject

/** One commit: native equipment resultado, exacto runa/firma quantities, bank and inventario, receipt. */
// Upstream 1.8.102 (ModernFmStore.java:20-27): mismo libro de transacción con un ledger aparte
// (modern_craft_receipts para la fabricación desde el banco); el constructor de 3 argumentos no cambia.
class ModernFmStore(ds: DataSource, login: String, game: String, ledger: String) {
    constructor(ds: DataSource, login: String, game: String) : this(ds, login, game, "modern_fm_receipts")


    class Row(o: GameObject) {
        @JvmField val id: Long = o.getGuid()
        @JvmField val template: Int = o.getTemplate().getId()
        @JvmField val quantity: Int = o.getQuantity()
        @JvmField val position: Int = o.getPosition()
        @JvmField val puit: Int = o.getPuit()
        @JvmField val rarity: Int = o.getRarity()
        @JvmField val mimibiote: Int = o.getMimibiote()
        @JvmField val stats: String = o.parseToSave() ?: ""

        @Throws(SQLException::class)
        fun matches(r: ResultSet): Boolean = r.getInt("template") == template && r.getInt("quantity") == quantity && r.getInt("position") == position && r.getInt("puit") == puit && r.getInt("rarity") == rarity && r.getInt("mimibiote") == mimibiote && stats == r.getString("stats")
    }

    class Change {
        @JvmField var player = 0
        @JvmField var account = 0
        @JvmField var key: String? = null
        @JvmField var beforeInventory: String? = null
        @JvmField var afterInventory: String? = null
        @JvmField var beforeBank: String? = null
        @JvmField var afterBank: String? = null
        @JvmField var beforeJobs: String? = null
        @JvmField var afterJobs: String? = null
        @JvmField var payload: String? = null
        @JvmField val before = TreeMap<Long, Row>()
        @JvmField val after = TreeMap<Long, Row>()
    }

    private val source: DataSource
    private val players: String
    private val banks: String
    private val objects: String
    private val receipts: String

    init {
        if (!login.matches(Regex("[A-Za-z0-9_]+")) || !game.matches(Regex("[A-Za-z0-9_]+"))) throw IllegalArgumentException("Schema")
        require(ledger == "modern_fm_receipts" || ledger == "modern_craft_receipts") { "Ledger" }
        source = ds
        players = "`$login`.`players`"
        objects = "`$login`.`world.entity.objects`"
        banks = "`$game`.`banks`"
        receipts = "`$game`.`$ledger`"
    }

    @Throws(SQLException::class)
    fun commit(v: Change) {
        source.connection.use { c ->
            c.autoCommit = false
            try {
                expect(c, players, "objets", v.player, v.beforeInventory); expect(c, players, "jobs", v.player, v.beforeJobs); expect(c, banks, "items", v.account, v.beforeBank)
                if (receipt(c, v.key, true) != null) throw SQLException("Intento ya registrado")
                val ids = TreeSet(v.before.keys); ids.addAll(v.after.keys)
                for (id in ids) {
                    c.prepareStatement("SELECT * FROM " + objects + " WHERE id=? FOR UPDATE").use { p ->
                        p.setLong(1, id); p.executeQuery().use { r ->
                            val row = v.before.get(id); val found = r.next(); if (if (row == null) found else (!found || !row.matches(r))) throw SQLException("Object snapshot changed")
                        }
                    }
                }
                for (id in ids) {
                    val row = v.after.get(id)
                    if (row == null) {
                        c.prepareStatement("DELETE FROM " + objects + " WHERE id=?").use { p -> p.setLong(1, id); p.executeUpdate() }
                    } else if (v.before.containsKey(id)) {
                        c.prepareStatement("UPDATE " + objects + " SET template=?,quantity=?,position=?,stats=?,puit=?,rarity=?,mimibiote=? WHERE id=?").use { p -> bind(p, row); if (p.executeUpdate() != 1) throw SQLException("Object update count") }
                    } else {
                        c.prepareStatement("INSERT INTO " + objects + " (template,quantity,position,stats,puit,rarity,mimibiote,id) VALUES (?,?,?,?,?,?,?,?)").use { p -> bind(p, row); if (p.executeUpdate() != 1) throw SQLException("Object insertion count") }
                    }
                }
                update(c, players, "objets", v.player, v.afterInventory); update(c, players, "jobs", v.player, v.afterJobs); update(c, banks, "items", v.account, v.afterBank)
                c.prepareStatement("INSERT INTO " + receipts + " (attempt_key,player_id,account_id,payload) VALUES (?,?,?,?)").use { p -> p.setString(1, v.key); p.setInt(2, v.player); p.setInt(3, v.account); p.setString(4, v.payload); p.executeUpdate() }
                c.commit()
            } catch (e: SQLException) {
                try {
                    c.rollback()
                } catch (ignored: SQLException) {
                }
                throw e
            } catch (e: RuntimeException) {
                try {
                    c.rollback()
                } catch (ignored: SQLException) {
                }
                throw e
            }
        }
    }

    /** Fresh FOR UPDATE waits se un uncertain previous commit, never blindly retries it. */
    @Throws(SQLException::class)
    fun resolve(key: String): String? {
        source.connection.use { c ->
            c.autoCommit = false
            try {
                val result = receipt(c, key, true); c.commit(); return result
            } catch (e: SQLException) {
                try {
                    c.rollback()
                } catch (ignored: SQLException) {
                }
                throw e
            }
        }
    }

    @Throws(SQLException::class)
    private fun receipt(c: Connection, key: String?, lock: Boolean): String? {
        c.prepareStatement("SELECT payload FROM " + receipts + " WHERE attempt_key=?" + (if (lock) " FOR UPDATE" else "")).use { p ->
            p.setString(1, key); p.executeQuery().use { r -> return if (r.next()) r.getString(1) else null }
        }
    }

    @Throws(SQLException::class)
    private fun expect(c: Connection, table: String, column: String, id: Int, expected: String?) {
        c.prepareStatement("SELECT " + column + " FROM " + table + " WHERE id=? FOR UPDATE").use { p ->
            p.setInt(1, id); p.executeQuery().use { r -> if (!r.next() || expected != r.getString(1)) throw SQLException("Owner snapshot changed") }
        }
    }

    @Throws(SQLException::class)
    private fun update(c: Connection, table: String, column: String, id: Int, value: String?) {
        c.prepareStatement("UPDATE " + table + " SET " + column + "=? WHERE id=?").use { p ->
            p.setString(1, value); p.setInt(2, id); if (p.executeUpdate() != 1) throw SQLException("Owner update count")
        }
    }

    @Throws(SQLException::class)
    private fun bind(p: PreparedStatement, r: Row) {
        p.setInt(1, r.template); p.setInt(2, r.quantity); p.setInt(3, r.position); p.setString(4, r.stats); p.setInt(5, r.puit); p.setInt(6, r.rarity); p.setInt(7, r.mimibiote); p.setLong(8, r.id)
    }
}
