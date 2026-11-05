package org.starloco.locos.login.register

/**
 * Cuenta sucesos por clave dentro de una ventana deslizante de [windowMs] (límites del registro,
 * sprint 43, T2). Con [limit] 0 o negativo no limita.
 */
class SlidingCounter(
    private val limit: Int,
    private val windowMs: Long,
    private val now: () -> Long = System::currentTimeMillis
) {
    private val events = HashMap<String, ArrayDeque<Long>>()

    @Synchronized
    fun allows(key: String): Boolean = limit <= 0 || count(key) < limit

    @Synchronized
    fun add(key: String) {
        if (events.size > MAX_KEYS) prune()
        events.getOrPut(key) { ArrayDeque() }.addLast(now())
    }

    private fun count(key: String): Int {
        val q = events[key] ?: return 0
        val t = now()
        while (q.isNotEmpty() && t - q.first() >= windowMs) q.removeFirst()
        if (q.isEmpty()) events.remove(key)
        return q.size
    }

    private fun prune() {
        val t = now()
        events.values.removeIf { q -> q.isEmpty() || t - q.last() >= windowMs }
    }

    private companion object {
        const val MAX_KEYS = 100_000
    }
}
