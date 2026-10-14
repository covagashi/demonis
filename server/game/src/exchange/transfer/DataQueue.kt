package exchange.transfer

/**
 * Creado por Locos el 15/09/2015.
 */
class DataQueue {

    companion object {
        private var count: Long = 0

        @JvmField
        val queues: MutableMap<Long, Queue<*>> = java.util.concurrent.ConcurrentHashMap()

        @JvmStatic
        @Synchronized
        fun count(): Long {
            return count++
        }
    }

    class Queue<T>(val type: Byte) {

        private var value: T? = null

        fun setValue(value: T) {
            synchronized(this) {
                this.value = value
                (this as java.lang.Object).notify()
            }
        }

        fun getValue(): T? {
            return value
        }
    }
}
