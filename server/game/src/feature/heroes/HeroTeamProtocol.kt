package feature.heroes

import client.Player
import common.SocketManager
import fight.Fight
import fight.Fighter
import com.fasterxml.jackson.databind.ObjectMapper
import java.util.*
import client.getMaxPod
import client.getPodUsed

/** Own authenticated sesión only. Never reads another cuenta by a supplied id. */
object HeroTeamProtocol {
    private val JSON = ObjectMapper()
    private val FIGHTS = WeakHashMap<Fight, String>()
    private val READS = WeakHashMap<Player, Long>()

    @JvmStatic
    fun receive(p: Player, packet: String) {
        val args = packet.javaSplit("|").toTypedArray()
        if (packet.length > 2048 || args.size < 3 || !args[1].matches("[0-9a-f-]{36}".toRegex())) return
        if ("read" != args[2]) {
            try {
                val answer: MutableMap<String, Any?>
                if ("quests" == args[2] && args.size == 5) { @Suppress("UNCHECKED_CAST") val m = HeroTeamJournal.read(p, args[3], Integer.parseInt(args[4])) as MutableMap<String, Any?>; answer = m }
                else if ("sets" == args[2] && args.size == 3) { answer = HeroTeamActions.result(p, "confirmed", "Conjuntos del servidor releídos"); answer.put("sets", HeroTeamActions.sets(p)) }
                else if ("consumables" == args[2] && args.size == 3) { answer = HeroTeamActions.result(p, "confirmed", "Consumibles permitidos releídos"); val items = ArrayList<Map<String, Any?>>(); for (item in ArrayList(p.getItems().values)) if (HeroTeamActions.consumable(item)) items.add(mapOf("id" to item.guid.toString(), "template" to item.template.getId(), "name" to item.template.getName(), "quantity" to item.quantity)); answer.put("items", items) }
                else if (args.size >= 4) { val values = Arrays.copyOfRange(args, 4, args.size); for (n in values.indices) values[n] = java.net.URLDecoder.decode(values[n], java.nio.charset.StandardCharsets.UTF_8); @Suppress("UNCHECKED_CAST") val m = HeroTeamActions.execute(p, args[1], java.lang.Long.parseLong(args[3]), args[2], values) as MutableMap<String, Any?>; answer = m }
                else return
                SocketManager.send(p, "YHT|" + args[1] + "|" + JSON.writeValueAsString(answer))
            } catch (error: Exception) { SocketManager.send(p, "YHT|" + args[1] + "|{\"error\":\"Respuesta no disponible ; no repetir automáticamente\"}") }
            return
        }
        if (args.size != 3) return
        val now = System.currentTimeMillis()
        synchronized(READS) { if (now - READS.getOrDefault(p, 0L) < 400) return; READS.put(p, now) }
        try { SocketManager.send(p, "YHT|" + args[1] + "|" + JSON.writeValueAsString(snapshot(p))) }
        catch (error: Exception) { SocketManager.send(p, "YHT|" + args[1] + "|{\"error\":\"Estado no disponible por ahora\"}") }
    }

    private fun fightKey(f: Fight): String { synchronized(FIGHTS) { return FIGHTS.getOrPut(f) { UUID.randomUUID().toString() } } }

    private fun actor(f: Fighter): Map<String, Any?> {
        val name = if (f.player != null) f.player!!.getName() else if (f.mob != null) f.mob!!.template.getName() else f.packetsName
        return mapOf("id" to f.id, "name" to (if (name == null || name.isEmpty()) "Entidad " + f.id else name), "summon" to f.isInvocation, "dead" to f.isDead)
    }

    @JvmStatic
    fun snapshot(p: Player): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>()
        out.put("character", p.getId().toString()); out.put("name", p.getName()); out.put("level", p.getLevel())
        out.put("observedAt", System.currentTimeMillis()); out.put("hp", p.getCurPdv()); out.put("hpMax", p.getMaxPdv())
        out.put("energy", p.getEnergy()); out.put("energyMax", 10000); out.put("pods", p.getPodUsed()); out.put("podsMax", p.getMaxPod())
        out.put("kamas", p.getKamas().toString()); out.put("job", null)
        out.put("map", if (p.getCurMap() == null) null else mapOf("id" to p.getCurMap().id, "x" to p.getCurMap().x, "y" to p.getCurMap().y))
        val party = p.getParty(); val members = ArrayList<Int>()
        if (party != null) for (member in ArrayList(party.getPlayers())) if (member != null) members.add(member.getId())
        members.sort(); out.put("group", members); out.put("chief", party?.getChief()?.getId())
        var master: Int? = null
        if (p.getSlaveLeader() != null) master = p.getSlaveLeader()!!.getId()
        else if (p.getSlaves() != null && !p.getSlaves().isEmpty()) master = p.getId()
        out.put("master", master)
        out.put("worldManaged", p.usesHeroWorldFollowing()); out.put("worldFollowing", p.allowsHeroWorldTravel())
        out.put("cell", if (p.getCurCell() == null) null else p.getCurCell()!!.getId()); out.put("worldBusy", HeroTeamActions.unavailable(p))
        out.put("fight", null); out.put("pa", null); out.put("pm", null)
        val fight = p.getFight()
        if (fight != null) {
            val own = fight.getFighterByPerso(p)
            if (own != null) { out.put("hp", own.pdv); out.put("hpMax", own.pdvMax); out.put("pa", own.getCurPa(fight)); out.put("pm", own.getCurPm(fight)) }
            val order = fight.getOrderPlaying().let { if (it == null) Collections.emptyList() else ArrayList(it) }
            val index = fight.getCurPlayer(); val actor = if (index >= 0 && index < order.size) order[index].id else null; var next: Int? = null
            var nextFighter: Fighter? = null
            if (actor != null) for (n in 1..order.size) { val f = order[(index + n) % order.size]; if (!f.isDead && !f.hasLeft()) { next = f.id; nextFighter = f; break } }
            val combat = LinkedHashMap<String, Any?>(); combat.put("id", fightKey(fight)); combat.put("state", fight.getState())
            combat.put("actor", actor); combat.put("next", next); combat.put("spectator", own == null); combat.put("dead", own != null && own.isDead)
            combat.put("actorInfo", if (actor == null) null else actor(order[index])); combat.put("nextInfo", if (nextFighter == null) null else actor(nextFighter))
            combat.put("disconnected", own != null && own.isDeconnected); combat.put("carried", own != null && own.holdedBy != null); combat.put("carrying", own != null && own.isHolding != null)
            out.put("fight", combat)
        }
        return out
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

