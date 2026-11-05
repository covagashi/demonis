package org.starloco.locos.login.security

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class LoginThrottleTest {

    private var t = 1_000_000L
    private val minute = 60_000L

    private fun throttle(max: Int = 5) = LoginThrottle(max, 15 * minute, 15 * minute) { t }

    @Test
    fun `la sexta contraseña mala seguida de una cuenta se rechaza sin consultar`() {
        val th = throttle()
        repeat(5) {
            assertFalse(th.isBlocked("ana", "8.8.8.8"), "intento ${it + 1}")
            th.recordFailure("ana", "8.8.8.8")
        }
        assertTrue(th.isBlocked("ana", "8.8.8.8"))
    }

    @Test
    fun `el bloqueo de una cuenta vale para cualquier IP`() {
        val th = throttle()
        repeat(5) { th.recordFailure("ana", "1.1.1.$it") }
        assertTrue(th.isBlocked("ana", "9.9.9.9"))
        assertFalse(th.isBlocked("luis", "9.9.9.9"))
    }

    @Test
    fun `el bloqueo de una IP vale para cualquier cuenta`() {
        val th = throttle()
        repeat(5) { th.recordFailure("cuenta$it", "8.8.8.8") }
        assertTrue(th.isBlocked("otra", "8.8.8.8"))
        assertFalse(th.isBlocked("otra", "8.8.4.4"))
    }

    @Test
    fun `cuatro fallos no bloquean y los viejos caducan`() {
        val th = throttle()
        repeat(4) { th.recordFailure("ana", "8.8.8.8") }
        assertFalse(th.isBlocked("ana", "8.8.8.8"))
        t += 16 * minute
        th.recordFailure("ana", "8.8.8.8")
        assertFalse(th.isBlocked("ana", "8.8.8.8"), "los cuatro de antes ya no cuentan")
    }

    @Test
    fun `el bloqueo dura quince minutos`() {
        val th = throttle()
        repeat(5) { th.recordFailure("ana", "8.8.8.8") }
        t += 14 * minute
        assertTrue(th.isBlocked("ana", "8.8.8.8"))
        t += 2 * minute
        assertFalse(th.isBlocked("ana", "8.8.8.8"))
    }

    @Test
    fun `un acierto borra los fallos de la cuenta`() {
        val th = throttle()
        repeat(4) { th.recordFailure("ana", null) }
        th.recordSuccess("ana")
        th.recordFailure("ana", null)
        assertFalse(th.isBlocked("ana", null))
    }

    @Test
    fun `las IP de loopback nunca se bloquean pero las cuentas si`() {
        val th = throttle()
        repeat(5) { th.recordFailure("cuenta$it", "127.0.0.1") }
        assertFalse(th.isBlocked("nueva", "127.0.0.1"))
        repeat(5) { th.recordFailure("ana", "::1") }
        assertTrue(th.isBlocked("ana", "::1"))
    }

    @Test
    fun `sin tope de fallos el freno esta apagado`() {
        val th = throttle(max = 0)
        repeat(50) { th.recordFailure("ana", "8.8.8.8") }
        assertFalse(th.isBlocked("ana", "8.8.8.8"))
    }
}
