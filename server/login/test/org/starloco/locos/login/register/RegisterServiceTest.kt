package org.starloco.locos.login.register

import java.io.IOException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RegisterServiceTest {

    private class FakeStore : AccountStore {
        val rows = LinkedHashMap<String, Triple<String, String, String?>>() // cuenta -> (hash, apodo, email)
        override fun accountExists(account: String) = rows.containsKey(account)
        override fun pseudoExists(pseudo: String) = rows.values.any { it.second.equals(pseudo, ignoreCase = true) }
        override fun insert(account: String, passwordHash: String, pseudo: String, email: String?) {
            if (rows.containsKey(account)) throw DuplicateAccountException()
            rows[account] = Triple(passwordHash, pseudo, email)
        }
    }

    private var t = 10_000_000L
    private val store = FakeStore()

    private fun service(captcha: CaptchaVerifier? = null, perIp: Int = 3, perHour: Int = 100) =
        RegisterService(store, captcha, perIp, perHour, { t }) { "hash:$it" }

    private fun req(account: String = "ana_01", pass: String = "Secreta123", pseudo: String = "Ana", email: String? = null, token: String? = null) =
        RegisterRequest(account, pass, pseudo, email, token)

    @Test
    fun `un alta buena guarda la cuenta en minusculas con el hash`() {
        val r = service().register(req(account = "Ana_01", email = " ana@example.com "), "8.8.8.8")
        assertTrue(r.ok)
        assertEquals(Triple("hash:Secreta123", "Ana", "ana@example.com"), store.rows["ana_01"])
    }

    @Test
    fun `reglas de la cuenta`() {
        assertNull(RegisterValidation.account("abc"))
        assertNull(RegisterValidation.account("a".repeat(20)))
        assertNull(RegisterValidation.account("a-b_9"))
        for (bad in listOf("", "ab", "a".repeat(21), "con espacio", "ñandú", "a@b.c", "a.b", "x;DROP")) {
            assertEquals("invalid_account", RegisterValidation.account(bad), "«$bad»")
        }
    }

    @Test
    fun `reglas del apodo`() {
        assertNull(RegisterValidation.pseudo("Ana", "ana01"))
        assertNull(RegisterValidation.pseudo("Dctest1", "otra"))
        assertNull(RegisterValidation.pseudo("Ana01x", "ana01"))
        for (bad in listOf("", "Al", "A".repeat(21), "1abc", "con espacio", "Ana_", "Ñandú", "Administrador", "SuperModo", "Ana01")) {
            assertEquals("invalid_pseudo", RegisterValidation.pseudo(bad, "ana01"), "«$bad»")
        }
    }

    @Test
    fun `reglas de la contraseña`() {
        assertNull(RegisterValidation.password("12345678", "ana"))
        assertNull(RegisterValidation.password("a".repeat(32), "ana"))
        for (bad in listOf("", "1234567", "a".repeat(33), "con espacio 1", "contraseñaé", "tab\t12345")) {
            assertEquals("invalid_password", RegisterValidation.password(bad, "ana"), "«$bad»")
        }
        assertEquals("invalid_password", RegisterValidation.password("anita1234", "AnItA1234"))
    }

    @Test
    fun `cada error de validacion devuelve su codigo`() {
        val s = service()
        assertEquals("invalid_account", s.register(req(account = "a"), "1.1.1.1").error)
        assertEquals("invalid_password", s.register(req(pass = "corta"), "1.1.1.1").error)
        assertEquals("invalid_pseudo", s.register(req(pseudo = "x"), "1.1.1.1").error)
        assertEquals("invalid_email", s.register(req(email = "sin-arroba"), "1.1.1.1").error)
        assertTrue(store.rows.isEmpty())
    }

    @Test
    fun `cuenta y apodo repetidos`() {
        val s = service(perIp = 0)
        assertTrue(s.register(req(), "1.1.1.1").ok)
        assertEquals("account_taken", s.register(req(account = "ANA_01", pseudo = "Otra"), "1.1.1.1").error)
        assertEquals("pseudo_taken", s.register(req(account = "luis", pseudo = "ana"), "1.1.1.1").error)
    }

    @Test
    fun `tres cuentas por IP y dia y la cuarta se rechaza`() {
        val s = service(perIp = 3)
        for (i in 1..3) assertTrue(s.register(req(account = "cuenta$i", pseudo = "Nombre${"abc"[i - 1]}"), "8.8.8.8").ok, "alta $i")
        assertEquals("rate_limited", s.register(req(account = "cuenta4", pseudo = "Nombred"), "8.8.8.8").error)
        assertTrue(s.register(req(account = "cuenta5", pseudo = "Nombree"), "9.9.9.9").ok, "otra IP sigue pudiendo")
        t += 24 * 3_600_000L + 1
        assertTrue(s.register(req(account = "cuenta6", pseudo = "Nombref"), "8.8.8.8").ok, "pasado el dia")
    }

    @Test
    fun `las IP v6 cuentan por prefijo 64`() {
        val s = service(perIp = 1)
        assertTrue(s.register(req(account = "uno", pseudo = "Primero"), "2001:db8:1:2::1").ok)
        assertEquals("rate_limited", s.register(req(account = "dos", pseudo = "Segundo"), "2001:db8:1:2:ffff::9").error)
        assertTrue(s.register(req(account = "tres", pseudo = "Tercero"), "2001:db8:1:3::1").ok)
    }

    @Test
    fun `maximo global por hora`() {
        val s = service(perIp = 0, perHour = 2)
        assertTrue(s.register(req(account = "uno", pseudo = "Primero"), "1.1.1.1").ok)
        assertTrue(s.register(req(account = "dos", pseudo = "Segundo"), "2.2.2.2").ok)
        assertEquals("rate_limited", s.register(req(account = "tres", pseudo = "Tercero"), "3.3.3.3").error)
        t += 3_600_001L
        assertTrue(s.register(req(account = "tres", pseudo = "Tercero"), "3.3.3.3").ok)
    }

    @Test
    fun `los intentos fallidos tambien tienen tope por IP y hora`() {
        val s = service(perIp = 0)
        repeat(RegisterService.ATTEMPTS_PER_IP_HOUR) { s.register(req(account = "nuevo$it", pseudo = "Ana"), "5.5.5.5") }
        assertEquals("rate_limited", s.register(req(account = "otro", pseudo = "Distinto"), "5.5.5.5").error)
    }

    @Test
    fun `con captcha el token tiene que valer`() {
        val s = service(captcha = { token, _ -> token == "bueno" })
        assertEquals("captcha", s.register(req(), "1.1.1.1").error)
        assertEquals("captcha", s.register(req(token = "malo"), "1.1.1.1").error)
        assertTrue(s.register(req(token = "bueno"), "1.1.1.1").ok)
    }

    @Test
    fun `si el captcha no responde el error es server y no consume cuota`() {
        val s = service(captcha = { _, _ -> throw IOException("caído") }, perIp = 1)
        assertEquals("server", s.register(req(token = "x"), "1.1.1.1").error)
        assertFalse(store.rows.containsKey("ana_01"))
    }

    @Test
    fun `una carrera de insercion se convierte en account_taken`() {
        val racing = object : AccountStore {
            override fun accountExists(account: String) = false
            override fun pseudoExists(pseudo: String) = false
            override fun insert(account: String, passwordHash: String, pseudo: String, email: String?) = throw DuplicateAccountException()
        }
        val s = RegisterService(racing, null, 3, 100, { t }) { it }
        assertEquals("account_taken", s.register(req(), "1.1.1.1").error)
    }
}
