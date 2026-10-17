// Port de upstream 1.8.102 (feature/runeshield/RuneShieldTransaction.java, sprint S07).
package feature.runeshield

import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.sql.Connection
import java.sql.ResultSet
import java.sql.SQLException
import java.util.Collections
import java.util.Locale
import java.util.Objects
import java.util.StringJoiner
import java.util.UUID
import java.util.regex.Pattern
import javax.sql.DataSource

/** Atomic object snapshots + durable operation receipt. Caller owns the existing
 * player/account locks and exclusive persistence fence. No pre-transaction flush,
 * automatic retry, compensation, or mutation of live GameObject instances. */
object RuneShieldTransaction {
    enum class Outcome { COMMITTED, REPLAYED, REFUSED, UNCERTAIN }

    class Row(
        id: Long, template: Int, quantity: Int, position: Int, stats: String?, state: String?,
        @JvmField val puit: Int, @JvmField val rarity: Int, @JvmField val mimibiote: Int,
    ) {
        @JvmField val id: Long
        @JvmField val template: Int
        @JvmField val quantity: Int
        @JvmField val position: Int
        @JvmField val stats: String
        @JvmField val state: String

        init {
            require(id > 0 && template > 0 && quantity >= 0 && stats != null && state != null) { "Invalid object snapshot" }
            this.id = id
            this.template = template
            this.quantity = quantity
            this.position = position
            this.stats = stats
            this.state = state
        }

        // Privados en Java; aquí públicos porque los usan Request y el objeto externo.
        fun identity(): Array<String> = arrayOf(id.toString(), template.toString(), quantity.toString(), position.toString(), stats, state, puit.toString(), rarity.toString(), mimibiote.toString())

        @Throws(SQLException::class)
        fun same(r: ResultSet): Boolean = id == r.getLong("id") && template == r.getInt("template") && quantity == r.getInt("quantity") && position == r.getInt("position") && sameStats(stats, r.getString("stats")) && state == r.getString("rune_shield_state") && puit == r.getInt("puit") && rarity == r.getInt("rarity") && mimibiote == r.getInt("mimibiote")
    }

    class Debit(rune: Row?, consumed: Int) {
        @JvmField val rune: Row
        @JvmField val consumed: Int

        init {
            require(rune != null && rune.position == -1 && consumed > 0 && consumed <= rune.quantity) { "Invalid rune debit" }
            this.rune = rune
            this.consumed = consumed
        }
    }

    class Request(operation: UUID?, shield: Row?, debits: List<Debit?>?, nextStats: String?, nextState: String?) {
        @JvmField val operation: UUID
        @JvmField val shield: Row
        @JvmField val rune: Row
        @JvmField val consumed: Int
        @JvmField val debits: List<Debit>
        @JvmField val nextStats: String
        @JvmField val nextState: String
        @JvmField val hash: String
        @JvmField val debitLedger: String

        constructor(operation: UUID?, shield: Row?, rune: Row?, consumed: Int, nextStats: String?, nextState: String?) :
            this(operation, shield, Collections.singletonList(Debit(rune, consumed)), nextStats, nextState)

        init {
            require(debits != null && debits.isNotEmpty() && debits.size <= 8) { "Select 1 to 8 rune piles" }
            val ids = HashSet<Long>()
            var total = 0
            val checked = ArrayList<Debit>()
            for (debit in debits) {
                require(debit != null && ids.add(debit.rune.id) && shield != null && debit.rune.id != shield.id) { "Duplicate or invalid rune pile" }
                total = Math.addExact(total, debit.consumed)
                checked.add(debit)
            }
            val rune = checked[0].rune
            val consumed = checked[0].consumed
            require(
                operation != null && operation.version() == 4 && shield != null && shield.id != rune.id &&
                    shield.template == RuneShieldConfig.TEMPLATE_ID && shield.quantity == 1 &&
                    (shield.position == -1 || shield.position == 15) && rune.position == -1 && consumed > 0 &&
                    consumed <= rune.quantity && nextStats != null && nextState != null &&
                    !sameStats(nextStats, shield.stats) && nextState != shield.state,
            ) { "Invalid atomic feed request" }
            val before = RuneShieldState.decode(shield.state)
            val after = RuneShieldState.decode(nextState)
            require(before.rarity == after.rarity && before.skin == after.skin && after.usedUnits > before.usedUnits) { "Rarity/skin change or non-progressing transaction" }
            this.operation = operation
            this.shield = shield
            this.rune = rune
            this.consumed = total
            this.debits = Collections.unmodifiableList(ArrayList(checked))
            this.nextStats = nextStats
            this.nextState = nextState
            val ledger = StringJoiner(";", "RD1|", "")
            for (debit in this.debits) ledger.add(debit.rune.id.toString() + "," + debit.rune.template + "," + debit.rune.quantity + "," + debit.consumed)
            this.debitLedger = ledger.toString()
            val fields = ArrayList<String>()
            fields.add(operation.toString())
            fields.addAll(shield.identity())
            fields.add(debits.size.toString())
            for (debit in this.debits) {
                fields.addAll(debit.rune.identity())
                fields.add(debit.consumed.toString())
            }
            Collections.addAll(fields, nextStats, nextState)
            hash = sha256(fields)
        }
    }

    /** SHA-256 de campos con prefijo de longitud (4 bytes), en hexadecimal. */
    @JvmStatic
    fun sha256(fields: List<String>): String {
        try {
            val digest = MessageDigest.getInstance("SHA-256")
            for (field in fields) {
                val bytes = field.toByteArray(StandardCharsets.UTF_8)
                digest.update(java.nio.ByteBuffer.allocate(4).putInt(bytes.size).array())
                digest.update(bytes)
            }
            val h = StringBuilder()
            for (b in digest.digest()) h.append(String.format(Locale.ROOT, "%02x", b.toInt() and 255))
            return h.toString()
        } catch (e: java.security.NoSuchAlgorithmException) {
            throw IllegalStateException(e)
        }
    }

    private val COMMA: Pattern = Pattern.compile(",")
    private val SCALAR = Regex("(?:6[e-f]|[7-9a-e][0-9a-f]|f[0-9a-f])#[0-9a-f]+#0#0#0d0\\+[0-9]+")

    // Native Stats may use HashMap or LinkedHashMap after load/publication.
    // Only scalar numeric bonuses commute: retain exact text/weapon sequence,
    // multiplicity and every value. Never accept changed quantities or state.
    @JvmStatic
    fun sameStats(a: String?, b: String?): Boolean {
        if (Objects.equals(a, b)) return true
        if (a == null || b == null) return false
        return statsIdentity(a) == statsIdentity(b)
    }

    private fun statsIdentity(value: String): List<String> {
        val scalars = ArrayList<String>()
        val ordered = ArrayList<String>()
        for (effect in COMMA.split(value, -1)) {
            if (effect.matches(SCALAR)) scalars.add(effect) else ordered.add(effect)
        }
        scalars.sort()
        ordered.add("--SCALARS--")
        ordered.addAll(scalars)
        return ordered
    }

    private const val RECEIPT = "SELECT request_hash FROM demonis_rune_shield_receipt WHERE operation=? FOR UPDATE"
    private const val OBJECT = "SELECT id,template,quantity,position,stats,rune_shield_state,puit,rarity,mimibiote FROM `world.entity.objects` WHERE id=? FOR UPDATE"

    /** Pide el rollback; si falla, lo adjunta como suprimida y devuelve false. */
    @JvmStatic
    fun rollbackQuietly(c: Connection, failure: Exception): Boolean {
        try {
            c.rollback()
            return true
        } catch (rollback: SQLException) {
            failure.addSuppressed(rollback)
            return false
        }
    }

    /** Equivale al `if(p.executeUpdate()!=1)throw new SQLException(...)` del Java. */
    @JvmStatic
    @Throws(SQLException::class)
    fun expectOne(updated: Int, message: String) {
        if (updated != 1) throw SQLException(message)
    }

    /** Cosmetic-only transaction, distinguished by RSK1 ledger and zero debit.
     * Absolute choice is idempotent at the caller; lost commit replies use the
     * same durable receipt protocol as feeding, never an automatic retry. */
    @Suppress("TooGenericExceptionCaught")
    @JvmStatic
    fun commitSkin(source: DataSource, operation: UUID?, shield: Row, nextState: String): Outcome {
        val before = RuneShieldState.decode(shield.state)
        val after = RuneShieldState.decode(nextState)
        require(
            operation != null && operation.version() == 4 && shield.template == 19000 && shield.quantity == 1 &&
                (shield.position == -1 || shield.position == 15) && before.rarity == after.rarity &&
                before.usedUnits == after.usedUnits && before.progress == after.progress &&
                before.skin != after.skin,
        ) { "Invalid cosmetic request" }
        val ledger = "RSK1|" + before.skin + "|" + after.skin
        val fields = ArrayList(shield.identity().asList())
        fields.add(operation.toString())
        fields.add(ledger)
        fields.add(nextState)
        val hash = sha256(fields)
        var commitRequested = false
        var knownRollback = false
        try {
            source.connection.use { c ->
                if (!c.autoCommit) return Outcome.REFUSED
                c.autoCommit = false
                try {
                    c.prepareStatement(RECEIPT).use { p ->
                        p.setString(1, operation.toString())
                        p.executeQuery().use { rs ->
                            if (rs.next()) {
                                val result = if (hash == rs.getString(1)) Outcome.REPLAYED else Outcome.UNCERTAIN
                                c.rollback()
                                return result
                            }
                        }
                    }
                    c.prepareStatement("INSERT INTO demonis_rune_shield_receipt(operation,request_hash,shield_id,rune_id,consumed,next_state,debit_ledger) VALUES(?,?,?,?,0,?,?)").use { p ->
                        p.setString(1, operation.toString())
                        p.setString(2, hash)
                        p.setLong(3, shield.id)
                        p.setLong(4, shield.id)
                        p.setString(5, nextState)
                        p.setString(6, ledger)
                        expectOne(p.executeUpdate(), "Cosmetic receipt missing")
                    }
                    c.prepareStatement(OBJECT).use { p ->
                        p.setLong(1, shield.id)
                        p.executeQuery().use { rs ->
                            if (!rs.next() || !shield.same(rs)) {
                                c.rollback()
                                knownRollback = true
                                return Outcome.REFUSED
                            }
                        }
                    }
                    c.prepareStatement("UPDATE `world.entity.objects` SET rune_shield_state=? WHERE id=?").use { p ->
                        p.setString(1, nextState)
                        p.setLong(2, shield.id)
                        expectOne(p.executeUpdate(), "Cosmetic update missing")
                    }
                    commitRequested = true
                    c.commit()
                    return Outcome.COMMITTED
                } catch (error: SQLException) {
                    if (rollbackQuietly(c, error)) knownRollback = !commitRequested
                    throw error
                } catch (error: RuntimeException) {
                    if (rollbackQuietly(c, error)) knownRollback = !commitRequested
                    throw error
                }
            }
        } catch (ignoredError: SQLException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        } catch (ignoredError: RuntimeException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        }
        if (knownRollback) return Outcome.REFUSED
        return reconcile(source, operation, hash)
    }

    /** Lectura bloqueante del recibo tras una respuesta perdida: solo el hash exacto confirma. */
    private fun reconcile(source: DataSource, operation: UUID, hash: String): Outcome {
        try {
            source.connection.use { c ->
                if (!c.autoCommit) return Outcome.UNCERTAIN
                c.autoCommit = false
                c.prepareStatement(RECEIPT).use { p ->
                    p.setString(1, operation.toString())
                    p.executeQuery().use { rs ->
                        val confirmed = rs.next() && hash == rs.getString(1)
                        c.rollback()
                        return if (confirmed) Outcome.COMMITTED else Outcome.UNCERTAIN
                    }
                }
            }
        } catch (ignoredUnavailable: SQLException) {
            return Outcome.UNCERTAIN
        } catch (ignoredUnavailable: RuntimeException) {
            return Outcome.UNCERTAIN
        }
    }

    @Throws(SQLException::class)
    private fun receipt(c: Connection, r: Request): String? {
        c.prepareStatement(RECEIPT).use { p ->
            p.setString(1, r.operation.toString())
            p.executeQuery().use { rs -> return if (rs.next()) rs.getString(1) else null }
        }
    }

    @Suppress("TooGenericExceptionCaught")
    @JvmStatic
    fun commit(source: DataSource, r: Request): Outcome {
        // Los parámetros no nulos de Kotlin sustituyen a Objects.requireNonNull.
        var commitRequested = false
        var knownRollback = false
        var witnessed: Outcome? = null
        try {
            source.connection.use { c ->
                if (!c.autoCommit) return Outcome.REFUSED
                c.autoCommit = false
                try {
                    val previous = receipt(c, r)
                    if (previous != null) {
                        val seen = if (previous == r.hash) Outcome.REPLAYED else Outcome.UNCERTAIN
                        witnessed = seen
                        c.rollback()
                        knownRollback = true
                        return seen
                    }
                    // Insert FIRST: a locking reconciliation read waits for this
                    // exact transaction. The receipt only becomes visible with
                    // both object changes; it is never committed separately.
                    c.prepareStatement("INSERT INTO demonis_rune_shield_receipt(operation,request_hash,shield_id,rune_id,consumed,next_state,debit_ledger) VALUES(?,?,?,?,?,?,?)").use { p ->
                        p.setString(1, r.operation.toString())
                        p.setString(2, r.hash)
                        p.setLong(3, r.shield.id)
                        p.setLong(4, r.rune.id)
                        p.setInt(5, r.consumed)
                        p.setString(6, r.nextState)
                        p.setString(7, r.debitLedger)
                        expectOne(p.executeUpdate(), "Incomplete receipt insert")
                    }
                    val rows = ArrayList<Row>()
                    rows.add(r.shield)
                    for (debit in r.debits) rows.add(debit.rune)
                    rows.sortBy { row -> row.id }
                    for (row in rows) {
                        c.prepareStatement(OBJECT).use { p ->
                            p.setLong(1, row.id)
                            p.executeQuery().use { rs ->
                                if (!rs.next() || !row.same(rs)) {
                                    c.rollback()
                                    knownRollback = true
                                    return Outcome.REFUSED
                                }
                            }
                        }
                    }
                    c.prepareStatement("UPDATE `world.entity.objects` SET stats=?,rune_shield_state=? WHERE id=?").use { p ->
                        p.setString(1, r.nextStats)
                        p.setString(2, r.nextState)
                        p.setLong(3, r.shield.id)
                        expectOne(p.executeUpdate(), "Incomplete shield update")
                    }
                    for (debit in r.debits) {
                        c.prepareStatement("UPDATE `world.entity.objects` SET quantity=? WHERE id=?").use { p ->
                            p.setInt(1, debit.rune.quantity - debit.consumed)
                            p.setLong(2, debit.rune.id)
                            expectOne(p.executeUpdate(), "Incomplete rune update")
                        }
                    }
                    commitRequested = true
                    c.commit()
                    return Outcome.COMMITTED
                } catch (e: SQLException) {
                    if (rollbackQuietly(c, e)) knownRollback = !commitRequested
                    throw e
                } catch (e: RuntimeException) {
                    if (rollbackQuietly(c, e)) knownRollback = !commitRequested
                    throw e
                }
            }
        } catch (ignoredFailed: SQLException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        } catch (ignoredFailed: RuntimeException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        }
        witnessed?.let { return it }
        if (knownRollback) return Outcome.REFUSED
        // A missing receipt after a lost COMMIT reply is NOT proof of
        // rollback. Freeze the objects rather than consume a second time.
        try {
            source.connection.use { c ->
                if (!c.autoCommit) return Outcome.UNCERTAIN
                c.autoCommit = false
                val saved = receipt(c, r)
                c.rollback()
                return if (r.hash == saved) Outcome.COMMITTED else Outcome.UNCERTAIN
            }
        } catch (ignoredUnavailable: SQLException) {
            return Outcome.UNCERTAIN
        } catch (ignoredUnavailable: RuntimeException) {
            return Outcome.UNCERTAIN
        }
    }
}
