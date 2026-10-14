package feature.achievements

import com.fasterxml.jackson.databind.ObjectMapper
import java.nio.file.Path
import java.util.*

/** Demonis 1.6.0. Cliente entrada can never define objetivos or recompensas. */
class AchievementCatalog {
    @JvmField var schema: Int = 0
    @JvmField var version: String? = null
    @JvmField var entries: MutableList<Definition> = ArrayList()

    class Definition {
        @JvmField var id: Int = 0
        @JvmField var sourceId: Int = 0
        @JvmField var level: Int = 0
        @JvmField var points: Int = 0
        @JvmField var name: String? = null
        @JvmField var description: String? = null
        @JvmField var category: String? = null
        @JvmField var scope: String? = null
        @JvmField var enabled: Boolean = false
        @JvmField var objectives: MutableList<Objective> = ArrayList()
        @JvmField var reward: Reward? = Reward()
    }

    class Objective {
        @JvmField var key: String? = null
        @JvmField var type: String? = null
        @JvmField var label: String? = null
        @JvmField var sourceCriterion: String? = null
        @JvmField var target: Int = 0
        @JvmField var count: Int = 0
        @JvmField var sourceTarget: Int = 0
        @JvmField var sourceObjective: Int = 0
        @JvmField var mapIds: MutableList<Int> = ArrayList()
    }

    class Reward {
        @JvmField var xp: Long = 0
        @JvmField var kamas: Long = 0
        @JvmField var items: MutableList<Int> = ArrayList()
    }

    fun validate() {
        if (schema != 1 || "1.6.0" != version || entries.isEmpty()) throw IllegalArgumentException("catalog version/empty")
        val ids = HashMap<Int, Definition>()
        for (d in entries) {
            if (d.id <= 0 || ids.put(d.id, d) != null || d.name == null || d.description == null || d.category == null || !("CHARACTER" == d.scope || "ACCOUNT" == d.scope) || d.objectives.isEmpty() || d.points < 0) throw IllegalArgumentException("invalid definition " + d.id)
            if (d.reward == null || d.reward!!.xp < 0 || d.reward!!.xp > 50000 || d.reward!!.kamas < 0 || d.reward!!.kamas > 1000 || d.reward!!.items.isNotEmpty()) throw IllegalArgumentException("unsafe reward " + d.id)
            val keys = HashSet<String?>()
            for (o in d.objectives) if (o.key == null || !keys.add(o.key) || !TYPES.contains(o.type) || o.count <= 0 || o.target < 0 || o.label == null || "BOSS" == o.type && o.mapIds.isEmpty()) throw IllegalArgumentException("invalid objective " + d.id)
        }
        for (d in entries) visit(d, ids, HashSet<Int>())
    }

    fun get(id: Int): Definition? {
        for (d in entries) if (d.id == id) return d
        return null
    }

    companion object {
        @JvmField val TYPES: Set<String> = Collections.unmodifiableSet(HashSet(Arrays.asList("LEVEL", "PRESTIGE", "JOB", "QUEST", "EXPLORE", "MONSTER", "CHALLENGE_MONSTER", "BOSS", "PVM_WIN", "META")))

        @JvmStatic
        @Throws(Exception::class)
        fun load(file: Path): AchievementCatalog {
            val c = ObjectMapper().readValue(file.toFile(), AchievementCatalog::class.java)
            c.validate()
            return c
        }

        private fun visit(d: Definition, all: Map<Int, Definition>, stack: MutableSet<Int>) {
            if (!stack.add(d.id)) throw IllegalArgumentException("meta cycle")
            for (o in d.objectives) if ("META" == o.type) {
                val target = all.get(o.target)
                if (target == null || d.enabled && !target.enabled || d.scope != target.scope) throw IllegalArgumentException("meta dependency/scope")
                visit(target, all, HashSet(stack))
            }
        }
    }
}
