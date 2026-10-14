package feature.frigost.quests

import java.nio.file.*
import java.util.*
import com.fasterxml.jackson.databind.*

/** Mapped content only. Fuente/reference catalogues cannot be loaded como gameplay. */
class QuestCatalog {
    @JvmField var schema = 1
    @JvmField var version: String? = null
    @JvmField var provenance: String? = null
    @JvmField var quests: MutableList<QuestFlow.Definition> = ArrayList()
    @JvmField var dialogues: MutableList<Dialogue> = ArrayList()
    @JvmField var offers: MutableList<ShopOffer> = ArrayList()
    @JvmField var encounters: MutableList<Encounter> = ArrayList()
    @JvmField var companions: MutableList<QuestCompanionProfile.Definition>? = ArrayList()
    @JvmField var questIds: MutableMap<Int, Int> = LinkedHashMap()
    @JvmField var itemIds: MutableMap<Int, Int> = LinkedHashMap()
    @JvmField var objectiveIds: MutableMap<Int, Int> = LinkedHashMap()
    @JvmField var jobIds: MutableMap<Int, MutableList<Int>> = LinkedHashMap()
    @JvmField var staticCriteria: MutableMap<Int, String> = LinkedHashMap()
    @JvmField var ordinaryRewardTemplates: MutableSet<Int> = HashSet()
    @JvmField var timestampedTemplates: MutableSet<Int> = HashSet()

    class Dialogue {
        @JvmField var question = 0
        @JvmField var npc = 0
        @JvmField var map = 0
        @JvmField var text: String? = null
        @JvmField var responses: MutableList<Response> = ArrayList()
    }

    enum class Mode { START, ADVANCE, CLOSE, NATIVE, BUY, FIGHT, RESTART_ROUTE }

    class Encounter {
        @JvmField var id = 0
        @JvmField var quest = 0
        @JvmField var objective = 0
        @JvmField var npc = 0
        @JvmField var map = 0
        @JvmField var soulCapture = false
        @JvmField var search = false
        @JvmField var initialStates: MutableSet<Int>? = LinkedHashSet()
        @JvmField var startupSpell = 0
        @JvmField var mpAttemptSpell = 0
        @JvmField var forcedMoveSpell = 0
        @JvmField var fireApPoisonSpell = 0
        @JvmField var initialCooldowns: MutableMap<Int, Int?>? = LinkedHashMap()
        @JvmField var label: String? = null
        @JvmField var provenance: String? = null
        @JvmField var enemies: MutableList<Enemy> = ArrayList()
        @JvmField var allies: MutableList<Support>? = ArrayList()
    }

    class Enemy { @JvmField var monster = 0; @JvmField var level = 0; @JvmField var quantity = 0 }
    class Support { @JvmField var monster = 0; @JvmField var level = 0; @JvmField var quantity = 1; @JvmField var waterVulnerabilitySpell = 0 }

    class ShopOffer {
        @JvmField var id = 0
        @JvmField var npc = 0
        @JvmField var map = 0
        @JvmField var currency = 0
        @JvmField var template = 0
        @JvmField var quantity = 0
        @JvmField var price: Long = 0
        @JvmField var kamas = false
        @JvmField var ingredients: MutableMap<Int, Long?>? = LinkedHashMap()
        @JvmField var label: String? = null
        @JvmField var criterion = ""
        @JvmField var provenance: String? = null

        fun validateCost() {
            val ingredients = ingredients ?: throw IllegalArgumentException("Missing offer cost")
            if (!ingredients.isEmpty()) {
                if (kamas || currency != 0 || price != 0L || ingredients.size > 16 || ingredients.containsKey(template) || ingredients.entries.any { e -> val k = e.key; val v = e.value; k <= 0 || v == null || v <= 0 || v > QuestItemPlanner.MAX_STACK }) throw IllegalArgumentException("Invalid workshop ingredients")
            } else if ((if (kamas) currency != 0 else currency <= 0) || currency == template || price <= 0 || price > Integer.MAX_VALUE) throw IllegalArgumentException("Invalid offer currency")
        }
    }

    class Response {
        @JvmField var id = 0
        @JvmField var quest = 0
        @JvmField var objective = 0
        @JvmField var offer = 0
        @JvmField var encounter = 0
        @JvmField var itemChoice = 0
        @JvmField var appointmentHour = -1
        @JvmField var label: String? = null
        @JvmField var mode: Mode? = null
    }

    private var byId: MutableMap<Int, QuestFlow.Definition> = HashMap()
    private var byQuestion: MutableMap<Int, Dialogue> = HashMap()
    private var byResponse: MutableMap<Int, Response> = HashMap()
    private var byOffer: MutableMap<Int, ShopOffer> = HashMap()
    private var byEncounter: MutableMap<Int, Encounter> = HashMap()

    fun validate() {
        if (schema != 1 || version == null || provenance == null || quests.isEmpty()) throw IllegalArgumentException("Incomplete mapped catalogue")
        val companions = companions ?: throw IllegalArgumentException("Missing companion catalogue")
        if (!companions.isEmpty()) {
            QuestCompanionSelection.validate(companions)
            for (companion in companions) if (!ordinaryRewardTemplates.contains(companion.sealed) || !ordinaryRewardTemplates.contains(companion.active)) throw IllegalArgumentException("Unmapped companion sign templates")
        }
        if (!ordinaryRewardTemplates.containsAll(timestampedTemplates) || timestampedTemplates.any { id -> !itemIds.containsValue(id) }) throw IllegalArgumentException("Unmapped dated certificate")
        byId.clear(); byQuestion.clear(); byResponse.clear(); byOffer.clear(); byEncounter.clear()
        val objectives = HashSet<Int>(); val steps = HashSet<Int>(); val sites = HashSet<Int>()
        for (o in offers) {
            o.validateCost()
            val ingredients = o.ingredients!!
            if (o.id <= 0 || o.npc <= 0 || o.map <= 0 || o.template <= 0 || o.quantity <= 0 || o.quantity > QuestItemPlanner.MAX_STACK || o.label == null || o.provenance == null || !ordinaryRewardTemplates.contains(o.template) || !ordinaryRewardTemplates.containsAll(ingredients.keys) || byOffer.put(o.id, o) != null) throw IllegalArgumentException("Invalid mapped merchant offer")
            QuestCriteria.parse(o.criterion)
        }
        for (d in quests) {
            QuestFlow.validate(d); if (byId.put(d.id, d) != null) throw IllegalArgumentException("Duplicate quest ID")
            if (!ordinaryRewardTemplates.containsAll(d.startItems.keys)) throw IllegalArgumentException("Unsupported initial quest supplies")
            for (route in QuestEscorts.routes(d)) if (!ordinaryRewardTemplates.contains(route.item) || route.remains > 0 && !ordinaryRewardTemplates.contains(route.remains) || route.durationMillis > 0 && !timestampedTemplates.contains(route.item)) throw IllegalArgumentException("Unsupported escort supplies")
            for (step in d.steps) { if (!steps.add(step.id)) throw IllegalArgumentException("Duplicate stage ID"); for (o in step.objectives) if (!objectives.add(o.id)) throw IllegalArgumentException("Duplicate objective ID"); for (site in step.collectionSites) if (!sites.add(site.id)) throw IllegalArgumentException("Duplicate search site ID") }
            for (step in d.steps) for (drop in step.personalDrops) if (drop.supplyOffer > 0) {
                val offer = byOffer[drop.supplyOffer]; val goal = step.objectives.first { o -> o.id == drop.objective }; val modern = questIds.entries.firstOrNull { e -> e.value == d.id }?.key
                if (offer == null || modern == null || offer.template != goal.target || offer.quantity != 1 || (offer.ingredients!![drop.item] ?: 0L) != drop.limit || !offer.criterion.javaSplit("&").contains("Qa=" + modern)) throw IllegalArgumentException("Unbound personal workshop supply")
            }
        }
        for (e in encounters) {
            if (e.initialStates == null || e.initialStates!!.any { s -> s != 6 && s != 63 }) throw IllegalArgumentException("Unsupported encounter initial state")
            if (e.startupSpell < 0 || e.mpAttemptSpell < 0 || e.forcedMoveSpell < 0 || e.fireApPoisonSpell < 0 || e.initialCooldowns == null || e.initialCooldowns!!.entries.any { x -> val v = x.value; v == null || v < 1 || v > 63 }) throw IllegalArgumentException("Invalid encounter spell rule")
            if (e.id <= 0 || (if (e.search) e.npc != 0 else e.npc <= 0) || e.map <= 0 || e.label == null || e.provenance == null || !byId.containsKey(e.quest) || e.enemies.isEmpty() || byEncounter.put(e.id, e) != null) throw IllegalArgumentException("Invalid mapped encounter")
            val boundQuest = byId[e.quest]!!
            val showSupply = boundQuest.steps.any { s -> s.objectives.any { o -> o.id == e.objective && o.kind == QuestFlow.Kind.SHOW_ITEM && !o.fightCriterion.isEmpty() && s.personalDrops.any { drop -> drop.objective == o.id && drop.item == o.target && drop.requiredEncounter == e.id && drop.percent == 100.0 && drop.limit == o.quantity && drop.maps.contains(e.map) && e.enemies.any { enemy -> enemy.monster == drop.monster } } } }
            if (e.search && (e.soulCapture || !showSupply && boundQuest.steps.flatMap { s -> s.objectives }.none { o -> o.id == e.objective && o.kind == QuestFlow.Kind.KILL && o.requiredEncounter == e.id && o.map == e.map })) throw IllegalArgumentException("Search encounter must bind its exact personal kill or capped show-item supply objective")
            var count = 0; val monsters = HashSet<Int>(); for (enemy in e.enemies) { if (enemy.monster <= 0 || enemy.level <= 0 || enemy.quantity < 1 || enemy.quantity > 8 || !monsters.add(enemy.monster)) throw IllegalArgumentException("Invalid mapped enemy"); count += enemy.quantity }
            if (e.allies == null || e.allies!!.size > 3) throw IllegalArgumentException("Invalid quest support list")
            val supports = HashSet<Int>(); for (ally in e.allies!!) if (ally.monster <= 0 || ally.level <= 0 || ally.quantity != 1 || ally.waterVulnerabilitySpell < 0 || monsters.contains(ally.monster) || !supports.add(ally.monster)) throw IllegalArgumentException("Invalid quest support identity")
            var bound = boundQuest.steps.any { s -> s.objectives.any { o -> o.id == e.objective && o.map == e.map && (o.kind == QuestFlow.Kind.KILL && e.enemies.any { enemy -> enemy.monster == o.target && (!o.singleFight || enemy.quantity.toLong() >= o.quantity) } || o.kind == QuestFlow.Kind.GIVE_ITEM && s.personalDrops.any { drop -> drop.objective == o.id && drop.item == o.target && drop.percent == 100.0 && drop.maps.contains(e.map) && e.enemies.any { enemy -> enemy.monster == drop.monster } }) } }
            if (!bound) bound = showSupply && e.search
            if (!bound) bound = boundQuest.steps.flatMap { s -> s.objectives }.any { o -> o.id == e.objective && o.kind == QuestFlow.Kind.TALK && o.npc == e.npc && o.map == e.map && o.requiredVictories.any { v -> v.encounter == e.id && v.map == e.map && e.enemies.any { enemy -> enemy.monster == v.monster && enemy.quantity >= v.quantity } } }
            if (e.soulCapture) {
                bound = boundQuest.steps.flatMap { s -> s.objectives }.any { o -> o.id == e.objective && o.kind == QuestFlow.Kind.GIVE_SOUL && o.npc == e.npc && o.map == e.map && e.enemies.size == 1 && e.enemies[0].monster == o.target && e.enemies[0].quantity.toLong() >= o.quantity }
            }
            if (count > 8 || !bound) throw IllegalArgumentException("Encounter cannot satisfy its bound objective")
        }
        for (quest in quests) for (step in quest.steps) for (drop in step.personalDrops) if (drop.requiredEncounter > 0) {
            val e = byEncounter[drop.requiredEncounter]
            if (e == null || e.quest != quest.id || e.objective != drop.objective || !drop.maps.contains(e.map) || e.enemies.none { m -> m.monster == drop.monster }) throw IllegalArgumentException("Unbound personal encounter drop")
        }
        for (d in dialogues) {
            if (d.question <= 0 || d.npc <= 0 || d.map <= 0 || d.text == null || d.responses.isEmpty() || byQuestion.put(d.question, d) != null) throw IllegalArgumentException("Invalid dialogue")
            for (r in d.responses) {
                if (r.id <= 0 || r.mode == null || r.label == null || byResponse.put(r.id, r) != null) throw IllegalArgumentException("Invalid response")
                if (r.mode == Mode.BUY) { val o = byOffer[r.offer]; if (o == null || o.npc != d.npc || o.map != d.map) throw IllegalArgumentException("Shop response outside merchant scope") }
                else if (r.mode != Mode.CLOSE && r.mode != Mode.NATIVE && !byId.containsKey(r.quest)) throw IllegalArgumentException("Unmapped response quest")
                if (r.mode == Mode.ADVANCE && byId[r.quest]!!.steps.flatMap { s -> s.objectives }.none { o -> o.id == r.objective && o.atRecipient(d.npc, d.map) }) throw IllegalArgumentException("Unmapped dialogue objective")
                if (r.itemChoice != 0 && (r.mode != Mode.ADVANCE || byId[r.quest]!!.steps.flatMap { s -> s.objectives }.none { o -> o.id == r.objective && o.grantChoices.contains(r.itemChoice) })) throw IllegalArgumentException("Unmapped item choice response")
                if (r.mode == Mode.ADVANCE && byId[r.quest]!!.steps.flatMap { s -> s.objectives }.any { o -> o.id == r.objective && !o.grantChoices.isEmpty() && !o.grantChoices.contains(r.itemChoice) }) throw IllegalArgumentException("Missing item choice response")
                if (r.appointmentHour != -1 && (r.mode != Mode.ADVANCE || !QuestFlow.validAppointment(r.appointmentHour) || byId[r.quest]!!.steps.flatMap { s -> s.objectives }.none { o -> o.id == r.objective && o.schedulesAppointment })) throw IllegalArgumentException("Unmapped appointment response")
                if (r.mode == Mode.START && !byId[r.quest]!!.atStart(d.npc, d.map)) throw IllegalArgumentException("Wrong start NPC")
                if (r.mode == Mode.RESTART_ROUTE) {
                    val q = byId[r.quest]; val route = if (q == null) null else QuestEscorts.byStart(q, r.objective)
                    val badNpc = if (route == null) true
                        else if (route.startsWithQuest) d.npc != q!!.startNpc || d.map != q.startMap
                        else if (route.restartNpc > 0) d.npc != route.restartNpc || d.map != route.restartMap
                        else q!!.steps.flatMap { s -> s.objectives }.none { o -> o.id == r.objective && o.npc == d.npc && o.map == d.map }
                    if (badNpc) throw IllegalArgumentException("Invalid escort restart NPC")
                }
                if (r.mode == Mode.FIGHT) { val e = byEncounter[r.encounter]; if (e == null || e.quest != r.quest || e.objective != r.objective || e.npc != d.npc || e.map != d.map) throw IllegalArgumentException("Encounter response outside NPC scope") }
            }
        }
        for (d in quests) if (dialogues.flatMap { n -> n.responses }.none { r -> r.mode == Mode.START && r.quest == d.id }) throw IllegalArgumentException("No quest start route")
        for (d in quests) for (s in d.steps) for (o in s.objectives) {
            for (item in o.grantChoices) if (!ordinaryRewardTemplates.contains(item) || dialogues.flatMap { n -> n.responses }.none { r -> r.mode == Mode.ADVANCE && r.quest == d.id && r.objective == o.id && r.itemChoice == item }) throw IllegalArgumentException("Unreachable or unsupported grant choice")
            if (!ordinaryRewardTemplates.containsAll(o.itemChoices)) throw IllegalArgumentException("Unsupported hand-in choices")
            if (!itemIds.values.containsAll(o.onlyBeltTemplates)) throw IllegalArgumentException("Outfit de combate no mapeado")
        }
        for (d in quests) for (route in d.alternativeStarts.entries) if (dialogues.none { n -> n.npc == route.key && n.map == route.value && n.responses.any { r -> r.mode == Mode.START && r.quest == d.id } }) throw IllegalArgumentException("Alternative start has no dialogue route")
        for (d in quests) for (s in d.steps) for (o in s.objectives) for (recipient in o.alternativeRecipients.entries)
            if (dialogues.none { n -> n.npc == recipient.key && n.map == recipient.value && n.responses.any { r -> r.mode == Mode.ADVANCE && r.quest == d.id && r.objective == o.id } }) throw IllegalArgumentException("Alternative recipient has no hand-in route")
        for (d in quests) for (s in d.steps) for (o in s.objectives) if (o.completedAfterStart) {
            val choices = if (o.questChoices.isEmpty()) Collections.singleton(o.target) else o.questChoices
            for (id in choices) if (id == d.id || !byId.containsKey(id)) throw IllegalArgumentException("Completion dependency missing or self-referential")
        }
        for (o in offers) if (dialogues.flatMap { n -> n.responses }.none { r -> r.mode == Mode.BUY && r.offer == o.id }) throw IllegalArgumentException("No merchant offer route")
        for (e in encounters) if (!e.search && dialogues.flatMap { n -> n.responses }.none { r -> r.mode == Mode.FIGHT && r.encounter == e.id }) throw IllegalArgumentException("No encounter route")
        for (d in quests) for (s in d.steps) for (o in s.objectives) if (o.requiredEncounter > 0) { val e = byEncounter[o.requiredEncounter]; if (e == null || e.quest != d.id || e.objective != o.id) throw IllegalArgumentException("Unbound required encounter") }
        for (criterion in staticCriteria.values) QuestCriteria.parse(criterion)
        for (d in quests) for (s in d.steps) for (o in s.objectives) {
            if (o.attemptEncounter > 0) { val e = byEncounter[o.attemptEncounter]; if (e == null || e.quest != d.id || e.objective != o.id || e.npc != o.npc || e.map != o.map || !timestampedTemplates.contains(o.attemptCoupon) || !QuestEscorts.routes(d).isEmpty()) throw IllegalArgumentException("Unbound dated fight attempt") }
            for (v in o.requiredVictories) if (v.encounter > 0) { val e = byEncounter[v.encounter]; if (e == null || e.quest != d.id || e.objective != o.id || e.map != v.map) throw IllegalArgumentException("Unbound victory encounter") }
        }
    }

    fun quest(id: Int): QuestFlow.Definition? = byId[id]
    fun dialogue(id: Int): Dialogue? = byQuestion[id]
    fun response(id: Int): Response? = byResponse[id]
    fun offer(id: Int): ShopOffer? = byOffer[id]
    fun encounter(id: Int): Encounter? = byEncounter[id]

    companion object {
        @JvmStatic
        @Throws(Exception::class)
        fun load(file: Path): QuestCatalog {
            val c = ObjectMapper().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).readValue(file.toFile(), QuestCatalog::class.java); c.validate(); return c
        }

        @JvmStatic
        fun mapped(ids: Map<Int, Int>, modern: Long): Int { val id = ids[Math.toIntExact(modern)]; if (id == null || id <= 0) throw IllegalStateException("Reference ID has no approved mapping"); return id }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

