package feature.league.ghost

import feature.league.GhostSnapshotRef
import java.util.concurrent.ConcurrentHashMap

/** Una fila de `pippop_ghost_snapshots`. */
data class GhostSnapshotRow(val playerId: Int, val version: Int, val accountId: Int, val hash: String, val payload: String)

/** Acceso a las filas; [SqlGhostSnapshots] lo implementa sobre la base y los tests en memoria. */
interface GhostSnapshotRows {
    fun latest(playerId: Int): GhostSnapshotRow?

    fun find(playerId: Int, version: Int): GhostSnapshotRow?

    fun insert(row: GhostSnapshotRow): Boolean

    fun versions(playerId: Int): List<Int>

    /** Versiones que cita el registro de combates de la temporada en curso (vacío si no hay registro). */
    fun protectedVersions(playerId: Int): Set<Int>

    fun delete(playerId: Int, versions: Collection<Int>)
}

/** Regla de poda: se conservan las [keep] versiones más altas y las protegidas. */
object GhostPrune {
    const val KEEP = 5

    fun toDelete(versions: Collection<Int>, keep: Int = KEEP, protected: Set<Int> = emptySet()): List<Int> {
        val kept = versions.sortedDescending().take(keep).toSet()
        return versions.filter { it !in kept && it !in protected }.sorted()
    }
}

/**
 * Guarda versiones de la instantánea solo cuando cambia el contenido. Recuerda en memoria el último
 * hash de cada personaje para no leer la base en cada guardado del personaje.
 */
class GhostSnapshotService(private val rows: GhostSnapshotRows, private val keep: Int = GhostPrune.KEEP) {

    private val last = ConcurrentHashMap<Int, Pair<Int, String>>()
    private val locks = ConcurrentHashMap<Int, Any>()

    fun save(snapshot: GhostSnapshot, accountId: Int): GhostSnapshotRef {
        val id = snapshot.playerId
        synchronized(locks.computeIfAbsent(id) { Any() }) {
            val payload = GhostSnapshotCodec.encode(snapshot)
            val hash = GhostSnapshotCodec.hash(payload)
            val previous = last[id] ?: rows.latest(id)?.let { (it.version to it.hash).also { p -> last[id] = p } }
            if (previous != null && previous.second == hash) return ref(snapshot, accountId, previous.first)
            val version = (previous?.first ?: 0) + 1
            rows.insert(GhostSnapshotRow(id, version, accountId, hash, payload))
            last[id] = version to hash
            prune(id)
            return ref(snapshot, accountId, version)
        }
    }

    fun latest(playerId: Int): GhostSnapshotRef? = rows.latest(playerId)?.let(::ref)

    fun load(playerId: Int, version: Int): GhostSnapshot? = rows.find(playerId, version)?.let { GhostSnapshotCodec.decode(it.payload) }

    fun prune(playerId: Int) {
        val doomed = GhostPrune.toDelete(rows.versions(playerId), keep, rows.protectedVersions(playerId))
        if (doomed.isNotEmpty()) rows.delete(playerId, doomed)
    }

    private fun ref(row: GhostSnapshotRow): GhostSnapshotRef = ref(GhostSnapshotCodec.decode(row.payload), row.accountId, row.version)

    private fun ref(s: GhostSnapshot, accountId: Int, version: Int) =
        GhostSnapshotRef(playerId = s.playerId, accountId = accountId, version = version, level = s.level, classId = s.classId, name = s.name)
}
