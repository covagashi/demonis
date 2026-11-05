package feature.donations

import java.sql.Connection
import java.sql.ResultSet
import java.sql.Types
import javax.sql.DataSource

/** [DonationStore] sobre `demonis_login.pippop_donations` (la BD de `accounts`). */
class SqlDonationStore(private val source: () -> DataSource) : DonationStore {

    fun createTable() = use { it.createStatement().use { s -> s.execute(CREATE) } }

    override fun insertIfAbsent(d: Donation): Boolean = use { c ->
        c.prepareStatement(
            "INSERT IGNORE INTO $TABLE (kofi_transaction_id, kofi_message_id, type, amount, currency, from_name, " +
                "account_id, points, status, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())",
        ).use { p ->
            p.setString(1, d.transactionId)
            p.setString(2, d.messageId)
            p.setString(3, d.type.take(32))
            p.setBigDecimal(4, d.amount)
            p.setString(5, d.currency.take(8))
            p.setString(6, d.fromName)
            if (d.accountId == null) p.setNull(7, Types.INTEGER) else p.setInt(7, d.accountId)
            p.setInt(8, d.points)
            p.setString(9, d.status)
            p.executeUpdate() == 1
        }
    }

    override fun find(transactionId: String): Donation? = use { c ->
        c.prepareStatement("SELECT * FROM $TABLE WHERE kofi_transaction_id = ?").use { p ->
            p.setString(1, transactionId)
            p.executeQuery().use { rs -> if (rs.next()) row(rs) else null }
        }
    }

    override fun transition(transactionId: String, from: String, to: String, accountId: Int?): Boolean = use { c ->
        val stamp = when (to) {
            DonationStatus.CREDITED -> ", credited_at = NOW()"
            DonationStatus.REFUNDED -> ", refunded_at = NOW()"
            else -> ""
        }
        val sql = if (accountId == null) {
            "UPDATE $TABLE SET status = ?$stamp WHERE kofi_transaction_id = ? AND status = ?"
        } else {
            "UPDATE $TABLE SET status = ?, account_id = ?$stamp WHERE kofi_transaction_id = ? AND status = ? AND account_id IS NULL"
        }
        c.prepareStatement(sql).use { p ->
            var i = 1
            p.setString(i++, to)
            if (accountId != null) p.setInt(i++, accountId)
            p.setString(i++, transactionId)
            p.setString(i, from)
            p.executeUpdate() == 1
        }
    }

    override fun markNotified(transactionIds: Collection<String>) {
        if (transactionIds.isEmpty()) return
        use { c ->
            c.prepareStatement("UPDATE $TABLE SET notified = 1 WHERE kofi_transaction_id = ?").use { p ->
                for (id in transactionIds) {
                    p.setString(1, id)
                    p.addBatch()
                }
                p.executeBatch()
            }
        }
    }

    override fun unnotified(accountId: Int): List<Donation> = use { c ->
        c.prepareStatement("SELECT * FROM $TABLE WHERE account_id = ? AND status = ? AND notified = 0").use { p ->
            p.setInt(1, accountId)
            p.setString(2, DonationStatus.CREDITED)
            p.executeQuery().use(::rows)
        }
    }

    override fun received(): List<Donation> = use { c ->
        c.prepareStatement("SELECT * FROM $TABLE WHERE status = ?").use { p ->
            p.setString(1, DonationStatus.RECEIVED)
            p.executeQuery().use(::rows)
        }
    }

    override fun accountByEmail(email: String): Int? = use { c ->
        c.prepareStatement("SELECT guid FROM accounts WHERE LOWER(TRIM(email)) = ? LIMIT 2").use { p ->
            p.setString(1, email.trim().lowercase())
            p.executeQuery().use { rs ->
                val ids = ArrayList<Int>()
                while (rs.next()) ids += rs.getInt(1)
                ids.singleOrNull()
            }
        }
    }

    override fun recent(limit: Int, status: String?, accountId: Int?, name: String?): List<Donation> = use { c ->
        val where = listOfNotNull(
            status?.let { "status = ?" },
            accountId?.let { "account_id = ?" },
            name?.let { "from_name LIKE ?" },
        ).joinToString(" AND ").ifEmpty { "1" }
        c.prepareStatement("SELECT * FROM $TABLE WHERE $where ORDER BY received_at DESC LIMIT ?").use { p ->
            var i = 1
            status?.let { p.setString(i++, it) }
            accountId?.let { p.setInt(i++, it) }
            name?.let { p.setString(i++, "%" + it.replace("%", "").replace("_", "") + "%") }
            p.setInt(i, limit)
            p.executeQuery().use(::rows)
        }
    }

    private fun <T> use(block: (Connection) -> T): T = source().connection.use(block)

    private fun rows(rs: ResultSet): List<Donation> {
        val out = ArrayList<Donation>()
        while (rs.next()) out += row(rs)
        return out
    }

    private fun row(rs: ResultSet) = Donation(
        transactionId = rs.getString("kofi_transaction_id"),
        messageId = rs.getString("kofi_message_id"),
        type = rs.getString("type"),
        amount = rs.getBigDecimal("amount"),
        currency = rs.getString("currency"),
        fromName = rs.getString("from_name"),
        accountId = rs.getInt("account_id").takeUnless { rs.wasNull() },
        points = rs.getInt("points"),
        status = rs.getString("status"),
        notified = rs.getBoolean("notified"),
        receivedAt = rs.getString("received_at")?.take(16),
    )

    companion object {
        const val TABLE = "pippop_donations"

        val CREATE = """
            CREATE TABLE IF NOT EXISTS $TABLE (
              `kofi_transaction_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
              `kofi_message_id` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
              `type` varchar(32) NOT NULL,
              `amount` decimal(10,2) DEFAULT NULL,
              `currency` varchar(8) NOT NULL,
              `from_name` varchar(64) NOT NULL DEFAULT '',
              `account_id` int(11) DEFAULT NULL,
              `points` int(11) NOT NULL DEFAULT 0,
              `status` varchar(16) NOT NULL,
              `notified` tinyint(1) NOT NULL DEFAULT 0,
              `received_at` datetime NOT NULL,
              `credited_at` datetime DEFAULT NULL,
              `refunded_at` datetime DEFAULT NULL,
              PRIMARY KEY (`kofi_transaction_id`),
              KEY `account_status` (`account_id`, `status`),
              KEY `status` (`status`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """.trimIndent()
    }
}
