package org.starloco.locos.kernel

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import org.slf4j.LoggerFactory
import org.starloco.locos.database.Database
import org.starloco.locos.exchange.ExchangeServer
import org.starloco.locos.login.LoginServer
import org.starloco.locos.`object`.Server

import java.io.File
import java.io.FileOutputStream
import java.io.PrintStream
import java.util.Timer
import java.util.TimerTask

object Main {

    @JvmField
    val database = Database()
    private val logger = LoggerFactory.getLogger(Main::class.java) as Logger
    @Volatile
    private var exiting = false

    init {
        System.setProperty("logback.configurationFile", "logback.xml")
        Runtime.getRuntime().addShutdownHook(object : Thread() {
            override fun run() {
                exit()
            }
        })
    }

    @JvmStatic
    fun main(arg: Array<String>) {
        try {
            System.setOut(PrintStream(System.out, true, "IBM850"))
            File("Logs").mkdir()
            File("Logs/Error").mkdir()
            System.setErr(PrintStream(FileOutputStream("Logs/Error/err - " + System.currentTimeMillis() + ".txt")))
        } catch (e: Exception) {
            e.printStackTrace()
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
        database.initializeConnection()
        logger.setLevel(Level.OFF)
        Console.instance!!.write(" > Creación del servidor de conexión.")
        database.serverData!!.load(null)
        Config.exchangeServer = ExchangeServer()
        Config.exchangeServer!!.start()
        Config.loginServer = LoginServer()
        Config.loginServer!!.start()
        val root = LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME) as Logger
        root.setLevel(Level.OFF)
        Console.instance!!.write(" > El servidor de login inició en " + (System.currentTimeMillis() - Config.startTime) + " ms.")
        Config.isRunning = true
        Console.instance!!.initialize()
        ManagementControl.INSTANCE.initialize()
        Timer().scheduleAtFixedRate(object : TimerTask() {
            override fun run() {
                Server.servers.values.stream()
                    .filter { server -> server != null && server.client != null }
                    .forEach { it.setFreePlaces() }
            }
        }, 1000 * 30.toLong(), 1000 * 30.toLong())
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
