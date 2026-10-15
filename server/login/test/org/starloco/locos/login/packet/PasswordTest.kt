package org.starloco.locos.login.packet

import kotlin.test.Test
import kotlin.test.assertEquals

/**
 * Oráculo: `crypt_pass` de `tools/smoke/dofus_proto.py:26-33` (el cifrado que hace el cliente
 * Dofus 1.43.7 con la clave `HC` del login). Los vectores fijos salen de ejecutarlo.
 */
class PasswordTest {

    private val chain = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"

    /** Port literal de `crypt_pass`. */
    private fun cryptPass(password: String, key: String): String {
        val out = StringBuilder("#1")
        for ((i, c) in password.withIndex()) {
            val pk = key[i].code
            val hi = c.code shr 4
            val lo = c.code and 15
            out.append(chain[(hi + pk) % 64]).append(chain[(lo + pk) % 64])
        }
        return out.toString()
    }

    @Test
    fun `vectores fijos del oraculo Python`() {
        assertEquals("dctest", Password.decryptPassword("#1YWUR1Y766230", "lhnuspduvfrhjubmhgxizwwrjqikmrkn"))
        assertEquals("sl1", Password.decryptPassword("#1OKOUMK", "abcdefghijklmnopqrstuvwxyzabcdef"))
        assertEquals("malamala", Password.decryptPassword("#1ah_6-e948d726a50", "zyxwvutsrqponmlkjihgfedcba012345"))
    }

    @Test
    fun `el prefijo #1 es opcional`() {
        assertEquals("sl1", Password.decryptPassword("OKOUMK", "abcdefghijklmnopqrstuvwxyzabcdef"))
    }

    @Test
    fun `ida y vuelta con el port de crypt_pass`() {
        val key = "lhnuspduvfrhjubmhgxizwwrjqikmrkn"
        for (pw in listOf("a", "dctest", "Passw0rd-_", "ABCxyz019", "zz__--99", "Qw3rty!Ab")) {
            assertEquals(pw, Password.decryptPassword(cryptPass(pw, key), key), "contraseña «$pw»")
        }
    }
}
