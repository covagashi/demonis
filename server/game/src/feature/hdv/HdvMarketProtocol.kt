package feature.hdv

import client.Player
import common.SocketManager
import java.net.*
import java.nio.charset.StandardCharsets
import java.util.*

/** Bounded lee-only analytics. No caller-supplied dueño or SQL fragmentos. */
object HdvMarketProtocol {
    private val READS = WeakHashMap<Player, Long>()

    @JvmStatic
    fun receive(player: Player?, packet: String?) {
        if (player == null || packet == null || packet.length > 420) return
        val a = packet.javaSplit("|")
        if (a.size < 3 || !a[1].matches(Regex("[0-9]{1,12}")) || !a[2].matches(Regex("[HM]"))) return
        val prefix = "YHM|" + a[1] + "|" + player.getId() + "|" + a[2] + "|"
        synchronized(READS) {
            val now = System.nanoTime()
            val last = READS.get(player)
            if (last != null && now - last < 400000000L) {
                SocketManager.send(player, prefix + "busy")
                return
            }
            READS.put(player, now)
        }
        try {
            val store = HdvSaleRuntime.store()
            val now = System.currentTimeMillis()
            if (a[2] == "H" && a.size == 7) {
                val page = number(a[3])
                val days = number(a[4])
                val type = number(a[5])
                val search = URLDecoder.decode(a[6], StandardCharsets.UTF_8)
                val p = store.filteredPage(player.getId(), player.getAccID(), page, days, type, search, now)
                val encoded = HdvHistoryProtocol.encode(p, store.coveredSince())
                SocketManager.send(player, prefix + encoded + "|" + p.sales + "|" + p.units + "|" + p.kamas)
            } else if (a[2] == "M" && a.size == 6) {
                val template = number(a[3])
                val days = number(a[4])
                val source = number(a[5])
                if (source > 2 || game.world.World.world.getObjTemplate(template) == null) throw IllegalArgumentException()
                val m = store.market(template, days, source, now)
                val out = StringBuilder(prefix + "ok|" + m.since + "|" + m.until + "|")
                for (b in m.buckets) {
                    if (out[out.length - 1] != '|') out.append('!')
                    out.append(b.start).append('~').append(b.units).append('~').append(b.kamas).append('~').append(b.last)
                }
                SocketManager.send(player, out.toString())
            }
        } catch (e: IllegalArgumentException) {
            SocketManager.send(player, prefix + "invalid")
        } catch (e: java.sql.SQLException) {
            java.util.logging.Logger.getLogger("DemonisHdvSales").log(java.util.logging.Level.WARNING, "Market read unavailable", e)
            SocketManager.send(player, prefix + "unavailable")
        }
    }

    private fun number(value: String): Int {
        if (!value.matches(Regex("[0-9]{1,9}"))) throw IllegalArgumentException()
        return Integer.parseInt(value)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

