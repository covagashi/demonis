package common

import area.map.GameMap
import kotlin.test.Test
import kotlin.test.assertEquals

/** Rejilla 15x17 de Dofus: una fila "par" suma 15 (b) o 14 (d); ver client/packages/game-core/src/rules/directions.ts. */
class PathFindingTest {

    private val map = GameMap(1.toShort(), "0802221745", 15.toByte(), 17.toByte(), "", "")

    @Test
    fun `getCaseIdWithPo desplaza dist celdas en las cuatro diagonales`() {
        assertEquals(130, PathFinding.getCaseIdWithPo(100, 'b', 2))
        assertEquals(128, PathFinding.getCaseIdWithPo(100, 'd', 2))
        assertEquals(70, PathFinding.getCaseIdWithPo(100, 'f', 2))
        assertEquals(72, PathFinding.getCaseIdWithPo(100, 'h', 2))
        assertEquals(100, PathFinding.getCaseIdWithPo(100, 'b', 0))
        assertEquals(100, PathFinding.getCaseIdWithPo(100, 'a', 3), "a no es diagonal: no se mueve")
        assertEquals(PathFinding.getCaseIdWithPo(100, 'b', 2), PathFinding.getValidCaseIdWithPo(100, 'b', 2))
    }

    @Test
    fun `getOpositeDirection es una involucion sobre a-h`() {
        val pairs = mapOf('a' to 'e', 'b' to 'f', 'c' to 'g', 'd' to 'h')
        for ((d, o) in pairs) {
            assertEquals(o, PathFinding.getOpositeDirection(d))
            assertEquals(d, PathFinding.getOpositeDirection(o))
        }
        assertEquals('\u0000', PathFinding.getOpositeDirection('x'))
    }

    @Test
    fun `GetCaseIDFromDirrection usa el ancho del mapa`() {
        val c = 100
        assertEquals(c + 1, PathFinding.GetCaseIDFromDirrection(c, 'a', map, false))
        assertEquals(c + 15, PathFinding.GetCaseIDFromDirrection(c, 'b', map, false))
        assertEquals(c + 29, PathFinding.GetCaseIDFromDirrection(c, 'c', map, false))
        assertEquals(c + 14, PathFinding.GetCaseIDFromDirrection(c, 'd', map, false))
        assertEquals(c - 1, PathFinding.GetCaseIDFromDirrection(c, 'e', map, false))
        assertEquals(c - 15, PathFinding.GetCaseIDFromDirrection(c, 'f', map, false))
        assertEquals(c - 29, PathFinding.GetCaseIDFromDirrection(c, 'g', map, false))
        assertEquals(c - 14, PathFinding.GetCaseIDFromDirrection(c, 'h', map, false))
    }

    @Test
    fun `en combate solo valen las diagonales y sin mapa devuelve -1`() {
        for (d in "aceg") assertEquals(-1, PathFinding.GetCaseIDFromDirrection(100, d, map, true), "dirección $d")
        assertEquals(115, PathFinding.GetCaseIDFromDirrection(100, 'b', map, true))
        assertEquals(-1, PathFinding.GetCaseIDFromDirrection(100, 'b', null, false))
        assertEquals(-1, PathFinding.GetCaseIDFromDirrection(100, 'z', map, false))
    }
}
