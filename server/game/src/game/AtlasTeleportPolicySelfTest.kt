// Versión: 1.2.0
// Author: Demonis contributor
// Script/File: AtlasTeleportPolicySelfTest.java
// Descripción: Verifica los coordonnees exactes del TP y el carga de Nowel fuera de evenement.
// Run as: java -cp build/classes;librerias game.AtlasTeleportPolicySelfTest
// Contexto: Java 11 / Dofus Retro 1.43.7
package game;

import area.Area;
import area.SubArea;
import area.map.GameMap;
import game.world.World;
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.AtlasTeleportPolicySelfTest")

object AtlasTeleportPolicySelfTest {

    @JvmStatic
    fun main(args: Array<String>) {
        World.world.addArea(Area(42, 0))
        World.world.addSubArea(SubArea(320, 42))
        val nowel = map(9946, -63, -100, 320, 1)
        World.world.addMap(nowel)
        World.world.addMap(map(9981, -63, -100, 320, 0))
        require(World.world.getMap(9946.toShort()) === nowel, "Nowel must load outside Christmas")
        require(GameClient.getDirectTeleportCandidates(-63, -100)[0] === nowel, "Outdoor priority")
        require(nowel.randomFreeCellId >= 0, "Playable Nowel arrival")
        World.world.addMap(map(20697, -54, -39, 0, 1))
        require(GameClient.getDirectTeleportCandidates(-52, -39).isEmpty(), "Sin redirección de mapa vecino")
        val exact = map(21900, -52, -39, 0, 1)
        World.world.addMap(exact)
        val candidates = GameClient.getDirectTeleportCandidates(-52, -39)
        require(candidates.size == 1 && candidates[0] === exact, "Exact Sakai destination")
        log.info("AtlasTeleportPolicySelfTest OK: Nowel cargado, TP exacto, sin fallback vecino")
    }

    private fun map(id: Int, x: Int, y: Int, subarea: Int, outdoor: Int): GameMap {
        return GameMap(id.toShort(), "1", 15.toByte(), 17.toByte(), "", "|",
            "HhGaeaaaaa".repeat(479), "", "$x,$y,$subarea",
            0.toByte(), 0.toByte(), 0.toByte(), 0.toByte(), "", 0.toByte(), 0.toShort(), 0, 0, 0, outdoor, 0)
    }

    private fun require(value: Boolean, message: String) {
        if (!value) throw IllegalStateException(message)
    }
}
