package feature.frigost.quests

import java.util.*
import java.util.concurrent.*
import java.util.concurrent.locks.*

/**
 * Short SQL/objeto reconciliation fence, not a game-tick lock. Native objeto
 * writers acquire a shared lease; a quest commit acquires the exclusive lease.
 * Jugador monitor must be acquired BEFORE the exclusiva lease, never inside a
 * native objeto writer. No network paquete, ID asignación or diálogo waits here.
 */
object QuestPersistenceFence {
    private val LOCK = ReentrantReadWriteLock(true)
    private val UNSAFE = ConcurrentHashMap.newKeySet<Int>()
    private val BLOCKED = ConcurrentHashMap.newKeySet<Long>()
    private val RETIRED = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap<Any, Boolean>()))
    private val RECONCILING = ThreadLocal.withInitial { false }

    class Lease(lock: Lock) : AutoCloseable {
        private val lock: Lock = lock
        private var closed = false

        init {
            lock.lock()
        }

        override fun close() {
            if (!closed) {
                closed = true
                lock.unlock()
            }
        }
    }

    @JvmStatic
    fun nativeWrite(): Lease = Lease(LOCK.readLock())

    @JvmStatic
    fun exclusive(): Lease = Lease(LOCK.writeLock())

    @JvmStatic
    fun objectAllowed(id: Long, instance: Any): Boolean = !BLOCKED.contains(id) && !RETIRED.contains(instance)

    @JvmStatic
    fun deleteAllowed(id: Long): Boolean = !BLOCKED.contains(id)

    @JvmStatic
    fun allowSave(player: Int): Boolean = !UNSAFE.contains(player) || RECONCILING.get()

    @JvmStatic
    fun unsafe(player: Int): Boolean = UNSAFE.contains(player)

    @JvmStatic
    fun assertExclusive() {
        requireExclusive()
    }

    @JvmStatic
    fun begin(player: Int, ids: Collection<Long>) {
        requireExclusive()
        UNSAFE.add(player)
        BLOCKED.addAll(ids)
    }

    @JvmStatic
    fun retire(old: Any?) {
        requireExclusive()
        if (old != null) RETIRED.add(old)
    }

    @JvmStatic
    fun end(player: Int, ids: Collection<Long>) {
        requireExclusive()
        BLOCKED.removeAll(ids)
        UNSAFE.remove(player)
    }

    @JvmStatic
    fun reconciling(enabled: Boolean) {
        if (enabled) RECONCILING.set(true) else RECONCILING.remove()
    }

    private fun requireExclusive() {
        if (!LOCK.isWriteLockedByCurrentThread) throw IllegalStateException("Quest fence ownership required")
    }
}
