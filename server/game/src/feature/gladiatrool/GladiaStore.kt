/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaStore.java
Descripción: Transacciones atomiques y recibidos liés al contenido de la requête.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / cuenta y servidor / ninguna création SQL automático.
*/
package feature.gladiatrool

import com.fasterxml.jackson.databind.ObjectMapper
import javax.sql.DataSource
import java.sql.*
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.*

class GladiaStore {
    private val source: DataSource
    private val prefix: String

    constructor(source: DataSource) : this(source, "demonis_gladia")

    constructor(source: DataSource, prefix: String) {
        this.source = Objects.requireNonNull(source)
        if (prefix != "demonis_gladia" && !prefix.matches("demonis_test_gladia1854_[0-9]+".toRegex())) throw IllegalArgumentException("Prefijo SQL no autorizado")
        this.prefix = prefix
    }

    private fun sql(query: String): String = query.replace("demonis_gladia", prefix)

    fun interface Mutation {
        @Throws(Exception::class)
        fun apply(c: Connection, account: GladiaState)
    }

    class Conflict(message: String) : Exception(message)
    class Uncertain(cause: Exception) : Exception("Resultado SQL incierto : reconciliar el recibo antes de cualquier nueva operación", cause)

    class Result {
        @JvmField var state: GladiaState? = null
        @JvmField var duplicate = false
        @JvmField var committedRevision: Long = 0
    }

    @Throws(Exception::class)
    fun read(server: Int, account: Int): GladiaState {
        checkIdentity(server, account)
        source.connection.use { c ->
            c.prepareStatement(sql("SELECT state_json FROM demonis_gladia_accounts WHERE server_id=? AND account_id=?")).use { p ->
                p.setInt(1, server)
                p.setInt(2, account)
                p.executeQuery().use { r ->
                    return if (r.next()) decode(r.getString(1)) else GladiaState()
                }
            }
        }
    }

    @Throws(Exception::class)
    fun execute(server: Int, account: Int, request: String?, payload: String?, expectedRevision: Long, mutation: Mutation): Result {
        checkIdentity(server, account)
        if (request == null || !request.matches("[A-Za-z0-9_-]{8,80}".toRegex()) || payload == null || payload.length > 4096 || expectedRevision < 0) throw Conflict("Petición Gladiatrool inválida")
        val hash = digest(payload)
        var committing = false
        source.connection.use { c ->
            c.autoCommit = false
            c.transactionIsolation = Connection.TRANSACTION_READ_COMMITTED
            try {
                // El upsert toma el cerrojo exclusivo desde el salida : INSERTA IGNORA prendrait
                // de verrous partagés concurrents luego incompatibles con FOR UPDATE.
                c.prepareStatement(sql("INSERT INTO demonis_gladia_accounts(server_id,account_id,revision,state_json) VALUES(?,?,0,?) ON DUPLICATE KEY UPDATE account_id=VALUES(account_id)")).use { p ->
                    p.setInt(1, server)
                    p.setInt(2, account)
                    p.setString(3, encode(GladiaState()))
                    p.executeUpdate()
                }
                var state: GladiaState
                c.prepareStatement(sql("SELECT revision,state_json FROM demonis_gladia_accounts WHERE server_id=? AND account_id=? FOR UPDATE")).use { p ->
                    p.setInt(1, server)
                    p.setInt(2, account)
                    p.executeQuery().use { r ->
                        if (!r.next()) throw SQLException("Cuenta Gladiatrool ausente")
                        state = decode(r.getString(2))
                        if (state.revision != r.getLong(1)) throw SQLException("Revisión JSON/SQL incoherente")
                    }
                }
                val receipt = receipt(c, server, account, request, hash)
                if (receipt != null) {
                    c.rollback()
                    return result(state, true, receipt)
                }
                if (state.revision != expectedRevision) throw Conflict("Vista obsoleta : actualiza antes de reintentar")
                mutation.apply(c, state)
                state.revision = Math.addExact(state.revision, 1)
                state.updatedAt = System.currentTimeMillis()
                c.prepareStatement(sql("UPDATE demonis_gladia_accounts SET revision=?,state_json=? WHERE server_id=? AND account_id=? AND revision=?")).use { p ->
                    p.setLong(1, state.revision)
                    p.setString(2, encode(state))
                    p.setInt(3, server)
                    p.setInt(4, account)
                    p.setLong(5, expectedRevision)
                    if (p.executeUpdate() != 1) throw Conflict("Revisión concurrente")
                }
                c.prepareStatement(sql("INSERT INTO demonis_gladia_receipts(server_id,account_id,request_id,payload_sha,revision,created_at) VALUES(?,?,?,?,?,?)")).use { p ->
                    p.setInt(1, server)
                    p.setInt(2, account)
                    p.setString(3, request)
                    p.setString(4, hash)
                    p.setLong(5, state.revision)
                    p.setLong(6, state.updatedAt)
                    p.executeUpdate()
                }
                committing = true
                c.commit()
                return result(state, false, state.revision)
            } catch (failure: Exception) {
                if (!committing) {
                    try {
                        c.rollback()
                    } catch (rollback: SQLException) {
                        failure.addSuppressed(rollback)
                    }
                    throw failure
                }
                // Nunca e rejouer una gasto cuando la respuesta del commit se es perdida.
                // Liberar esta conexión antes de réclamer el mismo cerrojo sobria una otro.
                try {
                    c.close()
                } catch (close: SQLException) {
                    failure.addSuppressed(close)
                }
                try {
                    val confirmed = confirm(server, account, request, payload)
                    if (confirmed != null) return confirmed
                } catch (unavailable: Exception) {
                    failure.addSuppressed(unavailable)
                }
                throw Uncertain(failure)
            }
        }
    }

    @Throws(Exception::class)
    fun confirm(server: Int, account: Int, request: String?, payload: String?): Result? {
        checkIdentity(server, account)
        if (request == null || !request.matches("[A-Za-z0-9_-]{8,80}".toRegex()) || payload == null || payload.length > 4096) throw Conflict("Confirmación inválida")
        source.connection.use { c ->
            c.autoCommit = false
            c.transactionIsolation = Connection.TRANSACTION_REPEATABLE_READ
            try {
                // Lectura verrouillante : una absence de recibido no es concluante que después
                // résolution de toda transacción encore en patios sobria este agrégat.
                var state: GladiaState
                c.prepareStatement(sql("SELECT state_json FROM demonis_gladia_accounts WHERE server_id=? AND account_id=? FOR UPDATE")).use { p ->
                    p.setInt(1, server)
                    p.setInt(2, account)
                    p.executeQuery().use { r ->
                        if (!r.next()) return null
                        state = decode(r.getString(1))
                    }
                }
                val receipt = receipt(c, server, account, request, digest(payload))
                return if (receipt == null) null else result(state, true, receipt)
            } finally {
                c.rollback()
            }
        }
    }

    @Throws(Exception::class)
    private fun receipt(c: Connection, server: Int, account: Int, request: String?, hash: String): Long? {
        c.prepareStatement(sql("SELECT payload_sha,revision FROM demonis_gladia_receipts WHERE server_id=? AND account_id=? AND request_id=?")).use { p ->
            p.setInt(1, server)
            p.setInt(2, account)
            p.setString(3, request)
            p.executeQuery().use { r ->
                if (!r.next()) return null
                if (hash != r.getString(1)) throw Conflict("Identificador de consulta reutilizado con otro contenido")
                return r.getLong(2)
            }
        }
    }

    @Throws(Exception::class)
    fun validateSchema() {
        source.connection.use { c ->
            c.createStatement().use { p ->
                p.executeQuery(sql("SELECT schema_version FROM demonis_gladia_schema WHERE singleton=1")).use { r ->
                    if (!r.next() || r.getInt(1) != 1) throw SQLException("Migración Gladiatrool ausente o incompatible")
                }
                c.prepareStatement(sql("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND ENGINE='InnoDB' AND TABLE_NAME IN ('demonis_gladia_accounts','demonis_gladia_receipts','demonis_gladia_schema')")).use { q ->
                    q.executeQuery().use { r ->
                        if (!r.next() || r.getInt(1) != 3) throw SQLException("Stockage Gladiatrool non transactionnel")
                    }
                }
            }
        }
    }

    companion object {
        private val JSON = ObjectMapper()

        @JvmStatic
        @Throws(Exception::class)
        fun encode(value: GladiaState): String {
            value.validate()
            return JSON.writeValueAsString(value)
        }

        @JvmStatic
        @Throws(Exception::class)
        fun decode(value: String): GladiaState {
            val s = JSON.readValue(value, GladiaState::class.java)
            s.validate()
            return s
        }

        @JvmStatic
        @Throws(Exception::class)
        fun copy(value: GladiaState): GladiaState = decode(encode(value))

        @Throws(Exception::class)
        private fun digest(value: String): String {
            val b = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(StandardCharsets.UTF_8))
            val s = StringBuilder()
            for (v in b) s.append(java.lang.String.format(Locale.ROOT, "%02x", v.toInt() and 255))
            return s.toString()
        }

        private fun result(state: GladiaState, duplicate: Boolean, revision: Long): Result {
            val r = Result()
            r.state = state
            r.duplicate = duplicate
            r.committedRevision = revision
            return r
        }

        private fun checkIdentity(server: Int, account: Int) {
            if (server < 1 || account < 1) throw IllegalArgumentException("Identidad cuenta/servidor inválida")
        }
    }
}
