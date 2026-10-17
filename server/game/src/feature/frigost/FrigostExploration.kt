package feature.frigost

import area.map.GameMap
import client.Player
import client.teleport
import game.action.ExchangeAction
import game.world.World
import java.nio.file.Paths
import java.util.Collections

/** Demonis exploration, not a translation or bypass of original quest conditions.
 * Port de upstream 1.8.102 (feature/frigost/FrigostExploration.java, sprint S07). */
object FrigostExploration {
    private val RETURNS = ExplorationReturnStore(Paths.get("exploration-returns"))
    private val COMMAND = Regex("(?is)^\\.exploration(?:\\s.*)?$")
    private val WHITESPACE = Regex("\\s+")
    private val ZONE_ARG = Regex("[0-9]{1,4}")

    // getGameClient() se compara con null como en el Java (puede devolver null aunque el tipo diga lo contrario).
    @Suppress("SENSELESS_COMPARISON")
    private fun idle(p: Player?, menu: Boolean): Boolean {
        return p != null && p.isOnline() && p.getGameClient() != null && p.curMap != null &&
            p.getCurCell() != null && p.fight == null && p.isDead().toInt() == 0 &&
            !p.isBusyForJob() && !p.cantTP() && !p.isGladiaRun() && p.getGameActionOrNull() == null &&
            (p.exchangeAction == null || menu && session(p) != null)
    }

    private fun session(p: Player): Session? {
        val a = p.exchangeAction
        val value = a?.value
        return if (a != null && a.type == ExchangeAction.IN_ZAAPING && value is Session) value else null
    }

    private fun safe(m: GameMap?, cell: Int): Boolean {
        val c = m?.getCase(cell) ?: return false
        val stop = c.getOnCellStop()
        return c.isWalkable(true) && (stop == null || stop.isEmpty())
    }

    private fun admitted(e: FrigostExplorationData.Entry): Boolean {
        val m = World.world.getMap(e.id.toShort())
        return m != null && e.revision == m.getDate() && safe(m, e.cell)
    }

    private fun close(p: Player) {
        if (session(p) != null) {
            p.setExchangeAction(null)
            p.send("WV")
        }
    }

    @JvmStatic
    fun command(p: Player, message: String?): Boolean {
        // trim de Java: solo caracteres <= ' '.
        if (message == null || !COMMAND.matches(message.trim { it <= ' ' })) return false
        synchronized(p) {
            val args = message.trim { it <= ' ' }.split(WHITESPACE)
            if (!idle(p, true)) {
                p.sendMessage("Exploration : disponible vivant, hors combat, action, échange ou zone de téléportation interdite.")
                return true
            }
            close(p)
            try {
                if (args.size == 2 && args[1].equals("retour", ignoreCase = true)) {
                    back(p)
                    return true
                }
                if (args.size == 3 && args[1].equals("carte", ignoreCase = true)) {
                    val e = FrigostExplorationData.MAPS[Integer.parseInt(args[2])]
                    requireNotNull(e)
                    travel(p, e)
                    return true
                }
                if (args.size == 2 && ZONE_ARG.matches(args[1])) {
                    openZone(p, Integer.parseInt(args[1]))
                    return true
                }
                require(args.size == 1 || args.size == 2 && args[1].equals("liste", ignoreCase = true))
                p.sendMessage("<b>Exploration Frigost / Sakaï</b> : .exploration &lt;zone&gt; ouvre les destinations gratuites ; .exploration carte &lt;ID&gt; visite une carte du catalogue ; .exploration retour revient au départ. Accès individuels, sans déplacement automatique des Héros ni déverrouillage de quête.")
                for (z in FrigostExplorationData.ZONES.entries) {
                    val count = FrigostExplorationData.MAPS.values.stream().filter { e -> e.zone == z.key }.count()
                    p.sendMessage(z.key.toString() + " — " + z.value + " (" + count + " cartes) : .exploration " + z.key)
                }
            } catch (expectedUnknown: IllegalArgumentException) {
                // Como el Java: argumento o destino inválido (incluye NumberFormatException).
                p.sendMessage("Exploration : destination inconnue. Consultez .exploration liste.")
            } catch (ignoredFailure: Exception) {
                // Como el Java: cualquier otro fallo deja el retorno intacto y no cobra nada.
                p.sendMessage("Exploration indisponible : retour conservé, aucune dépense. Contactez l'administration si le problème persiste.")
            }
        }
        return true
    }

    /** Rama `.exploration <zone>` del Java, extraída tal cual (mismo orden). */
    private fun openZone(p: Player, zone: Int) {
        val ids = LinkedHashSet<Int>()
        val originMap = checkNotNull(p.curMap)
        val packet = StringBuilder("WC").append(originMap.getId())
        for (e in FrigostExplorationData.MAPS.values) {
            if (e.zone == zone && admitted(e)) {
                ids.add(e.id)
                packet.append('|').append(e.id).append(";0")
            }
        }
        require(ids.isNotEmpty())
        p.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAAPING, Session(p.getId(), checkNotNull(p.curMap).getId().toInt(), ids)))
        p.sendMessage("Exploration libre : " + FrigostExplorationData.ZONES[zone] + ". Aucun scénario de quête moderne recréé. .exploration retour pour revenir.")
        p.send(packet.toString())
    }

    /** Consume only our own native waypoint context; an invalid selection never becomes a native zaap request. */
    @JvmStatic
    fun select(p: Player?, id: Short): Boolean {
        if (p == null) return false
        synchronized(p) {
            val s = session(p) ?: return false
            val allowed = idle(p, true) && s.player == p.getId() && s.origin == p.curMap?.getId()?.toInt() &&
                System.nanoTime() - s.created < 120_000_000_000L && s.ids.contains(id.toInt())
            close(p)
            if (!allowed) {
                p.sendMessage("Exploration : sélection expirée ou personnage occupé. Rouvrez le menu.")
                return true
            }
            try {
                travel(p, FrigostExplorationData.MAPS[id.toInt()])
            } catch (ignoredFailure: Exception) {
                // Como el Java: el retorno se conserva y no hay gasto.
                p.sendMessage("Exploration indisponible : retour conservé, aucune dépense.")
            }
            return true
        }
    }

    private fun travel(p: Player, e: FrigostExplorationData.Entry?) {
        val originMap = p.curMap
        val originCell = p.getCurCell()
        if (!idle(p, false) || e == null || !admitted(e) || originMap == null || originCell == null ||
            !safe(originMap, originCell.getId())
        ) {
            p.sendMessage("Exploration : départ ou arrivée indisponible. Placez-vous sur une case libre, hors passage.")
            return
        }
        // Persist BEFORE any teleport. Existing origin is never silently replaced.
        RETURNS.remember(p.getId(), p.getAccID(), originMap.getId().toInt(), originCell.getId())
        p.teleport(e.id.toShort(), e.cell)
        if (checkNotNull(p.curMap).getId().toInt() == e.id && checkNotNull(p.getCurCell()).getId() == e.cell)
            p.sendMessage("Exploration : carte " + e.id + " [" + e.x + "," + e.y + "] — monde " + e.world + ". Retour au point de départ : .exploration retour.")
    }

    private fun back(p: Player) {
        val origin = RETURNS.read(p.getId(), p.getAccID())
        if (origin == null) {
            p.sendMessage("Exploration : aucun point de départ enregistré.")
            return
        }
        val m = World.world.getMap(origin[0].toShort())
        if (!idle(p, false) || !safe(m, origin[1])) {
            p.sendMessage("Exploration : retour temporairement indisponible. Point de départ conservé.")
            return
        }
        p.teleport(origin[0].toShort(), origin[1])
        if (checkNotNull(p.curMap).getId().toInt() == origin[0] && checkNotNull(p.getCurCell()).getId() == origin[1]) {
            RETURNS.clear(p.getId(), p.getAccID(), origin)
            p.sendMessage("Exploration : retour au point de départ effectué.")
        }
    }

    private class Session(@JvmField val player: Int, @JvmField val origin: Int, ids: Set<Int>) {
        @JvmField val ids: Set<Int> = Collections.unmodifiableSet(HashSet(ids))
        @JvmField val created: Long = System.nanoTime()
    }
}
