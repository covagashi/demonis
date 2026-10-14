/*
 * Versión: 1.0.0
 * Author: Demonis contributor
 * File: ManagementControl.java
 * Descripción: Canal de control local por archivos para el parada limpia del servidor Login Demonis 1.43.7.
 * Contexto: Java 11 / Windows x64
 */
package org.starloco.locos.kernel

import ch.qos.logback.classic.Logger
import org.slf4j.LoggerFactory

import java.io.IOException
import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.Paths
import java.nio.file.StandardOpenOption
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

class ManagementControl private constructor() : Thread("Demonis-ManagementControl-Login") {

    @Volatile
    private var running = true
    @Volatile
    private var initialized = false

    init {
        isDaemon = true
    }

    @Synchronized
    fun initialize() {
        if (initialized) {
            return
        }

        try {
            Files.createDirectories(CONTROL_DIR)

            /*
             * Una requête de el instancia anterior nunca debe provocar
             * el parada immédiat de un nuevo Login.
             */
            Files.deleteIfExists(STOP_REQUEST)
            Files.deleteIfExists(STOP_ACCEPTED)
        } catch (e: IOException) {
            throw IllegalStateException("Imposible inicializar el control de gestión Login.", e)
        }

        initialized = true
        start()
        logger.info("Management control started.")
    }

    override fun run() {
        while (running && Config.isRunning) {
            try {
                if (Files.deleteIfExists(STOP_REQUEST)) {
                    writeMarker(STOP_ACCEPTED, "Parada Login aceptada.")
                    logger.info("Management requested a clean Login shutdown.")
                    running = false

                    Main.exit()
                    System.exit(0)
                    return
                }

                Thread.sleep(250)
            } catch (e: InterruptedException) {
                if (!running) {
                    return
                }
            } catch (e: Exception) {
                logger.error("Management control error.", e)
            }
        }
    }

    fun shutdown() {
        running = false
        interrupt()
    }

    @Throws(IOException::class)
    private fun writeMarker(path: Path, message: String) {
        val content = DATE_FORMAT.format(LocalDateTime.now()) + " - " + message

        Files.write(
            path,
            content.toByteArray(StandardCharsets.UTF_8),
            StandardOpenOption.CREATE,
            StandardOpenOption.TRUNCATE_EXISTING,
            StandardOpenOption.WRITE
        )
    }

    companion object {
        @JvmField
        val INSTANCE = ManagementControl()

        private val logger = LoggerFactory.getLogger(ManagementControl::class.java) as Logger
        private val DATE_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss")

        private val CONTROL_DIR: Path = Paths.get("management-control")
        private val STOP_REQUEST: Path = CONTROL_DIR.resolve("stop.request")
        private val STOP_ACCEPTED: Path = CONTROL_DIR.resolve("stop.accepted")
    }
}
