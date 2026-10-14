package feature.frigost.quests

import exchange.transfer.DataQueue
import kernel.Main
import java.util.concurrent.TimeUnit

/** Uses the existing Login/Exchange allocator, with a bounded wait and no ID guess. */
object QuestNativeIds {
    @JvmStatic
    @Throws(Exception::class)
    fun nextQuestRow(): Int {
        if (Main.exchangeClient == null) throw IllegalStateException("Exchange allocator unavailable")
        val request = DataQueue.Queue<Int>(3.toByte())
        val key = DataQueue.count()
        val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(10)
        try {
            synchronized(request) {
                DataQueue.queues.put(key, request)
                Main.exchangeClient!!.send("DI" + request.type + key)
                while (request.getValue() == null) {
                    val remaining = deadline - System.nanoTime()
                    if (remaining <= 0) throw IllegalStateException("Exchange allocator timed out")
                    TimeUnit.NANOSECONDS.timedWait(request, remaining)
                }
                if (request.getValue()!! <= 0) throw IllegalStateException("Invalid native quest row ID")
                return request.getValue()!!
            }
        } catch (e: InterruptedException) {
            Thread.currentThread().interrupt()
            throw e
        } finally {
            DataQueue.queues.remove(key, request)
        }
    }
}
