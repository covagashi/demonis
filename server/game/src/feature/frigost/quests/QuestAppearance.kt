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

/** Temporary mapa-only skin derived from confirmed progress. Never writes the
 * jugador's base GFX, class, hechizos, equipment or persisted personaje record. */
object QuestAppearance {
    class Rule {
        @JvmField var beginObjective: Int = 0
        @JvmField var endObjective: Int = 0
        @JvmField var gfx: Int = 0
        @JvmField var provenance: String? = null
    }

    @JvmStatic
    fun validate(d: Definition) {
        val r = d.appearance ?: return
        if (r.gfx <= 0 || r.provenance == null || r.provenance!!.trim().isEmpty()) throw IllegalArgumentException("Incomplete quest appearance")
        var bound = false
        for (step in d.steps) {
            var begin = -1
            var end = -1
            for (i in 0 until step.objectives.size) {
                val o = step.objectives.get(i)
                if (o.id == r.beginObjective) begin = i
                if (o.id == r.endObjective) end = i
            }
            if (begin >= 0 && end > begin && step.ordered && step.objectives.get(begin).kind == Kind.SEARCH && step.objectives.get(begin).ingredients.isNotEmpty() && step.objectives.get(end).kind == Kind.TALK && step.objectives.get(end).npc > 0) bound = true
        }
        if (!bound) throw IllegalArgumentException("Appearance needs ordered consuming search and later medical dialogue")
    }

    @JvmStatic
    fun gfx(d: Definition?, s: State?): Int {
        val r = if (d == null) null else d.appearance
        if (r == null || s == null || s.quest != d!!.id || s.status != Status.ACTIVE) return 0
        for (step in d.steps) for (o in step.objectives) if (o.id == r.beginObjective && s.progress.getOrDefault(o.id, 0L) >= o.quantity && s.progress.getOrDefault(r.endObjective, 0L) == 0L) return r.gfx
        return 0
    }
}
