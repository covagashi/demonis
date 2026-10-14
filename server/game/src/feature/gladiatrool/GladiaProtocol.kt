/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: GladiaProtocol.java
Descripción: Protocolo acotado de consultation/tienda, identité uniquement issue de la sesión Game.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / JSON público sin snapshot privado / recibidos lado servidor.
*/
package feature.gladiatrool

import client.Player
import java.util.*
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import com.fasterxml.jackson.databind.ObjectMapper

object GladiaProtocol {
    private val JSON = ObjectMapper()
    private val RATE = java.util.concurrent.ConcurrentHashMap<Int, Long>()

    @JvmStatic
    fun receive(p: Player?, packet: String?) {
        if (p == null || packet == null || !packet.startsWith("YGA|") || packet.length > 600) return
        try {
            val a = packet.javaSplit("|")
            if (a.size == 2 && a[1] == "view") {
                val now = System.currentTimeMillis()
                val prior = RATE.put(p.getId(), now)
                if (prior == null || now - prior >= 250) GladiaRuntime.view(p)
                return
            }
            if (a.size == 2 && a[1] == "exit") {
                GladiaRuntime.exit(p, true)
                return
            }
            if (a.size != 6 || a[0] != "YGA" || !a[2].matches(Regex("[A-Za-z0-9_-]{8,80}"))) throw IllegalArgumentException("Petición inválida")
            val revision = java.lang.Long.parseLong(a[3])
            val slot = Integer.parseInt(a[5])
            if (revision < 0 || slot < -2 || slot > 3 || a[4].length > 120) throw IllegalArgumentException("Argumento inválido")
            GladiaRuntime.action(p, a[2], packet, revision, a[1], a[4], slot)
        } catch (e: Exception) {
            p.sendMessage("Gladiatrool : " + e.message)
        }
    }

    @JvmStatic
    @Throws(Exception::class)
    fun send(p: Player, state: GladiaState) {
        val view = LinkedHashMap<String, Any?>()
        view.put("schema", 1); view.put("revision", state.revision); view.put("owner", p.getId()); view.put("gladiatons", state.gladiatons); view.put("medals", state.oldMedals); view.put("valiant", state.valiantMedals); view.put("karnage", state.karnageUnlocked); view.put("entries", state.freeEntries); view.put("incarnation", state.incarnations.get(p.getId()))
        val r = state.runs.get(p.getId())
        if (r != null) {
            val run = LinkedHashMap<String, Any?>()
            run.put("id", r.id); run.put("incarnation", r.incarnation); run.put("room", r.room); run.put("phase", r.phase); run.put("coins", r.coins); run.put("unconfirmedGains", r.pendingCoins.size); run.put("shop", r.shop); run.put("slots", r.slots); run.put("passive", r.passive); run.put("spells", r.spells)
            view.put("run", run)
        }
        view.put("server", kernel.Config.INSTANCE.SERVER_ID); view.put("actions", GladiaRuntime.actionValues(r)); view.put("canStart", GladiaRuntime.canStart(p, state))
        val quests = ArrayList<Map<String, Any?>>()
        for (q in state.quests.values) {
            val row = LinkedHashMap<String, Any?>()
            row.put("id", q.id); row.put("cycle", q.cycle); row.put("active", q.active); row.put("incarnation", q.incarnation); row.put("objectives", q.objectives); row.put("completed", q.completed); row.put("counts", q.counts); row.put("quotas", q.quotas); row.put("expiresAt", q.expiresAt)
            quests.add(row)
        }
        view.put("quests", quests)
        view.put("rewards", GladiaRuntime.rewards())
        view.put("legacyRewards", GladiaRuntime.legacyRewards())
        view.put("rewardShop", GladiaRuntime.rewardShop(p)); view.put("bouftea", state.boufteaUnlocked)
        val json = JSON.writeValueAsString(view)
        if (json.length > 40000) throw IllegalStateException("Vista pública demasiado larga")
        p.send("YGS|" + URLEncoder.encode(json, StandardCharsets.UTF_8.name()).replace("+", "%20"))
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

