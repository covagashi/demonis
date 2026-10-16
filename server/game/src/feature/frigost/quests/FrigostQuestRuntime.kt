package feature.frigost.quests

import client.Player
import common.SocketManager
import database.Database
import fight.Fight
import game.action.ExchangeAction
import game.world.World
import kernel.Config
import kernel.Constant
import `object`.GameObject
import quest.Quest
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.util.*
import org.slf4j.Logger
import org.slf4j.LoggerFactory
import com.fasterxml.jackson.databind.ObjectMapper
import feature.frigost.quests.QuestFlow.CollectionSite
import feature.frigost.quests.QuestFlow.Definition
import feature.frigost.quests.QuestFlow.Event
import feature.frigost.quests.QuestFlow.Kind
import feature.frigost.quests.QuestFlow.Objective
import feature.frigost.quests.QuestFlow.State
import feature.frigost.quests.QuestFlow.Status
import feature.frigost.quests.QuestFlow.Step
import feature.frigost.quests.QuestTransactionStore.Item
import feature.frigost.quests.QuestTransactionStore.ItemChange
import feature.frigost.quests.QuestTransactionStore.Mutation
import feature.frigost.quests.QuestTransactionStore.Progress
import feature.frigost.quests.QuestTransactionStore.Receipt
import client.parseObjetsToDB
import client.getQuestPersoByQuest

/** Scoped adapter: only Ids in the validated mapped catálogo are managed. */
class FrigostQuestRuntime @Throws(Exception::class) private constructor(
    private val catalog: QuestCatalog,
    private val store: QuestTransactionStore,
    private val outbox: QuestOutbox,
    private val questRowAllocator: java.util.concurrent.Callable<Int>
) {
    private val bridge: QuestNativeBridge
    private val shopTickets: MutableMap<Player, QuestShop.Ticket> = Collections.synchronizedMap(WeakHashMap())
    private val captures: MutableMap<Player, QuestEventCapture> = Collections.synchronizedMap(WeakHashMap())
    private val initialBelts: MutableMap<Fight, MutableMap<Int, Int>> = Collections.synchronizedMap(WeakHashMap())

    /** Dependency seam for isolated native/SQL integration; not a network API. */
    init {
        catalog.validate(); store.verifyStorage()
        bridge = QuestNativeBridge(store, Database.getStatics().dataSource)
        for (d in catalog.quests) {
            if (Quest.getQuestById(d.id) == null || World.world.getMap(d.startMap.toShort()) == null) throw IllegalStateException("Native quest/map installation incomplete")
            for (s in d.steps) for (o in s.objectives) if (quest.QuestStep.getQuestStepById(o.id) == null) throw IllegalStateException("Native objective installation incomplete")
        }
        for (offer in catalog.offers) {
            val ingredients = offer.ingredients!!
            if ((ingredients.isEmpty() && !offer.kamas && (World.world.getObjTemplate(offer.currency) == null || World.world.getObjTemplate(offer.currency)!!.getType() != 24)) || World.world.getObjTemplate(offer.template) == null || ingredients.keys.any { id -> World.world.getObjTemplate(id) == null }) throw IllegalStateException("Merchant templates incomplete or invalid cost")
        }
        for (encounter in catalog.encounters) QuestCombats.groupData(encounter)
        for (companion in catalog.companions!!) {
            QuestCompanionCombat.validate(companion)
            for (template in intArrayOf(companion.sealed, companion.active)) if (World.world.getObjTemplate(template) == null || World.world.getObjTemplate(template)!!.getType() != 24 || !QuestPersonalTemplates.contains(template)) throw IllegalStateException("El signo de compañero no es un objeto de misión nativo vinculado")
        }
        QuestCompanionSpells.install(catalog.companions!!)
    }

    @Throws(Exception::class)
    private constructor() : this(QuestCatalog.load(ROOT.resolve("catalog.json")), QuestTransactionStore(Database.getStatics().dataSource), QuestOutbox(ROOT.resolve("outbox")), java.util.concurrent.Callable { QuestNativeIds.nextQuestRow() })

    companion object {
        private val ROOT: Path = Paths.get("frigost-quests").toAbsolutePath().normalize()
        private val JSON = ObjectMapper()
        private val LOG: Logger = LoggerFactory.getLogger("DemonisFrigostQuests")
        private val FIGHTS: MutableMap<Fight, String> = Collections.synchronizedMap(WeakHashMap())
        private val LAST_MAP: MutableMap<Player, Int> = Collections.synchronizedMap(WeakHashMap())
        private val ESCORT_HIDDEN: MutableSet<Player> = Collections.newSetFromMap(Collections.synchronizedMap(WeakHashMap<Player, Boolean>()))
        @Volatile private var instance: FrigostQuestRuntime? = null
        @Volatile private var attempted = false

        @Synchronized
        @Throws(Exception::class)
        private fun get(): FrigostQuestRuntime? {
            if (instance != null) return instance
            if (!Files.isRegularFile(ROOT.resolve("enabled"))) return null
            if (attempted) throw IllegalStateException("Frigost initialization failed; restart after fixing installation")
            attempted = true; instance = FrigostQuestRuntime(); return instance
        }

        @JvmStatic
        fun managed(id: Int): Boolean { val r = instance; return r != null && r.catalog.quest(id) != null }

        @JvmStatic
        fun onFightStart(fight: Fight?) {
            val r = instance; if (r != null && fight != null) {
                if (fight.getType() == 4) synchronized(r.initialBelts) { if (!r.initialBelts.containsKey(fight)) { val belts = HashMap<Int, Int>(); for (fighter in ArrayList(fight.getTeam0().values)) { val p = fighter.player; if (actor(p) && !fighter.isInvocation && !fighter.isDouble) belts[p!!.getId()] = singleBelt(p) }; r.initialBelts[fight] = belts } }
                QuestCombats.onFightStart(fight, r.catalog.encounter(fight.getFrigostEncounterId()))
                if (!r.catalog.companions!!.isEmpty()) for (owner in ArrayList(fight.getTeam0().values)) if (QuestCompanionCombat.eligible(fight, owner)) {
                    val p = owner.player
                    try {
                        synchronized(p!!) {
                            if (!QuestPersistenceFence.unsafe(p.getId())) {
                                val selected = QuestCompanionSelection.selected(r.catalog.companions, inventory(p))
                                if (selected != null) QuestCompanionCombat.spawn(fight, owner, selected as QuestCompanionProfile.Definition)
                            }
                        }
                    } catch (e: Exception) { failed(p, e) }
                }
            }
        }

        private fun singleBelt(p: Player?): Int {
            if (p == null || p.isOnMount()) return 0; var belt = 0
            for (item in p.getItems().values) {
                val pos = item.position; if (pos < 0 || pos > Constant.ITEM_POS_DRAGODINDE) continue
                if (pos != Constant.ITEM_POS_CEINTURE || belt != 0 || item.quantity != 1 || item.template.getType() != 10) return 0; belt = item.template.id
            }
            return belt
        }

        @JvmStatic
        fun join(p: Player) {
            if (!actor(p)) return
            try { val r = get(); if (r == null) return; synchronized(p) { r.bridge.recover(p); r.load(p); r.flush(p); ESCORT_HIDDEN.remove(p); onMap(p) } } catch (e: Exception) { failed(p, e); if (p.getGameClient() != null) p.getGameClient().kick() }
        }

        /** Hook after native pregunta identity validación, before native answer acciones. */
        @JvmStatic
        fun response(p: Player, question: Int, answer: Int): Boolean {
            val r = instance; if (r == null || r.catalog.dialogue(question) == null) return false
            try {
                synchronized(p) {
                    val d = r.catalog.dialogue(question)!!; r.scope(p, d)
                    if (d.responses.any { a -> a.id == answer && a.mode == QuestCatalog.Mode.NATIVE }) return false
                    if (!r.outbox.files(p.getId()).isEmpty()) p.sendMessage("La progresión anterior debe estar sincronizada. Vuelve a abrir el diálogo tras su cierre.")
                    else r.respond(p, question, answer)
                }
            } catch (e: QuestShop.InsufficientCurrency) { p.sendMessage(e.message!!) } catch (e: Exception) { failed(p, e) }
            p.setExchangeAction(null); SocketManager.GAME_SEND_END_DIALOG_PACKET(p.getGameClient())
            try { r.flush(p) } catch (e: Exception) { failed(p, e) }; return true
        }

        /** Native diálogo paquete, using actual current NPC + mapped answer Ids. */
        @JvmStatic
        fun dialog(p: Player, question: Int): String? {
            val r = instance; if (r == null || r.catalog.dialogue(question) == null) return null
            try {
                synchronized(p) {
                    val d = r.catalog.dialogue(question)!!; r.scope(p, d); r.bridge.recover(p)
                    val states = r.load(p); val facts = r.facts(p, states); val answers = ArrayList<String>()
                    for (a in d.responses) if (r.visible(p, d, a, states, facts)) answers.add(a.id.toString())
                    if (d.responses.any { a -> a.mode == QuestCatalog.Mode.BUY }) r.shopTickets[p] = QuestShop.issue(p.getId(), p.getAccID(), question, System.currentTimeMillis())
                    return question.toString() + "|" + answers.joinToString(";")
                }
            } catch (e: Exception) { failed(p, e); return question.toString() + "|" }
        }

        @JvmStatic
        fun useCosmetic(p: Player, item: GameObject, target: Player?, quantity: Int) {
            val r = instance; if (r == null || !actor(p)) return
            try {
                synchronized(p) {
                    if (quantity != 1 || target != null && target !== p || p.fight != null || p.isAway() || p.getExchangeAction() != null || !p.getIsCraftingType().isEmpty()
                        || !p.isOnline() || p.getGameClient() == null || p.getCurMap() == null || p.isOnMount() || p.getGfxId() != feature.modernclass.ModernClassRegistry.getPlayerGfxId(p.getClasse(), p.getSexe()) || p.getItems()[item.guid] !== item || item.position != -1) return
                    r.bridge.recover(p)
                    if (!QuestCriteria.parse(QuestCosmeticTemplates.criterion(item.template.id)).evaluate(r.facts(p, r.load(p)))) return
                    val changes = QuestCosmetics.plan(inventory(p), item.guid, r::ordinaryItem)
                    r.bridge.saveBefore(p); val m = Mutation(); m.player = p.getId(); m.account = p.getAccID(); m.key = "cosmetic-" + UUID.randomUUID()
                    m.expectedInventory = p.parseObjetsToDB(); m.expectedXp = p.getExp(); m.expectedKamas = p.getKamas(); m.items = changes.toMutableList(); r.bridge.commit(p, m)
                    SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p)
                }
            } catch (e: Exception) { failed(p, e) }
        }

        /** Consume the native use request, never the sign itself. The inventario swap
         * is atomic and cambios the GUID, so a repeated obsoleto paquete cannot toggle back. */
        @JvmStatic
        fun useCompanion(p: Player, item: GameObject?, target: Player?, quantity: Int): Boolean {
            val r = instance
            if (r == null || item == null || r.catalog.companions!!.none { s -> s.sealed == item.template.id || s.active == item.template.id }) return false
            if (!actor(p)) return true
            try {
                synchronized(p) {
                    if (quantity != 1 || target != null && target !== p || p.fight != null || p.isAway() || p.getExchangeAction() != null || !p.getIsCraftingType().isEmpty()
                        || !p.isOnline() || p.getGameClient() == null || p.getCurMap() == null || p.getLevel() < 30 || p.getLevel() > 200 || p.getItems()[item.guid] !== item || item.position != -1) return true
                    r.bridge.recover(p)
                    if (p.getItems()[item.guid] !== item) return true
                    val changes = QuestCompanionSelection.toggle(r.catalog.companions, inventory(p), item.guid, r::ordinaryItem)
                    r.bridge.saveBefore(p); val m = Mutation(); m.player = p.getId(); m.account = p.getAccID(); m.key = "companion-sign-" + item.guid
                    m.expectedInventory = p.parseObjetsToDB(); m.expectedXp = p.getExp(); m.expectedKamas = p.getKamas(); m.items = changes.toMutableList(); r.bridge.commit(p, m)
                    val selected = QuestCompanionSelection.selected(r.catalog.companions, inventory(p)) as? QuestCompanionProfile.Definition
                    p.sendMessage(if (selected == null) "Compañero desactivado. Tu porta-signo se queda en tu mochila." else "Compañero seleccionado : " + selected.name + ". Se unirá a los combates contra monstruos si queda un hueco en el equipo (8 máximo), fuera de combates de misión personales.")
                }
            } catch (e: Exception) { failed(p, e) }
            return true
        }

        private fun inventory(p: Player): List<Item> { val items = ArrayList<Item>(); for (obj in p.getItems().values) items.add(QuestNativeBridge.snapshot(obj)); return items }

        @JvmStatic
        fun onMap(p: Player) {
            val r = instance; if (r == null || !actor(p) || p.getCurMap() == null || p.fight != null) return
            try {
                synchronized(p) {
                    r.flush(p); val map = p.getCurMap().id.toInt()
                    if (LAST_MAP[p] != map) {
                        val e = Event(); e.kind = Kind.VISIT; e.key = "map-" + UUID.randomUUID(); e.map = map; e.target = map; r.enqueue(p, e); LAST_MAP[p] = map
                    }
                    r.flush(p)
                }
            } catch (e: Exception) { failed(p, e) }
        }

        /** Gato command, no cliente-supplied mapa/objeto/quantity or movement authority. */
        @JvmStatic
        fun search(p: Player) {
            val r = instance; if (r == null || !actor(p)) return
            try {
                synchronized(p) {
                    if (p.getCurMap() == null || p.getCurCell() == null || p.fight != null || p.isAway() || p.getExchangeAction() != null || !p.getIsCraftingType().isEmpty()) {
                        p.sendMessage("Termina tu acción antes de registrar los lugares."); return
                    }
                    r.flush(p); val states = r.load(p); val remaining = ArrayList<CollectionSite>(); val searches = ArrayList<Objective>()
                    // Server-selected encounter only: no mapa, monstruo, misión or recompensa supplied by the cliente.
                    // One currently eligible encounter per search; old/completed or out-of-order objectives cannot launch.
                    for (encounter in r.catalog.encounters) if (encounter.search && encounter.map == p.getCurMap().id.toInt()) {
                        val progress = states[encounter.quest]; if (progress == null) continue
                        val objective: Objective; try { objective = currentObjective(r.catalog.quest(encounter.quest)!!, progress.state!!, encounter.objective) } catch (unavailable: IllegalStateException) { continue }
                        val facts = r.facts(p, states)
                        if (QuestCriteria.parse(objective.criterion).evaluate(facts) && QuestCriteria.parse(objective.fightCriterion).evaluate(facts)) {
                            QuestCombats.start(p, encounter); return
                        }
                    }
                    for (progress in states.values) {
                        val def = r.catalog.quest(progress.state!!.quest); val state = progress.state!!
                        if (def == null || state.status != Status.ACTIVE || state.step >= def.steps.size) continue
                        val step = def.steps[state.step]
                        val inventory = r.facts(p, states)
                        for (site in step.collectionSites) if (!state.collectedSites.contains(site.id) && step.objectives.any { o -> o.id == site.objective && state.progress.getOrDefault(o.id, 0L) < o.quantity && inventory.itemCount(site.item) < o.quantity }) remaining.add(site)
                        for (o in step.objectives) { if (state.progress.getOrDefault(o.id, 0L) >= o.quantity) continue; if (o.kind == Kind.SEARCH) searches.add(o); if (step.ordered) break }
                    }
                    var found = 0; var closed = 0
                    for (site in remaining) if (site.map == p.getCurMap().id.toInt() && QuestCriteria.parse(site.criterion).evaluate(r.facts(p, states))) {
                        val event = Event(); event.kind = Kind.SEARCH; event.target = site.id; event.map = site.map; event.key = "search-" + UUID.randomUUID(); r.enqueue(p, event); found++
                    }
                    for (o in searches) if (o.map == p.getCurMap().id.toInt() && QuestCriteria.parse(o.criterion).evaluate(r.facts(p, states))) {
                        if (!QuestFlow.hourOpen(o, System.currentTimeMillis())) { p.sendMessage("Esta cita es accesible de " + o.fromHour + " h a " + o.untilHour + " h (hora de París). Tu progreso se conserva."); closed++; continue }
                        val partyMembers = if (o.minimumPartyMembers > 0) searchPartyMembers(p) else 0
                        if (partyMembers < o.minimumPartyMembers) { p.sendMessage("Esta cuadrícula requiere " + o.minimumPartyMembers + " personajes de tu grupo, conectados y disponibles en este mapa. Usad luego .fouiller cada uno por turno."); closed++; continue }
                        val e = Event(); e.kind = Kind.SEARCH; e.target = o.target; e.map = o.map; e.cell = p.getCurCell()!!.id; e.partyMembers = partyMembers; e.key = "search-objective-" + UUID.randomUUID(); r.enqueue(p, e); found++
                    }
                    if (found == 0 && closed > 0) return
                    r.flush(p)
                    for (o in searches) if (o.appointmentRequired && o.map == p.getCurMap().id.toInt()) {
                        val confirmed = r.load(p); val state = confirmed.values.map { progress -> progress.state!! }.first { s -> r.catalog.quest(s.quest)!!.steps.any { step -> step.objectives.any { x -> x.id == o.id } } }
                        val turns = state.progress.getOrDefault(o.id, 0L)
                        p.sendMessage(if (turns >= o.quantity) "Gneux acepta presentar sus disculpas. Vuelve a ver a Éric Azaraille." else "Cita de Gneux : " + turns + " / " + o.quantity + " realizadas. Franja " + state.appointmentHour + " h–" + ((state.appointmentHour + 3) % 24) + " h (París), diez segundos mínimo entre dos .fouiller.")
                        return
                    }
                    if (found > 0) { val confirmed = r.load(p); var count = remaining.count { site -> site.map == p.getCurMap().id.toInt() && confirmed.values.any { progress -> progress.state!!.collectedSites.contains(site.id) } }.toLong(); count += searches.count { o -> o.map == p.getCurMap().id.toInt() && confirmed.values.any { progress -> progress.state!!.progress.getOrDefault(o.id, 0L) >= o.quantity } }; p.sendMessage(if (count > 0) "Búsqueda terminada : " + count + " acción(es) de misión registrada(s)." else "Ninguna nueva acción validada. Comprueba las necesidades y condiciones de tus misiones.") }
                    else if (remaining.isEmpty() && searches.isEmpty()) p.sendMessage("Actualmente no se busca ningún préstamo de misión.")
                    else { val hints = LinkedHashSet<String>(); for (site in remaining) hints.add(site.label!!); for (o in searches) hints.add(o.label!!); p.sendMessage("Muestras a buscar con .fouiller : " + hints.joinToString(" ; ")) }
                }
            } catch (e: Exception) { failed(p, e) }
        }

        @JvmStatic
        fun readBook(p: Player, book: GameObject?) {
            val r = instance; if (r == null || !actor(p) || book == null || QuestBookTemplates.document(book.template.id) == null) return
            try {
                synchronized(p) {
                    if (p.fight != null || p.isAway() || p.getExchangeAction() != null || p.getCurMap() == null || book.quantity < 1 || p.getItems()[book.guid] !== book || !p.getIsCraftingType().isEmpty()) return
                    val template = book.template.id; if (r.catalog.quests.flatMap { d -> d.steps }.flatMap { s -> s.objectives }.none { o -> o.kind == Kind.USE_ITEM && o.target == template }) return
                    r.flush(p); val e = Event(); e.kind = Kind.USE_ITEM; e.target = template; e.map = p.getCurMap().id.toInt(); e.key = "read-book-" + UUID.randomUUID(); r.enqueue(p, e); r.flush(p)
                }
            } catch (e: Exception) { failed(p, e) }
        }

        @JvmStatic
        fun victory(f: Fight?, win: Int) {
            val r = instance; if (r == null || f == null || f.getType() != 4 || win != 1 || f.getTurnTotal() < 1 || f.getMapOld() == null) return
            try {
                val monsters = TreeMap<Int, Long>(); for (m in ArrayList(f.getTeam1().values)) if (m.mob != null && !m.isInvocation && !m.isDouble) {
                    if (!m.isDead() || m.hasLeft()) return; monsters.merge(m.mob!!.template.getId(), 1L, java.util.function.BiFunction<Long, Long, Long> { a, b -> Math.addExact(a, b) })
                }
                val key = fightRun(f)
                for (fighter in ArrayList(f.getTeam0().values)) {
                    val p = fighter.player; if (!actor(p) || fighter.hasLeft() || fighter.isInvocation || fighter.isDouble) continue
                    if (monsters.isEmpty()) continue
                    try {
                        val e = Event(); e.kind = Kind.KILL; e.key = "fight-" + key + "-p" + p!!.getId(); e.fightRun = key; e.target = monsters.firstKey(); e.kills.putAll(monsters); e.encounter = f.getFrigostEncounterId(); e.map = f.getMapOld().id.toInt(); e.won = true; e.eligibleParticipant = true; val current = singleBelt(p); if (current > 0 && (r.initialBelts[f] ?: emptyMap()).getOrDefault(p.getId(), 0) == current) e.onlyBeltTemplate = current; r.enqueue(p, e)
                    } catch (e: Exception) { failed(p, e) } // One participante must not prevent another's durable capture.
                }
            } catch (e: Exception) { LOG.warn("Frigost victory event failed: " + e.javaClass.simpleName) }
        }

        @JvmStatic
        fun escortAppearance(p: Player): String { val r = instance; if (r == null || ESCORT_HIDDEN.contains(p)) return ""; val c = r.captures[p]; return if (c == null) "" else c.escortAppearance(r.catalog, System.currentTimeMillis()) }

        @JvmStatic
        fun mapAppearance(p: Player?, ordinary: Int): Int {
            val r = instance; if (r == null || p == null || p.fight != null || p.isOnMount() || ordinary != feature.modernclass.ModernClassRegistry.getPlayerGfxId(p.getClasse(), p.getSexe())) return ordinary
            val cosmetic = QuestCosmetics.appearance(p); if (cosmetic > 0) return cosmetic
            val c = r.captures[p]; return if (c == null) ordinary else c.appearance(r.catalog, ordinary)
        }

        private fun fightRun(fight: Fight?): String { if (fight == null) return ""; synchronized(FIGHTS) { return FIGHTS.computeIfAbsent(fight) { UUID.randomUUID().toString() } } }

        @JvmStatic
        fun combatEntered(p: Player) {
            val r = instance; if (r == null || !actor(p) || !r.captures.containsKey(p)) return
            ESCORT_HIDDEN.add(p); try { val e = Event(); e.kind = Kind.COMBAT_START; e.key = "quest-combat-" + UUID.randomUUID(); e.map = if (p.getCurMap() == null) 0 else p.getCurMap().id.toInt(); e.occurredAt = System.currentTimeMillis(); e.encounter = if (p.fight == null) 0 else p.fight!!.getFrigostEncounterId(); e.fightRun = fightRun(p.fight); r.enqueue(p, e) } catch (e: Exception) { failed(p, e); if (p.getGameClient() != null) p.getGameClient().kick() }
        }

        @JvmStatic
        fun afterFight(p: Player) { val r = instance; if (r == null || !actor(p)) return; try { r.flush(p); ESCORT_HIDDEN.remove(p); LAST_MAP.remove(p); onMap(p) } catch (e: Exception) { failed(p, e) } }

        private fun searchPartyMembers(p: Player): Int {
            if (!actor(p) || p.getParty() == null || p.getCurMap() == null) return 0
            val party = p.getParty(); val map = p.getCurMap(); val present = HashSet<Int>()
            for (member in party!!.getPlayers().toTypedArray()) {
                if (actor(member) && member.getParty() === party && member.getCurMap() === map && member.getCurCell() != null && member.isOnline() && member.getAccount() != null && member.getAccount().id == member.getAccID() && member.getGameClient() != null && member.getGameClient().getPlayer() === member && member.fight == null && !member.isAway() && member.getExchangeAction() == null && member.getIsCraftingType().isEmpty()) present.add(member.getId())
            }
            return if (present.contains(p.getId()) && present.size <= 8) present.size else 0
        }

        private fun actor(p: Player?): Boolean = p != null && p.getId() > 0 && p.getAccID() > 0

        private fun failed(p: Player?, e: Exception) {
            LOG.warn("Frigost operation not confirmed", e)
            if (actor(p) && p!!.isOnline()) p.sendMessage("Frigost : operación no confirmada. Reconecta este personaje antes de reintentar.")
            if (actor(p) && QuestPersistenceFence.unsafe(p!!.getId()) && p.getGameClient() != null) p.getGameClient().kick()
        }

        private fun currentObjective(d: Definition, s: State?, id: Int): Objective {
            if (s == null || s.status != Status.ACTIVE || s.step < 0 || s.step >= d.steps.size) throw IllegalStateException("No active stage")
            val step = d.steps[s.step]
            for (o in step.objectives) { if (s.progress.getOrDefault(o.id, 0L) >= o.quantity) continue; if (o.id == id) return o; if (step.ordered) break }
            throw IllegalStateException("Objective not currently available")
        }
    }

    @Throws(Exception::class)
    private fun respond(p: Player, question: Int, answer: Int) {
        val d = catalog.dialogue(question)!!; scope(p, d)
        val a = d.responses.firstOrNull { x -> x.id == answer } ?: throw IllegalArgumentException("Respuesta no vinculada a este PNJ")
        bridge.recover(p); val states = load(p); val facts = facts(p, states)
        if (!visible(p, d, a, states, facts)) throw IllegalStateException("Quest response no longer available")
        if (a.mode == QuestCatalog.Mode.CLOSE) return
        if (a.mode == QuestCatalog.Mode.BUY) {
            val key = QuestShop.consume(shopTickets.remove(p), p.getId(), p.getAccID(), question, System.currentTimeMillis())
            val offer = catalog.offer(a.offer)!!; val inventory = inventory(p)
            val items = QuestShop.plan(offer, facts, inventory, ::ordinaryItem, p.getKamas())
            bridge.saveBefore(p); val m = Mutation(); m.player = p.getId(); m.account = p.getAccID(); m.key = key
            m.expectedInventory = p.parseObjetsToDB(); m.expectedXp = p.getExp(); m.expectedKamas = p.getKamas(); m.items = items.toMutableList(); m.kamasDelta = if (offer.kamas) -offer.price else 0; bridge.commit(p, m)
            p.sendMessage((if (offer.ingredients!!.isEmpty()) "Compra confirmada : " else "Fabricación confirmada : ") + offer.label + ". " + (if (offer.ingredients!!.isEmpty()) offer.price.toString() + (if (offer.kamas) " kama(s) utilizado(s)." else " unidad(es) de la moneda indicada utilizada(s).") else "Ingredientes prelevados según la receta indicada.")); return
        }
        val def = catalog.quest(a.quest)!!; val previous = states[a.quest]
        if (a.mode == QuestCatalog.Mode.START) {
            val next = QuestFlow.start(def, if (previous == null) null else previous.state, facts, d.npc, d.map, System.currentTimeMillis())
            // The native Exchange allocator is shared with ordinary misiones.
            val row = if (previous == null) questRowAllocator.call() else previous.nativeRowId
            bridge.saveBefore(p); val m = mutation(p, def, previous, next, row, "start:" + def.id + ":" + next.cycle)
            if (!def.startItems.isEmpty()) m.items = QuestItemPlanner.plan(inventory(p), emptyMap(), def.startItems, ::ordinaryItem).toMutableList()
            val receipt = bridge.commit(p, m); capture(p).remember(receipt.state)
            if (def.escort != null && def.escort!!.startsWithQuest) { ESCORT_HIDDEN.remove(p); SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p) }
            val initial = Event(); initial.kind = Kind.VISIT; initial.map = p.getCurMap().id.toInt(); initial.target = initial.map; initial.key = "startmap-" + def.id + "-" + next.cycle; enqueue(p, initial)
            SocketManager.GAME_SEND_Im_PACKET(p, "054;" + def.id); return
        }
        if (a.mode == QuestCatalog.Mode.RESTART_ROUTE) {
            val e = Event(); e.kind = Kind.RESTART_ROUTE; e.key = "escort-restart-" + UUID.randomUUID(); e.target = a.objective; e.npc = d.npc; e.map = d.map; accept(p, def, previous!!, e, facts)
            val route = QuestEscorts.byStart(def, a.objective)!!
            p.sendMessage(if (route.durationMillis > 0) "Nueva carga confiada. Recomienza las entregas ; el plazo vuelve a empezar." else if (route.combatLimit > 0) "Tu compañero te sigue de nuevo. Se irá después de " + route.combatLimit + " entradas en combate." else "Tu compañero te sigue de nuevo. Retoma la escolta sin empezar combate."); return
        }
        val o = currentObjective(def, previous!!.state, a.objective)
        if (a.mode == QuestCatalog.Mode.FIGHT) {
            p.setExchangeAction(null); SocketManager.GAME_SEND_END_DIALOG_PACKET(p.getGameClient())
            QuestCombats.start(p, catalog.encounter(a.encounter)!!); return
        }
        if (o.kind == Kind.WORKSHOP && o.ingredients.entries.any { i -> facts.itemCount(i.key) < i.value }) {
            p.sendMessage("Faltan ingredientes para esta fabricación. Consulta la receta en tu diario ; ningún objeto ha sido consumido."); return
        }
        if (o.kind == Kind.GIVE_SOUL && facts.soulStone(o.target, o.quantity) == 0L) { p.sendMessage("Falta una piedra de alma llena que contenga la criatura pedida. Ningún objeto consumido. Una victoria sin captura no basta."); return }
        val event = Event(); event.key = "dialog-" + UUID.randomUUID(); event.kind = o.kind; event.target = o.target; event.npc = d.npc; event.map = d.map; event.cell = o.cell
        event.appointmentHour = a.appointmentHour
        event.itemChoice = a.itemChoice
        accept(p, def, previous, event, facts)
        if (o.schedulesAppointment) p.sendMessage("Cita en la taberna de [-77,-38], de " + a.appointmentHour + " h a " + ((a.appointmentHour + 3) % 24) + " h (hora de París). Allí, usa .fouiller tres veces, con diez segundos de intervalo, para hablar con Gneux. Este horario sigue siendo válido los días siguientes.")
    }

    private fun visible(p: Player, d: QuestCatalog.Dialogue, a: QuestCatalog.Response, states: Map<Int, Progress>, facts: QuestNativeFacts): Boolean {
        if (a.mode == QuestCatalog.Mode.CLOSE || a.mode == QuestCatalog.Mode.NATIVE) return true
        if (a.mode == QuestCatalog.Mode.BUY) return QuestCriteria.parse(catalog.offer(a.offer)!!.criterion).evaluate(facts)
        val previous = states[a.quest]; val def = catalog.quest(a.quest)!!
        if (a.mode == QuestCatalog.Mode.START) {
            if (previous == null && p.getQuestPersoByQuest(Quest.getQuestById(def.id)!!) != null) return false
            try { QuestFlow.start(def, if (previous == null) null else previous.state, facts, d.npc, d.map, System.currentTimeMillis()); return true } catch (e: IllegalStateException) { return false }
        }
        if (previous == null || previous.state!!.status != Status.ACTIVE) return false
        if (a.mode == QuestCatalog.Mode.RESTART_ROUTE) return QuestEscorts.restartable(def, previous.state!!, facts, System.currentTimeMillis()) && QuestEscorts.active(def, previous.state!!)!!.startObjective == a.objective
        try {
            val o = currentObjective(def, previous.state!!, a.objective)
            return (a.mode == QuestCatalog.Mode.FIGHT || o.victoriesMet(previous.state!!)) && o.permitsRecipient(d.npc, facts) && QuestCriteria.parse(o.criterion).evaluate(facts) && (a.mode != QuestCatalog.Mode.FIGHT || QuestCriteria.parse(o.fightCriterion).evaluate(facts)) && (o.kind != Kind.QUEST_COMPLETE || QuestFlow.questCondition(o, previous.state!!, facts)) && (a.mode != QuestCatalog.Mode.FIGHT || o.kind != Kind.GIVE_ITEM || facts.itemCount(o.target) < o.quantity)
        } catch (e: IllegalStateException) { return false }
    }

    private fun scope(p: Player, d: QuestCatalog.Dialogue) {
        if (!actor(p) || p.fight != null || !p.getIsCraftingType().isEmpty() || p.getCurMap() == null || p.getCurMap().id.toInt() != d.map || p.getExchangeAction() == null || p.getExchangeAction().type != ExchangeAction.TALKING_WITH) throw IllegalStateException("Dialogue context required")
        val value = p.getExchangeAction().value; if (value !is Int) throw IllegalStateException("Invalid NPC context")
        val npc = p.getCurMap().getNpc(value); if (npc == null || npc.template.id != d.npc) throw IllegalStateException("Wrong NPC")
    }

    private fun facts(p: Player, progress: Map<Int, Progress>): QuestNativeFacts { val states = HashMap<Int, State>(); for (e in progress.entries) states[e.key] = e.value.state!!; return QuestNativeFacts(p, catalog, states) }

    private fun capture(p: Player): QuestEventCapture { val c = captures[p]; if (c == null) throw IllegalStateException("Confirmed quest states not initialized"); return c }

    @Throws(Exception::class)
    private fun load(p: Player): Map<Int, Progress> {
        val states = store.loadAll(p.getId()); val c = captures.computeIfAbsent(p) { QuestEventCapture(p.getId(), p.getAccID()) }
        val confirmed = ArrayList<State>(); for (progress in states.values) confirmed.add(progress.state!!); c.replace(confirmed); return states
    }

    private fun mutation(p: Player, d: Definition, before: Progress?, after: State, row: Int, key: String?): Mutation {
        val m = Mutation(); m.player = p.getId(); m.account = p.getAccID(); m.quest = d.id; m.nativeRowId = row; m.key = key
        m.expectedInventory = p.parseObjetsToDB(); m.expectedXp = p.getExp(); m.expectedKamas = p.getKamas(); m.expectedRevision = if (before == null) -1 else before.state!!.revision; m.next = after
        val done = ArrayList<String>(); for (step in d.steps) for (o in step.objectives) if (after.progress.getOrDefault(o.id, 0L) >= o.quantity) done.add(o.id.toString()); m.nativeCompletedSteps = done.joinToString(";"); return m
    }

    @Throws(Exception::class)
    private fun accept(p: Player, d: Definition, previous: Progress, event: Event, facts: QuestNativeFacts) {
        val t = QuestFlow.advance(d, previous.state!!, event, facts, System.currentTimeMillis()); if (!t.changed) return
        val changes = QuestItemPlanner.plan(inventory(p), t.takeItems, t.takeExactItems, t.giveItems, ::ordinaryItem)
        QuestFollowers.equipRewards(inventory(p), changes)
        bridge.saveBefore(p); val m = mutation(p, d, previous, t.state, previous.nativeRowId, event.key + ":q" + d.id + ":c" + previous.state!!.cycle)
        val reward = t.xp * Config.INSTANCE.RATE_XP; if (!reward.isFinite() || reward < 0 || reward > Long.MAX_VALUE / 2.0) throw IllegalStateException("Invalid XP rate")
        m.xpDelta = Math.floor(reward).toLong(); m.kamasDelta = t.kamas; m.items = changes.toMutableList(); val receipt = bridge.commit(p, m)
        // Un old receipt may precede newer confirmed progress. Do not rewind the
        // capture snapshot when a previously committed battle is delivered again.
        if (receipt.replay) load(p) else capture(p).remember(receipt.state)
        if (!QuestEscorts.routes(d).isEmpty() && p.fight == null && p.getCurMap() != null) { ESCORT_HIDDEN.remove(p); SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p) }
        if (d.appearance != null && p.fight == null && p.getCurMap() != null) SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p)
        if (changes.any { i -> i.after != null && QuestFollowerTemplates.gfx(i.after!!.template) > 0 } && p.fight == null && p.getCurMap() != null) SocketManager.GAME_SEND_ALTER_GM_PACKET(p.getCurMap(), p)
        if (!receipt.replay && receipt.state!!.status == Status.COMPLETE) { p.sendMessage("Misión terminada : " + d.name); feature.achievements.AchievementRuntime.quest(p.getQuestPersoByQuest(Quest.getQuestById(d.id)!!)) }
    }

    private fun ordinaryItem(template: Int, quantity: Int): Item? {
        if (!catalog.ordinaryRewardTemplates.contains(template)) throw IllegalStateException("Reward template requires its specific atomic adapter")
        val nativeTemplate = World.world.getObjTemplate(template)
        if (nativeTemplate == null || Arrays.asList(18, 77, 85, 97, 113, 124, 125).contains(nativeTemplate.getType())) throw IllegalStateException("Reward entity requires a specific atomic adapter")
        val generated = nativeTemplate.createNewItem(quantity, true, 1)!!
        if (catalog.timestampedTemplates.contains(template)) generated.addTxtStat(Constant.STATS_DATE, System.currentTimeMillis().toString())
        return QuestNativeBridge.snapshot(generated)
    }

    @Throws(Exception::class)
    private fun enqueue(p: Player, e: Event) {
        synchronized(p) { for (pending in capture(p).capture(catalog, e)) outbox.put(pending) }
    }

    @Throws(Exception::class)
    private fun flush(p: Player) {
        synchronized(p) {
            if (p.fight != null || p.getExchangeAction() != null || !p.getIsCraftingType().isEmpty()) return
            bridge.recover(p)
            for (file in outbox.files(p.getId())) {
                val event = outbox.read(file); if (event.player != p.getId() || event.account != p.getAccID()) throw IllegalStateException("Event ownership mismatch")
                val states = load(p); val progress = states[event.quest]; val d = catalog.quest(event.quest)
                if (d == null) throw IllegalStateException("Event catalogue no longer available")
                if (progress != null && progress.state!!.status == Status.ACTIVE && progress.state!!.cycle == event.cycle && progress.state!!.step == event.step) accept(p, d, progress, event.event!!, facts(p, states))
                outbox.acknowledge(file) // Only after confirmed commit/reconcile, or proven obsoleto etapa/ciclo.
            }
        }
    }
}
