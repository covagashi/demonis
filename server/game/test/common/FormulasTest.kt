package common

import fight.spells.EffectConstant
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class FormulasTest {

    @Test
    fun `countCell es 2n(n+1) con tope en 64`() {
        assertEquals(0, Formulas.countCell(0))
        assertEquals(4, Formulas.countCell(1))
        assertEquals(12, Formulas.countCell(2))
        assertEquals(8320, Formulas.countCell(64))
        assertEquals(8320, Formulas.countCell(100))
    }

    @Test
    fun `getMinJet y getMaxJet interpretan XdY+Z`() {
        assertEquals(7, Formulas.getMinJet("1d5+6"))
        assertEquals(11, Formulas.getMaxJet("1d5+6"))
        assertEquals(5, Formulas.getMinJet("3d10+2"))
        assertEquals(32, Formulas.getMaxJet("3d10+2"))
        assertEquals(15, Formulas.getMinJet("0d0+15"))
        assertEquals(15, Formulas.getMaxJet("0d0+15"))
    }

    @Test
    fun `getRandomValue devuelve 0 si el rango esta invertido y respeta los limites`() {
        assertEquals(0, Formulas.getRandomValue(5, 3))
        assertEquals(4, Formulas.getRandomValue(4, 4))
        repeat(200) {
            val v = Formulas.getRandomValue(10, 12)
            assertTrue(v in 10..12, "valor $v fuera de [10,12]")
        }
    }

    @Test
    fun `willIntAdditionOverflow y willLongAdditionOverflow`() {
        assertTrue(Formulas.willIntAdditionOverflow(Int.MAX_VALUE, 1))
        assertTrue(Formulas.willIntAdditionOverflow(Int.MIN_VALUE, -1))
        assertFalse(Formulas.willIntAdditionOverflow(Int.MAX_VALUE, -1))
        assertFalse(Formulas.willIntAdditionOverflow(1, 1))
        assertTrue(Formulas.willLongAdditionOverflow(Long.MAX_VALUE, 1))
        assertTrue(Formulas.willLongAdditionOverflow(Long.MIN_VALUE, -1))
        assertFalse(Formulas.willLongAdditionOverflow(Long.MAX_VALUE, -1))
    }

    private fun stat(id: Int, value: Int) = "${id.toString(16)}#${value.toString(16)}#0#0#0d0+$value"

    @Test
    fun `sortStatsByOrder pone PA, PM, PO, vida, agilidad, suerte, fuerza en ese orden y el resto por id`() {
        val input = listOf(
            stat(EffectConstant.STATS_ADD_FORC, 10),
            stat(EffectConstant.STATS_ADD_PROS, 5),
            stat(EffectConstant.STATS_ADD_PA, 1),
            stat(EffectConstant.STATS_ADD_PODS, 100),
            stat(EffectConstant.STATS_ADD_VITA, 50),
        ).joinToString(",")
        val expected = listOf(
            stat(EffectConstant.STATS_ADD_PA, 1),
            stat(EffectConstant.STATS_ADD_VITA, 50),
            stat(EffectConstant.STATS_ADD_FORC, 10),
            stat(EffectConstant.STATS_ADD_PODS, 100),
            stat(EffectConstant.STATS_ADD_PROS, 5),
        ).joinToString(",")
        assertEquals(expected, Formulas.sortStatsByOrder(input))
    }

    @Test
    fun `sortStatsByOrder conserva la cadena vacia y una sola stat`() {
        assertEquals("", Formulas.sortStatsByOrder(""))
        val one = stat(EffectConstant.STATS_ADD_PM, 1)
        assertEquals(one, Formulas.sortStatsByOrder(one))
    }
}
