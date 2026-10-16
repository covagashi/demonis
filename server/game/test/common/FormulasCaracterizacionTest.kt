package common

import kotlin.test.Test
import kotlin.test.assertEquals

/**
 * Sprint S04b: fija el comportamiento actual de las fórmulas puras de oficios, forjamagia, placaje y
 * monturas antes de que S05 mueva el código que las llama. Los valores salen del código tal como
 * está (que es el del Java 1.8.60); si uno cambia, el cambio de juego tiene que ser a propósito.
 */
class FormulasCaracterizacionTest {

    @Test
    fun `calculXpWinCraft por casillas y nivel`() {
        assertEquals(0, Formulas.calculXpWinCraft(100, 8)) // nivel máximo: nada
        assertEquals(1, Formulas.calculXpWinCraft(1, 1))
        assertEquals(0, Formulas.calculXpWinCraft(40, 1))
        assertEquals(10, Formulas.calculXpWinCraft(59, 2))
        assertEquals(0, Formulas.calculXpWinCraft(60, 2))
        assertEquals(0, Formulas.calculXpWinCraft(9, 3))
        assertEquals(25, Formulas.calculXpWinCraft(10, 3))
        assertEquals(50, Formulas.calculXpWinCraft(20, 4))
        assertEquals(100, Formulas.calculXpWinCraft(40, 5))
        assertEquals(250, Formulas.calculXpWinCraft(60, 6))
        assertEquals(500, Formulas.calculXpWinCraft(80, 7))
        assertEquals(0, Formulas.calculXpWinCraft(99, 8))
        assertEquals(0, Formulas.calculXpWinCraft(50, 9))
    }

    @Test
    fun `calculXpLooseCraft es la mitad redondeada hacia abajo`() {
        assertEquals(1, Formulas.calculXpLooseCraft(1, 1))
        assertEquals(5, Formulas.calculXpLooseCraft(59, 2))
        assertEquals(12, Formulas.calculXpLooseCraft(10, 3))
        assertEquals(25, Formulas.calculXpLooseCraft(20, 4))
        assertEquals(50, Formulas.calculXpLooseCraft(40, 5))
        assertEquals(125, Formulas.calculXpLooseCraft(60, 6))
        assertEquals(250, Formulas.calculXpLooseCraft(80, 7))
        assertEquals(0, Formulas.calculXpLooseCraft(100, 8))
    }

    @Test
    fun `calculXpWinFm por nivel de oficio y peso de runa`() {
        assertEquals(10, Formulas.calculXpWinFm(1, 10f))
        assertEquals(25, Formulas.calculXpWinFm(1, 50f))
        assertEquals(50, Formulas.calculXpWinFm(1, 51f))
        assertEquals(10, Formulas.calculXpWinFm(25, 10f))
        assertEquals(50, Formulas.calculXpWinFm(25, 11f))
        assertEquals(10, Formulas.calculXpWinFm(50, 1f))
        assertEquals(25, Formulas.calculXpWinFm(50, 10f))
        assertEquals(50, Formulas.calculXpWinFm(50, 50f))
        assertEquals(100, Formulas.calculXpWinFm(50, 51f))
        assertEquals(25, Formulas.calculXpWinFm(75, 3f))
        assertEquals(500, Formulas.calculXpWinFm(100, 51f))
        assertEquals(100, Formulas.calculXpWinFm(125, 3f))
        assertEquals(250, Formulas.calculXpWinFm(150, 10f))
        assertEquals(1000, Formulas.calculXpWinFm(150, 11f))
        assertEquals(250, Formulas.calculXpWinFm(175, 1f))
        assertEquals(500, Formulas.calculXpWinFm(200, 1f))
        assertEquals(1000, Formulas.calculXpWinFm(200, 2f))
    }

    @Test
    fun `calculChanceByElement segun el nivel de la runa`() {
        assertEquals(66, Formulas.calculChanceByElement(100, 50, 1))
        assertEquals(44, Formulas.calculChanceByElement(100, 50, 25))
        assertEquals(25, Formulas.calculChanceByElement(100, 50, 50))
        assertEquals(196, Formulas.calculChanceByElement(100, 50, 10)) // otro nivel: K = 1
    }

    private fun fm(base: Int, baseMin: Int, cur: Int, curStats: Int, weight: Int, max: Int, min: Int,
                   actual: Int, bonus: Boolean, add: Int): List<Int> =
        Formulas.chanceFM(base, baseMin, cur, curStats, weight, 0, 1f, max, min, actual, 1f, bonus, add)

    @Test
    fun `chanceFM devuelve exito critico, neutro y fallo critico`() {
        assertEquals(listOf(7, 9, 0), fm(100, 50, 80, 10, 3, 10, 1, 5, false, 1))
        assertEquals(listOf(27, 9, 0), fm(100, 50, 80, 10, 3, 10, 1, 5, true, 1)) // runa con bonus: +20
        assertEquals(listOf(1, 0, 99), fm(1, 1, 1000, 0, 50, 10, 1, 5, false, 1)) // casi imposible
        assertEquals(listOf(66, 34, 0), fm(10000, 10000, 1, 0, 0, 10, 1, 5, false, 1)) // tope 66/34
    }

    @Test
    fun `calculateTackleEscapeChance`() {
        assertEquals(50, Formulas.calculateTackleEscapeChance(0, 0, 0, 0))
        assertEquals(150, Formulas.calculateTackleEscapeChance(100, 0, 0, 0))
        assertEquals(-50, Formulas.calculateTackleEscapeChance(0, 100, 0, 0))
        assertEquals(50, Formulas.calculateTackleEscapeChance(-50, 0, 0, 0)) // agilidad negativa cuenta 0
        assertEquals(150, Formulas.calculateTackleEscapeChance(0, 0, 100, 0)) // huida suma a la agilidad
    }

    @Test
    fun `calculEnergieLooseForToogleMount por tramos`() {
        assertEquals(4, Formulas.calculEnergieLooseForToogleMount(170))
        assertEquals(5, Formulas.calculEnergieLooseForToogleMount(175))
        assertEquals(6, Formulas.calculEnergieLooseForToogleMount(190))
        assertEquals(7, Formulas.calculEnergieLooseForToogleMount(205))
        assertEquals(8, Formulas.calculEnergieLooseForToogleMount(215))
        assertEquals(10, Formulas.calculEnergieLooseForToogleMount(225))
        assertEquals(12, Formulas.calculEnergieLooseForToogleMount(240))
        assertEquals(10, Formulas.calculEnergieLooseForToogleMount(241))
    }

    @Test
    fun `getLvlDopeuls redondea al siguiente tramo de 20`() {
        assertEquals(20, Formulas.getLvlDopeuls(1))
        assertEquals(20, Formulas.getLvlDopeuls(19))
        assertEquals(40, Formulas.getLvlDopeuls(20))
        assertEquals(140, Formulas.getLvlDopeuls(139))
        assertEquals(180, Formulas.getLvlDopeuls(179))
        assertEquals(200, Formulas.getLvlDopeuls(180))
        assertEquals(200, Formulas.getLvlDopeuls(200))
    }

    @Test
    fun `spellCost es la suma de 1 a nb-1`() {
        assertEquals(0, Formulas.spellCost(1))
        assertEquals(1, Formulas.spellCost(2))
        assertEquals(10, Formulas.spellCost(5))
    }

    @Test
    fun `getLoosEnergy multiplica por cocientes enteros que valen 1`() {
        // 7 / 4 y 3 / 2 son divisiones enteras (= 1), igual que en el Java: agresión y recaudador no
        // cambian nada. Se fija tal cual; corregirlo sería un cambio de juego.
        assertEquals(50, Formulas.getLoosEnergy(10, false, false))
        assertEquals(50, Formulas.getLoosEnergy(10, true, false))
        assertEquals(50, Formulas.getLoosEnergy(10, true, true))
    }
}
