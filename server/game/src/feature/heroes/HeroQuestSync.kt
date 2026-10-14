package feature.heroes

import client.Player
import common.SocketManager
import game.world.World
import quest.QuestPlayer
import java.util.*

/** Receipts of successful NPC misión acciones, not permission to fuerza progression. */
object HeroQuestSync {
    private val RECENT = WeakHashMap<Player, Deque<Ticket>>()

    private class Ticket(val packet: String, val map: Int, val npc: Int) {
        val token: String = UUID.randomUUID().toString()
        val expires: Long = System.currentTimeMillis() + 30000
        val used: MutableSet<Int> = HashSet()
        val started: MutableSet<Int> = HashSet()
        val progressed: MutableSet<Int> = HashSet()
    }

    @JvmStatic
    fun snapshot(p: Player): Map<Int, Boolean> {
        val result = HashMap<Int, Boolean>()
        for (q in ArrayList(p.getQuestPerso().values))
            if (q.quest != null) result.put(q.quest!!.id, q.isFinish)
        return result
    }

    @JvmStatic
    fun changed(before: Map<Int, Boolean>, after: Map<Int, Boolean>): Boolean {
        return after.entries.any { e -> !before.containsKey(e.key) || (!before[e.key]!! && e.value) }
    }

    private fun steps(p: Player): Map<Int, String> {
        val result = HashMap<Int, String>()
        for (q in ArrayList(p.getQuestPerso().values)) if (q.quest != null) {
            val ids = q.getQuestStepString().javaSplit(";").toTypedArray(); Arrays.sort(ids); result.put(q.quest!!.id, ids.joinToString(";"))
        }
        return result
    }

    @JvmStatic
    fun perform(p: Player, packet: String, action: Runnable) {
        if (!p.getGameClient().isHeroQuestClient()) { action.run(); return }
        val npc: Int
        try { npc = if (packet.startsWith("DC")) Integer.parseInt(packet.substring(2).trim()) else p.getExchangeAction()!!.value as Int }
        catch (e: RuntimeException) { action.run(); return }
        val map = p.getCurMap().id.toInt(); val before = snapshot(p)
        val beforeSteps = steps(p)
        val oldQuests = ArrayList(p.getQuestPerso().values)
        action.run()
        val completedDeleted = oldQuests.any { q -> q.quest != null && before[q.quest!!.id] == false && q.isFinish }
        val afterSteps = steps(p)
        val stepAdvanced = afterSteps.entries.any { e -> beforeSteps.containsKey(e.key) && beforeSteps[e.key] != e.value }
        if (!changed(before, snapshot(p)) && !completedDeleted && !stepAdvanced) return
        val ticket = Ticket(packet, map, npc)
        val after = snapshot(p)
        for (quest in after.keys) if (!before.containsKey(quest)) ticket.started.add(quest)
        for (quest in before.keys) if ((before[quest] == false && after[quest] == true)
                || (afterSteps.containsKey(quest) && beforeSteps[quest] != afterSteps[quest])) ticket.progressed.add(quest)
        for (q in oldQuests) if (q.quest != null && before[q.quest!!.id] == false && q.isFinish) ticket.progressed.add(q.quest!!.id)
        synchronized(RECENT) {
            val queue = RECENT.getOrPut(p) { ArrayDeque() }
            queue.removeIf { t -> t.expires < System.currentTimeMillis() }
            while (queue.size >= 8) queue.removeFirst(); queue.addLast(ticket)
        }
        SocketManager.send(p, "YHQ|" + p.getId() + "|" + ticket.token)
    }

    @JvmStatic
    fun replay(p: Player, packet: String) {
        val parts = packet.javaSplit("|").toTypedArray()
        if (parts.size != 3 || !parts[1].matches("[0-9]{1,10}".toRegex()) || !parts[2].matches("[0-9a-f-]{36}".toRegex())) return
        val source: Player?
        try { source = World.world.getPlayer(Integer.parseInt(parts[1])) } catch (e: NumberFormatException) { return }
        if (source == null || source === p || !source.isOnline() || source.getGameClient() == null || !source.getGameClient().isHeroQuestClient()) return
        if (p.getAccount() == null || source.getAccount() == null || p.getAccount().currentIp != source.getAccount().currentIp) return
        var found: Ticket? = null
        synchronized(RECENT) {
            val queue = RECENT.get(source) ?: return
            for (t in queue) if (t.token == parts[2] && t.expires >= System.currentTimeMillis() && t.used.add(p.getId())) { found = t; break }
        }
        if (found == null) return
        synchronized(p) {
            if (!p.isOnline() || p.getFight() != null || p.isDead().toInt() != 0 || p.getExchangeAction() != null || p.getCurMap() == null || p.getCurMap().id.toInt() != found!!.map || p.getCurMap().getNpc(found!!.npc) == null) {
                p.sendMessage("Misión Héroe no sincronizada : personaje no disponible o lejos del PNJ."); return
            }
            val before = snapshot(p)
            if (found!!.started.none { q -> !before.containsKey(q) } && found!!.progressed.none { q -> before[q] == false }) {
                p.sendMessage("Misión Héroe sin cambios : misión ya tomada, terminada o aún no comenzada."); return
            }
            val beforeSteps = steps(p)
            p.getGameClient().replayHeroQuest(found!!.npc, found!!.packet)
            p.sendMessage(if (changed(before, snapshot(p)) || beforeSteps != steps(p)) "Misión Héroe sincronizada con tus propios prerrequisitos y recompensas." else "Misión Héroe sin cambios : prerrequisitos no cumplidos o acción ya efectuada.")
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

