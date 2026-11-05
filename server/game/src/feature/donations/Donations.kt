package feature.donations

import client.Account
import client.Player
import database.Database
import game.world.World
import kernel.Config
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.donations.Donations")
private val audit = LoggerFactory.getLogger("audit.donations")

/**
 * Donaciones por Ko-fi (sprint 42, `docs/donaciones.md`): webhook, puntos de cuenta, comandos
 * `.apoyo` y `.donacion` y los paquetes `EYC`, `EYP` y `EYD` para el cliente web.
 */
object Donations {

    const val DEFAULT_POINTS_PER_EURO = 100
    const val DEFAULT_HTTP_PORT = 9104

    val store = SqlDonationStore { Database.getStatics().dataSource }

    val service = DonationService(store, GamePoints, { Config.INSTANCE.DONATIONS_POINTS_PER_EURO }) { audit.info(it) }

    private val enabled get() = Config.INSTANCE.DONATIONS_ENABLED

    /** Al arrancar el game: tabla, recuperación y webhook. */
    fun start() {
        if (!enabled) return
        try {
            store.createTable()
            val n = service.recover()
            if (n > 0) log.info("Donaciones: {} recuperadas tras una caída", n)
        } catch (e: java.sql.SQLException) {
            log.error("Donaciones: no se pudo preparar la tabla", e)
            return
        }
        if (Config.INSTANCE.KOFI_TOKEN.isEmpty()) log.warn("Donaciones: falta donations.kofi.token; /kofi contestará 503")
        KofiHttp({ Config.INSTANCE.KOFI_TOKEN }, service).start(Config.INSTANCE.DONATIONS_HTTP_PORT)
    }

    /** Al entrar con un personaje: código de apoyo y lo que llegó estando fuera. */
    fun onJoin(player: Player) {
        if (!enabled) return
        val account = player.getAccount()
        player.send("EYC" + SupportCode.encode(account.id) + "|" + Config.INSTANCE.KOFI_URL)
        try {
            service.onJoin(account.id)
        } catch (e: java.sql.SQLException) {
            log.warn("Donaciones: aviso al entrar de la cuenta {}: {}", account.id, e.toString())
        }
    }

    fun sendBalance(player: Player) {
        if (enabled) player.send("EYP" + GamePoints.balance(player.getAccount().id))
    }

    /** `.apoyo [id]` para todos; `.donacion ...` para quien puede dar puntos. */
    fun command(player: Player, msg: String): Boolean {
        val parts = msg.trim().split(Regex("\\s+"))
        val name = parts[0].lowercase()
        if (name != ".apoyo" && name != ".donacion") return false
        if (!enabled) {
            player.sendMessage("Las donaciones no están activas en este servidor.")
            return true
        }
        try {
            if (name == ".apoyo") support(player, parts.drop(1)) else admin(player, parts.drop(1))
        } catch (e: java.sql.SQLException) {
            log.error("Donaciones: {}", msg, e)
            player.sendMessage("No se pudo consultar las donaciones. Inténtalo más tarde.")
        }
        return true
    }

    private fun support(player: Player, args: List<String>) {
        val account = player.getAccount()
        if (args.isEmpty()) {
            player.sendMessage(
                "Tu código de apoyo es <b>" + SupportCode.encode(account.id) + "</b>. Escríbelo en el mensaje de tu donación en " +
                    Config.INSTANCE.KOFI_URL.ifEmpty { "Ko-fi" } + ". Saldo: <b>" + GamePoints.balance(account.id) + "</b> puntos.",
            )
            return
        }
        val d = service.claim(args[0], account.id)
        player.sendMessage(
            if (d == null) "No hay ninguna donación pendiente con ese id. Si acabas de donar, espera un minuto."
            else "Donación asignada a tu cuenta: <b>+${d.points}</b> puntos de tienda.",
        )
    }

    private fun admin(player: Player, args: List<String>) {
        if (player.getGroupe()?.haveCommand("POINTS") != true) {
            player.sendMessage("¡Comando inválido!")
            return
        }
        val tx = args.getOrNull(1)
        when (args.getOrNull(0)?.lowercase()) {
            "lista" -> list(player, args.drop(1))
            "ver" -> {
                val d = tx?.let(store::find)
                player.sendMessage(
                    if (d == null) "No existe esa donación."
                    else "${d.transactionId}: ${d.type} ${d.amount} ${d.currency} de ${d.fromName}, ${d.status}, cuenta ${d.accountId ?: "-"}, ${d.points} puntos",
                )
            }
            "asignar" -> {
                val account = args.getOrNull(2)?.let { n -> World.world.getAccounts().firstOrNull { it.name.equals(n, ignoreCase = true) } }
                val d = if (tx == null || account == null) null else service.claim(tx, account.id)
                player.sendMessage(if (d == null) "No se pudo asignar (¿id, cuenta o estado?)." else "Asignada: ${d.points} puntos a ${account?.name}.")
            }
            "devolver" -> {
                val balance = tx?.let(service::refund)
                player.sendMessage(if (balance == null) "No se pudo devolver (¿id o estado?)." else "Devuelta. Saldo de la cuenta: $balance.")
            }
            else -> player.sendMessage(
                "Uso: .donacion lista [pendientes|acreditadas|devueltas|ignoradas|cuenta <nombre>|<nombre en Ko-fi>], " +
                    ".donacion ver|devolver <id>, .donacion asignar <id> <cuenta>",
            )
        }
    }
}

private val STATUS_FILTERS = mapOf(
    "pendientes" to DonationStatus.PENDING,
    "acreditadas" to DonationStatus.CREDITED,
    "devueltas" to DonationStatus.REFUNDED,
    "ignoradas" to DonationStatus.IGNORED,
)

/** `.donacion lista [...]`: las 10 más recientes con su id, para poder ver, asignar o devolver. */
private fun list(player: Player, args: List<String>) {
    val first = args.firstOrNull()?.lowercase()
    val status = STATUS_FILTERS[first]
    var accountId: Int? = null
    var name: String? = null
    if (status == null && first == "cuenta") {
        val n = args.getOrNull(1)
        accountId = World.world.getAccounts().firstOrNull { it.name.equals(n, ignoreCase = true) }?.id
        if (accountId == null) {
            player.sendMessage("No existe la cuenta ${n.orEmpty()}.")
            return
        }
    } else if (status == null && args.isNotEmpty()) {
        name = args.joinToString(" ")
    }
    val rows = Donations.store.recent(LIST_LIMIT, status, accountId, name)
    if (rows.isEmpty()) {
        player.sendMessage("No hay donaciones con ese filtro.")
        return
    }
    for (d in rows) {
        player.sendMessage(
            "${d.receivedAt.orEmpty()} <b>${d.transactionId}</b>: ${d.amount} ${d.currency} de ${d.fromName.ifEmpty { "?" }}, " +
                "${d.status}, cuenta ${d.accountId ?: "-"}, ${d.points} puntos",
        )
    }
}

private const val LIST_LIMIT = 10

/**
 * Puntos de tienda en `accounts.points`: por el [Account] en memoria cuando está cargado (su caché
 * es la que leen la tienda y los comandos), y por SQL si no.
 */
object GamePoints : PointsLedger {

    override fun exists(accountId: Int): Boolean = World.world.getAccount(accountId) != null || dbBalance(accountId) != null

    override fun add(accountId: Int, delta: Int): Int {
        val account = World.world.getAccount(accountId)
        if (account != null) {
            synchronized(account) {
                if (Config.INSTANCE.AZURIOM) {
                    val web = account.webAccount ?: return 0
                    web.addPoints(delta)
                    return web.getPoints()
                }
                account.oldpoints = account.oldpoints + delta
                return account.oldpoints
            }
        }
        Database.getStatics().dataSource.connection.use { c ->
            c.prepareStatement("UPDATE accounts SET points = points + ? WHERE guid = ?").use { p ->
                p.setInt(1, delta)
                p.setInt(2, accountId)
                p.executeUpdate()
            }
        }
        return dbBalance(accountId) ?: 0
    }

    override fun balance(accountId: Int): Int {
        val account = World.world.getAccount(accountId) ?: return dbBalance(accountId) ?: 0
        return if (Config.INSTANCE.AZURIOM) account.webAccount?.getPoints() ?: 0 else account.oldpoints
    }

    override fun notifyCredit(accountId: Int, points: Int, balance: Int): Boolean {
        val player = online(accountId) ?: return false
        player.send("EYD$points|$balance")
        player.send("EYP$balance")
        return true
    }

    override fun notifyBalance(accountId: Int, balance: Int) {
        online(accountId)?.send("EYP$balance")
    }

    private fun online(accountId: Int): Player? =
        World.world.getAccount(accountId)?.takeIf(Account::isOnline)?.currentPlayer?.takeIf { it.isOnline() }

    private fun dbBalance(accountId: Int): Int? =
        Database.getStatics().dataSource.connection.use { c ->
            c.prepareStatement("SELECT points FROM accounts WHERE guid = ?").use { p ->
                p.setInt(1, accountId)
                p.executeQuery().use { rs -> if (rs.next()) rs.getInt(1) else null }
            }
        }
}
