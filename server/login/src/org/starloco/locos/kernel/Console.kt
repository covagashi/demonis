package org.starloco.locos.kernel

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import org.starloco.locos.login.LoginClient
import org.slf4j.LoggerFactory

import java.util.Scanner

class Console : Thread() {

    private val scanner = Scanner(System.`in`)

    fun initialize() {
        isDaemon = true
        start()
        this.write(" > Console >")
    }

    override fun run() {
        // Java 1.8.102: `Console.java:26-37`. Sin stdin (Docker, Management) el fin de
        // fichero es permanente: el hilo de consola termina en vez de girar al 100 % de CPU.
        // Login y Exchange siguen activos.
        // `hasNextLine()` es falso tras el fin de fichero, así que `nextLine()` ya no lanza
        // NoSuchElementException y no hace falta capturarla.
        while (Config.isRunning && scanner.hasNextLine()) {
            this.parse(scanner.nextLine())
        }
    }

    fun parse(line: String) {
        if (line.isNotEmpty()) {
            val space = ' '
            val infos = line.split(space.toString()).dropLastWhile { it.isEmpty() }.toTypedArray()

            if (infos.size > 1) {
                when (infos[0].uppercase()) {
                    "UPTIME" -> this.write(EmulatorInfo.uptime())
                    "SEND" -> {
                        val infos1 = infos[1]
                        val client = Config.loginServer!!.getClient(infos1.toLong())
                        client!!.send(line.substring(5).replace(infos1 + space, ""))
                        this.write("Send : " + line.substring(5).replace(infos1 + space, ""))
                    }
                    else -> this.write(" > Unknown command '" + infos[0].uppercase() + "' !")
                }
            }

            this.write(" > Console >")
        }
    }

    fun write(msg: String) {
        if (msg.isNotEmpty())
            logger.info(msg)
    }

    /** Detalle por conexión o por paquete (sprint 41): en DEBUG, fuera de los logs por defecto. */
    fun trace(msg: String) {
        logger.debug(msg)
    }

    companion object {
        @JvmField
        var instance: Console? = null
        private val logger = LoggerFactory.getLogger(Console::class.java) as Logger
    }
}
