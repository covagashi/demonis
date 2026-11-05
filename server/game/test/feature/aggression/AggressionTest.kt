package feature.aggression

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse

class AggressionTest {

    @Test
    fun `las dos agresiones vienen apagadas`() {
        assertFalse(Aggression.DEFAULT_MONSTER_AGGRO)
        assertFalse(Aggression.DEFAULT_PLAYER_AGGRESSION)
    }

    @Test
    fun `un grupo agresivo no ataca solo con la opcion apagada`() {
        assertEquals(0, Aggression.aggroDistance(false, 3))
        assertEquals(3, Aggression.aggroDistance(true, 3))
        assertEquals(0, Aggression.aggroDistance(true, 0))
    }

    @Test
    fun `bajar las alas no cuesta honor sin agresiones`() {
        assertEquals(0, Aggression.wingsHonorLoss(false, 4000))
        assertEquals(200, Aggression.wingsHonorLoss(true, 4000))
    }
}
