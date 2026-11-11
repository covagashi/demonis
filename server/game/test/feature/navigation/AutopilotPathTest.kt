package feature.navigation

import area.map.GameCase
import area.map.GameMap
import common.PathFinding
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

// Sprint S08, T2: AutopilotPath de upstream 1.14.8.
class AutopilotPathTest {

    private fun mapa(bloqueadas: Set<Int> = emptySet()): GameMap {
        val map = GameMap(1.toShort(), "0802221745", 15.toByte(), 17.toByte(), "", "")
        for (id in 0 until 479) {
            map.addCases(GameCase(map, id, id !in bloqueadas, true, 7.toByte(), 1.toByte(), false, -1))
        }
        return map
    }

    @Test
    fun `encuentra un camino que solo pisa celdas libres y vecinas`() {
        val map = mapa(setOf(200, 214, 215, 229))
        val path = AutopilotPath.cells(map, 186, 243)
        assertTrue(path.isNotEmpty())
        assertEquals(243, path.last().id)
        var current = 186
        for (c in path) {
            assertTrue(c.isWalkable(true, true, -1), "celda ${c.id}")
            assertTrue(('a'..'h').any { PathFinding.GetCaseIDFromDirrection(current, it, map, false) == c.id })
            current = c.id
        }
    }

    @Test
    fun `el camino codificado empieza en el origen y acaba en el destino`() {
        val map = mapa()
        val path = AutopilotPath.cells(map, 186, 243)
        val encoded = AutopilotPath.encode(map, 186, path)
        assertNotNull(encoded)
        assertTrue(encoded.startsWith("a" + common.CryptManager.cellID_To_Code2(186)))
        assertTrue(encoded.endsWith(common.CryptManager.cellID_To_Code2(243)))
    }

    @Test
    fun `una celda rodeada no es alcanzable y el camino a ella sale vacío`() {
        val centro = 200
        val vecinas = ('a'..'h').map { PathFinding.GetCaseIDFromDirrection(centro, it, mapa(), false) }.toSet()
        val map = mapa(vecinas)
        val alcanzables = AutopilotPath.reachableCells(map, 100)
        assertFalse(alcanzables.contains(centro))
        assertTrue(alcanzables.contains(300))
        assertTrue(AutopilotPath.cells(map, 100, centro).isEmpty())
        assertEquals(setOf(centro), AutopilotPath.reachableCells(map, centro))
    }

    @Test
    fun `no corta esquinas en diagonal`() {
        // Rejilla de juguete 3x3: 0 1 2 / 3 4 5 / 6 7 8, direcciones 0..7 en sentido horario
        // empezando por la derecha. Las pares son diagonales y exigen libres sus dos lados.
        val dx = intArrayOf(1, 1, 0, -1, -1, -1, 0, 1)
        val dy = intArrayOf(0, 1, 1, 1, 0, -1, -1, -1)
        val cerradas = setOf(1, 3)
        val grid = object : AutopilotPath.Grid {
            override fun next(cell: Int, direction: Int): Int {
                val x = cell % 3 + dx[(direction + 7) % 8]
                val y = cell / 3 + dy[(direction + 7) % 8]
                return if (x in 0..2 && y in 0..2) y * 3 + x else -1
            }
            override fun open(cell: Int) = cell >= 0 && cell !in cerradas
        }
        assertFalse(AutopilotPath.reachableCells(grid, 0).contains(4))
    }
}
