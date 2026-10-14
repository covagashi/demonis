package feature.frigost.quests

import java.util.*

/**
 * Deterministic misión reducer. Ids are explicitly mapped Retro Ids, never implicit
 * modern Ids. The server adapter must authenticate eventos and atomically persist
 * the returned estado together with resource deltas and recompensa receipts.
 */
object QuestFlow {
    enum class Kind { TALK, VISIT, SHOW_ITEM, GIVE_ITEM, GIVE_SOUL, KILL, USE_ITEM, INTERACT, CRAFT, QUEST_COMPLETE, SEARCH, WORKSHOP, COMBAT_START, RESTART_ROUTE }
    enum class Status { ACTIVE, COMPLETE }
    enum class Repeat { NEVER, DAILY, COOLDOWN, REPEATABLE }

    class VictoryRequirement {
        @JvmField var monster = 0
        @JvmField var map = 0
        @JvmField var quantity = 1
        @JvmField var encounter = 0
        fun key(objective: Int): String = objective.toString() + ":" + monster + ":" + map + if (encounter > 0) ":" + encounter else ""
        fun accepts(e: Event): Boolean = e.kind == Kind.KILL && e.won && e.eligibleParticipant && e.map == map && (encounter == 0 || e.encounter == encounter) && (if (e.kills.isEmpty()) (if (e.target == monster) e.quantity else 0) else e.kills.getOrDefault(monster, 0L)!!) >= quantity
    }

    class Objective {
        @JvmField var id = 0
        @JvmField var target = 0
        @JvmField var npc = 0
        @JvmField var map = 0
        @JvmField var cell = -1
        @JvmField var quantity: Long = 1
        @JvmField var label: String? = null
        @JvmField var kind: Kind? = null
        @JvmField var singleFight = false
        @JvmField var requiredEncounter = 0
        /** Demonis cooperative search: distinto en línea party personajes se this mapa. */
        @JvmField var minimumPartyMembers = 0
        /** One permitted belt, with no other equipment, certified at pelea arranque/fin. */
        @JvmField var onlyBeltTemplates: MutableSet<Int> = LinkedHashSet()
        /** Optional native combat area whitelist; empty preserves existing behavior. */
        @JvmField var maps: MutableSet<Int> = LinkedHashSet()
        /** A real encounter entrada issues a dated coupon, including after defeat. */
        @JvmField var attemptEncounter = 0
        @JvmField var attemptCoupon = 0
        @JvmField var fightCriterion = ""
        /** Alternativa recipients for one hand-in, each bound to its own native mapa. */
        @JvmField var alternativeRecipients: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var rememberRecipient = false
        @JvmField var recipientCriteria: MutableMap<Int, String> = LinkedHashMap()
        @JvmField var requiredVictories: MutableList<VictoryRequirement> = ArrayList()
        fun victoriesMet(state: State): Boolean = requiredVictories.all { v -> state.victoryProofs.contains(v.key(id)) }
        fun atRecipient(actualNpc: Int, actualMap: Int): Boolean = npc == actualNpc && (map == 0 || map == actualMap) || alternativeRecipients.getOrDefault(actualNpc, -1) == actualMap
        fun permitsRecipient(actualNpc: Int, actor: Actor): Boolean = QuestCriteria.parse(recipientCriteria.getOrDefault(actualNpc, "")).evaluate(actor)
        @JvmField var questChoices: MutableSet<Int> = LinkedHashSet()
        @JvmField var completedAfterStart = false
        @JvmField var grantItems: MutableMap<Int, Long> = LinkedHashMap()
        /** One server-whitelisted choice, selected by a bound NPC respuesta. */
        @JvmField var grantChoices: LinkedHashSet<Int> = LinkedHashSet()
        /** GIVE_ITEM accepts one complete stack requirement from this ordered set. */
        @JvmField var itemChoices: LinkedHashSet<Int> = LinkedHashSet()
        @JvmField var ingredients: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var criterion = ""
        @JvmField var schedulesAppointment = false
        @JvmField var appointmentRequired = false
        @JvmField var actionIntervalMillis: Long = 0
        /** Server wall clock in Europe/Paris; defaults preserve unrestricted actions. */
        @JvmField var fromHour = 0
        @JvmField var untilHour = 24
    }

    class Reward {
        @JvmField var xp: Long = 0
        @JvmField var kamas: Long = 0
        @JvmField var items: MutableMap<Int, Long> = LinkedHashMap()
    }

    class Step {
        @JvmField var id = 0
        @JvmField var ordered = true
        @JvmField var name: String? = null
        @JvmField var description: String? = null
        @JvmField var objectives: MutableList<Objective> = ArrayList()
        @JvmField var reward = Reward()
        @JvmField var personalDrops: MutableList<PersonalDrop> = ArrayList()
        @JvmField var collectionSites: MutableList<CollectionSite> = ArrayList()
    }

    /** Documented Demonis mapa searches for reference objetos with no acquisition script. */
    class CollectionSite {
        @JvmField var id = 0
        @JvmField var objective = 0
        @JvmField var map = 0
        @JvmField var item = 0
        @JvmField var afterObjective = 0
        @JvmField var quantity: Long = 1
        @JvmField var criterion = ""
        @JvmField var label: String? = null
        @JvmField var provenance: String? = null
        fun accepts(e: Event): Boolean = e.kind == Kind.SEARCH && e.map == map && e.target == id
        fun prerequisiteMet(step: Step, state: State): Boolean = afterObjective == 0 || step.objectives.any { o -> o.id == afterObjective && state.progress.getOrDefault(o.id, 0L) >= o.quantity }
    }

    /** Reference personal quest drops; no global/party loot redistribution. */
    class PersonalDrop {
        @JvmField var objective = 0
        @JvmField var monster = 0
        @JvmField var item = 0
        @JvmField var requiredEncounter = 0
        /** Optional ingredient for a validated misión-bound workshop offer. */
        @JvmField var supplyOffer = 0
        /** Optional same-paso predecessor, already completed by this personaje. */
        @JvmField var afterObjective = 0
        @JvmField var percent = 100.0
        @JvmField var limit: Long = 0
        @JvmField var maps: MutableSet<Int> = LinkedHashSet()
        @JvmField var excludedMaps: MutableSet<Int> = LinkedHashSet()
        @JvmField var provenance: String? = null
        fun accepts(e: Event): Boolean = e.kind == Kind.KILL && e.won && e.eligibleParticipant && (requiredEncounter == 0 || e.encounter == requiredEncounter) && (maps.isEmpty() || maps.contains(e.map)) && !excludedMaps.contains(e.map) && (if (e.kills.isEmpty()) e.target == monster else e.kills.containsKey(monster))
        fun prerequisiteMet(step: Step, state: State): Boolean {
            if (afterObjective == 0) return true
            return step.objectives.any { o -> o.id == afterObjective && state.progress.getOrDefault(o.id, 0L) >= o.quantity }
        }
        fun pending(step: Step, state: State): Boolean = step.objectives.any { o -> o.id == objective && state.progress.getOrDefault(o.id, 0L) < o.quantity }
    }

    class Definition {
        @JvmField var id = 0
        @JvmField var startNpc = 0
        @JvmField var startMap = 0
        @JvmField var alternativeStarts: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var startCriteria: MutableMap<Int, String> = LinkedHashMap()
        fun atStart(npc: Int, map: Int): Boolean = npc == startNpc && map == startMap || alternativeStarts.getOrDefault(npc, -1) == map
        @JvmField var name: String? = null
        @JvmField var criterion = ""
        @JvmField var repeat = Repeat.NEVER
        @JvmField var cooldownMillis: Long = 0
        @JvmField var startItems: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var escort: QuestEscorts.Route? = null
        @JvmField var appearance: QuestAppearance.Rule? = null
        /** Ordered, non-overlapping legs; legacy single escort remains supported. */
        @JvmField var escorts: MutableList<QuestEscorts.Route> = ArrayList()
        @JvmField var steps: MutableList<Step> = ArrayList()
    }

    class State {
        @JvmField var quest = 0
        @JvmField var cycle = 1
        @JvmField var step = 0
        @JvmField var revision: Long = 0
        @JvmField var startedAt: Long = 0
        @JvmField var completedAt: Long = 0
        @JvmField var status = Status.ACTIVE
        @JvmField var progress: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var rewardedSteps: MutableSet<Int> = LinkedHashSet()
        @JvmField var collectedSites: MutableSet<Int> = LinkedHashSet()
        @JvmField var appointmentHour = -1
        @JvmField var lastActions: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var dialogueChoices: MutableMap<Int, Int> = LinkedHashMap()
        @JvmField var attemptRuns: MutableMap<Int, String> = LinkedHashMap()
        @JvmField var victoryProofs: MutableSet<String> = LinkedHashSet()
        @JvmField var escortStartedAt: Long = 0
        @JvmField var escortGeneration: Long = 0
        @JvmField var escortLost = false
        @JvmField var escortFightRuns: MutableSet<String> = LinkedHashSet()
        fun copy(): State {
            val s = State(); s.quest = quest; s.cycle = cycle; s.step = step; s.revision = revision
            s.startedAt = startedAt; s.completedAt = completedAt; s.status = status
            s.progress.putAll(progress); s.rewardedSteps.addAll(rewardedSteps); s.collectedSites.addAll(collectedSites); s.appointmentHour = appointmentHour; s.lastActions.putAll(lastActions); s.dialogueChoices.putAll(dialogueChoices); s.attemptRuns.putAll(attemptRuns); s.victoryProofs.addAll(victoryProofs); s.escortStartedAt = escortStartedAt; s.escortGeneration = escortGeneration; s.escortLost = escortLost; s.escortFightRuns.addAll(escortFightRuns); return s
        }
    }

    class Event {
        @JvmField var key: String? = null
        @JvmField var kind: Kind? = null
        @JvmField var target = 0
        @JvmField var npc = 0
        @JvmField var map = 0
        @JvmField var cell = -1
        @JvmField var quantity: Long = 1
        @JvmField var won = false
        @JvmField var eligibleParticipant = false
        @JvmField var appointmentHour = -1
        @JvmField var itemChoice = 0
        @JvmField var encounter = 0
        /** Server snapshot only; zero means no verified party presence. */
        @JvmField var partyMembers = 0
        /** Zero means unverified/ineligible. Captured from native inventario, never cliente entrada. */
        @JvmField var onlyBeltTemplate = 0
        @JvmField var occurredAt: Long = 0
        @JvmField var fightRun = ""
        /** Server-owned escort generation, independent from wall clock. */
        @JvmField var escortAnchor: Long = 0
        /** Whole authoritative fight result; empty for legacy single-target events. */
        @JvmField var kills: MutableMap<Int, Long> = LinkedHashMap()
    }

    interface Actor : QuestCriteria.Facts {
        fun itemCount(template: Int): Long
        fun questComplete(quest: Int): Boolean
        fun questCompletedAt(quest: Int): Long = 0
        fun soulStone(monster: Int, quantity: Long): Long = 0
    }

    class Transition {
        lateinit var state: State
        @JvmField var changed = false
        @JvmField var xp: Long = 0
        @JvmField var kamas: Long = 0
        @JvmField var takeItems: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var giveItems: MutableMap<Int, Long> = LinkedHashMap()
        @JvmField var takeExactItems: MutableMap<Long, Long> = LinkedHashMap()
        @JvmField var completedObjectives: MutableList<Int> = ArrayList()
        @JvmField var completedSteps: MutableList<Int> = ArrayList()
    }

    @JvmStatic
    fun validate(d: Definition) {
        if (d.id <= 0 || d.startNpc <= 0 || d.startMap <= 0 || d.name == null || d.name!!.trim().isEmpty() || d.steps.isEmpty())
            throw IllegalArgumentException("Incomplete quest definition")
        if (d.repeat == null || d.repeat == Repeat.COOLDOWN && d.cooldownMillis <= 0) throw IllegalArgumentException("Invalid repetition")
        QuestCriteria.parse(d.criterion)
        if (d.alternativeStarts.containsKey(d.startNpc) || d.alternativeStarts.entries.any { e -> e.key <= 0 || e.value <= 0 }) throw IllegalArgumentException("Invalid alternative start")
        for (route in d.startCriteria.entries) { if (route.key != d.startNpc && !d.alternativeStarts.containsKey(route.key)) throw IllegalArgumentException("Unbound start criterion"); QuestCriteria.parse(route.value) }
        for (item in d.startItems.entries) if (item.key <= 0 || item.value <= 0 || item.value > QuestItemPlanner.MAX_STACK) throw IllegalArgumentException("Invalid initial quest item")
        QuestEscorts.validate(d)
        QuestAppearance.validate(d)
        val ids = HashSet<Int>(); val stepIds = HashSet<Int>(); val collectionIds = HashSet<Int>()
        for (s in d.steps) {
            if (s.id <= 0 || !stepIds.add(s.id) || s.objectives.isEmpty() || s.name == null || s.description == null || s.reward == null)
                throw IllegalArgumentException("Invalid/empty quest step")
            if (s.reward.xp < 0 || s.reward.kamas < 0) throw IllegalArgumentException("Negative reward")
            for (item in s.reward.items.entries) if (item.key <= 0 || item.value <= 0 || item.value > Integer.MAX_VALUE) throw IllegalArgumentException("Invalid reward item")
            for (o in s.objectives) {
                if (o.id <= 0 || !ids.add(o.id) || o.kind == null || o.quantity <= 0 || o.quantity > Integer.MAX_VALUE || o.label == null || o.label!!.trim().isEmpty()) throw IllegalArgumentException("Invalid quest objective")
                if (o.target <= 0) throw IllegalArgumentException("Unmapped objective target")
                if (o.grantChoices == null || o.itemChoices == null || o.grantChoices.any { i -> i <= 0 } || o.itemChoices.any { i -> i <= 0 }) throw IllegalArgumentException("Invalid item choices")
                if (!o.grantChoices.isEmpty() && (o.kind != Kind.TALK || o.quantity != 1L || !o.grantItems.isEmpty() || o.grantChoices.size < 2)) throw IllegalArgumentException("Invalid choice grant objective")
                if (!o.itemChoices.isEmpty() && (o.kind != Kind.GIVE_ITEM || !o.itemChoices.contains(o.target) || o.itemChoices.size < 2)) throw IllegalArgumentException("Invalid alternative item hand-in")
                if (o.requiredEncounter < 0 || o.requiredEncounter > 0 && o.kind != Kind.KILL) throw IllegalArgumentException("Invalid encounter objective")
                if (o.minimumPartyMembers != 0 && (o.minimumPartyMembers < 2 || o.minimumPartyMembers > 8 || o.kind != Kind.SEARCH || o.map <= 0 || o.npc != 0 || o.quantity != 1L)) throw IllegalArgumentException("Invalid cooperative search")
                if (o.maps == null || !o.maps.isEmpty() && (o.kind != Kind.KILL || o.npc != 0 || o.map != 0) || o.maps.any { m -> m <= 0 }) throw IllegalArgumentException("Lista blanca de área de combate inválida")
                val proofKeys = HashSet<String>(); for (v in o.requiredVictories) if (!Arrays.asList(Kind.GIVE_ITEM, Kind.TALK).contains(o.kind) || v.monster <= 0 || v.map <= 0 || v.quantity < 1 || v.quantity > 8 || v.encounter < 0 || !proofKeys.add(v.key(o.id))) throw IllegalArgumentException("Invalid victory prerequisite")
                QuestCriteria.parse(o.fightCriterion)
                if (o.attemptEncounter < 0 || o.attemptCoupon < 0 || (o.attemptEncounter > 0) != (o.attemptCoupon > 0) || o.attemptEncounter > 0 && (o.kind != Kind.TALK || o.fightCriterion.isEmpty() || o.requiredVictories.none { v -> v.encounter == o.attemptEncounter })) throw IllegalArgumentException("Intento de combate fechado inválido")
                if (!o.alternativeRecipients.isEmpty() && (!Arrays.asList(Kind.GIVE_ITEM, Kind.TALK, Kind.QUEST_COMPLETE).contains(o.kind) || o.alternativeRecipients.containsKey(o.npc) || o.alternativeRecipients.entries.any { e -> e.key <= 0 || e.value <= 0 })) throw IllegalArgumentException("Invalid alternative hand-in recipient")
                if (o.rememberRecipient && (o.kind != Kind.TALK || o.npc <= 0 || o.map <= 0 || o.alternativeRecipients.isEmpty())) throw IllegalArgumentException("Choice must bind distinct dialogue recipients")
                for (route in o.recipientCriteria.entries) { if (o.npc <= 0 || route.key != o.npc && !o.alternativeRecipients.containsKey(route.key)) throw IllegalArgumentException("Unbound recipient criterion"); QuestCriteria.parse(route.value) }
                QuestCriteria.parse(o.criterion)
                if (!o.onlyBeltTemplates.isEmpty() && (o.kind != Kind.KILL || o.onlyBeltTemplates.any { id -> id <= 0 })) throw IllegalArgumentException("Regla de outfit de combate inválida")
                if (o.schedulesAppointment && o.kind != Kind.TALK || o.appointmentRequired && o.kind != Kind.SEARCH || o.actionIntervalMillis < 0) throw IllegalArgumentException("Invalid appointment mapping")
                if (o.fromHour < 0 || o.untilHour > 24 || o.fromHour >= o.untilHour || ((o.fromHour != 0 || o.untilHour != 24) && o.kind != Kind.SEARCH)) throw IllegalArgumentException("Invalid local action hours")
                if (o.kind == Kind.WORKSHOP && (o.npc <= 0 || o.map <= 0 || o.quantity != 1L || o.ingredients.isEmpty() || !o.grantItems.containsKey(o.target))) throw IllegalArgumentException("Incomplete mapped workshop")
                if (o.kind != Kind.WORKSHOP && o.kind != Kind.SEARCH && o.kind != Kind.TALK && !o.ingredients.isEmpty()) throw IllegalArgumentException("Ingredients outside workshop, search or hand-in dialogue")
                if (o.kind == Kind.TALK && !o.ingredients.isEmpty() && (o.npc <= 0 || o.map <= 0 || o.quantity != 1L)) throw IllegalArgumentException("Unbound dialogue hand-in")
                if (o.kind == Kind.SEARCH && !o.ingredients.isEmpty() && (o.map <= 0 || o.npc != 0 || o.quantity != 1L)) throw IllegalArgumentException("Unbound consuming search")
                for (ingredient in o.ingredients.entries) if (ingredient.key <= 0 || ingredient.value <= 0 || ingredient.value > Integer.MAX_VALUE || o.grantItems.containsKey(ingredient.key)) throw IllegalArgumentException("Invalid workshop ingredient")
                if ((o.completedAfterStart || !o.questChoices.isEmpty()) && o.kind != Kind.QUEST_COMPLETE || o.questChoices.any { id -> id <= 0 }) throw IllegalArgumentException("Invalid quest completion condition")
                for (item in o.grantItems.entries) if (item.key <= 0 || item.value <= 0 || item.value > Integer.MAX_VALUE) throw IllegalArgumentException("Invalid objective quest item")
                if ((o.kind == Kind.TALK || o.kind == Kind.SHOW_ITEM || o.kind == Kind.GIVE_ITEM) && o.npc <= 0) throw IllegalArgumentException("Missing objective NPC")
                if (o.kind == Kind.GIVE_SOUL && (o.npc <= 0 || o.map <= 0 || o.quantity > 8)) throw IllegalArgumentException("Invalid soul hand-in")
                if ((o.kind == Kind.VISIT || o.kind == Kind.INTERACT) && o.map <= 0) throw IllegalArgumentException("Missing objective map")
                if (o.kind == Kind.INTERACT && o.cell < 0) throw IllegalArgumentException("Missing interaction cell")
            }
            val rules = HashSet<String>()
            for (site in s.collectionSites) {
                val target = s.objectives.firstOrNull { o -> o.id == site.objective }
                if (site.afterObjective != 0) { val predecessor = s.objectives.firstOrNull { o -> o.id == site.afterObjective }; if (predecessor == null || target == null || s.objectives.indexOf(predecessor) >= s.objectives.indexOf(target)) throw IllegalArgumentException("Invalid personal collection predecessor") }
                if (target == null || (target.kind != Kind.GIVE_ITEM && target.kind != Kind.SHOW_ITEM) || target.target != site.item || site.id <= 0 || site.map <= 0 || site.quantity <= 0 || site.quantity > target.quantity || site.label == null || site.provenance == null || !collectionIds.add(site.id)) throw IllegalArgumentException("Invalid personal collection site")
                QuestCriteria.parse(site.criterion)
            }
            for (drop in s.personalDrops) {
                if (drop.requiredEncounter < 0) throw IllegalArgumentException("Negative personal drop encounter")
                val target = s.objectives.firstOrNull { o -> o.id == drop.objective }
                if (drop.afterObjective != 0) {
                    val predecessor = s.objectives.firstOrNull { o -> o.id == drop.afterObjective }
                    if (predecessor == null || target == null || s.objectives.indexOf(predecessor) >= s.objectives.indexOf(target)) throw IllegalArgumentException("Invalid personal drop predecessor")
                }
                val consumingSearch = target != null && target.kind == Kind.SEARCH && target.ingredients.size == 1 && target.ingredients.getOrDefault(drop.item, 0L) == target.quantity
                val supply = drop.supplyOffer > 0 && target != null && target.kind == Kind.GIVE_ITEM && target.quantity == 1L && target.target != drop.item && drop.limit > 0 && drop.limit <= QuestItemPlanner.MAX_STACK
                if (target == null || drop.supplyOffer < 0 || drop.supplyOffer > 0 && !supply || (!supply && ((target.kind != Kind.GIVE_ITEM && target.kind != Kind.SHOW_ITEM && !consumingSearch) || target.target != drop.item || drop.limit != target.quantity)) || drop.monster <= 0 || !drop.percent.isFinite() || drop.percent <= 0 || drop.percent > 100 || drop.provenance == null || !rules.add(drop.objective.toString() + ":" + drop.monster + ":" + drop.item) || drop.maps.any { m -> m <= 0 } || drop.excludedMaps.any { m -> m <= 0 }) throw IllegalArgumentException("Invalid personal drop mapping")
            }
        }
    }

    @JvmStatic
    fun start(d: Definition, previous: State?, actor: Actor, npc: Int, map: Int, now: Long): State {
        validate(d)
        if (!d.atStart(npc, map) || !QuestCriteria.parse(d.criterion).evaluate(actor) || !QuestCriteria.parse(d.startCriteria.getOrDefault(npc, "")).evaluate(actor)) throw IllegalStateException("Quest start refused")
        if (previous != null) {
            if (previous.quest != d.id || previous.status != Status.COMPLETE) throw IllegalStateException("Quest already active")
            if (d.repeat == Repeat.NEVER) throw IllegalStateException("Quest not repeatable")
            if (now < previous.completedAt) throw IllegalStateException("Clock moved backwards")
            if (d.repeat == Repeat.DAILY && now / 86400000L <= previous.completedAt / 86400000L) throw IllegalStateException("Daily cooldown")
            if (d.repeat == Repeat.COOLDOWN && now - previous.completedAt < d.cooldownMillis) throw IllegalStateException("Cooldown")
        }
        val s = State(); s.quest = d.id; s.startedAt = now
        if (d.escort != null && d.escort!!.startsWithQuest) { s.escortStartedAt = now; s.escortGeneration = 1 }
        if (previous != null) { s.cycle = Math.addExact(previous.cycle, 1); s.revision = Math.addExact(previous.revision, 1) }
        return s
    }

    @JvmStatic
    fun advance(d: Definition, current: State, event: Event, actor: Actor, now: Long): Transition {
        if (current.quest != d.id) throw IllegalArgumentException("Quest identity mismatch")
        if (event.key == null || event.key!!.isEmpty() || event.key!!.length > 160 || event.kind == null || event.quantity <= 0) throw IllegalArgumentException("Evento de servidor inválido")
        if (event.kills == null || !event.kills.isEmpty() && event.kind != Kind.KILL) throw IllegalArgumentException("Evento de combate inválido")
        for (entry in event.kills.entries) if (entry.key <= 0 || entry.value <= 0 || entry.value > Integer.MAX_VALUE) throw IllegalArgumentException("Invalid fight quantity")
        val t = Transition(); t.state = current.copy()
        if (current.status == Status.COMPLETE) return t
        if (current.step < 0 || current.step >= d.steps.size) throw IllegalStateException("Corrupt quest state")
        val step = d.steps[current.step]
        val escort = QuestEscorts.special(d, current, event, actor, now); if (escort != null) return escort
        if (event.kind == Kind.COMBAT_START) for (o in step.objectives) {
            if (current.progress.getOrDefault(o.id, 0L) >= o.quantity) continue
            if (o.attemptEncounter > 0 && o.attemptEncounter == event.encounter && o.map == event.map && event.fightRun != null && event.fightRun.matches("[A-Za-z0-9-]{1,100}".toRegex()) && event.fightRun != current.attemptRuns[o.id] && event.occurredAt > 0 && event.occurredAt <= now && event.occurredAt > current.lastActions.getOrDefault(o.id, 0L) && QuestCriteria.parse(o.fightCriterion).evaluate(actor)) {
                val held = actor.itemCount(o.attemptCoupon); if (held > 0) t.takeItems.put(o.attemptCoupon, held)
                t.giveItems.put(o.attemptCoupon, 1L); t.state.lastActions.put(o.id, event.occurredAt); t.state.attemptRuns.put(o.id, event.fightRun); t.changed = true
            }
            if (step.ordered) break
        }
        for (site in step.collectionSites) {
            if (!site.accepts(event) || !site.prerequisiteMet(step, current) || current.collectedSites.contains(site.id) || !QuestCriteria.parse(site.criterion).evaluate(actor)) continue
            val target = step.objectives.firstOrNull { o -> o.id == site.objective } ?: throw IllegalStateException("Orphan collection")
            if (current.progress.getOrDefault(target.id, 0L) >= target.quantity || actor.itemCount(site.item) + t.giveItems.getOrDefault(site.item, 0L) >= target.quantity) continue
            val give = Math.min(site.quantity, target.quantity - actor.itemCount(site.item) - t.giveItems.getOrDefault(site.item, 0L))
            t.state.collectedSites.add(site.id); t.giveItems.merge(site.item, give) { a, b -> Math.addExact(a, b) }; t.changed = true
        }
        for (drop in step.personalDrops) {
            if (!drop.accepts(event) || !drop.prerequisiteMet(step, current) || !drop.pending(step, current)) continue
            if (drop.supplyOffer > 0 && step.objectives.any { o -> o.id == drop.objective && actor.itemCount(o.target) > 0 }) continue
            val missing = Math.max(0, drop.limit - actor.itemCount(drop.item) - t.giveItems.getOrDefault(drop.item, 0L))
            val killed = if (event.kills.isEmpty()) event.quantity else event.kills.getOrDefault(drop.monster, 0L)!!; val give = Math.min(missing, rolledDrops(drop, d, current, event, killed))
            if (give > 0) { t.giveItems.merge(drop.item, give) { a, b -> Math.addExact(a, b) }; t.changed = true }
        }
        for (o in step.objectives) if (current.progress.getOrDefault(o.id, 0L) < o.quantity && (o.attemptEncounter == 0 || event.fightRun != null && !event.fightRun.isEmpty() && event.fightRun == current.attemptRuns[o.id])) for (v in o.requiredVictories) if (v.accepts(event) && t.state.victoryProofs.add(v.key(o.id))) t.changed = true
        for (o in step.objectives) {
            val before = current.progress.getOrDefault(o.id, 0L)
            if (before < 0 || before > o.quantity) throw IllegalStateException("Corrupt objective progress")
            if (before == o.quantity) continue
            if (matches(o, event, actor) && (if (o.grantChoices.isEmpty()) event.itemChoice == 0 else o.grantChoices.contains(event.itemChoice)) && hourOpen(o, now) && o.victoriesMet(current) && QuestEscorts.permits(d, current, o, actor, now) && QuestCriteria.parse(o.criterion).evaluate(actor) && (!o.schedulesAppointment || validAppointment(event.appointmentHour)) && (!o.appointmentRequired || appointmentOpen(current.appointmentHour, now)) && (!current.lastActions.containsKey(o.id) || now >= current.lastActions[o.id]!! && now - current.lastActions[o.id]!! >= o.actionIntervalMillis)) {
                val available = Math.max(0, actor.itemCount(o.target) - t.takeItems.getOrDefault(o.target, 0L))
                var after = before
                when (o.kind) {
                    Kind.GIVE_ITEM -> {
                        val chosen = if (o.itemChoices.isEmpty()) o.target else o.itemChoices.firstOrNull { id -> actor.itemCount(id) - t.takeItems.getOrDefault(id, 0L) >= o.quantity } ?: 0
                        if (chosen > 0 && actor.itemCount(chosen) - t.takeItems.getOrDefault(chosen, 0L) >= o.quantity) { t.takeItems.merge(chosen, o.quantity) { a, b -> Math.addExact(a, b) }; after = o.quantity }
                    }
                    Kind.GIVE_SOUL -> {
                        val stone = actor.soulStone(o.target, o.quantity)
                        if (stone > 0 && !t.takeExactItems.containsKey(stone)) { t.takeExactItems.put(stone, 1L); after = o.quantity }
                    }
                    Kind.SHOW_ITEM -> if (available >= o.quantity) after = o.quantity
                    Kind.KILL -> {
                        if (event.won && event.eligibleParticipant) {
                            val killed = if (event.kills.isEmpty()) event.quantity else event.kills.getOrDefault(o.target, 0L)!!
                            if (o.singleFight) { if (killed >= o.quantity) after = o.quantity }
                            else after = before + Math.min(o.quantity - before, killed)
                        }
                    }
                    Kind.USE_ITEM, Kind.CRAFT -> after = before + Math.min(o.quantity - before, event.quantity)
                    Kind.SEARCH -> {
                        if (o.ingredients.isEmpty()) after = before + Math.min(o.quantity - before, event.quantity)
                        else if (o.ingredients.entries.all { i -> actor.itemCount(i.key) - t.takeItems.getOrDefault(i.key, 0L) >= i.value }) { o.ingredients.forEach { (id, n) -> t.takeItems.merge(id, n) { a, b -> Math.addExact(a, b) } }; after = o.quantity }
                    }
                    Kind.TALK -> {
                        if (o.ingredients.isEmpty()) after = o.quantity
                        else if (o.ingredients.entries.all { i -> actor.itemCount(i.key) - t.takeItems.getOrDefault(i.key, 0L) >= i.value }) { o.ingredients.forEach { (id, n) -> t.takeItems.merge(id, n) { a, b -> Math.addExact(a, b) } }; after = o.quantity }
                    }
                    Kind.WORKSHOP -> {
                        if (o.ingredients.entries.all { i -> actor.itemCount(i.key) - t.takeItems.getOrDefault(i.key, 0L) >= i.value }) {
                            o.ingredients.forEach { (id, n) -> t.takeItems.merge(id, n) { a, b -> Math.addExact(a, b) } }; after = o.quantity
                        }
                    }
                    Kind.QUEST_COMPLETE -> if (questCondition(o, current, actor)) after = o.quantity
                    else -> after = o.quantity
                }
                if (after != before) { t.state.progress.put(o.id, after); t.state.lastActions.put(o.id, now); if (o.schedulesAppointment) t.state.appointmentHour = event.appointmentHour; t.changed = true; if (after == o.quantity) { t.completedObjectives.add(o.id); if (o.rememberRecipient) t.state.dialogueChoices.put(o.id, event.npc); for (item in o.grantItems.entries) t.giveItems.merge(item.key, item.value) { a, b -> Math.addExact(a, b) }; if (!o.grantChoices.isEmpty()) t.giveItems.merge(event.itemChoice, 1L) { a, b -> Math.addExact(a, b) } } }
            }
            // One evento cannot shortcut consecutive diálogos/visits, or advance a
            // new etapa. Combate aggregation may satisfy distinto parallel targets.
            if (step.ordered && !(event.kind == Kind.KILL && !event.kills.isEmpty() && o.kind == Kind.KILL && t.state.progress.getOrDefault(o.id, 0L) >= o.quantity)) break
        }
        val finished = step.objectives.all { o -> t.state.progress.getOrDefault(o.id, 0L) >= o.quantity }
        QuestEscorts.advanced(d, current, t, actor, now)
        if (finished) {
            if (!t.state.rewardedSteps.add(step.id)) throw IllegalStateException("Duplicate step reward state")
            t.xp = step.reward.xp; t.kamas = step.reward.kamas; for (item in step.reward.items.entries) t.giveItems.merge(item.key, item.value) { a, b -> Math.addExact(a, b) }
            t.completedSteps.add(step.id); t.state.step++; t.changed = true
            if (t.state.step == d.steps.size) { t.state.status = Status.COMPLETE; t.state.completedAt = now }
        }
        if (t.changed) t.state.revision = Math.addExact(current.revision, 1)
        return t
    }

    @JvmStatic
    fun validAppointment(hour: Int): Boolean = hour >= 1 && hour <= 22 && (hour - 1) % 3 == 0

    @JvmStatic
    fun hourOpen(objective: Objective, now: Long): Boolean {
        if (objective.fromHour == 0 && objective.untilHour == 24) return true
        val hour = java.time.Instant.ofEpochMilli(now).atZone(java.time.ZoneId.of("Europe/Paris")).hour
        return hour >= objective.fromHour && hour < objective.untilHour
    }

    @JvmStatic
    fun appointmentOpen(hour: Int, now: Long): Boolean {
        if (!validAppointment(hour) || now < 0) return false
        val localHour = java.time.Instant.ofEpochMilli(now).atZone(java.time.ZoneId.of("Europe/Paris")).hour
        return (localHour - hour + 24) % 24 < 3
    }

    private fun matches(o: Objective, e: Event, actor: Actor): Boolean {
        if (o.minimumPartyMembers > 0 && (e.partyMembers < o.minimumPartyMembers || e.partyMembers > 8)) return false
        if (!o.permitsRecipient(e.npc, actor)) return false
        if (!o.onlyBeltTemplates.isEmpty() && !o.onlyBeltTemplates.contains(e.onlyBeltTemplate)) return false
        if (o.kind != e.kind || o.npc > 0 && !o.atRecipient(e.npc, e.map) || o.npc <= 0 && o.map > 0 && o.map != e.map || !o.maps.isEmpty() && !o.maps.contains(e.map) || o.cell >= 0 && o.cell != e.cell || o.requiredEncounter > 0 && o.requiredEncounter != e.encounter) return false
        return if (o.kind == Kind.KILL && !e.kills.isEmpty()) e.kills.containsKey(o.target) else o.target == e.target
    }

    @JvmStatic
    fun questCondition(o: Objective, s: State, actor: Actor): Boolean {
        if (o.kind != Kind.QUEST_COMPLETE) return false
        val choices = if (o.questChoices.isEmpty()) setOf(o.target) else o.questChoices
        return choices.any { id -> actor.questComplete(id) && (!o.completedAfterStart || actor.questCompletedAt(id) > s.startedAt) }
    }

    /** Estable roll per server-generated pelea/jugador clave: recovery cannot reroll. */
    private fun rolledDrops(drop: PersonalDrop, d: Definition, state: State, e: Event, killed: Long): Long {
        if (drop.percent == 100.0) return killed
        if (killed > 1024) throw IllegalArgumentException("Tamaño de combate nativo imposible")
        try {
            val hash = java.security.MessageDigest.getInstance("SHA-256"); var won = 0L
            for (n in 0 until killed) {
                val seed = e.key + ":" + d.id + ":" + state.cycle + ":" + drop.objective + ":" + drop.monster + ":" + n
                val bytes = hash.digest(seed.toByteArray(java.nio.charset.StandardCharsets.UTF_8))
                val sample = Integer.toUnsignedLong(java.nio.ByteBuffer.wrap(bytes).getInt())
                if (sample < drop.percent * (4294967296.0 / 100.0)) won++
            }
            return won
        } catch (impossible: java.security.NoSuchAlgorithmException) { throw IllegalStateException(impossible) }
    }

    /** Reference-derived Demonis formula; fixed stage level, duration kept fractional. */
    @JvmStatic
    fun xp(level: Int, ratio: Double, duration: Double, rate: Double): Long {
        checkFormula(level, ratio, duration, rate)
        val value = level * Math.pow(100.0 + 2.0 * level, 2.0) / 20.0 * ratio * duration * rate
        return bounded(value)
    }

    @JvmStatic
    fun kamas(level: Int, ratio: Double, duration: Double): Long {
        checkFormula(level, ratio, duration, 1.0)
        return bounded((Math.pow(level.toDouble(), 2.0) + 20.0 * level - 20) * ratio * duration)
    }

    private fun checkFormula(level: Int, ratio: Double, duration: Double, rate: Double) {
        if (level < 1 || level > 200 || !ratio.isFinite() || ratio < 0 || !duration.isFinite() || duration <= 0 || !rate.isFinite() || rate <= 0)
            throw IllegalArgumentException("Invalid reward formula inputs")
    }

    private fun bounded(value: Double): Long {
        if (!value.isFinite() || value < 0 || value > Long.MAX_VALUE / 2.0) throw IllegalArgumentException("Reward overflow")
        return Math.floor(value).toLong()
    }
}
