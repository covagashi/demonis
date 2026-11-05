package org.starloco.locos.kernel

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import org.slf4j.LoggerFactory
import org.starloco.locos.database.Database
import org.starloco.locos.exchange.ExchangeServer
import org.starloco.locos.login.LoginServer
import org.starloco.locos.login.register.RegisterHttp
import org.starloco.locos.login.register.RegisterService
import org.starloco.locos.login.register.SqlAccountStore
import org.starloco.locos.login.register.TurnstileVerifier
import org.starloco.locos.login.security.LoginThrottle
import org.starloco.locos.`object`.Server

import java.io.File
import java.io.FileOutputStream
import java.io.PrintStream
import java.util.Timer
import java.util.TimerTask

private val log = LoggerFactory.getLogger("org.starloco.locos.kernel.Main")
private const val MINUTE_MS = 60_000L

object Main {

    @JvmField
    val database = Database()
    private val logger = LoggerFactory.getLogger(Main::class.java) as Logger
    @Volatile
    private var exiting = false

    init {
        Runtime.getRuntime().addShutdownHook(object : Thread() {
            override fun run() {
                exit()
            }
        })
    }

    @JvmStatic
    fun main(arg: Array<String>) {
        Thread.setDefaultUncaughtExceptionHandler { t, e -> log.error("Excepción no capturada en el hilo " + t.name, e) }
        try {
            File("Logs").mkdir()
            File("Logs/Error").mkdir()
            System.setErr(PrintStream(FileOutputStream("Logs/Error/err - " + System.currentTimeMillis() + ".txt")))
        } catch (e: Exception) {
            log.error("Error en main", e)
        }
        start()
    }

    private fun start() {
        logger.info("You use " + System.getProperty("java.vendor") + " con la versión " + System.getProperty("java.version"))
        Console.instance = Console()
        Logging.getInstance().initialize()
        Logging.getInstance().write("Login", "starting")
        logger.debug(EmulatorInfo.HARD_NAME.toString())
        Config.verify("config.properties")
        LoginThrottle.instance = LoginThrottle(
            Config.bruteForceMaxFailures,
            Config.bruteForceWindowMinutes * MINUTE_MS,
            Config.bruteForceBlockMinutes * MINUTE_MS
        )
        database.initializeConnection()
        Console.instance!!.write(" > Creación del servidor de conexión.")
        database.serverData!!.load(null)
        Config.exchangeServer = ExchangeServer()
        Config.exchangeServer!!.start()
        Config.loginServer = LoginServer()
        Config.loginServer!!.start()
        Console.instance!!.write(" > El servidor de login inició en " + (System.currentTimeMillis() - Config.startTime) + " ms.")
        Config.isRunning = true
        Console.instance!!.initialize()
        ManagementControl.INSTANCE.initialize()
        LoginMetrics.start()
        startRegister()
        Timer().scheduleAtFixedRate(object : TimerTask() {
            @Suppress("TooGenericExceptionCaught") // a propósito: cualquier fallo mataría el Timer
            override fun run() {
                // Una excepción en un TimerTask cancela el Timer para siempre: se registra y sigue.
                try {
                    Server.servers.values.stream()
                        .filter { server -> server != null && server.client != null }
                        .forEach { it.setFreePlaces() }
                } catch (e: Exception) {
                    log.error("Actualización de plazas libres fallida", e)
                }
            }
        }, 1000 * 30.toLong(), 1000 * 30.toLong())
    }

    /** `POST /register` en 127.0.0.1 (sprint 43, T2); `register.port` 0 lo apaga. */
    private fun startRegister() {
        if (Config.registerPort <= 0) return
        val secret = Config.registerTurnstileSecret
        val service = RegisterService(
            SqlAccountStore(),
            if (secret.isEmpty()) null else TurnstileVerifier(secret),
            Config.registerPerIpPerDay,
            Config.registerMaxPerHour
        )
        if (secret.isEmpty()) log.warn("Registro de cuentas sin captcha: define REGISTER_TURNSTILE_SECRET antes de publicarlo")
        RegisterHttp(service).start(Config.registerPort)
    }

    @JvmStatic
    @Synchronized
    fun exit() {
        if (exiting) {
            return
        }

        exiting = true
        ManagementControl.INSTANCE.shutdown()

        if (Console.instance != null) {
            Console.instance!!.write(" > El servidor se va a cerrar.")
        }

        Logging.getInstance().write("Login", "exiting")
        Logging.getInstance().stop()

        if (Config.isRunning) {
            Config.isRunning = false
            Config.loginServer!!.stop()
            Config.exchangeServer!!.stop()

            if (Console.instance != null) {
                Console.instance!!.interrupt()
            }
        }

        if (Console.instance != null) {
            Console.instance!!.write(" > El emulador está cerrado.")
        }
    }
}
