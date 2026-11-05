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
                p.sendMessage("Exploración: solo disponible con vida, fuera de combate, sin acción ni intercambio en curso y fuera de zonas donde el teletransporte esté prohibido.")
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
                p.sendMessage("<b>Exploración de Frigost / Sakaï</b>: .exploration &lt;zona&gt; abre los destinos gratuitos; .exploration carte &lt;ID&gt; visita un mapa del catálogo; .exploration retour vuelve al punto de partida. Accesos individuales, sin desplazamiento automático de los Héroes ni desbloqueo de misiones.")
                for (z in FrigostExplorationData.ZONES.entries) {
                    val count = FrigostExplorationData.MAPS.values.stream().filter { e -> e.zone == z.key }.count()
                    p.sendMessage(z.key.toString() + " — " + z.value + " (" + count + " mapas): .exploration " + z.key)
                }
            } catch (expectedUnknown: IllegalArgumentException) {
                // Como el Java: argumento o destino inválido (incluye NumberFormatException).
                p.sendMessage("Exploración: destino desconocido. Consulta .exploration liste.")
            } catch (ignoredFailure: Exception) {
                // Como el Java: cualquier otro fallo deja el retorno intacto y no cobra nada.
                p.sendMessage("Exploración no disponible: se conserva el retorno y no se ha gastado nada. Contacta con la administración si el problema persiste.")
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
        p.sendMessage("Exploración libre: " + FrigostExplorationData.ZONES[zone] + ". No se ha recreado ningún escenario de misión moderno. Usa .exploration retour para volver.")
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
                p.sendMessage("Exploración: selección caducada o personaje ocupado. Vuelve a abrir el menú.")
                return true
            }
            try {
                travel(p, FrigostExplorationData.MAPS[id.toInt()])
            } catch (ignoredFailure: Exception) {
                // Como el Java: el retorno se conserva y no hay gasto.
                p.sendMessage("Exploración no disponible: se conserva el retorno y no se ha gastado nada.")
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
            p.sendMessage("Exploración: salida o llegada no disponible. Colócate en una casilla libre, fuera de las zonas de paso.")
            return
        }
        // Persist BEFORE any teleport. Existing origin is never silently replaced.
        RETURNS.remember(p.getId(), p.getAccID(), originMap.getId().toInt(), originCell.getId())
        p.teleport(e.id.toShort(), e.cell)
        if (checkNotNull(p.curMap).getId().toInt() == e.id && checkNotNull(p.getCurCell()).getId() == e.cell)
            p.sendMessage("Exploración: mapa " + e.id + " [" + e.x + "," + e.y + "], mundo " + e.world + ". Para volver al punto de partida: .exploration retour.")
    }

    private fun back(p: Player) {
        val origin = RETURNS.read(p.getId(), p.getAccID())
        if (origin == null) {
            p.sendMessage("Exploración: no hay ningún punto de partida registrado.")
            return
        }
        val m = World.world.getMap(origin[0].toShort())
        if (!idle(p, false) || !safe(m, origin[1])) {
            p.sendMessage("Exploración: retorno temporalmente no disponible. Se conserva el punto de partida.")
            return
        }
        p.teleport(origin[0].toShort(), origin[1])
        if (checkNotNull(p.curMap).getId().toInt() == origin[0] && checkNotNull(p.getCurCell()).getId() == origin[1]) {
            RETURNS.clear(p.getId(), p.getAccID(), origin)
            p.sendMessage("Exploración: has vuelto al punto de partida.")
        }
    }

    private class Session(@JvmField val player: Int, @JvmField val origin: Int, ids: Set<Int>) {
        @JvmField val ids: Set<Int> = Collections.unmodifiableSet(HashSet(ids))
        @JvmField val created: Long = System.nanoTime()
    }
}
