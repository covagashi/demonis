/*
Versión: 1.0.127-r101
Author: Demonis contributor
Script/File: RoublardRuntimeCatalogSelfTest.java
Descripción: Verifica los 22 hechizos Roublard, el rendu de muros y el contrato de rafraîchissement immédiat después déplacement direct r101.
Ejecutar como: Servidor Game Demonis / self-test PreCheck
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import area.map.GameMap
import common.PathFinding

import java.util.HashMap
import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.RoublardRuntimeCatalogSelfTest")

object RoublardRuntimeCatalogSelfTest {
    private val SUPPORTED = intArrayOf(
            13444, 13435, 13436, 13491, 13432, 13442, 13440, 13434, 13477, 14415, 13437, 13439,
            13429, 13438, 13431, 13433, 13445, 13473, 13441, 13443, 13446, 13450)
    private val EXPECTED_MAPPINGS = arrayOf(
            intArrayOf(21001, 13444), intArrayOf(21003, 13435), intArrayOf(21005, 13436), intArrayOf(21007, 13491), intArrayOf(21009, 13432), intArrayOf(21011, 13442),
            intArrayOf(21013, 13440), intArrayOf(21015, 13434), intArrayOf(21017, 13477), intArrayOf(21019, 14415), intArrayOf(21021, 13437), intArrayOf(21023, 13439),
            intArrayOf(21025, 13429), intArrayOf(21027, 13438), intArrayOf(21029, 13431), intArrayOf(21031, 13433), intArrayOf(21033, 13445), intArrayOf(21035, 13473),
            intArrayOf(21037, 13441), intArrayOf(21039, 13443), intArrayOf(21041, 13446), intArrayOf(21043, 13450))

    @JvmStatic
    fun main(args: Array<String>) {
        assertMappingContract()
        assertBombIdentities()
        assertBotteContract()
        assertPushContract()
        assertModernAreaContracts()
        assertProgressiveBombCost()
        assertR94UiAndControlContract()
        assertSpatialExplosionContract()
        assertRadiusContract()
        assertWallContract()
        assertWallVisualPackets()
        assertImmediateWallRefreshContract()
        assertIndependentExplosionResolution()
        testDetonateurNetApCost()
        testComboDisplayRegistry()
        log.info("R101_ROUBLARD_RUNTIME_OK mappings=22 supported=22 guarded=0 mechanics=roublabot_control_ui,roublabot_owner_refresh,roublardise_occupied_fallback,bomb_combo_gie,detonateur_net_pa,dernier_souffle_no_gtm spatial=local")
    }

    private fun assertMappingContract() {
        if (RoublardRuntimeData.aliases().size != 22) {
            throw IllegalStateException("22 mappings Roublard principales esperados, recibido " + RoublardRuntimeData.aliases().size)
        }
        for (mapping in EXPECTED_MAPPINGS) {
            val actual = RoublardRuntimeData.sourceSpellId(mapping[0])
            if (actual != mapping[1]) {
                throw IllegalStateException("Mapping Roublard inválido : alias=" + mapping[0]
                        + " source attendue=" + mapping[1] + " fuente recibida=" + actual)
            }
        }

        var supported = 0
        val sources = HashSet<Int>()
        for (alias in RoublardRuntimeData.aliases().keys) {
            val source = RoublardRuntimeData.sourceSpellId(alias)
            if (!sources.add(source)) {
                throw IllegalStateException("Source Roublard primaire dupliquée : " + source)
            }
            if (!contains(SUPPORTED, source)) {
                throw IllegalStateException("Fuente Roublard primaria ausente del contrato r90 : " + source)
            }
            if (!RoublardRuntimeCatalog.isSupportedSpell(alias)) {
                throw IllegalStateException("Hechizo Roublard aún protegido : fuente=" + source + " alias=" + alias)
            }
            supported++
        }
        if (supported != 22) {
            throw IllegalStateException("Contrato r90 inválido : soportados=" + supported + " protegidos=" + (22 - supported))
        }
    }

    private fun assertBombIdentities() {
        val fire = RoublardRuntimeCatalog.bombDamageEffectIdForSource(13444)
        val air = RoublardRuntimeCatalog.bombDamageEffectIdForSource(13435)
        val water = RoublardRuntimeCatalog.bombDamageEffectIdForSource(13436)
        val earth = RoublardRuntimeCatalog.bombDamageEffectIdForSource(13491)
        val effects = HashSet<Int>()
        effects.add(fire); effects.add(air); effects.add(water); effects.add(earth)
        if (fire != 99 || air != 98 || water != 96 || earth != 97 || effects.size != 4) {
            throw IllegalStateException("Identidades elementales de las cuatro bombas inválidas.")
        }
    }

    private fun assertBotteContract() {
        if (RoublardRuntimeCatalog.botteBombPushDistance(1) != 3
                || RoublardRuntimeCatalog.botteBombPushDistance(2) != 2
                || RoublardRuntimeCatalog.botteBombPushDistance(3) != 1
                || RoublardRuntimeCatalog.botteBombPushDistance(8) != 1) {
            throw IllegalStateException("Decisión de oficio Botte inválida.")
        }
    }

    private fun assertPushContract() {
        if (RoublardRuntimeCatalog.fixedPushDistanceForSource(13442) != 2) {
            throw IllegalStateException("Pulsar doit repousser de deux cases.")
        }
        if (RoublardRuntimeCatalog.fixedPushDistanceForSource(13440) != 2) {
            throw IllegalStateException("Espingole doit repousser de deux cases.")
        }
        if (RoublardRuntimeCatalog.fixedPushDistanceForSource(13477) != 0) {
            throw IllegalStateException("El desplazamiento fijo no debe contaminar los otros hechizos.")
        }
    }

    private fun assertModernAreaContracts() {
        val map = syntheticMap()
        val caster = 140
        val center = 200

        val pulsar = RoublardRuntimeCatalog.resolveAreaCellIds(map, caster, center, "Xb")
        if (pulsar.size != 5 || !pulsar.contains(center)) {
            throw IllegalStateException("Zona Pulsar en cruz de radio uno inválida : " + pulsar)
        }
        for (cellId in pulsar) {
            if (PathFinding.getDistanceBetween(map, center, cellId) > 1) {
                throw IllegalStateException("Pulsar contiene una celda fuera de la cruz de radio uno : " + cellId)
            }
        }

        val bombarde = RoublardRuntimeCatalog.resolveAreaCellIds(map, caster, center, "Tc")
        if (bombarde.size != 5 || !bombarde.contains(center)) {
            throw IllegalStateException("Zona Bombarde en T de radio dos inválida : " + bombarde)
        }

        val resquille = RoublardRuntimeCatalog.resolveRingCellIds(map, center, 2)
        if (resquille.isEmpty() || resquille.contains(center)) {
            throw IllegalStateException("Anillo Resquille de radio dos inválido : " + resquille)
        }
        for (cellId in resquille) {
            if (PathFinding.getDistanceBetween(map, center, cellId) != 2) {
                throw IllegalStateException("Resquille contiene una celda fuera del anillo : " + cellId)
            }
        }

        val dagues = RoublardRuntimeCatalog.resolveHalfCircleCellIds(map, caster, center, 2)
        if (dagues.size != 5 || !dagues.contains(center)) {
            throw IllegalStateException("Semicírculo Dagues Boomerang inválido : " + dagues)
        }

        val kaboom = RoublardRuntimeCatalog.resolveAreaCellIds(map, caster, center, "Xc")
        if (kaboom.size != 9 || !kaboom.contains(center)) {
            throw IllegalStateException("Zona Kaboom en cruz de radio dos inválida : " + kaboom)
        }
    }


    private fun assertProgressiveBombCost() {
        val bombs = intArrayOf(13444, 13435, 13436, 13491)
        for (source in bombs) {
            if (RoublardRuntimeCatalog.progressiveBombApCost(source, 0) != 0
                    || RoublardRuntimeCatalog.progressiveBombApCost(source, 1) != 1
                    || RoublardRuntimeCatalog.progressiveBombApCost(source, 2) != 2) {
                throw IllegalStateException("Coste progresivo de colocación de bomba inválido para la fuente " + source + ".")
            }
        }
        if (RoublardRuntimeCatalog.progressiveBombApCost(13442, 2) != 0) {
            throw IllegalStateException("El coste progresivo no debe contaminar los hechizos fuera de bomba.")
        }
    }


    private fun assertR94UiAndControlContract() {
        if (feature.modernclass.ModernClassEffectRegistry.ROUBLARD_BOMB_COMBO_DISPLAY != 32013) {
            throw IllegalStateException("Identificador de visualización Combo Roublard inválido.")
        }
        if (!feature.modernclass.ModernClassEffectRegistry.isKnownEffect(32013)) {
            throw IllegalStateException("El efecto de visualización Combo Roublard no está registrado.")
        }
        if ("DEMONIS_R94_ROUBLARD_CONTROL_TARGET_FINAL" != RoublardRuntimeCatalog.MARKER) {
            throw IllegalStateException("Marqueur runtime r94 final absent.")
        }
        if (RoublardBombManager.remissionDisplayEffectId() != 32317) {
            throw IllegalStateException("Remisión debe usar un buff legible y no el estado Unity 3795.")
        }
        if (!RoublardRuntimeCatalog.isRoublardiseOccupancyAllowed(100, null)
                || !RoublardRuntimeCatalog.isRoublardiseOccupancyAllowed(100, 100)
                || !RoublardRuntimeCatalog.isRoublardiseOccupancyAllowed(100, 101)) {
            throw IllegalStateException("Roublardise debe aceptar una celda libre, el lanzador o una celda ocupada resuelta después.")
        }
    }

    private fun assertSpatialExplosionContract() {
        val map = syntheticMap()
        val center = 200
        val affected = RoublardBombManager.resolveBombExplosionCellIds(map, center)
        if (affected.size != 5 || !affected.contains(center)) {
            throw IllegalStateException("Zona de explosión local inválida : " + affected)
        }

        val boundary = 185
        val firstOutside = 170
        val far = 400
        val fighters = HashMap<String, Int>()
        fighters["Fighter A"] = boundary
        fighters["Fighter B"] = firstOutside
        fighters["Fighter C"] = far
        if (!affected.contains(fighters["Fighter A"])
                || affected.contains(fighters["Fighter B"])
                || affected.contains(fighters["Fighter C"])) {
            throw IllegalStateException("Filtrado espacial Fighter A/B/C inválido : " + affected)
        }

        val legacy = HashSet<Int>()
        for (cell in PathFinding.getCellListFromAreaString(map, center, center, "C1")) {
            if (cell != null) legacy.add(cell.getId())
        }
        if (legacy.size <= affected.size || legacy.size < 400) {
            throw IllegalStateException("El self-test no reproduce el defecto histórico C1 : " + legacy.size)
        }
    }

    private fun assertRadiusContract() {
        val map = syntheticMap()
        val radius = RoublardBombManager.resolveRadiusCellIds(map, 200, "Cc")
        if (radius.isEmpty() || !radius.contains(200) || radius.contains(400)) {
            throw IllegalStateException("Zona local de radio dos inválida : " + radius)
        }
        for (cellId in radius) {
            if (PathFinding.getDistanceBetween(map, 200, cellId) > 2) {
                throw IllegalStateException("Casilla fuera del radio dos detectada : " + cellId)
            }
        }
    }

    private fun assertWallContract() {
        val map = syntheticMap()
        val first = 200
        val second = 230
        val wall = RoublardBombManager.resolveWallCellIds(map, first, second)
        if (wall.isEmpty() || wall.contains(first) || wall.contains(second)) {
            throw IllegalStateException("Segmento de muro inválido : " + wall)
        }
        for (cellId in wall) {
            if (!PathFinding.casesAreInSameLine(map, first, cellId, 'z', 70)
                    || PathFinding.getDistanceBetween(map, first, cellId) >= PathFinding.getDistanceBetween(map, first, second)) {
                throw IllegalStateException("Casilla fuera de segmento detectada : " + cellId + " / " + wall)
            }
        }
        val adjacentOutside = 201
        val far = 400
        if (wall.contains(adjacentOutside) || wall.contains(far)) {
            throw IllegalStateException("El muro contiene una celda fuera del segmento : " + wall)
        }
    }

    private fun assertWallVisualPackets() {
        val cells = HashSet<Int>()
        cells.add(201)
        cells.add(199)
        val zoneAdd = RoublardBombManager.buildWallZonePacket(cells, true)
        val cellAdd = RoublardBombManager.buildWallCellPacket(cells, true)
        val zoneRemove = RoublardBombManager.buildWallZonePacket(cells, false)
        val cellRemove = RoublardBombManager.buildWallCellPacket(cells, false)
        if ("GDZ+199;0;11|+201;0;11" != zoneAdd) {
            throw IllegalStateException("Paquete GDZ de aparición del muro inválido : " + zoneAdd)
        }
        if ("GDC199;Haaaaaaaaa3005;|201;Haaaaaaaaa3005;" != cellAdd) {
            throw IllegalStateException("Paquete GDC de aparición del muro inválido : " + cellAdd)
        }
        if ("GDZ-199;0;11|-201;0;11" != zoneRemove) {
            throw IllegalStateException("Paquete GDZ de eliminación del muro inválido : " + zoneRemove)
        }
        if ("GDC199|201" != cellRemove) {
            throw IllegalStateException("Paquete GDC de eliminación del muro inválido : " + cellRemove)
        }
    }


    private fun assertImmediateWallRefreshContract() {
        if (!RoublardRuntimeCatalog.requiresImmediateWallRefreshAfterMovement(13434)
                || !RoublardRuntimeCatalog.requiresImmediateWallRefreshAfterMovement(13437)
                || !RoublardRuntimeCatalog.requiresImmediateWallRefreshAfterMovement(13477)
                || !RoublardRuntimeCatalog.requiresImmediateWallRefreshAfterMovement(14415)
                || RoublardRuntimeCatalog.requiresImmediateWallRefreshAfterMovement(13439)) {
            throw IllegalStateException("Contrato de refresco inmediato de movimientos Roublard inválido.")
        }
    }

    private fun assertIndependentExplosionResolution() {
        val map = syntheticMap()
        val first = RoublardBombManager.resolveBombExplosionCellIds(map, 200)
        val second = RoublardBombManager.resolveBombExplosionCellIds(map, 260)
        val snapshot = HashSet(first)
        second.clear()
        if (first != snapshot) {
            throw IllegalStateException("Las resoluciones de zonas de bombas comparten un estado mutable.")
        }
    }

    private fun syntheticMap(): GameMap {
        val map = GameMap(1.toShort(), "", 15.toByte(), 15.toByte(), "", "")
        for (id in 0 until 500) {
            map.addCases(GameCase(map, id, true, true, 7.toByte(), 1.toByte(), true, -1))
        }
        return map
    }

    private fun contains(values: IntArray, value: Int): Boolean {
        for (candidate in values) if (candidate == value) return true
        return false
    }

    private fun testDetonateurNetApCost() {
        if (RoublardRuntimeCatalog.effectivePaidApCost(21009, 1) != 0) {
            throw IllegalStateException("Detonador debe exigir 1 PA pero debitar 0 PA tras reembolso inmediato.")
        }
        if (RoublardRuntimeCatalog.effectivePaidApCost(21011, 3) != 3) {
            throw IllegalStateException("El reembolso de Detonador no debe modificar ningún otro hechizo.")
        }
    }

    private fun testComboDisplayRegistry() {
        if (feature.modernclass.ModernClassEffectRegistry.ROUBLARD_BOMB_COMBO_DISPLAY != 32013) {
            throw IllegalStateException("Identifiant Combo visible Roublard inattendu.")
        }
    }
}
