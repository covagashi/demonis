package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestFlow.Actor
import feature.frigost.quests.QuestFlow.CollectionSite
import feature.frigost.quests.QuestFlow.Definition
import feature.frigost.quests.QuestFlow.Event
import feature.frigost.quests.QuestFlow.Kind
import feature.frigost.quests.QuestFlow.Objective
import feature.frigost.quests.QuestFlow.PersonalDrop
import feature.frigost.quests.QuestFlow.Repeat
import feature.frigost.quests.QuestFlow.Reward
import feature.frigost.quests.QuestFlow.State
import feature.frigost.quests.QuestFlow.Status
import feature.frigost.quests.QuestFlow.Step
import feature.frigost.quests.QuestFlow.Transition
import feature.frigost.quests.QuestFlow.VictoryRequirement

/** Personal escort/delivery, with a native visible follower and atomic restart.
 * Combat/loss events are server-originated; never driven by client timestamps. */
object QuestEscorts {
    class Route {
        @JvmField var startObjective = 0
        @JvmField var endObjective = 0
        @JvmField var item = 0
        @JvmField var remains = 0
        @JvmField var gfx = 0
        @JvmField var durationMillis: Long = 0
        @JvmField var lostOnCombat = true
        /** Zero preserves immediate retreat; positive counts distinct native fight starts. */
        @JvmField var combatLimit = 0
        /** First acquisition is a real personal objeto, not a diálogo gift. */
        @JvmField var acquiredItem = false
        /** A real personal combate drop starts the escort, without un artificial pickup diálogo. */
        @JvmField var capturedDrop = false
        @JvmField var startsWithQuest = false
        @JvmField var invisibleDelivery = false
        /** Timed provisions won in an exact fight; supplier reheats an expired lot. */
        @JvmField var restartNpc = 0
        @JvmField var restartMap = 0
        /** A one-time item hand-in starts this route; restart preserves that hand-in. */
        @JvmField var handoffStart = false
        @JvmField var provenance: String? = null
    }

    @JvmStatic
    fun routes(d: Definition): List<Route> = if (d.escort == null) d.escorts else listOf(d.escort!!)

    @JvmStatic
    fun active(d: Definition, s: State): Route? {
        if (s.status != Status.ACTIVE) return null
        if (routes(d).any { r -> r.capturedDrop }) {
            if (s.step >= d.steps.size) return null
            for (o in d.steps[s.step].objectives) if (s.progress.getOrDefault(o.id, 0L) < o.quantity) return routes(d).firstOrNull { r -> r.endObjective == o.id }
            return null
        }
        for (r in routes(d)) if ((r.startsWithQuest || s.progress.getOrDefault(r.startObjective, 0L) == 1L) && s.progress.getOrDefault(r.endObjective, 0L) == 0L) return r
        return null
    }

    @JvmStatic
    fun byStart(d: Definition, id: Int): Route? = routes(d).firstOrNull { r -> r.startObjective == id }

    @JvmStatic
    fun validate(d: Definition) {
        if (d.escort != null && !d.escorts.isEmpty()) throw IllegalArgumentException("Mixed legacy and sequential escorts")
        if (routes(d).any { r -> r.capturedDrop } && routes(d).any { r -> !r.capturedDrop }) throw IllegalArgumentException("Captured routes cannot overlap other escort lifecycles")
        val occupied = HashSet<Int>(); val items = HashSet<Int>()
        for (r in routes(d)) {
            if (r.item <= 0 || r.remains < 0 || r.item == r.remains || r.gfx < 0 || r.durationMillis < 0 || r.provenance == null) throw IllegalArgumentException("Incomplete escort mapping")
            if (r.combatLimit < 0 || r.combatLimit > 100 || r.combatLimit > 0 && !r.lostOnCombat) throw IllegalArgumentException("Presupuesto de combate de escolta inválido")
            if (r.handoffStart && (r.startsWithQuest || r.acquiredItem || r.capturedDrop || r.invisibleDelivery)) throw IllegalArgumentException("La escolta de handoff debe tener un inicio explícito ordinario")
            if (r.acquiredItem && (r.startsWithQuest || r.invisibleDelivery || r.remains != 0)) throw IllegalArgumentException("Acquired companion needs explicit pickup and hand-in")
            if (if (r.invisibleDelivery) (r.gfx != 0 || r.durationMillis <= 0 || r.remains != 0 || r.lostOnCombat) else r.gfx == 0) throw IllegalArgumentException("Invisible route needs a timed delivery, not an invisible companion")
            if (r.restartNpc < 0 || r.restartMap < 0 || (r.restartNpc > 0) != (r.restartMap > 0) || r.restartNpc > 0 && (!r.invisibleDelivery || r.startsWithQuest)) throw IllegalArgumentException("Invalid timed supplier")
            if (r.capturedDrop) {
                if (r.startObjective != 0 || r.startsWithQuest || r.acquiredItem || r.invisibleDelivery || r.remains != 0 || r.durationMillis != 0L) throw IllegalArgumentException("Captured route needs an actual drop and direct hand-in")
                val stage = d.steps.firstOrNull { s -> s.objectives.any { o -> o.id == r.endObjective } } ?: throw IllegalArgumentException("Captured endpoint absent")
                val end = stage.objectives.first { o -> o.id == r.endObjective }
                if (!stage.ordered || end.kind != Kind.GIVE_ITEM || end.target != r.item || end.quantity != 1L || end.npc <= 0 || end.map <= 0 || !end.grantItems.isEmpty() || !occupied.add(end.id) || stage.personalDrops.none { drop -> drop.objective == end.id && drop.item == r.item && drop.limit == 1L }) throw IllegalArgumentException("Captured route lacks its personal acquisition or hand-in")
                continue
            }
            if (!items.add(r.item) || r.remains > 0 && !items.add(r.remains)) throw IllegalArgumentException("Sequential escorts need distinct supplies")
            if (r.startsWithQuest && routes(d).size != 1) throw IllegalArgumentException("Initial escort cannot share sequential routes")
            if (r.startsWithQuest && (r.startObjective != 0 || d.steps.size != 1 || d.startItems.size != 1 || d.startItems.getOrDefault(r.item, 0L) != 1L)) throw IllegalArgumentException("Initial escort needs one personal starting supply and stage")
            var found = false
            for (s in d.steps) { var begin = if (r.startsWithQuest) 0 else -1; var end = -1; for (i in s.objectives.indices) { val o = s.objectives[i]; if (o.id == r.startObjective) begin = i; if (o.id == r.endObjective) end = i }
                if (begin < 0 && end < 0) continue
                if (begin < 0 || end < begin || !r.startsWithQuest && end == begin || !s.ordered) throw IllegalArgumentException("Escort must stay in one ordered stage")
                for (i in begin..end) { val o = s.objectives[i]; val acquiredEndpoint = r.acquiredItem && (i == begin || i == end)
                    val combatPickup = r.invisibleDelivery && !r.startsWithQuest && i == begin
                    val valid = if (combatPickup) o.kind == Kind.KILL && o.requiredEncounter > 0 && o.singleFight && o.npc == 0 && o.map == r.restartMap && r.restartNpc > 0 else if (r.handoffStart && i == begin) o.kind == Kind.GIVE_ITEM && o.target > 0 && o.target != r.item && o.target != r.remains && o.npc > 0 && o.map > 0 && o.ingredients.isEmpty() && o.itemChoices.isEmpty() else if (acquiredEndpoint) o.kind == (if (i == begin) Kind.SHOW_ITEM else Kind.GIVE_ITEM) && o.target == r.item && o.npc > 0 && o.map > 0 else o.kind == Kind.TALK || r.invisibleDelivery && o.kind == Kind.SEARCH
                    if (!valid || o.quantity != 1L || !o.grantItems.isEmpty() || !occupied.add(o.id)) throw IllegalArgumentException("Escort route cannot overlap or replay gifts/consumption") }
                found = true
            }
            if (!found) throw IllegalArgumentException("Escort objectives absent")
        }
    }

    @JvmStatic
    fun pending(d: Definition, s: State): Boolean = active(d, s) != null

    @JvmStatic
    fun alive(d: Definition, s: State, now: Long): Boolean { val r = active(d, s); return r != null && !s.escortLost && s.escortStartedAt > 0 && now >= s.escortStartedAt && (r.durationMillis == 0L || now - s.escortStartedAt < r.durationMillis) }

    @JvmStatic
    fun restartable(d: Definition, s: State, actor: Actor, now: Long): Boolean { val r = active(d, s); return r != null && !r.capturedDrop && (!alive(d, s, now) || actor.itemCount(r.item) != 1L) }

    @JvmStatic
    fun permits(d: Definition, s: State, o: Objective, actor: Actor, now: Long): Boolean {
        val r = active(d, s); if (r == null) { val beginning = byStart(d, o.id); return beginning == null || !beginning.acquiredItem || actor.itemCount(beginning.item) == 1L }
        return alive(d, s, now) && actor.itemCount(r.item) == 1L
    }

    @JvmStatic
    fun special(d: Definition, s: State, e: Event, actor: Actor, now: Long): Transition? {
        val r = active(d, s) ?: return null
        if (e.kind != Kind.COMBAT_START && e.kind != Kind.RESTART_ROUTE) return null
        val t = Transition(); t.state = s.copy()
        if (!pending(d, s)) return t
        if (e.kind == Kind.COMBAT_START) {
            if (r.capturedDrop && s.escortStartedAt == 0L) return t
            if (!r.lostOnCombat || s.escortLost || e.escortAnchor != s.escortGeneration) return t
            if (r.combatLimit > 0) {
                if (e.fightRun == null || !e.fightRun.matches("[A-Za-z0-9-]{1,100}".toRegex()) || e.occurredAt < s.escortStartedAt || e.occurredAt > now || !t.state.escortFightRuns.add(e.fightRun)) return t
                if (t.state.escortFightRuns.size < r.combatLimit) { t.changed = true; t.state.revision = Math.addExact(s.revision, 1); return t }
            }
            t.state.escortLost = true; val held = actor.itemCount(r.item); if (held > 0) t.takeItems.put(r.item, held)
            if (r.remains > 0 && actor.itemCount(r.remains) == 0L) t.giveItems.put(r.remains, 1L)
        } else {
            if (!restartable(d, s, actor, now)) return t
            val start = if (r.startsWithQuest) null else d.steps[s.step].objectives.firstOrNull { o -> o.id == r.startObjective } ?: throw NoSuchElementException()
            if (e.target != r.startObjective || e.npc != (if (r.startsWithQuest) d.startNpc else if (r.restartNpc > 0) r.restartNpc else start!!.npc) || e.map != (if (r.startsWithQuest) d.startMap else if (r.restartMap > 0) r.restartMap else start!!.map)) return t
            var remove = r.startsWithQuest; for (o in d.steps[s.step].objectives) { if (o.id == r.startObjective) remove = true; if (remove) { t.state.progress.remove(o.id); t.state.lastActions.remove(o.id) }; if (o.id == r.endObjective) break }
            if (!r.startsWithQuest) { t.state.progress.put(r.startObjective, 1L); t.state.lastActions.put(r.startObjective, now) }; t.state.escortStartedAt = now; t.state.escortGeneration = Math.addExact(s.escortGeneration, 1); t.state.escortLost = false; t.state.escortFightRuns.clear()
            for (item in listOf(r.item, r.remains)) { if (item <= 0) continue; val held = actor.itemCount(item); if (held > 0) t.takeItems.put(item, held) }; t.giveItems.put(r.item, 1L)
        }
        t.changed = true; t.state.revision = Math.addExact(s.revision, 1); return t
    }

    @JvmStatic
    fun advanced(d: Definition, before: State, t: Transition, actor: Actor, now: Long) {
        val captured = active(d, before)
        if (captured != null && captured.capturedDrop && t.giveItems.getOrDefault(captured.item, 0L) == 1L) {
            t.state.escortStartedAt = now; t.state.escortGeneration = Math.addExact(before.escortGeneration, 1); t.state.escortLost = false; t.state.escortFightRuns.clear()
        }
        for (r in routes(d)) {
            if (t.completedObjectives.contains(r.startObjective)) {
                if (!r.acquiredItem) {
                    for (item in listOf(r.item, r.remains)) { if (item <= 0) continue; val held = actor.itemCount(item); if (held > 0) t.takeItems.put(item, held) }
                    t.giveItems.put(r.item, 1L)
                }
                t.state.escortStartedAt = now; t.state.escortGeneration = Math.addExact(before.escortGeneration, 1); t.state.escortLost = false; t.state.escortFightRuns.clear()
            }
            if (t.completedObjectives.contains(r.endObjective)) {
                if (!r.acquiredItem && !r.capturedDrop) t.takeItems.put(r.item, 1L); t.state.escortStartedAt = 0; t.state.escortLost = false; t.state.escortFightRuns.clear()
            }
        }
    }
}
