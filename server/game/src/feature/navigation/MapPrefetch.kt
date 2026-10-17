package feature.navigation

import area.map.GameMap
import client.Player
import common.SocketManager
import game.world.World
import java.util.WeakHashMap
import java.util.concurrent.atomic.AtomicLong
import kernel.GameplayOptions
import org.slf4j.LoggerFactory

/** Indice statique de la seule carte suivante ; aucun déplacement ou paquet d'entité.
 * Port de upstream 1.8.102 (feature/navigation/MapPrefetch.java, sprint S07). */
object MapPrefetch {
    private val CLIENTS: MutableMap<Player, Long> = WeakHashMap()
    private val LAST_WARNING = AtomicLong()
    private val SEQ = Regex("[1-9][0-9]{0,8}")
    private val MAP_ID = Regex("[0-9]{1,5}")
    private val CELL_ID = Regex("[0-9]{1,4}")
    private val DATE = Regex("[a-zA-Z0-9_-]{1,32}")
    private val KEY = Regex("[a-zA-Z0-9]{0,256}")

    @JvmStatic
    fun receive(p: Player?, packet: String?) {
        try {
            receiveOptional(p, packet)
        } catch (ignoredFailure: RuntimeException) {
            // Como el Java: se registra y se cancela en failed(), nunca llega a la desconexión.
            failed(p, ignoredFailure)
        }
    }

    private fun receiveOptional(p: Player?, packet: String?) {
        if (p == null || packet == null || packet.length > 64) return
        if (packet == "YMP|HELLO") {
            synchronized(CLIENTS) { CLIENTS.putIfAbsent(p, 0L) }
            if (!GameplayOptions.isMapPrefetchEnabled()) cancel(p)
            return
        }
        val a = packet.split("|")
        if (a.size != 4 || !SEQ.matches(a[1]) || !MAP_ID.matches(a[2]) || !CELL_ID.matches(a[3])) return
        val now = System.nanoTime()
        synchronized(CLIENTS) {
            val last = CLIENTS[p]
            if (last == null || last != 0L && now - last < 150_000_000L) return
            CLIENTS[p] = now
        }
        val source = p.curMap
        if (p.fight != null || source == null || source.getId().toInt() != Integer.parseInt(a[2])) return
        if (!GameplayOptions.isMapPrefetchEnabled()) {
            send(p, a[1], source, null)
            return
        }
        val t = WorldNavigation.previewTransition(source, Integer.parseInt(a[3]))
        send(p, a[1], source, t)
    }

    @JvmStatic
    fun hint(p: Player?, next: WorldNavigation.Transition?) {
        try {
            hintOptional(p, next)
        } catch (ignoredFailure: RuntimeException) {
            // Como el Java: se registra y se cancela en failed().
            failed(p, ignoredFailure)
        }
    }

    private fun hintOptional(p: Player?, next: WorldNavigation.Transition?) {
        if (p == null) return
        synchronized(CLIENTS) { if (!CLIENTS.containsKey(p)) return }
        if (!GameplayOptions.isMapPrefetchEnabled()) {
            cancel(p)
            return
        }
        val map = p.curMap
        if (p.fight != null || map == null || next == null || map.getId() != next.getSourceMap()) return
        val fresh = WorldNavigation.previewTransition(map, next.getSourceCell())
        if (fresh != null && fresh.getDestinationMap() == next.getDestinationMap()) send(p, "0", map, fresh)
    }

    @JvmStatic
    fun cancel(p: Player?) {
        try {
            if (p == null) return
            synchronized(CLIENTS) { if (!CLIENTS.containsKey(p)) return }
            val map = p.curMap
            if (map != null) send(p, "0", map, null)
        } catch (ignoredFailure: RuntimeException) {
            // Como el Java: se registra y se cancela en failed().
            failed(p, ignoredFailure)
        }
    }

    private fun failed(p: Player?, failure: RuntimeException) {
        // A speculative optimization must never reach MINA's disconnect path.
        val now = System.nanoTime()
        val last = LAST_WARNING.get()
        if ((last == 0L || now - last >= 5_000_000_000L) && LAST_WARNING.compareAndSet(last, now))
            LoggerFactory.getLogger(MapPrefetch::class.java).warn("Optional map prefetch skipped: {}", failure.javaClass.simpleName)
        try {
            val map = p?.curMap
            if (p != null && map != null) send(p, "0", map, null)
        } catch (ignored: RuntimeException) {
            /* Native movement remains independent. */
        }
    }

    private fun send(p: Player, seq: String, source: GameMap, t: WorldNavigation.Transition?) {
        val prefix = "YMP|" + seq + "|" + p.getId() + "|" + source.getId() + "|"
        val target = if (t == null) null else World.world.getMap(t.getDestinationMap())
        if (target == null) {
            SocketManager.send(p, prefix + "0||")
            return
        }
        // getDate()/getKey() se comprueban con null como en el Java.
        val date: String? = target.getDate()
        val key: String? = target.getKey()
        if (date == null || !DATE.matches(date) || key != null && !KEY.matches(key)) return
        SocketManager.send(p, prefix + target.getId() + "|" + date + "|" + (key ?: ""))
    }
}
