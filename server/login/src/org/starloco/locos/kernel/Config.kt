package org.starloco.locos.kernel

import org.starloco.locos.exchange.ExchangeServer
import org.starloco.locos.login.LoginServer

import java.io.*
import java.util.Properties
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("org.starloco.locos.kernel.Config")

object Config {
    //Config
    @JvmField
    val startTime: Long = System.currentTimeMillis()

    //emulator
    @JvmField
    var isRunning: Boolean = false
    @JvmField
    var loginServer: LoginServer? = null
    @JvmField
    var exchangeServer: ExchangeServer? = null
    @JvmField
    var onlyadmin: Boolean = false

    //database
    @JvmField
    var host: String? = null
    @JvmField
    var user: String? = null
    @JvmField
    var pass: String? = null
    @JvmField
    var port: Int = 0
    @JvmField
    var databaseName: String? = null
    @JvmField
    var webUrl: String? = null

    //network
    @JvmField
    var exchangeIp: String? = null
    @JvmField
    var loginIp: String? = null
    @JvmField
    var version: String? = null
    @JvmField
    var loginPort: Int = 0
    @JvmField
    var exchangePort: Int = 0

    // Opcionales (sprint 43): faltan en los config.properties antiguos y valen su valor por defecto.
    /** Fallos de contraseña (por cuenta o por IP) que bloquean; 0 apaga el freno (T8b). */
    @JvmField
    var bruteForceMaxFailures: Int = 5
    @JvmField
    var bruteForceWindowMinutes: Int = 15
    @JvmField
    var bruteForceBlockMinutes: Int = 15

    /** Registro de cuentas por HTTP (T2): puerto en 127.0.0.1, 0 lo apaga. */
    @JvmField
    var registerPort: Int = 9105
    @JvmField
    var registerPerIpPerDay: Int = 3
    @JvmField
    var registerMaxPerHour: Int = 60
    /** Clave secreta de Cloudflare Turnstile; vacía, no se pide captcha. `REGISTER_TURNSTILE_SECRET` manda. */
    @JvmField
    var registerTurnstileSecret: String = ""

    @JvmStatic
    fun verify(name: String) {
        if (File(name).exists()) load(name)
        else create(name)
    }

    private fun load(name: String) {
        val properties = Properties()
        val fileInputStream: FileInputStream

        try {
            fileInputStream = FileInputStream(name)
        } catch (e: Exception) {
            Console.instance!!.write(" > Config : ¡archivo no encontrado!")
            verify(name)
            return
        }
        try {
            properties.load(fileInputStream)
        } catch (e: Exception) {
            Console.instance!!.write(" > Config : ¡no se puede cargar el archivo!")
            verify(name)
            return
        }
        try {
            fileInputStream.close()
        } catch (e: IOException) {
            Console.instance!!.write(" > Config : ¡no se puede cerrar el archivo!")
            verify(name)
            return
        }

        var i = 5

        try {
            Config.exchangeIp = properties.getProperty(Params.EXCHANGE_IP.toString()); i = 6
            Config.exchangePort = Integer.parseInt(properties.getProperty(Params.EXCHANGE_PORT.toString())); i = 9
            val test2 = properties.getProperty(Params.ONLYADMIN.toString()); i = 0
            Config.onlyadmin = java.lang.Boolean.parseBoolean(test2)
            Config.loginIp = properties.getProperty(Params.LOGIN_IP.toString()) // optional, default 0.0.0.0
            Config.loginPort = Integer.parseInt(properties.getProperty(Params.PORT.toString())); i++
            Config.version = properties.getProperty(Params.VERSION.toString()); i = 12
            Config.host = properties.getProperty(Params.LOGIN_DB_HOST.toString()); i++
            Config.port = Integer.parseInt(properties.getProperty(Params.LOGIN_DB_PORT.toString())); i++
            Config.user = properties.getProperty(Params.LOGIN_DB_USER.toString()); i++
            Config.pass = properties.getProperty(Params.LOGIN_DB_PASS.toString()); i++
            Config.databaseName = properties.getProperty(Params.LOGIN_DB_NAME.toString()); i++
            Config.webUrl = properties.getProperty(Params.LOGIN_WEB_URL.toString()); i = 0
        } catch (e: Exception) {
            Console.instance!!.write(" > Config : ¡parámetros no encontrados o inválidos! (línea " + (if (i == 0) "undefinded" else i) + ")")
            verify(name)
            return
        }

        loadOptional(properties)
        Console.instance!!.write(" > Config : ¡configuración cargada con éxito!")
    }

    private fun loadOptional(properties: Properties) {
        fun int(key: Params, default: Int): Int = properties.getProperty(key.toString())?.trim()?.toIntOrNull() ?: default
        bruteForceMaxFailures = int(Params.BRUTE_MAX, bruteForceMaxFailures)
        bruteForceWindowMinutes = int(Params.BRUTE_WINDOW, bruteForceWindowMinutes)
        bruteForceBlockMinutes = int(Params.BRUTE_BLOCK, bruteForceBlockMinutes)
        registerPort = int(Params.REGISTER_PORT, registerPort)
        registerPerIpPerDay = int(Params.REGISTER_PER_IP, registerPerIpPerDay)
        registerMaxPerHour = int(Params.REGISTER_PER_HOUR, registerMaxPerHour)
        registerTurnstileSecret = System.getenv("REGISTER_TURNSTILE_SECRET")?.trim().takeUnless { it.isNullOrEmpty() }
            ?: properties.getProperty(Params.REGISTER_TURNSTILE.toString())?.trim().orEmpty()
    }

    private fun create(name: String) {
        Console.instance!!.write(" > Config : the configuration file don't exist !")
        val config: BufferedWriter

        try {
            config = BufferedWriter(FileWriter(name, true))
        } catch (e: IOException) {
            Console.instance!!.write(" > Config : ¡error al crear!")
            verify(name)
            return
        }

        Console.instance!!.write(" > Config : ¡el archivo de configuración se ha creado correctamente!")
        write(name, config)
    }

    private fun write(name: String, config: BufferedWriter?) {
        if (config == null) {
            Console.instance!!.write(" > Config : config is null !")
            verify(name)
            return
        }

        val sb = StringBuilder()

        sb
            .append("# StarLoco - Login. By Locos.")
            .append("#Auto-Generated Config File\n")
            .append("\n")
            .append("#System\n")
            .append(Params.EXCHANGE_IP.toString() + " 127.0.0.1\n")
            .append(Params.EXCHANGE_PORT.toString() + " 666\n")
            .append("\n")
            .append("#Login server\n")
            .append(Params.LOGIN_IP.toString() + " 0.0.0.0\n")
            .append(Params.PORT.toString() + " 450\n")
            .append(Params.VERSION.toString() + " 1.43.7\n")
            .append("\n")
            .append(Params.LOGIN_DB_HOST.toString() + " 127.0.0.1\n")
            .append(Params.LOGIN_DB_PORT.toString() + " 3306\n")
            .append(Params.LOGIN_DB_USER.toString() + " root\n")
            .append(Params.LOGIN_DB_PASS.toString() + " \n")
            .append(Params.LOGIN_DB_NAME.toString() + " starloco_login\n")
            .append(Params.LOGIN_WEB_URL.toString() + " http://127.0.0.1/ip.txt\n")


        try {
            config.write(sb.toString())
            config.flush()
            config.close()
        } catch (e: IOException) {
            Console.instance!!.write(" > Config : error on writing !")
            verify(name)
            return
        }

        waiting(name)
    }

    private fun waiting(name: String) {
        for (i in 0 until 10) {
            Console.instance!!.write(" > Config : por favor, configura el archivo properties, recargando en " + (10 - i) + "s.")
            try {
                Thread.sleep(1000)
            } catch (e: InterruptedException) {
                log.error("Error en waiting", e)
            }
        }
        verify(name)
    }

    private enum class Params(private val params: String) {
        EXCHANGE_PORT("system.server.exchange.port"),
        EXCHANGE_IP("system.server.exchange.ip"),
        LOGIN_IP("system.server.login.ip"),
        PORT("system.server.login.port"),
        VERSION("system.server.login.version"),
        ONLYADMIN("system.server.onlyadmin"),
        LOGIN_DB_HOST("database.login.host"),
        LOGIN_DB_PORT("database.login.port"),
        LOGIN_DB_USER("database.login.user"),
        LOGIN_DB_PASS("database.login.pass"),
        LOGIN_DB_NAME("database.login.name"),
        LOGIN_WEB_URL("web.url"),
        BRUTE_MAX("login.bruteforce.maxFailures"),
        BRUTE_WINDOW("login.bruteforce.windowMinutes"),
        BRUTE_BLOCK("login.bruteforce.blockMinutes"),
        REGISTER_PORT("register.port"),
        REGISTER_PER_IP("register.perIpPerDay"),
        REGISTER_PER_HOUR("register.maxPerHour"),
        REGISTER_TURNSTILE("register.turnstileSecret");

        override fun toString(): String {
            return params
        }
    }
}
