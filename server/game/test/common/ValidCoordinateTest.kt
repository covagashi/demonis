package common

import area.map.GameCase
import area.map.GameMap
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse

// Sprint S08, T1: arreglo de upstream 1.14.8 (PathFinding.isValidCoordinate).
class ValidCoordinateTest {

    private fun mapa(w: Int, h: Int): GameMap {
        val map = GameMap(1.toShort(), "0802221745", w.toByte(), h.toByte(), "", "")
        for (id in 0 until w * h + (w - 1) * (h - 1)) {
            map.addCases(GameCase(map, id, true, true, 7.toByte(), 1.toByte(), false, -1))
        }
        return map
    }

    @Test
    fun `toda celda del mapa es una coordenada válida, también las del borde`() {
        // 15x17 es el mapa clásico (479 celdas); 14x22, el moderno de 595, donde la envolvente
        // teórica de antes recortaba celdas del borde.
        for ((w, h) in listOf(15 to 17, 14 to 22)) {
            val map = mapa(w, h)
            val rechazadas = map.getCases().filter {
                val c = GameCase.getCaseCoordonnee(map, it.id)
                !PathFinding.isValidCoordinate(map, c.x, c.y)
            }.map { it.id }
            assertEquals(emptyList(), rechazadas, "mapa ${w}x$h")
        }
    }

    @Test
    fun `una coordenada fuera del mapa o que da la vuelta a otra celda no vale`() {
        val map = mapa(15, 17)
        assertFalse(PathFinding.isValidCoordinate(map, -1, 0))
        assertFalse(PathFinding.isValidCoordinate(map, 0, -1))
        assertFalse(PathFinding.isValidCoordinate(map, 40, 0))
        // (-5, 6) da el id 9, cuyas coordenadas reales son (9, -9).
        val c = GameCase.getCaseCoordonnee(map, 9)
        assertEquals(9 to -9, c.x to c.y)
        assertFalse(PathFinding.isValidCoordinate(map, -5, 6))
    }
}
