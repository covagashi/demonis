package feature.achievements

import client.Player
import database.Database
import fight.Fight
import game.world.World
import job.JobStat
import quest.QuestPlayer
import com.fasterxml.jackson.databind.*
import java.nio.file.*
import java.nio.channels.FileChannel
import java.nio.ByteBuffer
import java.sql.*
import java.net.URLEncoder
import java.net.URLDecoder
import java.nio.charset.StandardCharsets
import java.util.*
import java.util.concurrent.*
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import feature.achievements.AchievementCatalog.*
import feature.achievements.AchievementEngine.*
import client.addXp

/** Small server adapter. No hechizo, drop, movement, HE or misión rules are rewritten. */
object AchievementRuntime {
    private val LOG = LoggerFactory.getLogger("DemonisAchievements")
    private val JSON = ObjectMapper()
    private val ROOT = Paths.get("achievements").toAbsolutePath().normalize()
    private val UNSAFE: MutableSet<Int> = ConcurrentHashMap.newKeySet()
    private val SAVING = ThreadLocal.withInitial { false }
    private val REQUESTS = ConcurrentHashMap<Int, Long>()
    @Volatile private var engine: AchievementEngine? = null
    @Volatile private var retryAt: Long = 0
    private val FIGHT_IDS = Collections.synchronizedMap(WeakHashMap<Fight, String>())

    @Throws(Exception::class)
    @Synchronized
    private fun engine(): AchievementEngine? {
        if (engine != null) return engine
        if (System.currentTimeMillis() < retryAt) return null
        retryAt = System.currentTimeMillis() + 10000
        if (!Files.isRegularFile(ROOT.resolve("enabled"))) return null
        val catalog = AchievementCatalog.load(ROOT.resolve("catalog.json"))
        engine = AchievementEngine(Database.getStatics().dataSource, catalog)
        Files.createDirectories(ROOT.resolve("outbox"))
        val retry = Executors.newSingleThreadScheduledExecutor { r -> val t = Thread(r, "Demonis-Achievement-Replay"); t.isDaemon = true; t }
        retry.scheduleWithFixedDelay({ replay() }, 10, 10, TimeUnit.SECONDS)
        LOG.info("Demonis 1.6.0 achievements ready: " + catalog.entries.size); return engine
    }

    private fun actor(p: Player?): Boolean = p != null && p.getId() > 0 && p.getAccID() > 0

    private fun text(s: String): String = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    private fun failure(e: Exception) { LOG.warn(e.javaClass.simpleName + ": " + e.message) }

    private fun emit(p: Player?, events: List<AchievementEngine.Event>) {
        if (!actor(p) || events.isEmpty()) return
        try {
            val e = engine() ?: return
            val pending = LinkedHashMap<String, Any?>(); pending.put("character", p!!.getId()); pending.put("account", p.getAccID()); pending.put("events", events)
            val file = ROOT.resolve("outbox").resolve(UUID.randomUUID().toString() + ".json")
            val temp = file.resolveSibling(file.fileName.toString() + ".tmp"); val bytes = JSON.writeValueAsBytes(pending)
            FileChannel.open(temp, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE).use { ch -> val b = ByteBuffer.wrap(bytes); while (b.hasRemaining()) ch.write(b); ch.force(true) }
            Files.move(temp, file, StandardCopyOption.ATOMIC_MOVE)
            deliver(file)
        } catch (ex: Exception) { failure(ex) }
    }

    @Throws(Exception::class)
    @Synchronized
    private fun deliver(file: Path) {
        if (!Files.isRegularFile(file)) return
        val data = JSON.readTree(file.toFile()); val player = data.path("character").asInt(); val account = data.path("account").asInt()
        if (player <= 0 || account <= 0) { quarantine(file, "invalid persisted owner"); return }
        val events = ArrayList<AchievementEngine.Event>(); for (n in data.path("events")) events.add(AchievementEngine.Event(n.path("id").asText(), n.path("type").asText(), n.path("target").asInt(), n.path("amount").asLong(), n.path("map").asInt()))
        val unlocked: List<Int>
        try { unlocked = engine!!.accept(player, account, events) } catch (ex: AchievementEngine.OutboxOwnerException) { quarantine(file, ex.message); return }
        Files.delete(file)
        val p = World.world.getPlayer(player)
        if (actor(p) && p!!.getAccID() == account && p.isOnline()) for (id in unlocked) { val d = engine!!.catalog.get(id); p.sendMessage("<b>Logro desbloqueado :</b> " + text(d!!.name!!) + " — " + d.points + " puntos. Abre .succes para la recompensa.") }
        if (!unlocked.isEmpty() && actor(p) && p!!.getAccID() == account && p.isOnline()) available(p)
    }

    @Throws(Exception::class)
    private fun quarantine(file: Path, reason: String?) {
        val directory = ROOT.resolve("outbox-orphans"); Files.createDirectories(directory)
        // Keep the complete original event for operator review; never credit another owner.
        Files.move(file, directory.resolve(file.fileName.toString()), StandardCopyOption.ATOMIC_MOVE)
        LOG.warn("Outbox preserved in outbox-orphans: " + file.fileName + " (" + reason + ")")
    }

    private fun replay() {
        try { Files.newDirectoryStream(ROOT.resolve("outbox"), "*.json").use { files -> var count = 0; for (p in files) { if (++count > 100) break; try { deliver(p) } catch (e: Exception) { failure(e) } } } } catch (e: Exception) { failure(e) }
    }

    @JvmStatic
    fun snapshot(p: Player) {
        try { snapshotChecked(p) } catch (e: Exception) { failure(e) }
    }

    private fun snapshotChecked(p: Player) {
        if (!actor(p) || !p.isOnline()) return
        val events = ArrayList<AchievementEngine.Event>(); val key = "state-" + UUID.randomUUID()
        events.add(AchievementEngine.Event(key, "LEVEL", 0, p.getLevel().toLong(), 0))
        events.add(AchievementEngine.Event(key, "PRESTIGE", 0, (if (p.getLevel() == 200) p.getPrestigeProgress().rank else 0).toLong(), 0))
        for (job in ArrayList(p.getMetiers().values)) if (job != null) events.add(AchievementEngine.Event(key, "JOB", job.template.id, job.get_lvl().toLong(), 0))
        for (q in ArrayList(p.getQuestPerso().values)) if (q != null && q.isFinish && q.quest != null) events.add(AchievementEngine.Event(key, "QUEST", q.quest.id, 1, 0))
        if (p.getCurMap() != null && p.getCurMap().subArea != null) events.add(AchievementEngine.Event(key, "EXPLORE", p.getCurMap().subArea!!.id, 1, p.getCurMap().id.toInt()))
        emit(p, events)
    }

    @JvmStatic
    fun quest(q: QuestPlayer?) { try { if (q != null && q.isFinish && q.quest != null) emit(q.player, Collections.singletonList(AchievementEngine.Event("quest-" + q.id, "QUEST", q.quest.id, 1, 0))) } catch (e: Exception) { failure(e) } }

    @JvmStatic
    fun victory(f: Fight?, win: Int) {
        try { victoryChecked(f, win) } catch (e: Exception) { failure(e) }
    }

    private fun victoryChecked(f: Fight?, win: Int) {
        // Only un actual jugador PvM victory, with defeated natural enemigos (not a duel/invocación/flee).
        if (f == null || f.getType() != 4 || win != 1 || f.getMapOld() == null || f.getTurnTotal() < 1) return
        val key: String; synchronized(FIGHT_IDS) { key = FIGHT_IDS.getOrPut(f) { UUID.randomUUID().toString() } }
        val map = f.getMapOld().id.toInt(); val challenge = f.getAllChallenges().values.any { c -> c.getWin() }
        val mobs = HashSet<Int>()
        for (m in ArrayList(f.getTeam1().values)) if (m.mob != null && !m.isInvocation && !m.isDouble) {
            if (!m.isDead || m.hasLeft()) return; mobs.add(m.mob!!.template.id)
        }
        if (mobs.isEmpty()) return
        for (fighter in ArrayList(f.getTeam0().values)) {
            val p = fighter.player; if (!actor(p) || fighter.isInvocation || fighter.isDouble || fighter.hasLeft()) continue
            val events = ArrayList<AchievementEngine.Event>(); events.add(AchievementEngine.Event(key, "PVM_WIN", 0, 1, map))
            for (mob in mobs) { events.add(AchievementEngine.Event(key, "MONSTER", mob, 1, map)); events.add(AchievementEngine.Event(key, "BOSS", mob, 1, map)); if (challenge) events.add(AchievementEngine.Event(key, "CHALLENGE_MONSTER", mob, 1, map)) }
            emit(p, events); snapshot(p!!)
        }
    }

    @JvmStatic
    fun allowSave(p: Player?): Boolean = p == null || !UNSAFE.contains(p.getId()) || SAVING.get()

    @Throws(Exception::class)
    private fun saved(p: Player) {
        SAVING.set(true); try { Database.getStatics().playerData.update(p) } finally { SAVING.remove() }
        Database.getStatics().dataSource.connection.use { c -> c.prepareStatement("SELECT xp,kamas,level,capital,spellboost,prestige,prestige_xp,prestige_accounted_xp FROM players WHERE id=? AND account=?").use { s ->
            val v = p.getPrestigeProgress()
            s.setInt(1, p.getId()); s.setInt(2, p.getAccID()); s.executeQuery().use { r -> if (!r.next() || r.getLong(1) != p.getExp() || r.getLong(2) != p.getKamas() || r.getInt(3) != p.getLevel() || r.getInt(4) != p.get_capital() || r.getInt(5) != p.get_spellPts() || r.getInt(6) != v.rank || r.getLong(7) != v.xp || r.getLong(8) != v.accountedXp) throw SQLException("character/Prestige save unconfirmed") }
        } }
    }

    @Throws(Exception::class)
    private fun reconcile(p: Player) {
        val pending: Boolean
        Database.getStatics().dataSource.connection.use { c -> c.prepareStatement("SELECT 1 FROM demonis_achievement_reward WHERE character_id=? AND pending_reconcile=1 LIMIT 1").use { s ->
            s.setInt(1, p.getId()); s.executeQuery().use { r -> pending = r.next() }
        } }
        if (!pending) { UNSAFE.remove(p.getId()); return }
        UNSAFE.add(p.getId())
        // Reload only the committed credit. addXp(0) resumes level-up after a crash without regranting XP.
        Database.getStatics().dataSource.connection.use { c -> c.prepareStatement("SELECT xp,kamas FROM players WHERE id=? AND account=?").use { s ->
            s.setInt(1, p.getId()); s.setInt(2, p.getAccID()); s.executeQuery().use { r -> if (!r.next()) throw SQLException("reward owner missing"); p.setExp(r.getLong(1)); p.setKamas(r.getLong(2)) }
        } }
        p.addXp(0L); saved(p)
        Database.getStatics().dataSource.connection.use { c -> c.prepareStatement("UPDATE demonis_achievement_reward SET pending_reconcile=0 WHERE character_id=?").use { s -> s.setInt(1, p.getId()); s.executeUpdate() } }
        UNSAFE.remove(p.getId())
    }

    @JvmStatic
    fun join(p: Player) {
        if (!actor(p)) return
        try { if (engine() == null) return; synchronized(p) { reconcile(p) }; snapshot(p); available(p) } catch (e: Exception) { failure(e); if (UNSAFE.contains(p.getId()) && p.getGameClient() != null) p.getGameClient().kick() }
    }

    @Throws(Exception::class)
    private fun claim(p: Player, id: Int): Int {
        if (p.getFight() != null || p.getExchangeAction() != null || p.getCurMap() == null || p.getCurMap().id.toInt() == 13000) { return 2 }
        synchronized(p) {
            reconcile(p); saved(p); UNSAFE.add(p.getId())
            try {
                val credited = engine!!.credit(p.getId(), p.getAccID(), id, p.getExp(), p.getKamas(), p.getLevel())
                reconcile(p); return if (credited) 0 else 1
            } catch (e: Exception) {
                // A lost COMMIT respuesta must never allow a obsoleto personaje guardar to erase durable credit.
                try { reconcile(p) } catch (uncertain: Exception) { failure(uncertain); if (p.getGameClient() != null) p.getGameClient().kick() }
                throw e
            }
        }
    }

    @Throws(Exception::class)
    private fun available(p: Player) {
        val engine = this.engine ?: return
        val count = engine.progress(p.getId(), p.getAccID()).count { v -> v.state == AchievementEngine.State.COMPLETED }
        p.send("ZHA|N|" + p.getId() + "|" + count)
    }

    @Throws(Exception::class)
    private fun rewards(p: Player, summary: String) {
        val engine = this.engine ?: return
        val all = engine.progress(p.getId(), p.getAccID()); val packet = StringBuilder("ZHA|R|").append(p.getId()).append('|').append(enc(summary)); var count = 0
        for (v in all) if (v.state == AchievementEngine.State.COMPLETED) { val d = engine.catalog.get(v.id)!!; packet.append('|').append(d.id).append(';').append(enc(d.name!!)).append(';').append(enc(reward(d))); count++ }
        p.send("ZHA|N|" + p.getId() + "|" + count); p.send(packet.toString())
    }

    @Throws(Exception::class)
    private fun batch(p: Player, selection: String) {
        val ids = AchievementPresentation.ids(selection, 256); val states = HashMap<Int, AchievementEngine.Progress>(); for (v in engine!!.progress(p.getId(), p.getAccID())) states.put(v.id, v)
        synchronized(p) { val totals = AchievementPresentation.batch(ids) { id ->
            val v = states.get(id); if (v == null || v.state.ordinal < 2) return@batch 2; if (v.state == AchievementEngine.State.CLAIMED) return@batch 1
            // If reconciliation failed, do not touch other recompensas with a obsoleto/desconectado jugador.
            if (UNSAFE.contains(p.getId()) || !p.isOnline()) return@batch 3
            try { return@batch claim(p, id) } catch (ex: Exception) { failure(ex); throw ex }
        }; rewards(p, totals[0].toString() + " reclamada(s) · " + totals[1] + " ya reclamada(s) · " + totals[2] + " indisponible(s) · " + totals[3] + " error(es)") }
    }

    @Throws(Exception::class)
    private fun pinned(p: Player, selection: String) {
        val ids = AchievementPresentation.ids(selection, 3); val packet = StringBuilder("ZHA|P|").append(p.getId())
        for (v in engine!!.progress(p.getId(), p.getAccID())) if (ids.contains(v.id)) { val d = engine!!.catalog.get(v.id)!!; val lines = ArrayList<String>(); for (o in d.objectives) lines.add(o.label + " : " + v.values.getOrDefault(o.key, 0L) + " / " + o.count); packet.append('|').append(d.id).append(';').append(enc(d.name!!)).append(';').append(v.state.ordinal).append(';').append(enc(lines.joinToString("\n"))) }
        p.send(packet.toString())
    }

    private fun enc(s: String): String = URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20")

    private fun reward(d: Definition): String = d.reward!!.xp.toString() + " XP · " + d.reward!!.kamas + " kamas · " + d.points + " puntos de logros"

    @JvmStatic
    fun command(p: Player, msg: String?): Boolean {
        var msg = msg
        if (msg != null) { val separator = msg.indexOf('|'); if (separator >= 0) msg = msg.substring(0, separator) }
        if (msg == null || !msg.matches("(?is)^\\.succ(?:es|ès)(?:\\s.*)?$".toRegex())) return false
        if (!actor(p)) return true
        try {
            if (engine() == null) { p.sendMessage("El sistema de logros no está activado."); return true }
            val now = System.currentTimeMillis(); val last = REQUESTS.put(p.getId(), now); if (last != null && now - last < 150) return true
            val args = msg.trim().split("\\s+".toRegex(), 5).toTypedArray()
            if (args.size == 2 && "recompenses" == args[1]) { rewards(p, ""); return true }
            if (args.size == 3 && "lot" == args[1]) { batch(p, args[2]); return true }
            if (args.size == 3 && "suivis" == args[1]) { pinned(p, args[2]); return true }
            if (args.size == 3 && "recuperer" == args[1]) { val status = claim(p, Integer.parseInt(args[2])); p.sendMessage(if (status == 0) "Recompensa de logro reclamada." else if (status == 1) "Esta recompensa ya ha sido reclamada." else "Recuperación no disponible : sal del combate o del intercambio."); show(p, 0, 0, 0); return true }
            snapshot(p)
            if (args.size == 3 && "voir" == args[1]) { detail(p, Integer.parseInt(args[2])); return true }
            if (args.size != 1 && args.size != 4 && args.size != 5) { p.sendMessage("Usa .succes para abrir las hazañas."); return true }
            show(p, if (args.size == 1) 0 else Integer.parseInt(args[1]), if (args.size == 1) 0 else Integer.parseInt(args[2]), if (args.size == 1) 0 else Integer.parseInt(args[3]), if (args.size == 5) URLDecoder.decode(args[4], StandardCharsets.UTF_8) else "")
        } catch (e: Exception) { failure(e); p.sendMessage("Logros : operación no confirmada. Ninguna segunda atribución está autorizada ; reintenta tras reconexión si es necesario.") }
        return true
    }

    private fun categories(): List<String> { val c = ArrayList<String>(); c.add("Síntesis"); for (d in engine!!.catalog.entries) if (d.enabled && !c.contains(d.category!!)) c.add(d.category!!); return c }

    @Throws(Exception::class)
    private fun show(p: Player, page: Int, category: Int, filter: Int) { show(p, page, category, filter, "") }

    @Throws(Exception::class)
    private fun show(p: Player, page: Int, category: Int, filter: Int, query: String?) {
        var page = page; var query = query
        val cats = categories(); if (category < 0 || category >= cats.size || filter < 0 || filter > 7 || page < 0 || page > 999) throw IllegalArgumentException("page/filter")
        query = (query ?: "").trim(); val folded = query.lowercase(Locale.ROOT)
        val all = engine!!.progress(p.getId(), p.getAccID()); val selected = ArrayList<AchievementEngine.Progress>(); var finished = 0; var points = 0
        val stats = LinkedHashMap<String, IntArray>(); for (cat in cats) stats.put(cat, IntArray(3))
        for (progress in all) { val d = engine!!.catalog.get(progress.id); if (d == null || !d.enabled) continue; val done = progress.state == AchievementEngine.State.COMPLETED || progress.state == AchievementEngine.State.CLAIMED
            val total = stats.get("Síntesis")!!; val part = stats.get(d.category!!)!!; total[1]++; part[1]++; if (done) { finished++; points += d.points; total[0]++; part[0]++; total[2] += d.points; part[2] += d.points }
            if ((category == 0 || cats.get(category) == d.category) && AchievementPresentation.matches(d, progress, filter, query)) selected.add(progress) }
        val pages = Math.max(1, (selected.size + 6) / 7); page = Math.min(page, pages - 1)
        val catLines = ArrayList<String>(); for (cat in cats) { val s = stats.get(cat)!!; catLines.add(cat + "~" + s[0] + "~" + s[1] + "~" + s[2]) }
        val packet = StringBuilder("ZHA|L2|").append(p.getId()).append('|').append(page).append('|').append(pages).append('|').append(category).append('|').append(filter).append('|').append(enc(catLines.joinToString("\n"))).append('|').append(enc(finished.toString() + " / " + all.size + " terminados")).append('|').append(points).append('|').append(enc(query))
        for (i in page * 7 until Math.min(selected.size, page * 7 + 7)) { val v = selected.get(i); val d = engine!!.catalog.get(v.id)!!; val done = d.objectives.count { o -> v.values.getOrDefault(o.key, 0L) >= o.count }; packet.append('|').append(d.id).append(';').append(enc(d.name!!)).append(';').append(v.state.ordinal).append(';').append(done).append('/').append(d.objectives.size).append(';').append(d.level).append(';').append(d.points).append(';').append(d.sourceId).append(';').append(enc(d.description!!)).append(';').append(AchievementPresentation.percent(d, v)) }
        available(p); p.send(packet.toString())
    }

    @Throws(Exception::class)
    private fun detail(p: Player, id: Int) {
        val engine = this.engine ?: return
        val d = engine.catalog.get(id); if (d == null || !d.enabled) throw IllegalArgumentException("unknown definition")
        val v = engine.progress(p.getId(), p.getAccID()).first { x -> x.id == id }; val lines = ArrayList<String>()
        for (o in d.objectives) lines.add(o.label + " : " + v.values.getOrDefault(o.key, 0L) + " / " + o.count)
        p.send("ZHA|D|" + p.getId() + "|" + id + "|" + enc(d.name!!) + "|" + v.state.ordinal + "|" + enc(d.description!!) + "|" + enc(lines.joinToString("\n")) + "|" + enc(reward(d)) + "|" + enc(if ("ACCOUNT" == d.scope) "Vinculado a la cuenta" else "Vinculado al personaje") + "|" + enc(AchievementPresentation.conditions(d, v)))
    }
}
