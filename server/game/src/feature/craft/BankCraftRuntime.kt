// Port de upstream 1.8.102 (feature/craft/BankCraftRuntime.java, sprint S07).
package feature.craft

import client.Account
import client.Player
import client.getMetierBySkill
import com.fasterxml.jackson.databind.ObjectMapper
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import feature.hdv.HdvSaleRuntime
import feature.maging.ModernFmStore
import game.GameClient
import game.world.World
import job.DemonisJobs
import job.JobAction
import job.JobStat
import kernel.Config
import org.slf4j.LoggerFactory
import `object`.GameObject
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Paths
import java.util.Collections
import java.util.LinkedHashMap
import java.util.TreeMap
import java.util.UUID
import java.util.WeakHashMap
import java.util.concurrent.ConcurrentHashMap

/** Explicit workshop extension, enabled only by the cold-installed craft-bank/enabled marker. */
object BankCraftRuntime {
    private val log = LoggerFactory.getLogger("DemonisBankCraft")
    private val SESSIONS: MutableMap<Player, Session> = Collections.synchronizedMap(WeakHashMap())
    private val BANKS: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    private val BUFFER = ThreadLocal<MutableList<Packet>>()
    private val JSON = ObjectMapper()

    private class Packet(val client: GameClient, val text: String)

    // En Java `job`, `exchange` y `client` se asignan una sola vez justo tras el constructor.
    private class Session(val job: JobAction, val client: GameClient?, val exchange: Any?) {
        val token: String = UUID.randomUUID().toString()
        var reply: String? = null
        var seq: Long = 0
        var read: Long = 0
        var unsafe = false
    }

    private class Gate : BankCraftTransaction.PublicationGate {
        var packets: MutableList<Packet>? = null
        override fun blockBank(account: Int) { BANKS.add(account) }
        override fun unblockBank(account: Int) { BANKS.remove(account) }
        override fun beginPackets() {
            val list = ArrayList<Packet>()
            packets = list
            BUFFER.set(list)
        }
        override fun endPackets() { BUFFER.remove() }
    }

    @JvmStatic
    fun requireBankAvailable(a: Account) {
        check(!BANKS.contains(a.id)) { "Craft bank awaiting reconciliation; reload required" }
    }

    @JvmStatic
    fun buffer(c: GameClient, text: String): Boolean {
        val packets = BUFFER.get() ?: return false
        packets.add(Packet(c, text))
        return true
    }

    private fun store(): ModernFmStore = ModernFmStore(
        Database.getDynamics().dataSource,
        checkNotNull(Config.INSTANCE.loginNameDB) { "database.login.name" },
        checkNotNull(Config.INSTANCE.nameDB) { "database.game.name" },
        "modern_craft_receipts",
    )

    /** Java: `p.getGameClient()`, que con cuenta presente devuelve `account.gameClient` (puede ser null). */
    private fun gameClient(p: Player): GameClient? = p.account?.gameClient

    private fun workshop(p: Player): JobAction {
        val j = p.exchangeAction?.value as? JobAction
        require(p.account != null && gameClient(p) != null && p.isOnline() && j != null) { "Ouvrez un atelier de fabrication." }
        // getJobStat() se declara no nulo pero puede devolver null, como en Java.
        val stat: JobStat? = j.getJobStat()
        require(
            j.isCraft() && !j.isMagging() && j.player === p && !j.isRepeat && j.ingredients.isEmpty() &&
                DemonisJobs.atWorkshop(p, j.getId()) && stat != null && stat === p.getMetierBySkill(j.getId()),
        ) { "Taller ocupado o no disponible. Retira los ingredientes del crafteo clásico." }
        return j
    }

    /** Save only the pre-existing native state. Craft consumption/results are still wholly detached. */
    private fun checkpoint(p: Player) {
        require(Database.getStatics().playerData.update(p)) { "Guardado previo rechazado; no se ha fabricado nada." }
        Database.getDynamics().bankData.update(p.getAccount())
        // Silent native DAO errors cannot authorize a craft: the transaction compares owner/object snapshots.
    }

    @JvmStatic
    @Suppress("TooGenericExceptionCaught")
    fun receive(p: Player?, packet: String?) {
        if (p == null || p.account == null || packet == null || packet.length > 220) return
        val a = packet.split("|")
        synchronized(p) {
            synchronized(p.getAccount()) {
                var s = SESSIONS.get(p)
                var reserved = false
                try {
                    require(Files.isRegularFile(Paths.get("craft-bank", "enabled"))) { "El crafteo con mochila y banco está desactivado; usa el crafteo clásico." }
                    HdvSaleRuntime.requireBankAvailable(p.getAccount())
                    requireBankAvailable(p.getAccount())
                    require(!QuestPersistenceFence.unsafe(p.getId()) && (s == null || !s.unsafe)) { "Guardado pendiente de conciliación; no lo repitas." }
                    val j = workshop(p)
                    if (a.size == 2 && a[1] == "S") {
                        if (s == null || s.job !== j || s.client !== gameClient(p) || s.exchange !== p.exchangeAction) {
                            s = Session(j, gameClient(p), p.exchangeAction)
                            SESSIONS.put(p, s)
                        }
                        val now = System.nanoTime()
                        if (now - s.read < 250000000L) return
                        s.read = now
                        require(store().resolve(s.token + ":0") == null) { "Sesión ya registrada." }
                        send(p, state(p, s, "ready", null), false, s)
                        return
                    }
                    require(
                        s != null && s.job === j && s.client === gameClient(p) && s.exchange === p.exchangeAction && a.size >= 3 && a[2] == s.token,
                    ) { "Sesión distinta; no se ha fabricado nada." }
                    if (a.size == 3 && a[1] == "X") {
                        SESSIONS.remove(p)
                        return
                    }
                    require(a.size == 7 && a[1] == "C") { "Commande craft invalide." }
                    val seq = number(a[3])
                    if (seq == s.seq) {
                        val replay = s.reply
                        if (replay != null) SocketManager.send(p, replay)
                        return
                    }
                    require(seq == s.seq + 1) { "Orden de las confirmaciones no válido." }
                    s.seq = seq
                    reserved = true
                    val template = Math.toIntExact(number(a[4]))
                    val count = Math.toIntExact(number(a[5]))
                    require(a[6] == "0" || a[6] == "1") { "Signature invalide." }
                    val gate = Gate()
                    val previous = HashMap(p.getItems())
                    val result = synchronized(j) {
                        checkpoint(p)
                        BankCraftTransaction.execute(p, j, store(), gate, s.token + ":" + seq, template, count, a[6] == "1")
                    }
                    val packets = gate.packets
                    if (packets != null) for (out in packets) out.client.send(out.text)
                    for (id in previous.keys) if (!p.getItems().containsKey(id)) SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(p, id)
                    for (o in p.getItems().values) {
                        if (previous.get(o.getGuid()) !== o) {
                            if (previous.containsKey(o.getGuid())) SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(p, o) else SocketManager.GAME_SEND_OAKO_PACKET(p, o)
                        }
                    }
                    SocketManager.GAME_SEND_Ow_PACKET(p)
                    SocketManager.GAME_SEND_JX_PACKET(p, ArrayList(Collections.singleton(j.getJobStat())))
                    val out = state(p, s, "confirmed", if (result.success) "Fabrication réussie." else "Fallo normal del juego; recursos consumidos y experiencia de oficio concedida según las reglas del juego.")
                    out.put("success", result.success)
                    out.put("count", result.count)
                    out.put("template", result.template)
                    out.put("xp", result.xp)
                    val last = result.lastObject
                    if (last != null) out.put("object", mapOf("guid" to last.getGuid().toString(), "template" to last.getTemplate().getId(), "quantity" to last.getQuantity(), "stats" to last.parseStatsString()))
                    send(p, out, true, s)
                } catch (e: IllegalArgumentException) {
                    send(p, if (s == null) mapOf("owner" to p.getId(), "status" to "refused", "notice" to e.message) else state(p, s, "refused", e.message), reserved, s)
                } catch (e: Exception) {
                    log.warn("Craft not confirmed, player " + p.getId(), e)
                    if (s != null) {
                        s.unsafe = true
                        send(p, mapOf("owner" to p.getId(), "session" to s.token, "seq" to s.seq, "status" to "uncertain", "notice" to "Resultado sin confirmar. No lo repitas; hace falta conciliar y volver a conectarse."), true, s)
                    } else {
                        send(p, mapOf("owner" to p.getId(), "status" to "refused", "notice" to "Almacenamiento no disponible; no se ha fabricado nada."), false, null)
                    }
                }
            }
        }
    }

    private fun number(text: String): Long {
        require(text.matches(Regex("[0-9]{1,12}"))) { "Nombre invalide." }
        return text.toLong()
    }

    private fun state(p: Player, s: Session, status: String, notice: String?): MutableMap<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        out.put("schema", 1)
        out.put("owner", p.getId())
        out.put("session", s.token)
        out.put("seq", s.seq)
        out.put("status", status)
        out.put("skill", s.job.getId())
        out.put("level", s.job.getJobStat().get_lvl())
        if (notice != null) out.put("notice", notice)
        val stock = TreeMap<Int, LongArray>()
        for (location in 0 until 2) {
            for (o in (if (location == 0) p.getItems().values else p.getAccount().bank)) {
                if (o.getPosition() == -1 && !o.isAttach() && o.javaClass == GameObject::class.java) {
                    stock.computeIfAbsent(o.getTemplate().getId()) { LongArray(2) }[location] += o.getQuantity().toLong()
                }
            }
        }
        val quantities = ArrayList<Map<String, Any?>>()
        for ((template, amounts) in stock) quantities.add(mapOf("template" to template, "bag" to amounts[0], "bank" to amounts[1]))
        out.put("stock", quantities)
        val recipes = ArrayList<Map<String, Any?>>()
        val list = s.job.getJobStat().template.getListBySkill(s.job.getId())
        if (list != null) {
            for (id in list) {
                // getCraft() se declara no nulo pero puede devolver null, como en Java.
                val recipe: List<World.Couple<Int, Int>>? = World.world.getCraft(id)
                if (recipe != null) {
                    val ingredients = ArrayList<Map<String, Int>>()
                    for (line in recipe) ingredients.add(mapOf("template" to line.first, "need" to line.second))
                    recipes.add(mapOf("template" to id, "ingredients" to ingredients, "supported" to NativeCraftPlan.supported(World.world.getObjTemplate(id)), "cases" to recipe.size))
                }
            }
        }
        out.put("recipes", recipes)
        return out
    }

    @Suppress("TooGenericExceptionCaught")
    private fun send(p: Player, value: Any, cache: Boolean, s: Session?) {
        try {
            val packet = "YCF|" + URLEncoder.encode(JSON.writeValueAsString(value), StandardCharsets.UTF_8).replace("+", "%20")
            if (cache && s != null) s.reply = packet
            SocketManager.send(p, packet)
        } catch (e: Exception) {
            throw IllegalStateException(e)
        }
    }
}
