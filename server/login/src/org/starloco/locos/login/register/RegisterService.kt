package org.starloco.locos.login.register

import org.slf4j.LoggerFactory
import org.starloco.locos.login.security.PasswordHasher
import java.io.IOException
import java.net.InetAddress

private val log = LoggerFactory.getLogger("org.starloco.locos.login.register.RegisterService")

/** Lo que llega en el JSON de `POST /register`. */
class RegisterRequest(
    val account: String,
    val password: String,
    val pseudo: String,
    val email: String? = null,
    val turnstileToken: String? = null
)

/** `ok` o un código estable en inglés (ver [RegisterService]). */
class RegisterResult(val ok: Boolean, val error: String? = null) {
    companion object {
        val OK = RegisterResult(true)
        fun error(code: String) = RegisterResult(false, code)
    }
}

/** Tabla `accounts` para el registro; la implementación SQL está en [SqlAccountStore]. */
interface AccountStore {
    fun accountExists(account: String): Boolean
    fun pseudoExists(pseudo: String): Boolean

    /** Inserta la cuenta. Lanza [DuplicateAccountException] si otro la creó antes. */
    fun insert(account: String, passwordHash: String, pseudo: String, email: String?)
}

class DuplicateAccountException : RuntimeException()

/** Comprueba el token del captcha; lanza [IOException] si no puede preguntar. */
fun interface CaptchaVerifier {
    fun verify(token: String?, ip: String): Boolean
}

/**
 * Alta de cuentas desde la web (sprint 43, T2). Orden: validar, límites, captcha, unicidad, insertar.
 * Códigos de error: `invalid_account`, `invalid_password`, `invalid_pseudo`, `invalid_email`,
 * `rate_limited`, `captcha`, `account_taken`, `pseudo_taken` y `server`.
 *
 * Límites: [perIpPerDay] cuentas por IP y día, [maxPerHour] cuentas en total por hora (0 no limita) y
 * [ATTEMPTS_PER_IP_HOUR] peticiones válidas por IP y hora, para no regalar CPU de bcrypt ni tanteos
 * de nombres. Las IP v6 cuentan por /64.
 */
class RegisterService(
    private val store: AccountStore,
    private val captcha: CaptchaVerifier?,
    perIpPerDay: Int,
    maxPerHour: Int,
    now: () -> Long = System::currentTimeMillis,
    private val hash: (String) -> String = PasswordHasher::hash
) {
    private val perIp = SlidingCounter(perIpPerDay, DAY_MS, now)
    private val global = SlidingCounter(maxPerHour, HOUR_MS, now)
    private val attempts = SlidingCounter(ATTEMPTS_PER_IP_HOUR, HOUR_MS, now)
    private val lock = Any()

    @Suppress("ReturnCount", "SwallowedException")
    fun register(req: RegisterRequest, ip: String): RegisterResult {
        val key = ipKey(ip)
        val account = req.account.lowercase()
        RegisterValidation.account(req.account)?.let { return RegisterResult.error(it) }
        RegisterValidation.password(req.password, account)?.let { return RegisterResult.error(it) }
        RegisterValidation.pseudo(req.pseudo, account)?.let { return RegisterResult.error(it) }
        val email = req.email?.trim()?.takeIf { it.isNotEmpty() }
        if (email != null) RegisterValidation.email(email)?.let { return RegisterResult.error(it) }

        synchronized(lock) {
            if (!attempts.allows(key) || !perIp.allows(key) || !global.allows(GLOBAL)) {
                return RegisterResult.error("rate_limited")
            }
            attempts.add(key)
        }

        if (captcha != null) {
            val passed = try {
                captcha.verify(req.turnstileToken, ip)
            } catch (e: IOException) {
                log.warn("Turnstile no responde: {}", e.toString())
                return RegisterResult.error("server")
            }
            if (!passed) return RegisterResult.error("captcha")
        }

        return try {
            val passwordHash = hash(req.password)
            // Sin carreras entre dos altas a la vez: unicidad, inserción y contadores bajo el mismo cerrojo.
            synchronized(lock) {
                if (!perIp.allows(key) || !global.allows(GLOBAL)) return RegisterResult.error("rate_limited")
                if (store.accountExists(account)) return RegisterResult.error("account_taken")
                if (store.pseudoExists(req.pseudo)) return RegisterResult.error("pseudo_taken")
                store.insert(account, passwordHash, req.pseudo, email)
                perIp.add(key)
                global.add(GLOBAL)
            }
            log.info("Cuenta {} creada desde la web", account)
            RegisterResult.OK
        } catch (e: DuplicateAccountException) {
            RegisterResult.error("account_taken")
        } catch (e: java.sql.SQLException) {
            log.error("No se pudo crear la cuenta {}", account, e)
            RegisterResult.error("server")
        }
    }

    companion object {
        const val ATTEMPTS_PER_IP_HOUR = 20
        private const val GLOBAL = "*"
        private const val HOUR_MS = 3_600_000L
        private const val DAY_MS = 24 * HOUR_MS

        /** Clave de límite: la IP v4 tal cual, la v6 por su prefijo /64. */
        @JvmStatic
        fun ipKey(ip: String): String {
            if (!ip.contains(':')) return ip
            return runCatching {
                val bytes = InetAddress.getByName(ip).address
                if (bytes.size == 16) bytes.take(8).joinToString("") { "%02x".format(it) } + "::/64" else ip
            }.getOrDefault(ip)
        }
    }
}
