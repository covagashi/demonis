package feature.heroes

import client.Player
import quest.*
import java.util.*

/** Lee-only diario snapshots. Pagination never merges two captures. */
object HeroTeamJournal {
    private val CACHE = WeakHashMap<Player, Capture>()

    private class Capture(p: Player) {
        val token = UUID.randomUUID().toString()
        val at = System.currentTimeMillis()
        val socket = java.lang.ref.WeakReference<game.GameClient>(p.getGameClient())
        val quests = ArrayList<Map<String, Any?>>()
    }

    @JvmStatic
    fun read(p: Player, token: String, page: Int): Map<String, Any?> {
        synchronized(CACHE) {
            var c = CACHE.get(p)
            if (page == 0 && token.isEmpty()) {
                val fresh = Capture(p)
                c = fresh
                synchronized(p) {
                    for (entry in ArrayList(p.getQuestPerso().values)) {
                        val q = entry.quest ?: throw IllegalStateException("Catalogue absent")
                        val row = LinkedHashMap<String, Any?>()
                        row.put("id", q.id); row.put("finished", entry.isFinish); row.put("repeatable", q.isDelete)
                        val current = q.getCurrentQuestStep(entry)
                        row.put("stage", if (current == null) null else current.objectif)
                        val objectives = ArrayList<Map<String, Any?>>()
                        for (step in q.questSteps) {
                            val objective = LinkedHashMap<String, Any?>()
                            objective.put("id", step.id); objective.put("stage", step.objectif); objective.put("done", entry.isQuestStepIsValidate(step))
                            objective.put("monster", step.monsterId); objective.put("required", step.qua); objective.put("kills", entry.monsterKill.getOrDefault(step.monsterId, 0.toShort()))
                            objectives.add(objective)
                        }
                        row.put("objectives", objectives); fresh.quests.add(row)
                    }
                }
                fresh.quests.sortWith(Comparator.comparingInt { q -> q["id"] as Int }); CACHE.put(p, fresh)
            }
            val cap = c
            if (cap == null || cap.socket.get() !== p.getGameClient() || System.currentTimeMillis() - cap.at > 30000 || page < 0 || page > 100 || (page > 0 && cap.token != token)) throw IllegalArgumentException("Diario caducado")
            val pages = Math.max(1, (cap.quests.size + 9) / 10)
            if (page >= pages) throw IllegalArgumentException("Página ausente")
            val out = HeroTeamActions.result(p, "confirmed", "Diario del servidor, solo lectura")
            out.put("token", cap.token); out.put("at", cap.at); out.put("page", page); out.put("pages", pages); out.put("quests", cap.quests.subList(page * 10, Math.min(cap.quests.size, (page + 1) * 10)))
            return out
        }
    }
}
