// Port de upstream 1.8.102 (feature/runeshield/RuneShieldCreation.java, sprint S07).
package feature.runeshield

import feature.runeshield.RuneShieldTransaction.Outcome
import feature.runeshield.RuneShieldTransaction.expectOne
import feature.runeshield.RuneShieldTransaction.rollbackQuietly
import java.sql.Connection
import java.sql.SQLException
import java.util.UUID
import javax.sql.DataSource

/** Optional starter: player, owned item and receipt share ONE transaction.
 * Never publishes a Player/GameObject, retries a write or compensates a lost COMMIT. */
object RuneShieldCreation {
    fun interface InsertPlayer {
        @Throws(SQLException::class)
        fun insert(connection: Connection): Int
    }

    class Request(
        operation: UUID?, playerId: Int, accountId: Int, serverId: Int, name: String?,
        shield: RuneShieldTransaction.Row?, playerValues: List<String?>?,
    ) {
        @JvmField val operation: UUID
        @JvmField val playerId: Int
        @JvmField val accountId: Int
        @JvmField val serverId: Int
        @JvmField val shield: RuneShieldTransaction.Row
        @JvmField val name: String
        @JvmField val hash: String

        init {
            require(
                operation != null && operation.version() == 4 && playerId > 0 && accountId > 0 && serverId > 0 &&
                    name != null && name.isNotEmpty() && shield != null && shield.template == 19000 &&
                    shield.quantity == 1 && shield.position == -1 && shield.stats.isEmpty() &&
                    shield.state == "RS1|0|0|" && shield.rarity == 0 && shield.puit == 0 && shield.mimibiote == -1 &&
                    playerValues != null,
            ) { "Invalid runic starter request" }
            this.operation = operation
            this.playerId = playerId
            this.accountId = accountId
            this.serverId = serverId
            this.name = name
            this.shield = shield
            val fields = ArrayList<String>(
                listOf(
                    operation.toString(), "starter-1", playerId.toString(),
                    accountId.toString(), serverId.toString(), name, shield.id.toString(), shield.state,
                ),
            )
            // Objects.requireNonNull(field) del Java: un valor nulo lanza NullPointerException.
            for (value in playerValues) fields.add(java.util.Objects.requireNonNull<String>(value))
            hash = RuneShieldTransaction.sha256(fields)
        }
    }

    @Throws(SQLException::class)
    private fun receipt(c: Connection, r: Request): String? {
        c.prepareStatement("SELECT request_hash FROM demonis_rune_shield_creation_receipt WHERE operation=? FOR UPDATE").use { p ->
            p.setString(1, r.operation.toString())
            p.executeQuery().use { rows -> return if (rows.next()) rows.getString(1) else null }
        }
    }

    @Suppress("TooGenericExceptionCaught")
    @JvmStatic
    fun commit(source: DataSource, r: Request, insert: InsertPlayer): Outcome {
        // Los parámetros no nulos de Kotlin sustituyen a Objects.requireNonNull.
        var requested = false
        var rolledBack = false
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
                        rolledBack = true
                        return seen
                    }
                    c.prepareStatement("INSERT INTO demonis_rune_shield_creation_receipt(operation,request_hash,player_id,account_id,server_id,shield_id) VALUES(?,?,?,?,?,?)").use { p ->
                        p.setString(1, r.operation.toString())
                        p.setString(2, r.hash)
                        p.setInt(3, r.playerId)
                        p.setInt(4, r.accountId)
                        p.setInt(5, r.serverId)
                        p.setLong(6, r.shield.id)
                        expectOne(p.executeUpdate(), "Incomplete creation receipt")
                    }
                    expectOne(insert.insert(c), "Incomplete player creation")
                    c.prepareStatement("INSERT INTO `world.entity.objects`(id,template,quantity,position,stats,puit,rarity,mimibiote,rune_shield_state) VALUES(?,19000,1,-1,'',0,0,-1,?)").use { p ->
                        p.setLong(1, r.shield.id)
                        p.setString(2, r.shield.state)
                        expectOne(p.executeUpdate(), "Incomplete starter insert")
                    }
                    requested = true
                    c.commit()
                    return Outcome.COMMITTED
                } catch (failure: SQLException) {
                    if (rollbackQuietly(c, failure)) rolledBack = !requested
                    throw failure
                } catch (failure: RuntimeException) {
                    if (rollbackQuietly(c, failure)) rolledBack = !requested
                    throw failure
                }
            }
        } catch (ignoredFailure: SQLException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        } catch (ignoredFailure: RuntimeException) {
            // Se resuelve tras el try, igual que el catch(SQLException|RuntimeException) del Java.
        }
        witnessed?.let { return it }
        if (rolledBack) return Outcome.REFUSED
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
