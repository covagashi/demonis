package feature.donations

import java.math.BigDecimal

/** Estados de `pippop_donations.status` (`docs/donaciones.md`). */
object DonationStatus {
    /** Registrada con cuenta y puntos, a falta de sumarlos (si el game se cae aquí, se suman al arrancar). */
    const val RECEIVED = "recibida"
    const val CREDITED = "acreditada"
    const val PENDING = "pendiente"
    const val IGNORED = "ignorada"
    const val REFUNDED = "devuelta"
}

class Donation(
    val transactionId: String,
    val messageId: String,
    val type: String,
    val amount: BigDecimal?,
    val currency: String,
    val fromName: String,
    val accountId: Int?,
    val points: Int,
    val status: String,
    val notified: Boolean = false,
    /** `AAAA-MM-DD HH:MM`, solo al leer de la tabla. */
    val receivedAt: String? = null,
)

/** Persistencia de las donaciones; en el game, [SqlDonationStore]. */
interface DonationStore {
    /** Inserta si el id de transacción no existe; false si ya estaba (aviso repetido). */
    fun insertIfAbsent(d: Donation): Boolean

    fun find(transactionId: String): Donation?

    /** Cambia el estado solo si el actual es [from]; con [accountId] también asigna la cuenta. */
    fun transition(transactionId: String, from: String, to: String, accountId: Int? = null): Boolean

    fun markNotified(transactionIds: Collection<String>)

    /** Acreditadas de la cuenta que el jugador aún no ha visto. */
    fun unnotified(accountId: Int): List<Donation>

    /** Las que quedaron en [DonationStatus.RECEIVED] (caída entre registrar y sumar). */
    fun received(): List<Donation>

    /** Id de la única cuenta con ese correo, o null si no hay ninguna o hay varias. */
    fun accountByEmail(email: String): Int?

    /**
     * Las [limit] más recientes para `.donacion lista`: todas, las de un estado, las de una cuenta o
     * las de un donante cuyo nombre de Ko-fi contiene [name].
     */
    fun recent(limit: Int, status: String? = null, accountId: Int? = null, name: String? = null): List<Donation>
}

/** Saldo de puntos de las cuentas y avisos al jugador; en el game, [GamePoints]. */
interface PointsLedger {
    fun exists(accountId: Int): Boolean

    /** Suma [delta] (negativo en una devolución) y devuelve el saldo nuevo, que puede ser negativo. */
    fun add(accountId: Int, delta: Int): Int

    fun balance(accountId: Int): Int

    /** Avisa al jugador si está conectado; true si le llegó el aviso. */
    fun notifyCredit(accountId: Int, points: Int, balance: Int): Boolean

    fun notifyBalance(accountId: Int, balance: Int)
}

/**
 * Reglas del sprint 42: registrar cada aviso una sola vez, encontrar la cuenta, sumar los puntos y
 * avisar; reclamar pendientes y devolver. Sin hilos ni SQL, para poder probarlo con dobles.
 */
class DonationService(
    private val store: DonationStore,
    private val ledger: PointsLedger,
    private val pointsPerEuro: () -> Int,
    private val audit: (String) -> Unit = {},
) {

    enum class Outcome { CREDITED, PENDING, IGNORED, DUPLICATE }

    @Synchronized
    fun receive(event: KofiEvent): Outcome {
        val points = Kofi.points(event, pointsPerEuro())
        val accountId = if (points == null) null else resolveAccount(event)
        val status = when {
            points == null -> DonationStatus.IGNORED
            accountId == null -> DonationStatus.PENDING
            else -> DonationStatus.RECEIVED
        }
        val d = Donation(
            event.transactionId, event.messageId, event.type, event.amount, event.currency, event.fromName,
            accountId, points ?: 0, status,
        )
        if (!store.insertIfAbsent(d)) {
            audit("Ko-fi repetido ${event.transactionId}")
            return Outcome.DUPLICATE
        }
        audit("Ko-fi ${event.transactionId} ${event.type} ${event.amount} ${event.currency}: $status, cuenta ${accountId ?: "-"}, ${d.points} puntos")
        return when (status) {
            DonationStatus.IGNORED -> Outcome.IGNORED
            DonationStatus.PENDING -> Outcome.PENDING
            else -> {
                credit(d, accountId ?: return Outcome.PENDING)
                Outcome.CREDITED
            }
        }
    }

    /** Asigna una pendiente a [accountId] y suma sus puntos (`.apoyo <id>` y `.donacion asignar`). */
    @Synchronized
    fun claim(transactionId: String, accountId: Int): Donation? {
        if (!ledger.exists(accountId)) return null
        if (!store.transition(transactionId, DonationStatus.PENDING, DonationStatus.RECEIVED, accountId)) return null
        val d = store.find(transactionId) ?: return null
        audit("Ko-fi $transactionId reclamada por la cuenta $accountId")
        credit(d, accountId)
        return d
    }

    /** Devolución: resta los puntos aunque el saldo quede negativo. Devuelve el saldo nuevo. */
    @Synchronized
    fun refund(transactionId: String): Int? {
        val d = store.find(transactionId) ?: return null
        val accountId = d.accountId ?: return null
        if (!store.transition(transactionId, DonationStatus.CREDITED, DonationStatus.REFUNDED)) return null
        val balance = ledger.add(accountId, -d.points)
        audit("Ko-fi $transactionId devuelta: cuenta $accountId, -${d.points} puntos, saldo $balance")
        ledger.notifyBalance(accountId, balance)
        return balance
    }

    /** Al arrancar: suma las que quedaron registradas sin sumar. */
    @Synchronized
    fun recover(): Int {
        val list = store.received()
        for (d in list) credit(d, d.accountId ?: continue)
        return list.size
    }

    /** Al entrar al juego: avisa de lo que llegó estando fuera. */
    @Synchronized
    fun onJoin(accountId: Int) {
        val list = store.unnotified(accountId)
        if (list.isEmpty()) return
        if (ledger.notifyCredit(accountId, list.sumOf { it.points }, ledger.balance(accountId))) {
            store.markNotified(list.map { it.transactionId })
        }
    }

    /** Pasa a acreditada antes de sumar: una caída en medio pierde la suma (queda en el audit) en vez de duplicarla. */
    private fun credit(d: Donation, accountId: Int) {
        if (!store.transition(d.transactionId, DonationStatus.RECEIVED, DonationStatus.CREDITED)) return
        val balance = ledger.add(accountId, d.points)
        audit("Ko-fi ${d.transactionId}: +${d.points} puntos a la cuenta $accountId, saldo $balance")
        if (ledger.notifyCredit(accountId, d.points, balance)) store.markNotified(listOf(d.transactionId))
    }

    private fun resolveAccount(event: KofiEvent): Int? {
        SupportCode.find(event.message)?.let { if (ledger.exists(it)) return it }
        val email = event.email ?: return null
        return store.accountByEmail(email)?.takeIf(ledger::exists)
    }
}
