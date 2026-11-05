package org.starloco.locos.login.security

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PasswordHasherTest {

    @Test
    fun `hash genera un bcrypt de 60 caracteres`() {
        val h = PasswordHasher.hash("Secreta123")
        assertTrue(PasswordHasher.isHash(h))
        assertEquals(60, h.length)
        assertNotEquals(PasswordHasher.hash("Secreta123"), h, "cada hash lleva su sal")
    }

    @Test
    fun `un hash almacenado se acepta con la contraseña buena y no con la mala`() {
        val h = PasswordHasher.hash("Secreta123")
        var rehashed: String? = null
        assertTrue(PasswordHasher.check("Secreta123", h) { rehashed = it })
        assertFalse(PasswordHasher.check("secreta123", h) { rehashed = it })
        assertNull(rehashed, "una fila ya con hash no se reescribe")
    }

    @Test
    fun `un hash bcrypt de PHP (panel de upstream) tambien se acepta`() {
        // password_hash("dctest", PASSWORD_BCRYPT, ["cost" => 10]): prefijo $2y$.
        val h = "\$2y\$10\$WzNzQdjytFeeaY8kOpkire7DO5ikki5Qcb9X3fjj.9FybnqZUEjTu"
        assertTrue(PasswordHasher.isHash(h))
        assertTrue(PasswordHasher.check("dctest", h) {})
        assertFalse(PasswordHasher.check("dctesT", h) {})
    }

    @Test
    fun `una fila en claro se acepta y se migra a hash`() {
        var rehashed: String? = null
        assertTrue(PasswordHasher.check("dctest", "dctest") { rehashed = it })
        val nuevo = assertNotNull(rehashed, "se reescribe la fila")
        assertTrue(PasswordHasher.isHash(nuevo))
        assertTrue(PasswordHasher.check("dctest", nuevo) {})
    }

    @Test
    fun `una fila en claro con contraseña mala no se migra`() {
        var rehashed: String? = null
        assertFalse(PasswordHasher.check("otra", "dctest") { rehashed = it })
        assertNull(rehashed)
    }

    @Test
    fun `el hash almacenado no sirve como contraseña`() {
        val h = PasswordHasher.hash("Secreta123")
        assertFalse(PasswordHasher.check(h, h) {})
    }

    @Test
    fun `un valor vacio o corrupto nunca coincide`() {
        assertFalse(PasswordHasher.check("", "") {})
        assertFalse(PasswordHasher.check("x", "\$2a\$10\$corrupto") {})
    }
}
