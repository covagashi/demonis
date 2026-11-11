package fight

import kotlin.test.Test
import kotlin.test.assertEquals

// Sprint S08, T1: arreglo de upstream 1.14.8 (CollectorDropPolicy).
class CollectorDropPolicyTest {

    @Test
    fun `un porcentaje menor del 1 % conserva los decimales`() {
        assertEquals(0.5, CollectorDropPolicy.chance(0.5, 100), 1e-9)
        assertEquals(0.75, CollectorDropPolicy.chance(0.5, 150), 1e-9)
    }

    @Test
    fun `nunca pasa de 100 ni vale con datos imposibles`() {
        assertEquals(100.0, CollectorDropPolicy.chance(80.0, 500), 1e-9)
        assertEquals(0.0, CollectorDropPolicy.chance(Double.NaN, 100), 1e-9)
        assertEquals(0.0, CollectorDropPolicy.chance(-1.0, 100), 1e-9)
        assertEquals(0.0, CollectorDropPolicy.chance(5.0, 0), 1e-9)
    }
}
