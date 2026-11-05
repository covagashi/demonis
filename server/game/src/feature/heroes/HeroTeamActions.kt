package feature.heroes

import client.Player
import client.other.Party
import common.SocketManager
import area.map.GameMap
import game.GameClient
import game.world.World
import `object`.GameObject
import other.QuickSets
import java.util.*
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import client.teleport
import client.isInPrison

/** Explicit own-socket operations. A maestro capability AND the target's authenticated
 * socket are required; IP alone never grants authority. No durable action replay. */
object HeroTeamActions {
    private val CONNECTIONS = WeakHashMap<GameClient, Connection>()
    private val GRANTS = LinkedHashMap<String, Grant>()

    private class Connection {
        var sequence: Long = 0
        val receipts = LinkedHashMap<String, Receipt>()
    }

    private class Receipt(val request: String) {
        var result: Map<String, Any?>? = null
    }

    private class Grant(p: Player, val action: String, ids: Set<Int>) {
        val master: Player = p
        val connection: GameClient? = p.getGameClient()
        val targets = HashMap<Int, GameClient>()
        val expires = System.currentTimeMillis() + 30000

        init {
            for (id in ids) { val target = World.world.getPlayer(id); if (target != null && target.isOnline() && target.getGameClient() != null) targets.put(id, target.getGameClient()) }
        }
    }

    @JvmStatic
    fun result(p: Player, status: String, message: String?): MutableMap<String, Any?> { val r = LinkedHashMap<String, Any?>(); r.put("character", p.getId().toString()); r.put("status", status); r.put("message", message); return r }

    @JvmStatic
    fun unavailable(p: Player?): String? {
        if (p == null || !p.isOnline() || p.getGameClient() == null) return "Personaje desconectado"
        if (p.getFight() != null) return "Personaje en combate"
        if (p.getExchangeAction() != null || p.isAway() || p.getDoAction()) return "Personaje ocupado"
        if (p.isDead().toInt() != 0 || p.getCurMap() == null || p.getCurCell() == null) return "Personaje no disponible"
        return null
    }

    /** Explicit team regrouping only; generic cantTP/map rules remain unchanged.
     * Dungeon/atlas geography is not a team restriction. Prison, events and
     * Gladiatrool lifecycle remain protected, as do own-socket YHT grants.
     * Upstream 1.8.102 (HeroTeamActions.java:37-54). */
    @JvmStatic
    fun travel(p: Player, master: Player): MutableMap<String, Any?> {
        var problem = unavailable(p)
        if (problem != null) return result(p, "refused", problem)
        problem = unavailable(master)
        if (problem != null) return result(p, "refused", "Maestro: $problem")
        if (p.getParty() == null || p.getParty() !== master.getParty()) return result(p, "refused", "Tiene que estar en el mismo grupo")
        val pIp = p.getAccount()?.currentIp
        val masterIp = master.getAccount()?.currentIp
        if (pIp == null || masterIp == null || !pIp.equals(masterIp, ignoreCase = true)) return result(p, "refused", "Restricción del servidor: direcciones IP distintas")
        if (p.isInPrison() || master.isInPrison() || (kernel.Config.INSTANCE.AUTO_EVENT && (event.EventManager.isInEvent(p) || event.EventManager.isInEvent(master))))
            return result(p, "refused", "Reunirse está prohibido en la cárcel o durante un evento")
        val map = master.getCurMap()
        val masterCell = master.getCurCell() ?: return result(p, "refused", "Destino no transitable")
        val cell = masterCell.getId()
        if (p.isGladiaRun() || master.isGladiaRun() || kernel.Constant.isInGladiatorDonjon(p.getCurMap().getId().toInt())
                || kernel.Constant.isInGladiatorDonjon(map.getId().toInt()) || !feature.gladiatrool.GladiaRuntime.allowedTeleport(p, map.getId()))
            return result(p, "refused", "Gladiatrool: usa el recorrido de la partida")
        val target = map.getCase(cell)
        if (World.world.getMap(map.getId()) !== map || target == null || !target.isWalkable(false)) return result(p, "refused", "Destino no transitable")
        if (p.getCurMap() === map) return result(p, "already", "Ya está en el mapa del maestro")
        p.teleport(map.getId(), cell)
        val arrived = p.getCurMap() === map && p.getCurCell() === map.getCase(cell)
        return result(p, if (arrived) "confirmed" else "uncertain", if (arrived) "Ha llegado al mapa del maestro (sin coste)" else "Teletransporte sin confirmar; revisa antes de repetir")
    }

    @JvmStatic
    fun execute(p: Player, nonce: String, sequence: Long, action: String, args: Array<String>): Map<String, Any?> {
        val socket = p.getGameClient(); val c: Connection
        synchronized(CONNECTIONS) { c = CONNECTIONS.getOrPut(socket) { Connection() } }
        val request = sequence.toString() + "|" + action + "|" + args.joinToString("|"); val receipt: Receipt
        synchronized(c) {
            val old = c.receipts.get(nonce)
            if (old != null) return if (old.request == request && old.result != null) old.result!! else result(p, "uncertain", "Recibo incompatible o acción aún en curso ; ninguna repetición")
            if (sequence <= c.sequence) return result(p, "refused", "Secuencia caducada ; ninguna repetición")
            c.sequence = sequence; receipt = Receipt(request); c.receipts.put(nonce, receipt)
            while (c.receipts.size > 128) c.receipts.remove(c.receipts.keys.iterator().next())
        }
        var response: Map<String, Any?>
        try {
            val problem = unavailable(p)
            if ("world-follow" == action && args.size == 1 && (args[0] == "0" || args[0] == "1" || args[0] == "legacy")) {
                // Own authenticated socket configuración only: never movement or a rol cambio.
                if (args[0] == "legacy") p.setHeroWorldLegacyFollowing()
                else p.setHeroWorldFollowing(args[0] == "1")
                response = result(p, "confirmed", "Preferencia de seguimiento recibida")
            }
            else if (problem != null) response = result(p, "refused", problem)
            else if ("grant" == action) response = grant(p, args)
            else if (setOf("group", "follow", "travel", "unfollow", "loot-on", "loot-off").contains(action)) response = target(p, action, args)
            else if ("quickset" == action && args.size == 2) response = socket.applyHeroQuickSet(Integer.parseInt(args[0]), args[1])
            else if ("consume" == action && args.size == 2) response = socket.useHeroConsumable(java.lang.Long.parseLong(args[0]), Integer.parseInt(args[1]))
            else response = result(p, "refused", "Acción o parámetros no autorizados")
        } catch (error: Exception) { response = result(p, "uncertain", "Resultado no confirmado ; verificar el estado del personaje antes de cualquier nueva acción") }
        synchronized(c) { receipt.result = response }; return response
    }

    private fun grant(p: Player, args: Array<String>): Map<String, Any?> {
        if (args.size != 2 || !setOf("group", "follow", "travel", "unfollow", "loot-on", "loot-off").contains(args[0])) return result(p, "refused", "Plan inválido")
        val ids = HashSet<Int>(); for (id in args[1].javaSplit(",")) ids.add(Integer.parseInt(id))
        if (ids.isEmpty() || ids.size > 8 || ids.any { id -> id <= 0 }) return result(p, "refused", "Destinatarios no válidos")
        val token = UUID.randomUUID().toString()
        synchronized(GRANTS) { GRANTS.values.removeIf { g -> g.expires < System.currentTimeMillis() || g.master.getGameClient() !== g.connection }; if (GRANTS.size >= 256) return result(p, "refused", "Demasiados planes pendientes"); GRANTS.put(token, Grant(p, args[0], ids)) }
        val r = result(p, "confirmed", "Plan autorizado durante 30 segundos"); r.put("grant", token); return r
    }

    private fun target(p: Player, action: String, args: Array<String>): Map<String, Any?> {
        if (args.size != 1) return result(p, "refused", "Autorización ausente")
        // Serialized only for this scoped workflow; never invokes another GameClient.
        synchronized(GRANTS) {
            val g = GRANTS.get(args[0])
            if (g == null || g.expires < System.currentTimeMillis() || g.action != action || g.master.getGameClient() !== g.connection || g.targets.remove(p.getId()) !== p.getGameClient()) return result(p, "refused", "Autorización ausente, caducada o ya consumida")
            val master = g.master; val problem = unavailable(master); if (problem != null) return result(p, "refused", "Maestro : " + problem)
            if (master === p && "unfollow" != action) return result(p, "already", "Maestro del plano")
            if (p.getAccount() == null || master.getAccount() == null || p.getAccount().currentIp != master.getAccount().currentIp) return result(p, "refused", "Restricción del servidor: direcciones IP distintas")
            var party = master.getParty()
            if ("group" == action) {
                if (party != null && p.getParty() === party) return result(p, "already", "Ya en este grupo")
                if (p.getParty() != null) return result(p, "refused", "Ya en otro grupo ; ninguna salida automática")
                if (party != null && party.getPlayers().size >= 8) return result(p, "refused", "Grupo completo")
                if (party == null) { party = Party(master, p); master.setParty(party); p.setParty(party); SocketManager.GAME_SEND_GROUP_CREATE(master.getGameClient(), party); SocketManager.GAME_SEND_PL_PACKET(master.getGameClient(), party); SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(master.getGameClient(), party) }
                else { SocketManager.GAME_SEND_PM_ADD_PACKET_TO_GROUP(party, p); party.addPlayer(p); p.setParty(party) }
                SocketManager.GAME_SEND_GROUP_CREATE(p.getGameClient(), party); SocketManager.GAME_SEND_PL_PACKET(p.getGameClient(), party); SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(p.getGameClient(), party); SocketManager.GAME_SEND_PR_PACKET(master)
                return result(p, "confirmed", "Grupo unido")
            }
            if (party == null || p.getParty() !== party) return result(p, "refused", "Mismo grupo requerido")
            if ("loot-on" == action || "loot-off" == action) {
                if (p.getSlaveLeader() !== master || !master.getSlaves().contains(p)) return result(p, "refused", "Seguimiento del maestro requerido para el botín")
                val enabled = "loot-on" == action
                val previous = p.redirectHeroLootTo(master)
                p.setHeroLoot(master, enabled)
                return result(p, if (previous == enabled) "already" else "confirmed", if (enabled) "Botín intercambiable hacia el maestro" else "Botín conservado por este personaje")
            }
            if ("unfollow" == action) {
                val old = p.getSlaveLeader(); if (old == null || old === master && p !== master) return result(p, "already", "El seguimiento actual ya es compatible")
                if (old.getSlaves() != null) old.getSlaves().remove(p); @Suppress("NULL_FOR_NONNULL_TYPE") p.setSlaveLeader(null); return result(p, "confirmed", "Antiguo seguimiento interrumpido para este personaje seleccionado")
            }
            if ("travel" == action) {
                // Upstream 1.8.102 (HeroTeamActions.java:124).
                return travel(p, master)
            }
            if (p.getCurMap() !== master.getCurMap()) return result(p, "refused", "Mismo mapa requerido para el seguimiento")
            if (master.getSlaveLeader() != null) return result(p, "refused", "El maestro previsto ya sigue a otro maestro")
            if (p.getSlaveLeader() === master && master.getSlaves().contains(p)) return result(p, "already", "Seguimiento ya activo")
            if (p.getSlaves() != null && !p.getSlaves().isEmpty()) return result(p, "refused", "Este personaje ya dirige seguidores ; ningún cambio implícito")
            if (p.getSlaveLeader() != null) p.getSlaveLeader()!!.getSlaves().remove(p)
            p.setSlaveLeader(master); if (!master.getSlaves().contains(p)) master.addSlave(p)
            return result(p, "confirmed", "Seguimiento y entrada en combate activados hacia " + master.getName())
        }
    }

    @JvmStatic
    fun fingerprint(set: QuickSets): String {
        try { val bytes = MessageDigest.getInstance("SHA-256").digest((set.id.toString() + "|" + set.nb + "|" + set.name + "|" + set.objects).toByteArray(StandardCharsets.UTF_8)); val b = StringBuilder(); for (v in bytes) b.append(String.format("%02x", v)); return b.toString() } catch (e: Exception) { throw IllegalStateException(e) }
    }

    @JvmStatic
    fun sets(p: Player): List<Map<String, Any?>> { val r = ArrayList<Map<String, Any?>>(); for (s in World.world.getSetsByPlayer(p.getId())) r.add(mapOf("number" to s.nb, "name" to s.name, "fingerprint" to fingerprint(s))); return r }

    @JvmStatic
    fun consumable(item: GameObject?): Boolean {
        if (item == null || item.position != -1 || feature.frigost.quests.QuestPersonalItems.personal(item)) return false
        val id = item.template.getId(); val effect = if (id == 468) 110 else if (id == 580) 139 else 0
        // Current definitions audited in CONSUMABLE-AUDIT.json; fail closed after any action change.
        return effect != 0 && item.template.getOnUseActions().size == 1 && item.template.getOnUseActions().get(0).isSimpleHeroRestoration(effect)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

