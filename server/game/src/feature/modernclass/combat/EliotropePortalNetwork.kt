/*
Versión: 1.0.121-r143
Author: Demonis contributor
Script/File: EliotropePortalNetwork.java
Descripción: Modélise los portails Eliotrope como de entités oficio ordonnées, actives y indépendantes de Luchador/GFX.
Ejecutar como: Servidor Game Demonis / self-tests r143
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameMap
import java.util.ArrayList
import java.util.Collections
import java.util.Comparator
import java.util.LinkedHashMap

class EliotropePortalNetwork {

    private val portalsByOwner = LinkedHashMap<Int, MutableList<PortalEntity>>()
    private var nextBusinessId = 1L
    private var nextOrder = 1L

    @Synchronized
    fun place(ownerId: Int, ownerTeam: Int, cellId: Int, turn: Int, stateId: Int): PlacementResult {
        if (ownerId == 0 || cellId < 0) return PlacementResult.rejected("INVALID_ARGUMENT")
        if (findAt(cellId) != null) return PlacementResult.rejected("CELL_ALREADY_HAS_PORTAL")
        var owned = portalsByOwner[ownerId]
        if (owned == null) {
            owned = ArrayList()
            portalsByOwner[ownerId] = owned
        }
        var replaced: PortalEntity? = null
        val team = ArrayList<PortalEntity>()
        for (values in portalsByOwner.values) for (p in values) if (p.ownerTeam == ownerTeam) team.add(p)
        if (team.size >= MAX_PORTALS_PER_OWNER) {
            team.sortWith(Comparator.comparingLong(PortalEntity::getOrder))
            replaced = team[0]
            portalsByOwner[replaced.ownerId]!!.remove(replaced)
        }
        val entity = PortalEntity(nextBusinessId++, ownerId, ownerTeam, cellId,
                nextOrder++, turn, stateId, true, Int.MIN_VALUE)
        owned.add(entity)
        return PlacementResult.placed(entity, replaced)
    }

    @Synchronized
    fun deactivate(ownerId: Int, cellId: Int, currentTurn: Int, durationTurns: Int): Boolean {
        val portal = findOwnedAt(ownerId, cellId)
        if (portal == null || !portal.active) return false
        portal.active = false
        portal.deactivatedUntilTurn = currentTurn + Math.max(1, durationTurns)
        return true
    }

    @Synchronized
    fun beginTurn(currentTurn: Int): List<PortalEntity> {
        val reactivated = ArrayList<PortalEntity>()
        for (values in portalsByOwner.values) {
            for (portal in values) {
                if (!portal.active && currentTurn > portal.deactivatedUntilTurn) {
                    portal.active = true
                    reactivated.add(portal.copy())
                }
            }
        }
        return Collections.unmodifiableList(reactivated)
    }

    @Synchronized
    fun suspend(ownerId: Int, cellId: Int): Boolean {
        val portal = findOwnedAt(ownerId, cellId)
        if (portal == null || !portal.active) return false
        portal.active = false
        portal.deactivatedUntilTurn = Int.MAX_VALUE
        return true
    }

    @Synchronized
    fun activate(cellId: Int): Boolean {
        val portal = findAt(cellId) ?: return false
        portal.active = true
        portal.deactivatedUntilTurn = Int.MIN_VALUE
        return true
    }

    @Synchronized
    fun resolve(ownerId: Int, entryCellId: Int, currentTurn: Int): PortalRoute {
        beginTurn(currentTurn)
        val active = activeOwned(ownerId)
        if (active.size < 2) return PortalRoute.none()
        var entryIndex = -1
        for (i in active.indices) {
            if (active[i].cellId == entryCellId) {
                entryIndex = i
                break
            }
        }
        if (entryIndex < 0) return PortalRoute.none()
        val ordered = ArrayList<PortalEntity>()
        ordered.add(active[entryIndex])
        for (offset in 1 until active.size) {
            ordered.add(active[(entryIndex + offset) % active.size])
        }
        return PortalRoute(ordered)
    }

    /** Actual mapa routing: nearest unused portal, with the reference angular tie-break. */
    @Synchronized
    fun resolve(ownerId: Int, entryCellId: Int, currentTurn: Int, map: GameMap?): PortalRoute {
        if (map == null) return PortalRoute.none()
        beginTurn(currentTurn)
        val ownerEntry = findOwnedAt(ownerId, entryCellId)
        if (ownerEntry == null) return PortalRoute.none()
        val remaining = ArrayList<PortalEntity>()
        for (values in portalsByOwner.values) for (p in values) if (p.ownerTeam == ownerEntry.ownerTeam && p.active) remaining.add(p)
        var entry: PortalEntity? = null
        for (portal in remaining) if (portal.cellId == entryCellId) entry = portal
        if (entry == null || remaining.size < 2) return PortalRoute.none()
        val path = ArrayList<PortalEntity>()
        path.add(entry)
        remaining.remove(entry)
        while (remaining.isNotEmpty()) {
            val origin = map.getCase(path[path.size - 1].cellId)
            if (origin == null) return PortalRoute.none()
            var best = Int.MAX_VALUE
            val closest = ArrayList<PortalEntity>()
            for (portal in remaining) {
                val cell = map.getCase(portal.cellId) ?: continue
                val distance = Math.abs(cell.getModernCoordX() - origin.getModernCoordX()) + Math.abs(cell.getModernCoordY() - origin.getModernCoordY())
                if (distance < best) {
                    best = distance
                    closest.clear()
                }
                if (distance == best) closest.add(portal)
            }
            if (closest.isEmpty()) return PortalRoute.none()
            closest.sortWith(Comparator.comparingDouble { p -> angle(origin, map.getCase(p.cellId)!!) })
            var next = closest[0]
            var previous = closest[closest.size - 1]
            for (portal in closest) {
                val a = map.getCase(previous.cellId)
                val b = map.getCase(portal.cellId)
                val ax = a!!.getModernCoordX() - origin.getModernCoordX()
                val ay = a!!.getModernCoordY() - origin.getModernCoordY()
                val bx = b!!.getModernCoordX() - origin.getModernCoordX()
                val by = b!!.getModernCoordY() - origin.getModernCoordY()
                if (ax * by - ay * bx < 0) {
                    next = previous
                    break
                }
                previous = portal
            }
            path.add(next)
            remaining.remove(next)
        }
        return PortalRoute(path)
    }

    @Synchronized
    fun findAt(cellId: Int): PortalEntity? {
        for (values in portalsByOwner.values) {
            for (portal in values) if (portal.cellId == cellId) return portal
        }
        return null
    }

    @Synchronized
    fun findOwnedAt(ownerId: Int, cellId: Int): PortalEntity? {
        val values = portalsByOwner[ownerId] ?: return null
        for (portal in values) if (portal.cellId == cellId) return portal
        return null
    }

    @Synchronized
    fun snapshotOwned(ownerId: Int): List<PortalEntity> {
        val values = portalsByOwner[ownerId] ?: return Collections.emptyList()
        val copy = ArrayList<PortalEntity>()
        for (portal in values) copy.add(portal.copy())
        copy.sortWith(Comparator.comparingLong(PortalEntity::getOrder))
        return Collections.unmodifiableList(copy)
    }

    @Synchronized
    fun snapshotAll(): List<PortalEntity> {
        val copy = ArrayList<PortalEntity>()
        for (values in portalsByOwner.values) {
            for (portal in values) copy.add(portal.copy())
        }
        copy.sortWith(Comparator.comparingLong(PortalEntity::getOrder))
        return Collections.unmodifiableList(copy)
    }

    @Synchronized
    fun size(): Int {
        var count = 0
        for (values in portalsByOwner.values) count += values.size
        return count
    }

    @Synchronized
    fun removeOwner(ownerId: Int): Int {
        val removed = portalsByOwner.remove(ownerId)
        return removed?.size ?: 0
    }

    @Synchronized
    fun clear() {
        portalsByOwner.clear()
    }

    private fun activeOwned(ownerId: Int): List<PortalEntity> {
        val result = ArrayList<PortalEntity>()
        val values = portalsByOwner[ownerId] ?: return result
        for (portal in values) if (portal.active) result.add(portal)
        result.sortWith(Comparator.comparingLong(PortalEntity::getOrder))
        return result
    }

    class PortalEntity internal constructor(internal val businessId: Long,
                                            internal val ownerId: Int,
                                            internal val ownerTeam: Int,
                                            internal val cellId: Int,
                                            internal val order: Long,
                                            internal val createdAtTurn: Int,
                                            internal val stateId: Int,
                                            active: Boolean,
                                            deactivatedUntilTurn: Int) {
        var active = active
            internal set
        @get:JvmName("deactivatedUntilTurnProp")
        var deactivatedUntilTurn = deactivatedUntilTurn
            internal set

        internal fun copy(): PortalEntity {
            return PortalEntity(businessId, ownerId, ownerTeam, cellId, order, createdAtTurn,
                    stateId, active, deactivatedUntilTurn)
        }

        fun getBusinessId(): Long {
            return businessId
        }

        fun getOwnerId(): Int {
            return ownerId
        }

        fun getOwnerTeam(): Int {
            return ownerTeam
        }

        fun getCellId(): Int {
            return cellId
        }

        fun getOrder(): Long {
            return order
        }

        fun getCreatedAtTurn(): Int {
            return createdAtTurn
        }

        fun getStateId(): Int {
            return stateId
        }

        fun isActive(): Boolean {
            return active
        }

        fun getDeactivatedUntilTurn(): Int {
            return deactivatedUntilTurn
        }
    }

    class PortalRoute internal constructor(private val path: List<PortalEntity>) {

        fun isResolved(): Boolean {
            return path.size >= 2
        }

        fun getPath(): List<PortalEntity> {
            return path
        }

        fun getEntry(): PortalEntity? {
            return if (isResolved()) path[0] else null
        }

        fun getExit(): PortalEntity? {
            return if (isResolved()) path[path.size - 1] else null
        }

        companion object {
            internal fun none(): PortalRoute {
                return PortalRoute(Collections.emptyList())
            }
        }
    }

    class PlacementResult internal constructor(private val placed: Boolean,
                                              private val rejection: String?,
                                              private val entity: PortalEntity?,
                                              private val replaced: PortalEntity?) {

        fun isPlaced(): Boolean {
            return placed
        }

        fun getRejection(): String? {
            return rejection
        }

        fun getEntity(): PortalEntity? {
            return entity
        }

        fun getReplaced(): PortalEntity? {
            return replaced
        }

        companion object {
            internal fun rejected(reason: String): PlacementResult {
                return PlacementResult(false, reason, null, null)
            }

            internal fun placed(entity: PortalEntity, replaced: PortalEntity?): PlacementResult {
                return PlacementResult(true, null, entity, replaced)
            }
        }
    }

    companion object {
        const val BUSINESS_TYPE = "ELIOTROPE_PORTAL"
        const val MAX_PORTALS_PER_OWNER = 4

        private fun angle(origin: area.map.GameCase, cell: area.map.GameCase): Double {
            val angle = Math.atan2((origin.getModernCoordX() - cell.getModernCoordX()).toDouble(), (cell.getModernCoordY() - origin.getModernCoordY()).toDouble())
            return if (angle < 0) angle + Math.PI * 2 else angle
        }
    }
}
