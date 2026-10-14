package feature.hdv

import javax.sql.DataSource
import java.sql.*
import java.util.*

/** One SQL commit for the acquired objeto, buyer debit, seller credit and receipt. */
class HdvSaleStore private constructor(
    private val source: DataSource,
    private val offers: String,
    private val banks: String,
    private val players: String,
    private val objects: String,
    private val receipts: String,
    private val templates: String?
) {
    constructor(source: DataSource, gameSchema: String?, loginSchema: String?) : this(
        source, table(gameSchema, "hdvs_items"), table(gameSchema, "banks"),
        table(loginSchema, "players"), table(loginSchema, "world.entity.objects"),
        table(gameSchema, "demonis_hdv_sales"), table(gameSchema, "item_template"))

    internal constructor(source: DataSource, offers: String, banks: String, players: String, objects: String, receipts: String) :
        this(source, offers, banks, players, objects, receipts, null)

    class Item {
        @JvmField var id: Long = 0
        @JvmField var template: Int = 0
        @JvmField var quantity: Int = 0
        @JvmField var position: Int = 0
        @JvmField var puit: Int = 0
        @JvmField var rarity: Int = 0
        @JvmField var mimibiote: Int = 0
        @JvmField var stats: String? = null
    }

    class Sale {
        @JvmField var key: String? = null
        @JvmField var name: String? = null
        @JvmField var inventoryBefore: String? = null
        @JvmField var inventoryAfter: String? = null
        @JvmField var buyer: Int = 0
        @JvmField var buyerAccount: Int = 0
        @JvmField var seller: Int = 0
        @JvmField var sellerAccount: Int = 0
        @JvmField var map: Int = 0
        @JvmField var price: Int = 0
        @JvmField var amount: Int = 0
        @JvmField var buyerBefore: Long = 0
        @JvmField var bankBefore: Long = 0
        @JvmField var offered: Item? = null
        @JvmField var stack: Item? = null
        @JvmField var itemType: Int = 0
        @JvmField var marketKind: String = "unknown"
        @JvmField var finalQuantity: Int = 0
        fun buyerAfter(): Long = Math.subtractExact(buyerBefore, price.toLong())
        fun bankAfter(): Long = if (sellerAccount < 0) 0 else Math.addExact(bankBefore, price.toLong())
    }

    class Page {
        @JvmField var coveredSince: Long = 0
        @JvmField var more: Boolean = false
        @JvmField val rows: MutableList<Row> = ArrayList()
        @JvmField var sales: Long = 0
        @JvmField var units: Long = 0
        @JvmField var kamas: Long = 0
    }

    class Row {
        @JvmField var template: Int = 0
        @JvmField var quantity: Int = 0
        @JvmField var proceeds: Long = 0
        @JvmField var date: Long = 0
        @JvmField var name: String? = null
    }

    fun interface Fault {
        @Throws(SQLException::class)
        fun at(point: String)
    }

    private val none = Fault { }

    @Throws(SQLException::class)
    fun settle(sale: Sale): Boolean = settle(sale, none)

    @Throws(SQLException::class)
    internal fun settle(v: Sale, fault: Fault): Boolean {
        validate(v)
        source.getConnection().use { c ->
            c.autoCommit = false
            try {
                if (confirmed(c, v)) { c.rollback(); return false }
                c.prepareStatement("SELECT ownerGuid,price,`count`,itemID,seller_player,sale_key FROM " + offers + " WHERE itemID=? AND map=? FOR UPDATE").use { p ->
                    p.setLong(1, v.offered!!.id); p.setInt(2, v.map)
                    p.executeQuery().use { r ->
                        require(r.next(), "Offer missing")
                        require(r.getInt(1) == v.sellerAccount && r.getInt(2) == v.price && r.getInt(3) == v.amount && r.getLong(4) == v.offered!!.id && r.getInt(5) == v.seller && r.getString(6) == v.key, "Offer changed")
                        require(!r.next(), "Duplicate offer identity")
                    }
                }
                c.prepareStatement("SELECT kamas,objets FROM " + players + " WHERE id=? AND account=? FOR UPDATE").use { p ->
                    p.setInt(1, v.buyer); p.setInt(2, v.buyerAccount)
                    p.executeQuery().use { r -> require(r.next() && r.getLong(1) == v.buyerBefore && r.getString(2) == v.inventoryBefore, "Buyer snapshot changed") }
                }
                if (v.sellerAccount >= 0) c.prepareStatement("SELECT kamas FROM " + banks + " WHERE id=? FOR UPDATE").use { p ->
                    p.setInt(1, v.sellerAccount); p.executeQuery().use { r -> require(r.next() && r.getLong(1) == v.bankBefore, "Bank snapshot changed") }
                }
                // Rechaza a newly published listing until the depositor's native
                // inventario guardar has completed. A deleted personaje has no inventario.
                if (v.seller > 0) c.prepareStatement("SELECT account,objets FROM " + players + " WHERE id=? FOR UPDATE").use { p ->
                    p.setInt(1, v.seller); p.executeQuery().use { r -> if (r.next()) {
                        require(r.getInt(1) == v.sellerAccount, "Depositor account mismatch")
                        require(!Arrays.asList(*r.getString(2).javaSplit("|").toTypedArray()).contains(v.offered!!.id.toString()), "Deposit not yet persisted")
                    } }
                }
                verifyItem(c, v.offered!!); if (v.stack != null) verifyItem(c, v.stack!!)
                fault.at("locked")
                if (v.stack == null) update(c, "UPDATE " + objects + " SET position=-1 WHERE id=?", v.offered!!.id)
                else { update(c, "UPDATE " + objects + " SET quantity=? WHERE id=?", v.finalQuantity, v.stack!!.id); update(c, "DELETE FROM " + objects + " WHERE id=?", v.offered!!.id) }
                update(c, "UPDATE " + players + " SET kamas=?,objets=? WHERE id=? AND account=?", v.buyerAfter(), v.inventoryAfter, v.buyer, v.buyerAccount)
                if (v.sellerAccount >= 0) update(c, "UPDATE " + banks + " SET kamas=? WHERE id=?", v.bankAfter(), v.sellerAccount)
                fault.at("paid")
                update(c, "DELETE FROM " + offers + " WHERE itemID=? AND sale_key=?", v.offered!!.id, v.key)
                c.prepareStatement("INSERT INTO " + receipts + " (sale_key,seller_player,seller_account,buyer_player,buyer_account,item_template,item_name,quantity,proceeds,buyer_after,bank_after,original_item,recipient_item,recipient_quantity,item_type,market_kind,item_stats) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").use { p ->
                    val fields = arrayOf<Any?>(v.key, v.seller, v.sellerAccount, v.buyer, v.buyerAccount, v.offered!!.template, v.name, v.offered!!.quantity, v.price, v.buyerAfter(), v.bankAfter(), v.offered!!.id, if (v.stack == null) v.offered!!.id else v.stack!!.id, v.finalQuantity, v.itemType, v.marketKind, v.offered!!.stats)
                    bind(p, *fields); require(p.executeUpdate() == 1, "Receipt not inserted")
                }
                fault.at("beforeCommit"); c.commit(); fault.at("afterCommit"); return true
            } catch (e: SQLException) { try { c.rollback() } catch (rollback: SQLException) { e.addSuppressed(rollback) }; throw e }
              catch (e: RuntimeException) { try { c.rollback() } catch (rollback: SQLException) { e.addSuppressed(rollback) }; throw e }
        }
    }

    @Throws(SQLException::class)
    fun confirmed(sale: Sale): Boolean {
        source.getConnection().use { c ->
            c.autoCommit = false
            try {
                // A plain SELECT could see no receipt while the first COMMIT is
                // still executing. Wait se its offer lock before deciding absence.
                c.prepareStatement("SELECT sale_key FROM " + offers + " WHERE sale_key=? FOR UPDATE").use { p ->
                    p.queryTimeout = 10; p.setString(1, sale.key); p.executeQuery().use { r -> while (r.next()) {} }
                }
                val result = confirmed(c, sale); c.rollback(); return result
            } catch (e: SQLException) { try { c.rollback() } catch (x: SQLException) { e.addSuppressed(x) }; throw e }
              catch (e: RuntimeException) { try { c.rollback() } catch (x: SQLException) { e.addSuppressed(x) }; throw e }
        }
    }

    @Throws(SQLException::class)
    private fun confirmed(c: Connection, v: Sale): Boolean {
        c.prepareStatement("SELECT seller_player,seller_account,buyer_player,buyer_account,item_template,quantity,proceeds,buyer_after,bank_after,original_item,recipient_item,recipient_quantity FROM " + receipts + " WHERE sale_key=?").use { p ->
            p.setString(1, v.key); p.executeQuery().use { r ->
                if (!r.next()) return false
                val expected = longArrayOf(v.seller.toLong(), v.sellerAccount.toLong(), v.buyer.toLong(), v.buyerAccount.toLong(), v.offered!!.template.toLong(), v.offered!!.quantity.toLong(), v.price.toLong(), v.buyerAfter(), v.bankAfter(), v.offered!!.id, if (v.stack == null) v.offered!!.id else v.stack!!.id, v.finalQuantity.toLong())
                for (i in expected.indices) require(r.getLong(i + 1) == expected[i], "Receipt identity conflict"); return true
            }
        }
    }

    @Throws(SQLException::class)
    private fun verifyItem(c: Connection, i: Item) {
        c.prepareStatement("SELECT template,quantity,position,stats,puit,rarity,mimibiote FROM " + objects + " WHERE id=? FOR UPDATE").use { p ->
            p.setLong(1, i.id); p.executeQuery().use { r ->
                require(r.next() && r.getInt(1) == i.template && r.getInt(2) == i.quantity && r.getInt(3) == i.position && r.getString(4) == i.stats && r.getInt(5) == i.puit && r.getInt(6) == i.rarity && r.getInt(7) == i.mimibiote, "Object snapshot changed")
            }
        }
    }

    @Throws(SQLException::class)
    fun page(player: Int, account: Int, page: Int): Page {
        if (player <= 0 || account <= 0 || page < 0 || page > 10000) throw IllegalArgumentException("Petición de historial inválida")
        val result = Page()
        source.getConnection().use { c -> c.prepareStatement("SELECT item_template,item_name,quantity,proceeds,sold_at FROM " + receipts + " WHERE seller_player=? AND seller_account=? ORDER BY sold_at DESC,sale_key DESC LIMIT 13 OFFSET ?").use { p ->
            p.setInt(1, player); p.setInt(2, account); p.setInt(3, page * 12)
            p.executeQuery().use { r -> while (r.next()) {
                if (result.rows.size == 12) { result.more = true; break }
                val row = Row(); row.template = r.getInt(1); row.name = r.getString(2); row.quantity = r.getInt(3); row.proceeds = r.getLong(4); row.date = r.getTimestamp(5, utc()).time; result.rows.add(row)
            } }
        } }
        return result
    }

    @Throws(SQLException::class)
    fun coveredSince(): Long {
        val meta = receipts.replace("demonis_hdv_sales", "demonis_hdv_history_meta")
        if (meta == receipts) throw SQLException("Coverage table unavailable in fixture")
        source.getConnection().use { c -> c.createStatement().use { s -> s.executeQuery("SELECT opened_at FROM " + meta + " WHERE id=1").use { r ->
            require(r.next(), "History coverage missing"); return r.getTimestamp(1, utc()).time
        } } }
    }

    @Throws(SQLException::class)
    fun filteredPage(player: Int, account: Int, page: Int, days: Int, type: Int, search: String?, until: Long): Page {
        if (player <= 0 || account <= 0 || page < 0 || page > 83 || type < 0 || type > 1000 || search == null || search.length > 64) throw IllegalArgumentException("Invalid filters")
        val since = periodStart(days, until); val result = Page()
        // Old receipts have no item_type. Resolve only that missing clasificación,
        // in read-only mode; never infer historical jets or market eligibility.
        val from = receipts + " r" + (if (templates == null) "" else " LEFT JOIN " + templates + " t ON t.id=r.item_template")
        val effectiveType = if (templates == null) "r.item_type" else "COALESCE(NULLIF(r.item_type,0),t.type)"
        val where = " WHERE r.seller_player=? AND r.seller_account=? AND r.sold_at>=? AND r.sold_at<? AND (?=0 OR " + effectiveType + "=?) AND LOCATE(?,r.item_name)>0"
        val args = arrayOf<Any?>(player, account, Timestamp(since), Timestamp(until), type, type, search)
        source.getConnection().use { c ->
            c.autoCommit = false
            try {
                c.prepareStatement("SELECT COUNT(*),COALESCE(SUM(r.quantity),0),COALESCE(SUM(r.proceeds),0) FROM " + from + where).use { p ->
                    p.queryTimeout = 5; bind(p, *args); p.executeQuery().use { r -> r.next(); result.sales = r.getLong(1); result.units = r.getLong(2); result.kamas = r.getLong(3) }
                }
                c.prepareStatement("SELECT r.item_template,r.item_name,r.quantity,r.proceeds,r.sold_at FROM " + from + where + " ORDER BY r.sold_at DESC,r.sale_key DESC LIMIT 13 OFFSET ?").use { p ->
                    p.queryTimeout = 5; bind(p, *args); p.setInt(8, page * 12); p.executeQuery().use { r -> while (r.next()) {
                        if (result.rows.size == Math.min(12, 1000 - page * 12)) { result.more = page < 83; break }
                        val row = Row(); row.template = r.getInt(1); row.name = r.getString(2); row.quantity = r.getInt(3); row.proceeds = r.getLong(4); row.date = r.getTimestamp(5, utc()).time; result.rows.add(row)
                    } }
                }
                c.rollback()
            } catch (e: SQLException) { c.rollback(); throw e }
              catch (e: RuntimeException) { c.rollback(); throw e }
        }
        return result
    }

    class Bucket {
        @JvmField var start: Long = 0
        @JvmField var units: Long = 0
        @JvmField var kamas: Long = 0
        @JvmField var last: Long = 0
        fun price(): Double = if (units == 0L) Double.NaN else kamas.toDouble() / units
    }

    class Market {
        @JvmField var since: Long = 0
        @JvmField var until: Long = 0
        @JvmField val buckets: MutableList<Bucket> = ArrayList()
    }

    @Throws(SQLException::class)
    fun market(template: Int, days: Int, automatic: Boolean, until: Long): Market {
        return market(template, days, if (automatic) 1 else 0, until)
    }

    /** 0: jugadores, 1: automatic stock, 2: both known fuentes. */
    @Throws(SQLException::class)
    fun market(template: Int, days: Int, origin: Int, until: Long): Market {
        if (template <= 0) throw IllegalArgumentException("Invalid template")
        if (origin < 0 || origin > 2) throw IllegalArgumentException("Invalid source")
        val result = Market(); result.since = periodStart(days, until); result.until = until
        val width = if (days == 1) 3600000L else 86400000L
        val sql = "SELECT FLOOR(TIMESTAMPDIFF(SECOND,'1970-01-01',sold_at)/?) AS bucket,SUM(quantity),SUM(proceeds),MAX(sold_at) FROM " + receipts +
                " WHERE item_template=? AND (market_kind='normal' OR (market_kind='pet' AND item_type=18)) AND " + (if (origin == 2) "(seller_account>0 OR seller_account=-1)" else if (origin == 1) "seller_account=-1" else "seller_account>0") + " AND sold_at>=? AND sold_at<? GROUP BY bucket ORDER BY bucket"
        source.getConnection().use { c -> c.prepareStatement(sql).use { p ->
            p.queryTimeout = 5; p.setLong(1, width / 1000); p.setInt(2, template); p.setTimestamp(3, Timestamp(result.since), utc()); p.setTimestamp(4, Timestamp(until), utc())
            p.executeQuery().use { r -> while (r.next()) { val b = Bucket(); b.start = r.getLong(1) * width; b.units = r.getLong(2); b.kamas = r.getLong(3); b.last = r.getTimestamp(4, utc()).time; result.buckets.add(b) } }
        } }
        return result
    }

    companion object {
        private fun table(schema: String?, name: String): String {
            if (schema == null || !schema.matches("[A-Za-z0-9_]+".toRegex())) throw IllegalArgumentException("Invalid schema")
            return "`" + schema + "`.`" + name + "`"
        }

        @JvmStatic
        fun periodStart(days: Int, until: Long): Long {
            if (days != 1 && days != 7 && days != 30) throw IllegalArgumentException("Invalid period")
            return Math.subtractExact(until, days * 86400000L)
        }

        private fun utc(): Calendar = Calendar.getInstance(TimeZone.getTimeZone("UTC"))

        @Throws(SQLException::class)
        private fun validate(v: Sale?) {
            require(v != null && v.key != null && v.key!!.matches("[a-fA-F0-9-]{36}".toRegex()) && v.buyer > 0 && v.buyerAccount > 0 && v.offered != null && v.offered!!.id > 0 && v.price > 0 && v.buyerBefore >= v.price, "Invalid settlement")
            v!!
            require(v.amount >= 1 && v.amount <= 3 && v.offered!!.quantity == if (v.amount == 1) 1 else if (v.amount == 2) 10 else 100, "Invalid lot quantity")
            require(v.name != null && v.name!!.length <= 255 && v.inventoryBefore != null && v.inventoryAfter != null, "Missing snapshot")
            require(v.seller >= 0 && v.sellerAccount != 0 && (v.sellerAccount > 0 || v.seller == 0), "Invalid seller")
            require(v.finalQuantity > 0 && v.finalQuantity < 100000 && v.finalQuantity == if (v.stack == null) v.offered!!.quantity else Math.min(99999, Math.addExact(v.stack!!.quantity, v.offered!!.quantity)), "Cantidad recibida inválida")
            val inventory = HashSet<Long>()
            try { for (id in v.inventoryBefore!!.javaSplit("|")) { if (id.isNotEmpty()) require(inventory.add(java.lang.Long.parseLong(id)), "Duplicate inventory entry") } } catch (e: NumberFormatException) { throw SQLException("Malformed inventory", e) }
            require(!inventory.contains(v.offered!!.id), "Offered object already owned")
            if (v.stack != null) require(v.stack!!.id != v.offered!!.id && inventory.contains(v.stack!!.id) && v.stack!!.template == v.offered!!.template && v.stack!!.position == -1, "Invalid stack ownership")
            require(v.inventoryAfter == if (v.stack == null) v.inventoryBefore + v.offered!!.id + "|" else v.inventoryBefore, "Invalid inventory publication")
            require(v.buyerAfter() >= 0 && v.bankAfter() >= 0, "Invalid final wallet")
        }

        @Throws(SQLException::class)
        private fun require(ok: Boolean, message: String) { if (!ok) throw SQLException(message) }

        @Throws(SQLException::class)
        private fun bind(p: PreparedStatement, vararg args: Any?) {
            for (i in args.indices) { if (args[i] is Timestamp) p.setTimestamp(i + 1, args[i] as Timestamp, utc()) else p.setObject(i + 1, args[i]) }
        }

        @Throws(SQLException::class)
        private fun update(c: Connection, sql: String, vararg args: Any?) {
            c.prepareStatement(sql).use { p -> bind(p, *args); require(p.executeUpdate() == 1, "Expected one affected row") }
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

