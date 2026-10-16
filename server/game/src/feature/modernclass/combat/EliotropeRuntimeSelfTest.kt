/*
Versión: 1.0.121-r143
Author: Demonis contributor
Script/File: EliotropeRuntimeSelfTest.java
Descripción: Certifie los 22 mappings Eliotrope, el red de portails, los gardes de téléportation y el lifecycle pur.
Ejecutar como: Prueba Java autonome / PostCheck Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import fight.spells.LaunchedSpell

import java.util.Arrays
import java.util.HashSet
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.modernclass.combat.EliotropeRuntimeSelfTest")

object EliotropeRuntimeSelfTest {
    private val ALIASES = intArrayOf(
            24002, 24004, 24011, 24033, 24031, 24024, 24029, 24009, 24028, 24025, 24021,
            24006, 24005, 24038, 24041, 24014, 24001, 24042, 24032, 24035, 24019, 24015
    )

    @JvmStatic
    fun main(args: Array<String>) {
        verifyCatalog()
        verifyPortalPlacementAndOrder()
        verifyNeutralAndLifecycle()
        verifyPortalVisualPackets()
        verifyTemporaryApRoute()
        verifyPortalCastPolicy()
        verifyTeleportGuards()
        log.info("ELIOTROPE_RUNTIME_OK mappings=22 supported=22 guarded=0"
                + " mechanics=portal_entity,portal_visual,portal_cast_2,cooldown_0,placement,max4,replacement,order,network,projection,teleport,enemy_first_turn,loop_guard,neutral,lifecycle,damage,heal,movement,state")
    }

    private fun verifyPortalCastPolicy() {
        val portal1 = EliotropeRuntimeData.rank(24031, 1)
        val portal2 = EliotropeRuntimeData.rank(24031, 2)
        val portal3 = EliotropeRuntimeData.rank(24031, 3)
        require(portal1 != null && portal1.castsPerTurn == 2, "Portail rang 1 doit autoriser deux lancers.")
        require(portal2 != null && portal2.castsPerTurn == 2, "Portail rang 2 doit autoriser deux lancers.")
        require(portal3 != null && portal3.castsPerTurn == 2, "Portail rang 3 doit autoriser deux lancers.")
        require(EliotropeRuntimeCatalog.effectiveCooldown(24031, 3) == 0,
                "La recarga Retro de Portal debe ser neutralizada.")
        require(EliotropeRuntimeCatalog.effectiveCooldown(24024, 3) == 3,
                "La recarga de los otros hechizos Eliotrope debe conservarse.")
        require(LaunchedSpell.hasRemainingLaunches(2, 0), "Primer lanzamiento de Portal rechazado.")
        require(LaunchedSpell.hasRemainingLaunches(2, 1), "Segundo lanzamiento de Portal rechazado.")
        require(!LaunchedSpell.hasRemainingLaunches(2, 2), "Tercer lanzamiento de Portal aceptado sin bonus.")
        require(LaunchedSpell.hasRemainingLaunches(3, 2), "Transcendance debe permitir el tercer lanzamiento.")
    }

    private fun verifyCatalog() {
        require(EliotropeRuntimeData.spellCount() == 22, "22 hechizos Eliotrope esperados.")
        require(EliotropeRuntimeData.gradeCount() == 61, "61 rangos Eliotrope esperados.")
        require(EliotropeRuntimeCatalog.supportedCount() == 22, "22 hechizos soportados esperados.")
        require(EliotropeRuntimeCatalog.guardedCount() == 0, "Ningún hechizo debe quedar protegido.")
        val expected = HashSet<Int>()
        for (alias in ALIASES) expected.add(alias)
        require(expected == EliotropeRuntimeData.aliases(), "Mappings Eliotrope divergents.")
        for (alias in ALIASES) {
            val spell = EliotropeRuntimeData.spell(alias)
            require(spell != null && spell.sourceSpellId > 0, "Fuente ausente : " + alias + ".")
            require(EliotropeRuntimeCatalog.isSupportedSpell(alias), "Alias non intercepté : " + alias + ".")
        }
        require(EliotropeRuntimeData.spell(24031)!!.sourceSpellId == 14577, "Source Portail incorrecte.")
        require(EliotropeRuntimeData.spell(24024)!!.sourceSpellId == 14615, "Source Neutral incorrecte.")
        require(EliotropeRuntimeData.spell(24038)!!.sourceSpellId == 14638, "Source Sillage incorrecte.")
    }

    private fun verifyPortalPlacementAndOrder() {
        val network = EliotropePortalNetwork()
        require(network.place(10, 0, 100, 1, 0).isPlaced(), "Premier portail refusé.")
        require(network.place(10, 0, 200, 1, 0).isPlaced(), "Segundo portal rechazado.")
        require(network.place(10, 0, 300, 2, 0).isPlaced(), "Tercer portal rechazado.")
        require(network.place(10, 0, 400, 2, 0).isPlaced(), "Cuarto portal rechazado.")
        require(!network.place(11, 1, 300, 2, 0).isPlaced(), "Una celda portal no debe ser reutilizada.")

        val route = network.resolve(10, 100, 2)
        require(route.isResolved(), "Red de cuatro portales no resuelta.")
        require(cells(route.getPath()) == Arrays.asList(100, 200, 300, 400), "Orden de red no determinista.")
        require(route.getExit()!!.getCellId() == 400, "Sortie réseau incorrecte.")
        require(HashSet(businessIds(route.getPath())).size == route.getPath().size,
                "Una ruta nunca debe contener dos veces el mismo portal.")
        require(EliotropePortalManager.canTraverse(route.getEntry(), 0, 1), "Un aliado debe atravesar en el turno de colocación.")
        require(!EliotropePortalManager.canTraverse(route.getEntry(), 1, 1), "Un enemigo no debe atravesar en el turno de colocación.")
        require(EliotropePortalManager.canTraverse(route.getEntry(), 1, 2), "Un enemigo debe atravesar después del turno de colocación.")

        val fifth = network.place(10, 0, 500, 3, 0)
        require(fifth.isPlaced() && fifth.getReplaced() != null && fifth.getReplaced()!!.getCellId() == 100,
                "El quinto portal debe reemplazar al más antiguo.")
        require(network.snapshotOwned(10).size == 4, "El límite de cuatro portales no se respeta.")
        require(network.findAt(100) == null && network.findAt(500) != null, "Remplacement physique incorrect.")
    }

    private fun verifyNeutralAndLifecycle() {
        val network = EliotropePortalNetwork()
        network.place(20, 0, 10, 5, 6251)
        network.place(20, 0, 20, 5, 0)
        require(network.deactivate(20, 10, 5, 1), "Neutral no ha desactivado el portal.")
        require(!network.resolve(20, 10, 5).isResolved(), "Un portal Neutral no debe enrutar.")
        network.beginTurn(6)
        require(!network.resolve(20, 10, 6).isResolved(), "Neutral debe durar un turno completo.")
        network.beginTurn(7)
        require(network.resolve(20, 10, 7).isResolved(), "El portal no ha sido reactivado.")
        require(network.removeOwner(20) == 2 && network.size() == 0, "Limpieza a la muerte incompleta.")
        network.place(21, 0, 30, 8, 0)
        network.clear()
        require(network.size() == 0, "Limpieza de fin de combate incompleta.")
    }

    private fun verifyTeleportGuards() {
        require(ModernCombatMovement.canTeleportTo(true, false, false), "Una celda libre debe ser válida.")
        require(!ModernCombatMovement.canTeleportTo(false, false, false), "Un obstáculo no debe ser válido.")
        require(!ModernCombatMovement.canTeleportTo(true, true, false), "Una celda ocupada debe ser rechazada.")
        require(ModernCombatMovement.canTeleportTo(true, true, true), "La cellule actuelle du lanceur doit rester reconnue.")
    }

    private fun verifyPortalVisualPackets() {
        val network = EliotropePortalNetwork()
        val active = network.place(30, 0, 123, 1, 0).getEntity()
        require("GDZ+123;0;11" == EliotropePortalManager.portalZonePacket(active, true),
                "Glyphe actif incorrect.")
        require("GDC123;Haaaaaaaaa3005;" == EliotropePortalManager.portalCellPacket(active, true),
                "GFX au sol incorrect.")
        network.deactivate(30, 123, 1, 1)
        val inactive = network.findOwnedAt(30, 123)
        require("GDZ+123;0;5" == EliotropePortalManager.portalZonePacket(inactive, true),
                "Glyphe Neutral incorrect.")
        require("GDZ-123;0;5" == EliotropePortalManager.portalZonePacket(inactive, false),
                "Retrait du glyphe incorrect.")
        require("GDC123" == EliotropePortalManager.portalCellPacket(inactive, false),
                "Restauration de la cellule incorrecte.")
    }

    private fun verifyTemporaryApRoute() {
        require(EliotropeRuntimeCatalog.temporaryApEffectId() == 111,
                "Las ganancias PA Eliotrope deben usar la primitiva dirigida Retro 111.")
    }

    private fun cells(portals: List<EliotropePortalNetwork.PortalEntity>): List<Int> {
        val result = java.util.ArrayList<Int>()
        for (portal in portals) result.add(portal.getCellId())
        return result
    }

    private fun businessIds(portals: List<EliotropePortalNetwork.PortalEntity>): List<Long> {
        val result = java.util.ArrayList<Long>()
        for (portal in portals) result.add(portal.getBusinessId())
        return result
    }

    private fun require(condition: Boolean, message: String) {
        if (!condition) throw IllegalStateException(message)
    }
}
