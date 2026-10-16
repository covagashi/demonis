package feature.hdv

import client.Player
import common.SocketManager
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.sql.*
import java.util.*
import org.slf4j.Logger
import org.slf4j.LoggerFactory

/** Lee-only history. The requested dueño is always the authenticated sesión. */
object HdvHistoryProtocol {
    private val READS = WeakHashMap<Player, Long>()

    @JvmStatic
    fun receive(player: Player?, packet: String?) {
        if (player == null || packet == null || packet.length > 60) return
        val a = packet.javaSplit("|")
        if (a.size != 3 || a[0] != "YHV" || !a[1].matches(Regex("[0-9]{1,12}")) || !a[2].matches(Regex("[0-9]{1,5}"))) return
        val page = Integer.parseInt(a[2])
        if (page > 10000) return
        val prefix = "YHV|" + a[1] + "|" + player.getId() + "|" + page + "|"
        synchronized(READS) {
            val now = System.nanoTime()
            val last = READS.get(player)
            if (last != null && now - last < 400_000_000L) {
                SocketManager.send(player, prefix + "busy")
                return
            }
            READS.put(player, now)
        }
        try {
            val store = HdvSaleRuntime.store()
            val result = store.page(player.getId(), player.getAccID(), page)
            val since = store.coveredSince()
            SocketManager.send(player, prefix + encode(result, since))
        } catch (e: SQLException) {
            LoggerFactory.getLogger("DemonisHdvSales").warn("History read unavailable", e)
            SocketManager.send(player, prefix + "unavailable")
        }
    }

    @JvmStatic
    fun encode(page: HdvSaleStore.Page, since: Long): String {
        val out = StringBuilder("ok|").append(since).append('|').append(if (page.more) 1 else 0).append('|')
        for (row in page.rows) {
            if (out[out.length - 1] != '|') out.append('!')
            out.append(row.template).append('~').append(URLEncoder.encode(row.name, StandardCharsets.UTF_8).replace("+", "%20")).append('~').append(row.quantity).append('~').append(row.proceeds).append('~').append(row.date)
        }
        return out.toString()
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

