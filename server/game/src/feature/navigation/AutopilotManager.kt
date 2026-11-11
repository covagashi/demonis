package feature.navigation

import area.map.GameCase
import area.map.GameMap
import client.Player
import game.world.World
import kernel.Config
import java.util.ArrayList
import java.util.HashMap
import java.util.HashSet
import java.util.concurrent.Executors
import java.util.concurrent.ThreadFactory

object AutopilotManager {

    private const val MOVEMENT_ACK_MIN_TIMEOUT_MS = 10000L
    private const val MOVEMENT_ACK_MAX_TIMEOUT_MS = 30000L
    private const val MOVEMENT_ACK_PER_CELL_MS = 350L
    private const val MAP_READY_TIMEOUT_MS = 15000L
    private const val COORDINATE_ROUTE_SEARCH_TIMEOUT_MS = 5000L
    private const val FRIGOST_OUTDOOR_SUBAREA_MIN = 800
    private const val FRIGOST_OUTDOOR_SUBAREA_MAX = 812
    private const val FRIGOST_DUNGEON_SUBAREA_MIN = 813
    private const val FRIGOST_DUNGEON_SUBAREA_MAX = 826

    private val sessions = HashMap<Int, Session>()
    private val coordinateRouteExecutor = Executors.newSingleThreadExecutor(ThreadFactory { runnable ->
        val thread = Thread(runnable, "Demonis-Autopilot-RouteSearch")
        thread.isDaemon = true
        thread
    })
    private var coordinateRouteWorkerBusy = false

    @Synchronized
    fun start(player: Player?, destinationMap: Short): Boolean {
        if (player == null || !Config.INSTANCE.AUTOPILOT_ENABLED) {
            return false
        }
        if (player.getFight() != null || player.getCurMap() == null || player.getCurCell() == null) {
            return false
        }

        cancel(player, false)

        if (player.getCurMap().getId() == destinationMap) {
            player.sendMessage("<b>Autopilot :</b> ya estás en el mapa " + destinationMap + ".")
            return true
        }

        val route = WorldNavigation.findRoute(
            player.getCurMap().getId(),
            player.getCurCell()!!.getId(),
            destinationMap,
            Config.INSTANCE.AUTOPILOT_MAX_MAPS
        )

        if (route.isEmpty()) {
            player.sendMessage("<b>Autopilot :</b> ninguna ruta segura encontrada hacia el mapa " + destinationMap + ".")
            return false
        }

        return activateRoute(player, destinationMap, route)
    }

    private fun activateRoute(player: Player?, destinationMap: Short, route: List<WorldNavigation.Transition>?): Boolean {
        if (player == null || route == null || route.isEmpty()) {
            return false
        }

        cancel(player, false)
        val session = Session(player, destinationMap, ArrayList(route))
        sessions.put(player.getId(), session)
        player.setBlockMovement(true)
        player.sendMessage("<b>Autopilot activo :</b> " + route.size + " cambio(s) de mapa previsto(s).")
        return true
    }

    /**
     * Arranca el Autopilot desde de coordenadas de minimap / mapa del mundo.
     * Varios mapas pudiendo compartir los mismos coordenadas, la destino retención
     * es el mapa del mismo súper-área con la ruta segura más courte.
     */
    @Synchronized
    fun startAtCoordinates(player: Player?, mapX: Int, mapY: Int): Boolean {
        if (player == null || !Config.INSTANCE.AUTOPILOT_ENABLED) {
            return false
        }
        if (player.getFight() != null || player.getCurMap() == null || player.getCurCell() == null) {
            return false
        }

        val currentMap = player.getCurMap()

        // Las mazmorras usan frecuentemente de salidas conditionnelles voluntariamente
        // absentes del graphe seguro Demonis. Una recherche global desde estos mapas podía
        // convertirse extremadamente coûteuse para una destino extérieure.
        if (isAutopilotDungeon(currentMap)) {
            player.sendMessage("<b>Autopilot :</b> no disponible desde una mazmorra. Sal primero de la mazmorra y reinicia la ruta.")
            return false
        }

        if (coordinateRouteWorkerBusy) {
            player.sendMessage("<b>Autopilot :</b> ya hay un cálculo de ruta en curso. Reintenta en unos segundos.")
            return false
        }

        val candidates = World.world.getMapByPosInArrayPlayer(mapX, mapY, player)
        if (candidates == null || candidates.isEmpty()) {
            player.sendMessage("<b>Autopilot :</b> ningún mapa accesible en [" + mapX + "," + mapY + "].")
            return false
        }

        // Una mismo coordonnée puede referenciar de nombreuses casas/intérieurs.
        // Les maps de donjon ne sont jamais retenues comme destination automatique ;
        // cuando un mapa outdoor existe, ella es prioritaire como en el TP GM natif.
        val safeCandidates = ArrayList<GameMap>()
        val outdoorCandidates = ArrayList<GameMap>()

        for (candidate in candidates) {
            if (candidate == null || isAutopilotDungeon(candidate)) {
                continue
            }
            safeCandidates.add(candidate)
            if (candidate.getOutDoor() == 1) {
                outdoorCandidates.add(candidate)
            }
        }

        var pool: MutableList<GameMap> = if (outdoorCandidates.isEmpty()) safeCandidates else outdoorCandidates
        // Upstream 1.14.8 (AutopilotManager.java:145).
        // Prefer the attested primary atlas surface, not its preconversion
        // duplicate. No IDs, conditional actions or persisted locations change.
        if (pool.stream().anyMatch { m -> feature.frigost.FrigostSurfaceIndex.isPrimary(m.getId().toInt()) }) {
            pool = ArrayList(pool)
            pool.removeIf { m -> !feature.frigost.FrigostSurfaceIndex.isPrimary(m.getId().toInt()) }
        }
        if (pool.isEmpty()) {
            player.sendMessage("<b>Autopilot :</b> este destino no contiene ningún mapa compatible con la navegación segura.")
            return false
        }

        val destinationMaps = HashSet<Short>()
        var currentCoordinates = false

        for (candidate in pool) {
            if (candidate.getId() == currentMap.getId()) {
                currentCoordinates = true
            } else {
                destinationMaps.add(candidate.getId())
            }
        }

        if (destinationMaps.isEmpty()) {
            if (currentCoordinates) {
                player.sendMessage("<b>Autopilot :</b> ya estás en [" + mapX + "," + mapY + "].")
                return true
            }
            player.sendMessage("<b>Autopilot :</b> ningún destino seguro en [" + mapX + "," + mapY + "].")
            return false
        }

        val sourceMap = currentMap.getId()
        val sourceCell = player.getCurCell()!!.getId()
        val playerId = player.getId()
        val targetSnapshot = HashSet(destinationMaps)

        coordinateRouteWorkerBusy = true

        try {
            coordinateRouteExecutor.submit(Runnable {
                try {
                    val route = WorldNavigation.findRouteToAny(
                        sourceMap,
                        sourceCell,
                        targetSnapshot,
                        Config.INSTANCE.AUTOPILOT_MAX_MAPS,
                        COORDINATE_ROUTE_SEARCH_TIMEOUT_MS
                    )

                    finishCoordinateRouteSearch(
                        player,
                        playerId,
                        sourceMap,
                        sourceCell,
                        mapX,
                        mapY,
                        route
                    )
                } catch (e: RuntimeException) {
                    finishCoordinateRouteSearchFailure(player, playerId)
                }
            })
        } catch (e: RuntimeException) {
            coordinateRouteWorkerBusy = false
            player.sendMessage("<b>Autopilot :</b> imposible iniciar el cálculo de la ruta.")
            return false
        }

        return true
    }

    /**
     * Los mapas importées de Frigost I/II portent historiquement el bit 4 en
     * capabilities, incluido sobria 79 mapas extérieures. Este bit  puede así que
     * no servir único a distinguir las mazmorras para el Autopilot. Los bajo-zonas
     * 800-812 sont le monde extérieur certifié ; 813-826 sont les parcours de
     * mazmorras Demonis. Fuera de Frigost, el comportement Retro natif es conservado.
     */
    private fun isAutopilotDungeon(map: GameMap?): Boolean {
        if (map == null) {
            return true
        }

        val subAreaId = if (map.getSubArea() == null) -1 else map.getSubArea()!!.id
        // Upstream 1.14.8 (AutopilotManager.java:229): las subzonas exteriores importadas
        // conservan el bit4 histórico; solo la lista de superficie principal lo anula. Las
        // mazmorras de verdad y los mapas interiores no cambian.
        if (!(subAreaId >= FRIGOST_DUNGEON_SUBAREA_MIN && subAreaId <= FRIGOST_DUNGEON_SUBAREA_MAX) &&
            map.getOutDoor() == 1 && feature.frigost.FrigostSurfaceIndex.isPrimary(map.getId().toInt())
        ) {
            return false
        }
        return isAutopilotDungeon(subAreaId, java.lang.Boolean.TRUE == map.isDungeon())
    }

    fun isAutopilotDungeon(subAreaId: Int, nativeDungeon: Boolean): Boolean {
        if (subAreaId >= FRIGOST_OUTDOOR_SUBAREA_MIN && subAreaId <= FRIGOST_OUTDOOR_SUBAREA_MAX) {
            return false
        }
        if (subAreaId >= FRIGOST_DUNGEON_SUBAREA_MIN && subAreaId <= FRIGOST_DUNGEON_SUBAREA_MAX) {
            return true
        }
        return nativeDungeon
    }

    @Synchronized
    private fun finishCoordinateRouteSearchFailure(player: Player?, playerId: Int) {
        coordinateRouteWorkerBusy = false
        if (player != null && player.getId() == playerId && player.isOnline()) {
            player.sendMessage("<b>Autopilot :</b> el cálculo de la ruta fue interrumpido por un error interno.")
        }
    }

    @Synchronized
    private fun finishCoordinateRouteSearch(
        player: Player?,
        playerId: Int,
        sourceMap: Short,
        sourceCell: Int,
        mapX: Int,
        mapY: Int,
        route: List<WorldNavigation.Transition>?
    ) {
        coordinateRouteWorkerBusy = false

        if (player == null
            || player.getId() != playerId
            || !player.isOnline()
            || player.getGameClient() == null
            || player.getFight() != null
            || player.getCurMap() == null
            || player.getCurCell() == null) {
            return
        }

        // Nunca arranca tardivement un trayecto si el jugador a bougé durante
        // el cálculo asynchrone.
        if (player.getCurMap().getId() != sourceMap || player.getCurCell()!!.getId() != sourceCell) {
            player.sendMessage("<b>Autopilot :</b> cálculo cancelado porque tu posición ha cambiado.")
            return
        }

        if (route == null || route.isEmpty()) {
            player.sendMessage("<b>Autopilot :</b> ninguna ruta segura encontrada hacia [" + mapX + "," + mapY + "].")
            return
        }

        val destinationMap = route[route.size - 1].destinationMap
        activateRoute(player, destinationMap, route)
    }

    @Synchronized
    fun startEdge(player: Player?, direction: String?): Boolean {
        if (player == null || !Config.INSTANCE.NAVIGATION_EDGE_ENABLED) {
            return false
        }
        if (player.getFight() != null || player.getCurMap() == null || player.getCurCell() == null) {
            return false
        }

        val transition = WorldNavigation.findBestEdgeTransition(
            player.getCurMap(),
            player.getCurCell()!!.getId(),
            direction
        )

        if (transition == null) {
            player.sendMessage("<b>Navegación :</b> ninguna salida accesible en este borde. Usa .navinfo para mostrar las transiciones detectadas.")
            return false
        }

        cancel(player, false)
        val route = ArrayList<WorldNavigation.Transition>()
        route.add(transition)
        val session = Session(player, transition.destinationMap, route)
        sessions.put(player.getId(), session)
        player.setBlockMovement(true)
        player.sendMessage("<b>Navigation :</b> sortie " + direction + " selectionnee.")
        return true
    }

    @Synchronized
    fun update() {
        val now = System.currentTimeMillis()
        val snapshot = ArrayList(sessions.values)

        for (session in snapshot) {
            val player = session.player
            if (player == null || !player.isOnline() || player.getGameClient() == null) {
                removeSession(session, false, null)
                continue
            }
            if (player.getFight() != null) {
                removeSession(session, true, "combate iniciado")
                continue
            }
            if (player.getCurMap() == null || player.getCurCell() == null) {
                removeSession(session, true, "posición jugador inválida")
                continue
            }

            if (session.waitingMovement) {
                if (now >= session.movementAckDeadline) {
                    removeSession(session, true, "acuse de fin de movimiento no recibido")
                }
                continue
            }

            if (session.waitingMapReady) {
                if (now >= session.mapReadyDeadline) {
                    removeSession(session, true, "carga del nuevo mapa no confirmada por el cliente")
                }
                continue
            }

            if (session.routeIndex >= session.route.size) {
                if (player.getCurMap().getId() == session.destinationMap) {
                    removeSession(session, true, "destination atteinte")
                } else {
                    removeSession(session, true, "map inattendue")
                }
                continue
            }

            val transition = session.route[session.routeIndex]
            if (player.getCurMap().getId() != transition.sourceMap) {
                removeSession(session, true, "route desynchronisee")
                continue
            }

            beginMovement(session, transition, now)
        }
    }

    private fun beginMovement(session: Session, transition: WorldNavigation.Transition, now: Long) {
        val player = session.player!!
        val map = player.getCurMap()
        val currentCell = player.getCurCell()!!.getId()

        session.pendingTransition = transition
        // Upstream 1.14.8 (AutopilotManager.java:405), sin el plan de borde de BorderCrossing, que no se porta.
        MapPrefetch.hint(player, transition)

        if (currentCell == transition.sourceCell) {
            completeMovement(session)
            return
        }

        // Upstream 1.14.8 (AutopilotManager.java:412): camino local de AutopilotPath, el mismo que
        // usa la búsqueda de rutas.
        val pathCells = AutopilotPath.cells(map, currentCell, transition.sourceCell)
        val path = AutopilotPath.encode(map, currentCell, pathCells)

        if (pathCells == null || pathCells.isEmpty() || path == null || path.isEmpty()) {
            removeSession(session, true, "sortie inaccessible")
            return
        }

        val nativeActionId = player.getGameClient().startAutopilotMovement(path)
        if (nativeActionId < 0) {
            removeSession(session, true, "imposible iniciar el movimiento nativo")
            return
        }

        session.pendingActionId = nativeActionId
        session.waitingMovement = true
        var movementTimeout = 5000L + pathCells.size * MOVEMENT_ACK_PER_CELL_MS
        movementTimeout = Math.max(MOVEMENT_ACK_MIN_TIMEOUT_MS, Math.min(MOVEMENT_ACK_MAX_TIMEOUT_MS, movementTimeout))
        session.movementAckDeadline = now + movementTimeout
    }

    private fun completeMovement(session: Session) {
        val player = session.player!!
        val transition = session.pendingTransition

        session.waitingMovement = false
        session.pendingActionId = -1
        session.pendingTransition = null

        if (transition == null || player.getCurMap() == null || player.getCurMap().getId() != transition.sourceMap) {
            removeSession(session, true, "transición inválida")
            return
        }

        val destinationCell = player.getCurMap().getCase(transition.sourceCell)
        if (destinationCell == null || !destinationCell.isWalkable(true)) {
            removeSession(session, true, "celda de salida inválida")
            return
        }

        val oldCell = player.getCurCell()
        if (oldCell != null && oldCell.getId() != destinationCell.getId()) {
            oldCell.removePlayer(player)
            destinationCell.addPlayer(player)
            player.setCurCell(destinationCell)
        }

        player.getCurMap().onPlayerArriveOnCell(player, destinationCell.getId())
        completeNativeTransition(session, transition)
    }

    private fun completeNativeTransition(session: Session, transition: WorldNavigation.Transition) {
        val player = session.player!!

        if (player.getCurMap() == null) {
            removeSession(session, true, "transition interrompue")
            return
        }

        if (player.getCurMap().getId() != transition.destinationMap) {
            removeSession(session, true, "la celda no ha cambiado de mapa")
            return
        }

        session.routeIndex++
        session.waitingMapReady = true
        session.expectedReadyMap = player.getCurMap().getId()
        session.mapReadyDeadline = System.currentTimeMillis() + MAP_READY_TIMEOUT_MS
    }

    @Synchronized
    fun onNativeMovementAck(player: Player?, actionId: Int, success: Boolean) {
        if (player == null) {
            return
        }

        val session = sessions.get(player.getId())
        if (session == null
            || !session.waitingMovement
            || session.pendingTransition == null
            || session.pendingActionId != actionId) {
            return
        }

        session.waitingMovement = false
        session.pendingActionId = -1

        val transition = session.pendingTransition!!
        session.pendingTransition = null

        if (!success) {
            removeSession(session, true, "mouvement interrompu")
            return
        }

        completeNativeTransition(session, transition)
    }

    @Synchronized
    fun onClientMapReady(player: Player?) {
        if (player == null || player.getCurMap() == null) {
            return
        }

        val session = sessions.get(player.getId())
        if (session == null || !session.waitingMapReady) {
            return
        }

        if (player.getCurMap().getId() != session.expectedReadyMap) {
            return
        }

        session.waitingMapReady = false
        session.expectedReadyMap = 0
        session.mapReadyDeadline = 0L
    }

    @Synchronized
    fun cancel(player: Player?, notify: Boolean) {
        if (player == null) {
            return
        }
        val session = sessions.remove(player.getId())
        if (session != null) {
            player.setBlockMovement(false)
            if (notify) {
                player.sendMessage("<b>Autopilot :</b> annule.")
            }
        }
    }

    @Synchronized
    fun isActive(player: Player?): Boolean = player != null && sessions.containsKey(player.getId())

    private fun removeSession(session: Session, notify: Boolean, reason: String?) {
        sessions.remove(session.player!!.getId())
        // Upstream 1.14.8 (AutopilotManager.java:551).
        MapPrefetch.cancel(session.player)
        session.player.setBlockMovement(false)
        if (notify && reason != null) {
            session.player.sendMessage("<b>Autopilot :</b> " + reason + ".")
        }
    }

    @Synchronized
    fun shutdown() {
        for (session in ArrayList(sessions.values)) {
            session.player!!.setBlockMovement(false)
        }
        sessions.clear()
        coordinateRouteWorkerBusy = false
        coordinateRouteExecutor.shutdownNow()
    }

    private class Session(
        val player: Player?,
        val destinationMap: Short,
        val route: MutableList<WorldNavigation.Transition>
    ) {
        var routeIndex = 0
        var waitingMovement = false
        var pendingActionId = -1
        var movementAckDeadline = 0L
        var waitingMapReady = false
        var expectedReadyMap: Short = 0
        var mapReadyDeadline = 0L
        var pendingTransition: WorldNavigation.Transition? = null
    }
}
