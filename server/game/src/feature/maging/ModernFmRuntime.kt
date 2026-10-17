package feature.maging

import client.*
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import game.GameClient
import game.world.World
import job.*
import job.maging.*
import kernel.Config
import `object`.GameObject
import java.util.*
import java.util.concurrent.*
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import com.fasterxml.jackson.databind.ObjectMapper
import client.getMetierBySkill
import client.parseJobData
import client.addObjet
import client.parseObjetsToDB
import client.addXp

/** Connection/exchange-bound attempts. Native RNG and validación are reused without native repeat temporizadores. */
object ModernFmRuntime {
    private val SESSIONS = Collections.synchronizedMap(WeakHashMap<Player, Session>())
    private val BLOCKED_BANKS: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    private val STAGE = ThreadLocal<Stage>()
    private val JSON = ObjectMapper()

    private class Session {
        val token: String = UUID.randomUUID().toString()
        var job: JobAction? = null
        var client: GameClient? = null
        var seq: Long = 0
        var reply: String? = null
        var read: Long = 0
        var unsafe = false
    }

    private class Packet(val client: GameClient, val text: String)

    private class Stage {
        var player: Player? = null
        var clone: GameObject? = null
        var job: JobStat? = null
        var xp: Long = 0
        var outcome: String? = null
        val objects: MutableSet<GameObject> = Collections.newSetFromMap(IdentityHashMap())
        val packets = ArrayList<Packet>()
    }

    @JvmStatic
    fun requireBankAvailable(a: Account) {
        // Upstream 1.8.102 (ModernFmRuntime.java:29).
        feature.craft.BankCraftRuntime.requireBankAvailable(a)
        if (BLOCKED_BANKS.contains(a.id)) throw IllegalStateException("FM bank commit awaiting reconciliation; restart/reload required")
    }

    @JvmStatic
    fun buffer(c: GameClient, packet: String): Boolean {
        // Upstream 1.8.102 (ModernFmRuntime.java:30).
        if (feature.craft.BankCraftRuntime.buffer(c, packet)) return true
        val s = STAGE.get() ?: return false; s.packets.add(Packet(c, packet)); return true
    }

    @JvmStatic
    fun cloneForAttempt(source: GameObject): GameObject { val s = STAGE.get(); return if (s == null) (if (source.quantity == 1) copy(source) else GameObject.getCloneObjet(source, 1)) else s.clone!! }

    /** RAM-only permission for this hilo's staged identities. DAO guards remain fenced. */
    @JvmStatic
    fun allowMemoryMutation(`object`: GameObject): Boolean { val s = STAGE.get(); if (s == null || !s.objects.contains(`object`)) return false; QuestPersistenceFence.assertExclusive(); return true }

    @JvmStatic
    fun outcome(p: Player, result: String) { val s = STAGE.get(); if (s != null && s.player === p) s.outcome = result }

    /** Progression and achievement side efectos are published only after the objetos transacción commits. */
    @JvmStatic
    fun addXp(j: JobStat, p: Player, xp: Long) { val s = STAGE.get(); if (s == null) { j.addXp(p, xp); return }; if (s.player !== p || s.job !== j) throw IllegalStateException("FM XP owner changed"); if (j.get_lvl() < 100) s.xp = Math.addExact(s.xp, xp) }

    private fun projectedJobs(p: Player, stage: Stage): String { val out = StringBuilder(); for (j in p.getMetiers().values) { if (j == null) continue; if (out.isNotEmpty()) out.append(';'); out.append(j.template.id).append(',').append(if (j === stage.job) Math.addExact(j.getXp(), stage.xp) else j.getXp()) }; return out.toString() }

    private fun job(p: Player): JobAction {
        if (p.getExchangeAction() == null || p.getExchangeAction().value !is JobAction) throw IllegalArgumentException("Abre un taller de forjamagia.")
        val j = p.getExchangeAction().value as JobAction; if (!j.isMagging() || !j.isCraft() || j.player !== p || !DemonisJobs.atWorkshop(p, j.getId()) || j.isRepeat) throw IllegalArgumentException("Taller no disponible o serie nativa activa."); return j
    }

    @JvmStatic
    fun receive(p: Player?, packet: String?) {
        if (p == null || packet == null || packet.length > 250) return
        val a = packet.javaSplit("|").toTypedArray()
        synchronized(p) { synchronized(p.getAccount()) {
            var s = SESSIONS.get(p); var reserved = false
            try {
                requireBankAvailable(p.getAccount()); if (QuestPersistenceFence.unsafe(p.getId())) throw IllegalArgumentException("Persistencia pendiente de reconciliación.")
                val j = job(p)
                if (a.size == 2 && a[1] == "S") {
                    if (s == null || s.job !== j || s.client !== p.getGameClient()) { s = Session(); s.job = j; s.client = p.getGameClient(); SESSIONS.put(p, s) }
                    val now = System.nanoTime(); if (now - s.read < 250000000L) return; s.read = now; sendState(p, state(p, s, "ready", null)); return
                }
                if (s == null || s.job !== j || s.client !== p.getGameClient() || s.unsafe || a.size < 3 || a[2] != s.token) throw IllegalArgumentException("Sesión diferente ; ningún intento efectuado.")
                if (a.size == 3 && a[1] == "X") { SESSIONS.remove(p); return }
                if (a.size != 7 || a[1] != "C") throw IllegalArgumentException("Comando FM inválido.")
                val seq = number(a[3]); if (seq == s.seq) { val replay = s.reply; if (replay != null) SocketManager.send(p, replay); return }; if (seq != s.seq + 1) throw IllegalArgumentException("Orden de intentos inválido.")
                // Reserve the number even on refusal; never execute a replay of an uncertain action.
                s.seq = seq; reserved = true
                synchronized(j) { attempt(p, s, j, number(a[4]), number(a[5]).toInt(), number(a[6])) }
            } catch (e: IllegalArgumentException) { if (s != null) { val refused = state(p, s, "refused", e.message); if (reserved) reply(p, s, refused) else sendState(p, refused) } else SocketManager.send(p, "YFM|" + encode(mapOf("schema" to 1, "owner" to p.getId(), "status" to "refused", "notice" to e.message))) }
            catch (e: Exception) { org.slf4j.LoggerFactory.getLogger("DemonisModernFM").warn("Petición FM no confirmada, jugador " + p.getId(), e); if (s != null) { s.unsafe = true; reply(p, s, state(p, s, "uncertain", "Resultado no confirmado. No relanzar ; reconecta tras la reconciliación.")) } }
        } }
    }

    private fun number(s: String): Long { if (!s.matches("[0-9]{1,15}".toRegex())) throw IllegalArgumentException("Identificador inválido."); return java.lang.Long.parseLong(s) }

    private fun copy(o: GameObject): GameObject { return World.world.newObjet(o.guid, o.template.getId(), o.quantity, o.position, o.parseToSave() ?: "", o.puit, o.rarity, o.mimibiote)!! }

    private fun attempt(p: Player, s: Session, j: JobAction, targetId: Long, runeTemplate: Int, signatureId: Long) {
        val target = p.getItems().get(targetId); val rune = Rune.getRuneById(runeTemplate)
        // Upstream 1.8.102 (ModernFmRuntime.java:69).
        require(target == null || !feature.runeshield.RuneShieldSystem.isRuneShield(target.getTemplate())) { "Utilisez l'amélioration dédiée du Bouclier Runique." }
        if (target == null || rune == null) throw IllegalArgumentException("Selecciona un objeto y una runa referenciada.")
        var component: GameObject? = null; var bank = false
        for (o in p.getItems().values) if (o.template.getId() == runeTemplate && o.position == -1 && o.quantity > 0 && !o.isAttach()) { component = o; break }
        if (component == null) { for (o in p.getAccount().bank) if (o.template.getId() == runeTemplate && o.quantity > 0 && !o.isAttach()) { component = o; bank = true; break } }
        if (component == null) throw IllegalArgumentException("Runa agotada en el inventario y el banco.")
        val signature = if (signatureId == 0L) null else p.getItems().get(signatureId)
        if (signatureId != 0L && (signature == null || signature.template.getId() != 7508 || signature.position != -1)) throw IllegalArgumentException("Signature indisponible.")
        val modifiable = MagingIngredientPolicy.isModifiableObject(target.template.getType(), target.template.getPACost(), target.position, target.obvijevanPos, target.mimibiote, target.isAttach())
        val candidates = ArrayList<MagingIngredientPolicy.Candidate>()
        candidates.add(MagingIngredientPolicy.Candidate(targetId, target.template.getId(), target.template.getType(), 1, target.quantity, false, modifiable))
        candidates.add(MagingIngredientPolicy.Candidate(component.guid, runeTemplate, component.template.getType(), 1, component.quantity, true, false))
        if (signature != null) candidates.add(MagingIngredientPolicy.Candidate(signatureId, 7508, signature.template.getType(), 1, signature.quantity, false, false))
        val valid = MagingIngredientPolicy.validate(candidates, MagingIngredientPolicy.getExpectedItemTypeForSkill(j.getId()))
        if (!valid.valid) throw IllegalArgumentException(valid.error)
        if (j.getJobStat() == null || j.getJobStat() !== p.getMetierBySkill(j.getId()) || j.getJobStat().get_lvl() < target.template.getLevel() / 2 || (signature != null && j.getJobStat().get_lvl() < 100)) throw IllegalArgumentException("Nivel de oficio insuficiente.")
        feature.hdv.HdvSaleRuntime.requireBankAvailable(p.getAccount())
        // ID asignación and snapshots before the exclusiva persistence fence.
        val stage = Stage(); stage.player = p; stage.job = j.getJobStat(); stage.clone = if (target.quantity == 1) copy(target) else GameObject.getCloneObjet(target, 1)
        val bankUnit = if (bank) GameObject.getCloneObjet(component, 1) else null
        stage.objects.add(stage.clone!!); if (bankUnit != null) stage.objects.add(bankUnit)
        val original = TreeMap<Long, GameObject>(); original.put(targetId, target); original.put(component.guid, component); if (signature != null) original.put(signatureId, signature)
        val change = ModernFmStore.Change(); change.player = p.getId(); change.account = p.getAccID(); change.key = s.token + ":" + s.seq
        change.beforeInventory = p.parseObjetsToDB(); change.beforeBank = p.getAccount().parseBankObjectsToDB(); change.beforeJobs = p.parseJobData(); for (o in original.values) change.before.put(o.guid, ModernFmStore.Row(o))
        val inventory = HashMap(p.getItems()); val bankBefore = ArrayList(p.getAccount().bank); val ingredients = TreeMap(j.ingredients); val lastCraft = TreeMap(j.lastCraft); val jobData = j.data
        val ids = TreeSet(original.keys); ids.add(stage.clone!!.guid); if (bankUnit != null) ids.add(bankUnit.guid)
        // Flush the pre-attempt native snapshots; the SQL transaction rechecks every relevant value.
        Database.getStatics().playerData.update(p); Database.getDynamics().bankData.update(p.getAccount()); for (o in original.values) Database.getStatics().objectData.update(o)
        val store = ModernFmStore(Database.getDynamics().dataSource, Config.INSTANCE.loginNameDB!!, Config.INSTANCE.nameDB!!)
        try { if (store.resolve(change.key!!) != null) throw IllegalArgumentException("Intento ya registrado ; vuelve a abrir el taller.") } catch (unavailable: java.sql.SQLException) { throw IllegalArgumentException("Almacenamiento FM no disponible; ningún intento realizado.") }
        var committed = false; var uncertain = false; var response: MutableMap<String, Any?>? = null
        QuestPersistenceFence.exclusive().use {
            QuestPersistenceFence.begin(p.getId(), ids); BLOCKED_BANKS.add(p.getAccID()); STAGE.set(stage)
            try {
                for (old in original.values) {
                    val staged = copy(old); stage.objects.add(staged); World.world.addGameObjectInWorld(staged)
                    if (inventory.containsKey(old.guid)) p.getItems().put(old.guid, staged)
                    else { val index = p.getAccount().bank.indexOf(old); p.getAccount().bank.set(index, staged) }
                }
                var componentId = component.guid
                if (bank) { val stagedBank = World.world.getGameObject(componentId); if (stagedBank!!.quantity == 1) { p.getAccount().bank.remove(stagedBank); World.world.forgetQuestObjectInMemory(componentId) } else stagedBank.quantity = stagedBank.quantity - 1
                    World.world.addGameObjectInWorld(bankUnit!!); p.addObjet(bankUnit); componentId = bankUnit.guid }
                j.ingredients.clear(); j.ingredients.put(targetId, 1); j.ingredients.put(componentId, 1); if (signature != null) j.ingredients.put(signatureId, 1)
                j.craft(false, 1)
                if (stage.outcome == null) throw IllegalArgumentException("Intento rechazado por el motor ; ningún consumo registrado.")
                for (id in ids) { var after = p.getItems().get(id); if (after == null) for (b in p.getAccount().bank) if (b.guid == id) { after = b; break }; if (after != null) change.after.put(id, ModernFmStore.Row(after)) }
                val result = p.getItems().get(stage.clone!!.guid) ?: throw IllegalStateException("Native result missing")
                change.afterInventory = p.parseObjetsToDB(); change.afterBank = p.getAccount().parseBankObjectsToDB(); change.afterJobs = projectedJobs(p, stage)
                val resp = state(p, s, "confirmed", null); response = resp; resp.put("object", item(result)); resp.put("before", item(target)); resp.put("rune", runeTemplate); resp.put("effect", rune.getCharacteristic()); resp.put("outcome", stage.outcome); resp.put("source", if (bank) "bank" else "inventory")
                change.payload = JSON.writeValueAsString(resp)
                try { store.commit(change); committed = true } catch (e: java.sql.SQLException) { val receipt: String?; try { receipt = store.resolve(change.key!!) } catch (unresolved: java.sql.SQLException) { uncertain = true; throw unresolved }; if (receipt != null && receipt == change.payload) committed = true else if (receipt == null) throw IllegalArgumentException("Escritura FM anulada ; objeto y runas conservados.") else { uncertain = true; throw IllegalStateException("Receipt collision") } }
                for (old in original.values) QuestPersistenceFence.retire(old)
            } finally {
                STAGE.remove()
                if (!committed) { p.getItems().clear(); p.getItems().putAll(inventory); p.getAccount().bank.clear(); p.getAccount().bank.addAll(bankBefore)
                    for (id in ids) World.world.forgetQuestObjectInMemory(id); for (old in original.values) World.world.addGameObjectInWorld(old)
                    j.ingredients.clear(); j.ingredients.putAll(ingredients); j.lastCraft.clear(); j.lastCraft.putAll(lastCraft); j.data = jobData
                }
                if (!uncertain) { QuestPersistenceFence.end(p.getId(), ids); BLOCKED_BANKS.remove(p.getAccID()) } else s.unsafe = true
            }
        }
        if (committed) { for (out in stage.packets) out.client.send(out.text); if (stage.xp > 0) { stage.job!!.addXp(p, stage.xp); SocketManager.GAME_SEND_JX_PACKET(p, ArrayList(Collections.singleton(stage.job!!))) }; reply(p, s, response) }
    }

    private fun item(o: GameObject): Map<String, Any?> { val row = LinkedHashMap<String, Any?>(); row.put("guid", o.guid.toString()); row.put("template", o.template.getId()); row.put("quantity", o.quantity); row.put("stats", o.parseStatsString()); row.put("puit", o.puit); row.put("rarity", feature.rarity.ItemRarity.description(o)); return row }

    private fun state(p: Player, s: Session, status: String, notice: String?): MutableMap<String, Any?> {
        val out = LinkedHashMap<String, Any?>(); out.put("schema", 1); out.put("owner", p.getId()); out.put("session", s.token); out.put("seq", s.seq); out.put("status", status); if (notice != null) out.put("notice", notice)
        val quantities = TreeMap<Int, LongArray>()
        val equipment = ArrayList<Map<String, Any?>>()
        for (o in p.getItems().values) if (o.position == -1 && !o.isAttach()) { if (Rune.getRuneById(o.template.getId()) != null) quantities.computeIfAbsent(o.template.getId()) { LongArray(2) }[0] += o.quantity else if (o.template.getType() == MagingIngredientPolicy.getExpectedItemTypeForSkill(s.job!!.getId()) && s.job!!.getJobStat() != null && s.job!!.getJobStat().get_lvl() >= o.template.getLevel() / 2 && MagingIngredientPolicy.isModifiableObject(o.template.getType(), o.template.getPACost(), o.position, o.obvijevanPos, o.mimibiote, o.isAttach())) equipment.add(mapOf("guid" to o.guid.toString(), "puit" to o.puit, "rarity" to feature.rarity.ItemRarity.description(o))) }
        for (o in p.getAccount().bank) if (!o.isAttach() && Rune.getRuneById(o.template.getId()) != null) quantities.computeIfAbsent(o.template.getId()) { LongArray(2) }[1] += o.quantity
        val runes = ArrayList<Map<String, Any?>>(); for (e in quantities.entries) { val rune = Rune.getRuneById(e.key); runes.add(mapOf("template" to e.key, "inventory" to e.value[0], "bank" to e.value[1], "effect" to rune!!.getCharacteristic(), "bonus" to rune.bonus)) }; out.put("runes", runes); out.put("equipment", equipment); return out
    }

    private fun encode(value: Any?): String { try { return URLEncoder.encode(JSON.writeValueAsString(value), StandardCharsets.UTF_8).replace("+", "%20") } catch (e: Exception) { throw IllegalStateException(e) } }

    private fun reply(p: Player, s: Session, response: Map<String, Any?>?) { val packet = "YFM|" + encode(response); s.reply = packet; SocketManager.send(p, packet) }

    private fun sendState(p: Player, response: Map<String, Any?>) { SocketManager.send(p, "YFM|" + encode(response)) }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

