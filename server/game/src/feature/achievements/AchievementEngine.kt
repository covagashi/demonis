package feature.achievements

import javax.sql.DataSource
import java.sql.*
import java.util.*
import feature.achievements.AchievementCatalog.*

/** Central evaluator. Evento receipt, progress and completion share one transacción. */
class AchievementEngine(private val source: DataSource, @JvmField val catalog: AchievementCatalog) {
    enum class State { NOT_STARTED, IN_PROGRESS, COMPLETED, CLAIMED }

    class OutboxOwnerException(reason: String) : SQLException(reason, "23000")

    class Event(id: String?, type: String?, target: Int, amount: Long, map: Int) {
        @JvmField val id: String
        @JvmField val type: String
        @JvmField val target: Int
        @JvmField val amount: Long
        @JvmField val map: Int

        init {
            if (id == null || id.length > 120 || id.isEmpty() || type == null || !AchievementCatalog.TYPES.contains(type) || amount < 0 || target < 0 || "META" == type) throw IllegalArgumentException("event")
            this.id = id; this.type = type; this.target = target; this.amount = amount; this.map = map
        }
    }

    class Progress internal constructor(@JvmField val id: Int) {
        @JvmField var state: State = State.NOT_STARTED
        @JvmField val values: MutableMap<String, Long> = LinkedHashMap()
    }

    private class Snapshot {
        val values = HashMap<String, Long>()
        val completed = HashMap<String, Boolean>()
    }

    init {
        catalog.validate()
    }

    private fun read(c: Connection, character: Int, account: Int): Snapshot {
        val result = Snapshot()
        c.prepareStatement("SELECT owner_key,achievement_id,objective_key,value_count FROM demonis_achievement_progress WHERE owner_key IN (?,?)").use { s ->
            s.setString(1, "C:" + character); s.setString(2, "A:" + account); s.executeQuery().use { r -> while (r.next()) result.values.put(r.getString(1) + "/" + r.getInt(2) + "/" + r.getString(3), r.getLong(4)) }
        }
        c.prepareStatement("SELECT owner_key,achievement_id,claimed_at FROM demonis_achievement_completion WHERE owner_key IN (?,?)").use { s ->
            s.setString(1, "C:" + character); s.setString(2, "A:" + account); s.executeQuery().use { r -> while (r.next()) result.completed.put(r.getString(1) + "/" + r.getInt(2), r.getTimestamp(3) != null) }
        }
        return result
    }

    @Throws(SQLException::class)
    fun accept(character: Int, account: Int, events: List<Event>): List<Int> {
        if (character <= 0 || account <= 0) throw IllegalArgumentException("actor")
        val completed = ArrayList<Int>()
        source.getConnection().use { c ->
            c.autoCommit = false
            try {
                lock(c, "A:" + account); lock(c, "C:" + character)
                // Mundo only contains loaded personajes. Persisted ownership is authoritative,
                // and is held until the evento/progress transacción commits.
                c.prepareStatement("SELECT account FROM players WHERE id=? FOR UPDATE").use { s ->
                    s.setInt(1, character); s.executeQuery().use { r ->
                        if (!r.next()) throw OutboxOwnerException("character no longer exists")
                        if (r.getInt(1) != account) throw OutboxOwnerException("character/account association changed")
                    }
                }
                val state = read(c, character, account)
                for (e in events) for (scope in Arrays.asList("ACCOUNT", "CHARACTER")) {
                    val own = if ("ACCOUNT" == scope) "A:" + account else "C:" + character
                    val matching = ArrayList<Definition>()
                    for (d in catalog.entries) if (d.enabled && d.scope == scope && !state.completed.containsKey(own + "/" + d.id) && d.objectives.any { o -> matches(o, e) }) matching.add(d)
                    if (matching.isEmpty()) continue
                    val absolute = isAbsolute(e.type)
                    if (!absolute) {
                        val inserted = c.prepareStatement("INSERT IGNORE INTO demonis_achievement_event(owner_key,event_key) VALUES (?,?)").use { s ->
                            s.setString(1, own); s.setString(2, e.id + ":" + e.type + ":" + e.target); s.executeUpdate()
                        }
                        if (inserted == 0) continue
                    }
                    for (d in matching) for (o in d.objectives) if (matches(o, e)) {
                        val key = own + "/" + d.id + "/" + o.key; val old = state.values.getOrDefault(key, 0L)
                        val next = Math.min(o.count.toLong(), if (absolute) Math.max(old, e.amount) else old + Math.min(o.count.toLong(), e.amount))
                        if (next == old) continue
                        c.prepareStatement("INSERT INTO demonis_achievement_progress(owner_key,achievement_id,objective_key,value_count) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE value_count=VALUES(value_count)").use { s ->
                            s.setString(1, own); s.setInt(2, d.id); s.setString(3, o.key); s.setLong(4, next); s.executeUpdate(); state.values.put(key, next)
                        }
                    }
                }
                var changed: Boolean
                do {
                    changed = false
                    for (d in catalog.entries) if (d.enabled) {
                        val own = owner(d, character, account); val key = own + "/" + d.id
                        if (state.completed.containsKey(key)) continue
                        var ready = true
                        for (o in d.objectives) { val value = if ("META" == o.type) (if (state.completed.containsKey(own + "/" + o.target)) 1L else 0L) else state.values.getOrDefault(key + "/" + o.key, 0L); if (value < o.count) { ready = false; break } }
                        if (ready) c.prepareStatement("INSERT INTO demonis_achievement_completion(owner_key,achievement_id,completed_at) VALUES (?,?,CURRENT_TIMESTAMP(3))").use { s ->
                            s.setString(1, own); s.setInt(2, d.id); s.executeUpdate(); state.completed.put(key, false); completed.add(d.id); changed = true
                        }
                    }
                } while (changed)
                c.commit()
            } catch (e: Exception) { c.rollback(); if (e is SQLException) throw e; throw SQLException("achievement event rejected", e) }
        }
        return completed
    }

    @Throws(SQLException::class)
    fun progress(character: Int, account: Int): List<Progress> {
        val result = ArrayList<Progress>()
        source.getConnection().use { c ->
            val state = read(c, character, account)
            for (d in catalog.entries) if (d.enabled) {
                val own = owner(d, character, account); val key = own + "/" + d.id; val p = Progress(d.id)
                for (o in d.objectives) { val v = if ("META" == o.type) (if (state.completed.containsKey(own + "/" + o.target)) 1L else 0L) else state.values.getOrDefault(key + "/" + o.key, 0L); p.values.put(o.key!!, v); if (v > 0) p.state = State.IN_PROGRESS }
                if (state.completed.containsKey(key)) p.state = if (state.completed.get(key)!!) State.CLAIMED else State.COMPLETED
                result.add(p)
            }
        }
        return result
    }

    /** Atomic credit. Jugador guardar and runtime reconciliation are handled by the server adapter. */
    @Throws(SQLException::class)
    fun credit(character: Int, account: Int, id: Int, expectedXp: Long, expectedKamas: Long, expectedLevel: Int): Boolean {
        val d = catalog.get(id); if (d == null || !d.enabled) throw IllegalArgumentException("disabled/unknown achievement")
        val xp = Math.addExact(expectedXp, d.reward!!.xp); val kamas = Math.addExact(expectedKamas, d.reward!!.kamas); val own = owner(d, character, account)
        source.getConnection().use { c ->
            c.autoCommit = false
            try {
                c.prepareStatement("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='players'").use { s -> s.executeQuery().use { r ->
                    if (!r.next() || !"InnoDB".equals(r.getString(1), ignoreCase = true)) throw SQLException("jugadores no transaccionales; recompensa rechazada")
                } }
                lock(c, own)
                c.prepareStatement("SELECT claimed_at FROM demonis_achievement_completion WHERE owner_key=? AND achievement_id=? FOR UPDATE").use { s ->
                    s.setString(1, own); s.setInt(2, id); s.executeQuery().use { r -> if (!r.next()) throw SQLException("no completado"); if (r.getTimestamp(1) != null) { c.rollback(); return false } }
                }
                c.prepareStatement("SELECT xp,kamas,level,account FROM players WHERE id=? FOR UPDATE").use { s ->
                    s.setInt(1, character); s.executeQuery().use { r -> if (!r.next() || r.getLong(1) != expectedXp || r.getLong(2) != expectedKamas || r.getInt(3) != expectedLevel || r.getInt(4) != account) throw SQLException("player save mismatch") }
                }
                c.prepareStatement("UPDATE players SET xp=?,kamas=? WHERE id=?").use { s -> s.setLong(1, xp); s.setLong(2, kamas); s.setInt(3, character); s.executeUpdate() }
                c.prepareStatement("INSERT INTO demonis_achievement_reward(owner_key,achievement_id,character_id,xp,kamas,pending_reconcile) VALUES (?,?,?,?,?,1)").use { s ->
                    s.setString(1, own); s.setInt(2, id); s.setInt(3, character); s.setLong(4, d.reward!!.xp); s.setLong(5, d.reward!!.kamas); s.executeUpdate()
                }
                c.prepareStatement("UPDATE demonis_achievement_completion SET claimed_at=CURRENT_TIMESTAMP(3) WHERE owner_key=? AND achievement_id=?").use { s -> s.setString(1, own); s.setInt(2, id); s.executeUpdate() }
                c.commit(); return true
            } catch (e: Exception) { c.rollback(); if (e is SQLException) throw e; throw SQLException("reward rejected", e) }
        }
    }

    companion object {
        internal fun owner(d: Definition, character: Int, account: Int): String {
            if (character <= 0 || account <= 0) throw IllegalArgumentException("owner")
            return if ("ACCOUNT" == d.scope) "A:" + account else "C:" + character
        }

        @Throws(SQLException::class)
        internal fun lock(c: Connection, key: String) {
            // Un upsert takes una exclusiva fila lock immediately. INSERTA IGNORA + FOR UPDATE
            // would mejora concurrent shared duplicate-clave locks and can deadlock.
            c.prepareStatement("INSERT INTO demonis_achievement_owner(owner_key) VALUES (?) ON DUPLICATE KEY UPDATE owner_key=VALUES(owner_key)").use { s -> s.setString(1, key); s.executeUpdate() }
            c.prepareStatement("SELECT owner_key FROM demonis_achievement_owner WHERE owner_key=? FOR UPDATE").use { s -> s.setString(1, key); s.executeQuery().use { r -> if (!r.next()) throw SQLException("owner missing") } }
        }

        internal fun isAbsolute(type: String): Boolean = Arrays.asList("LEVEL", "PRESTIGE", "JOB", "QUEST", "EXPLORE").contains(type)

        internal fun matches(o: Objective, e: Event): Boolean = o.type == e.type && o.target == e.target && (o.mapIds.isEmpty() || o.mapIds.contains(e.map))
    }
}
