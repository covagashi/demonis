package feature.donations

import kernel.Boutique
import java.math.BigDecimal
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

private const val TOKEN = "d7c3e1a0-token-de-prueba"

/** Cuerpo como el que manda Ko-fi: `data=<json>` en form-urlencoded. */
private fun body(
    tx: String = "00000000-1111-2222-3333-444444444444",
    token: String = TOKEN,
    type: String = "Tip",
    amount: String = "5.00",
    currency: String = "EUR",
    message: String? = null,
    email: String? = "alguien@example.com",
): String {
    fun q(s: String?) = if (s == null) "null" else "\"" + s.replace("\"", "\\\"") + "\""
    val json = """{"verification_token":${q(token)},"message_id":"m-$tx","timestamp":"2026-11-05T10:00:00Z",""" +
        """"type":${q(type)},"is_public":true,"from_name":"Jo","message":${q(message)},"amount":${q(amount)},""" +
        """"url":"https://ko-fi.com/Home/CoffeeShop?txid=$tx","email":${q(email)},"currency":${q(currency)},""" +
        """"is_subscription_payment":false,"is_first_subscription_payment":false,"kofi_transaction_id":${q(tx)}}"""
    return "data=" + URLEncoder.encode(json, StandardCharsets.UTF_8)
}

private class MemoryStore(val emails: Map<String, Int> = emptyMap()) : DonationStore {
    val rows = LinkedHashMap<String, Donation>()

    override fun insertIfAbsent(d: Donation): Boolean {
        if (d.transactionId in rows) return false
        rows[d.transactionId] = d
        return true
    }

    override fun find(transactionId: String) = rows[transactionId]

    override fun transition(transactionId: String, from: String, to: String, accountId: Int?): Boolean {
        val d = rows[transactionId] ?: return false
        if (d.status != from || (accountId != null && d.accountId != null)) return false
        rows[transactionId] = copy(d, status = to, accountId = accountId ?: d.accountId)
        return true
    }

    override fun markNotified(transactionIds: Collection<String>) {
        for (id in transactionIds) rows[id]?.let { rows[id] = copy(it, notified = true) }
    }

    override fun unnotified(accountId: Int) =
        rows.values.filter { it.accountId == accountId && it.status == DonationStatus.CREDITED && !it.notified }

    override fun received() = rows.values.filter { it.status == DonationStatus.RECEIVED }

    override fun accountByEmail(email: String) = emails[email]

    override fun recent(limit: Int, status: String?, accountId: Int?, name: String?) =
        rows.values.reversed().filter {
            (status == null || it.status == status) && (accountId == null || it.accountId == accountId) &&
                (name == null || it.fromName.contains(name, ignoreCase = true))
        }.take(limit)

    private fun copy(d: Donation, status: String = d.status, accountId: Int? = d.accountId, notified: Boolean = d.notified) =
        Donation(d.transactionId, d.messageId, d.type, d.amount, d.currency, d.fromName, accountId, d.points, status, notified)
}

private class MemoryLedger(val accounts: MutableMap<Int, Int>, val online: MutableSet<Int> = mutableSetOf()) : PointsLedger {
    val credits = ArrayList<Pair<Int, Int>>()
    val balances = ArrayList<Pair<Int, Int>>()

    override fun exists(accountId: Int) = accountId in accounts

    override fun add(accountId: Int, delta: Int): Int {
        val v = (accounts[accountId] ?: 0) + delta
        accounts[accountId] = v
        return v
    }

    override fun balance(accountId: Int) = accounts[accountId] ?: 0

    override fun notifyCredit(accountId: Int, points: Int, balance: Int): Boolean {
        if (accountId !in online) return false
        credits += points to balance
        return true
    }

    override fun notifyBalance(accountId: Int, balance: Int) {
        balances += accountId to balance
    }
}

class DonationsTest {

    private val store = MemoryStore(emails = mapOf("alguien@example.com" to 7))
    private val ledger = MemoryLedger(mutableMapOf(7 to 0, 42 to 50), online = mutableSetOf(42))
    private val service = DonationService(store, ledger, { 100 })
    private val http = KofiHttp({ TOKEN }, service)

    @Test
    fun `el codigo de apoyo va y vuelve y se encuentra en un mensaje`() {
        for (id in listOf(1, 7, 42, 31, 32, 1023, 1024, 999_999, Int.MAX_VALUE)) {
            assertEquals(id, SupportCode.decode(SupportCode.encode(id)), "id $id")
        }
        val code = SupportCode.encode(42)
        assertTrue(code.startsWith("PIP-"))
        assertEquals(42, SupportCode.find("¡Ánimo! mi código es ${code.lowercase()} gracias"))
        assertEquals(42, SupportCode.find("pip " + code.removePrefix("PIP-")))
        assertNull(SupportCode.find("sin código"))
        // Un carácter cambiado no pasa el control.
        val broken = code.dropLast(1) + (if (code.last() == '0') '1' else '0')
        assertNull(SupportCode.decode(broken))
    }

    @Test
    fun `token valido suma los puntos y token invalido no`() {
        val code = SupportCode.encode(42)
        assertEquals(KofiHttp.UNAUTHORIZED, http.handle("POST", body(token = "otro", message = code)))
        assertEquals(50, ledger.balance(42))
        assertTrue(store.rows.isEmpty())

        assertEquals(KofiHttp.OK, http.handle("POST", body(message = "para $code")))
        assertEquals(550, ledger.balance(42))
        assertEquals(DonationStatus.CREDITED, store.rows.values.single().status)
        assertEquals(listOf(500 to 550), ledger.credits)
        assertTrue(store.rows.values.single().notified)
    }

    @Test
    fun `sin token configurado, cuerpo roto o metodo distinto no se registra nada`() {
        assertEquals(KofiHttp.UNAVAILABLE, KofiHttp({ "" }, service).handle("POST", body()))
        assertEquals(KofiHttp.BAD_REQUEST, http.handle("POST", "data=%7Bno-json"))
        assertEquals(KofiHttp.BAD_REQUEST, http.handle("POST", "otro=1"))
        assertEquals(KofiHttp.METHOD_NOT_ALLOWED, http.handle("GET", body()))
        assertTrue(store.rows.isEmpty())
    }

    @Test
    fun `un pago repetido suma una sola vez`() {
        val b = body(message = SupportCode.encode(42), amount = "3.50")
        assertEquals(KofiHttp.OK, http.handle("POST", b))
        assertEquals(KofiHttp.OK, http.handle("POST", b))
        assertEquals(400, ledger.balance(42))
        assertEquals(1, store.rows.size)
    }

    @Test
    fun `sin codigo se usa el correo y sin correo queda pendiente hasta reclamarla`() {
        assertEquals(DonationService.Outcome.CREDITED, service.receive(Kofi.parse(body(tx = "a-1"))!!))
        assertEquals(500, ledger.balance(7))
        // La cuenta 7 no está conectada: se le avisa al entrar.
        assertTrue(ledger.credits.isEmpty())
        ledger.online += 7
        service.onJoin(7)
        assertEquals(listOf(500 to 500), ledger.credits)
        service.onJoin(7)
        assertEquals(1, ledger.credits.size)

        assertEquals(DonationService.Outcome.PENDING, service.receive(Kofi.parse(body(tx = "b-2", email = null))!!))
        assertEquals(DonationStatus.PENDING, store.find("b-2")?.status)
        assertNull(service.claim("b-2", 999), "cuenta inexistente")
        assertNotNull(service.claim("b-2", 42))
        assertEquals(550, ledger.balance(42))
        assertNull(service.claim("b-2", 7), "ya reclamada")
        assertEquals(550, ledger.balance(42))
    }

    @Test
    fun `otros tipos y monedas se guardan como ignoradas`() {
        assertEquals(DonationService.Outcome.IGNORED, service.receive(Kofi.parse(body(tx = "c-1", type = "Commission"))!!))
        assertEquals(DonationService.Outcome.IGNORED, service.receive(Kofi.parse(body(tx = "c-2", currency = "USD"))!!))
        assertEquals(DonationService.Outcome.IGNORED, service.receive(Kofi.parse(body(tx = "c-3", amount = "0.00"))!!))
        assertEquals(0, ledger.balance(7))
        assertEquals(3, store.rows.values.count { it.status == DonationStatus.IGNORED })
        assertEquals(DonationService.Outcome.CREDITED, service.receive(Kofi.parse(body(tx = "c-4", type = "Subscription", amount = "2.99"))!!))
        assertEquals(299, ledger.balance(7))
        assertEquals(DonationService.Outcome.CREDITED, service.receive(Kofi.parse(body(tx = "c-5", type = "Tip", amount = "1.00"))!!))
        assertEquals(DonationService.Outcome.CREDITED, service.receive(Kofi.parse(body(tx = "c-6", type = "Shop Order", amount = "3.00"))!!))
        assertEquals(699, ledger.balance(7))
    }

    @Test
    fun `una devolucion resta los puntos aunque el saldo quede negativo y bloquea compras`() {
        service.receive(Kofi.parse(body(tx = "d-1", message = SupportCode.encode(42)))!!)
        assertEquals(550, ledger.balance(42))
        ledger.add(42, -500) // compra de un cosmético
        assertEquals(-450, service.refund("d-1"))
        assertEquals(DonationStatus.REFUNDED, store.find("d-1")?.status)
        assertEquals(listOf(42 to -450), ledger.balances)
        assertNull(service.refund("d-1"), "dos veces no")
        assertEquals(-450, ledger.balance(42))

        assertFalse(Boutique.canAfford(-450, 0))
        assertFalse(Boutique.canAfford(-450, 400))
        assertFalse(Boutique.canAfford(399, 400))
        assertTrue(Boutique.canAfford(400, 400))
    }

    @Test
    fun `al arrancar se suman las que quedaron registradas sin sumar`() {
        store.insertIfAbsent(Donation("e-1", "m", "Donation", BigDecimal("1.00"), "EUR", "Jo", 42, 100, DonationStatus.RECEIVED))
        assertEquals(1, service.recover())
        assertEquals(150, ledger.balance(42))
        assertEquals(0, service.recover())
    }

    @Test
    fun `los puntos se redondean hacia abajo`() {
        assertEquals(1234, Kofi.points(Kofi.parse(body(amount = "12.349"))!!, 100))
        assertNull(Kofi.points(Kofi.parse(body(amount = "0.001"))!!, 100))
    }

    @Test
    fun `la tienda solo vende apariencia`() {
        assertTrue(Boutique.isCosmetic(11476, 16, ""), "coiffe Polykrome sin efectos")
        assertTrue(Boutique.isCosmetic(12769, 17, "3d7#258#1#ca"), "capa con fecha de intercambio")
        assertTrue(Boutique.isCosmetic(4, 94, ""), "Mimibiote")
        assertTrue(Boutique.isCosmetic(10862, 12, ""), "poción de cambio de sexo")
        assertFalse(Boutique.isCosmetic(7708, 18, "7b#1#50#0#1d80+0"), "mascota")
        assertFalse(Boutique.isCosmetic(17202, 78, ""), "runa")
        assertFalse(Boutique.isCosmetic(1, 16, "7d#1#32#0#1d50+0"), "coiffe con vitalidad")
    }
}
