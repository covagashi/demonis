/*
Versión: 1.0.116
Author: Demonis contributor
Script/File: ManagementControl.java
Descripción: Expose el canal de control local del Game y restitue de errores HDV exploitables mismo cuando una excepción Java  provee ningún mensaje.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Windows x64
*/
package kernel;

import ch.qos.logback.classic.Logger;
import feature.hdv.AutoHdvManager;
import game.scheduler.entity.WorldSave;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.atomic.AtomicBoolean;
import fight.cast

class ManagementControl private constructor() : Thread("Demonis-ManagementControl-Game") {

    private val saveWorkerRunning = AtomicBoolean(false)
    private val hdvWorkerRunning = AtomicBoolean(false)
    private val pendingStop = AtomicBoolean(false)

    @Volatile
    private var stopToken: String? = null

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
             * Los marqueurs de respuesta appartiennent a el instancia anterior.
             * Los requêtes su également eliminadas al démarrage a fin que una
             * antigua commande nunca pueda parar un nuevo proceso.
             */
            Files.deleteIfExists(SAVE_REQUEST)
            Files.deleteIfExists(SAVE_DONE)
            Files.deleteIfExists(SAVE_ERROR)
            Files.deleteIfExists(STOP_REQUEST)
            Files.deleteIfExists(STOP_ACCEPTED)
            Files.deleteIfExists(STOP_DONE)
            Files.deleteIfExists(STOP_ERROR)
            Files.deleteIfExists(HDV_STATUS_REQUEST)
            Files.deleteIfExists(HDV_STATUS_DONE)
            Files.deleteIfExists(HDV_STATUS_ERROR)
            Files.deleteIfExists(HDV_CLEAN_REQUEST)
            Files.deleteIfExists(HDV_CLEAN_DONE)
            Files.deleteIfExists(HDV_CLEAN_ERROR)
        } catch (e: IOException) {
            throw IllegalStateException("Imposible inicializar el control de gestión del juego.", e)
        }

        initialized = true
        start()
        logger.info("Management control started.")
    }

    override fun run() {
        while (running && Config.INSTANCE.isRunning) {
            try {
                handleStopRequest()
                if (stopToken == null) {
                    handleSaveRequest()
                    startHdvWorker()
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

    private fun startHdvWorker() {
        if ((!Files.exists(HDV_STATUS_REQUEST) && !Files.exists(HDV_CLEAN_REQUEST))
                || !hdvWorkerRunning.compareAndSet(false, true)) return
        val worker = Thread({
            try {
                handleHdvStatusRequest()
                handleHdvCleanRequest()
            } catch (e: Exception) {
                logger.error("Management HDV worker failed.", e)
            } finally {
                hdvWorkerRunning.set(false)
            }
        }, "Demonis-ManagementHdv")
        worker.isDaemon = true
        worker.start()
    }

    @Throws(IOException::class)
    private fun handleSaveRequest() {
        if (!Files.deleteIfExists(SAVE_REQUEST)) {
            return
        }

        Files.deleteIfExists(SAVE_DONE)
        Files.deleteIfExists(SAVE_ERROR)

        if (Config.INSTANCE.isSaving || !saveWorkerRunning.compareAndSet(false, true)) {
            writeMarker(SAVE_ERROR, "Ya hay un guardado en curso.")
            return
        }

        val worker = Thread({
            try {
                logger.info("Management requested a world save.")
                WorldSave.cast(1)
                writeMarker(SAVE_DONE, "Sauvegarde terminée.")
                logger.info("Management world save completed.")
            } catch (e: Exception) {
                try {
                    writeMarker(SAVE_ERROR, "Error durante el guardado : " + e.message)
                } catch (markerError: IOException) {
                    logger.error("No se puede escribir el marcador save.error.", markerError)
                }
                logger.error("Management world save failed.", e)
            } finally {
                saveWorkerRunning.set(false)
            }
        }, "Demonis-ManagementSave")

        worker.isDaemon = true
        worker.start()
    }

    @Throws(IOException::class)
    private fun handleHdvStatusRequest() {
        if (!Files.deleteIfExists(HDV_STATUS_REQUEST)) {
            return
        }

        Files.deleteIfExists(HDV_STATUS_DONE)
        Files.deleteIfExists(HDV_STATUS_ERROR)
        try {
            val count = AutoHdvManager.INSTANCE.getManagedSystemOfferCount()
            writeMarker(HDV_STATUS_DONE, "COUNT=$count")
        } catch (e: Exception) {
            writeMarker(HDV_STATUS_ERROR, "Imposible contar las ofertas HDV del sistema : " + describeException(e))
            logger.error("Management HDV status failed.", e)
        }
    }

    @Throws(IOException::class)
    private fun handleHdvCleanRequest() {
        if (!Files.deleteIfExists(HDV_CLEAN_REQUEST)) {
            return
        }

        Files.deleteIfExists(HDV_CLEAN_DONE)
        Files.deleteIfExists(HDV_CLEAN_ERROR)
        try {
            val count = AutoHdvManager.INSTANCE.cleanupAllManagedSystemOffers()
            writeMarker(HDV_CLEAN_DONE, "COUNT=$count")
            logger.info("Management removed {} generated HDV offers.", count)
        } catch (e: Exception) {
            writeMarker(HDV_CLEAN_ERROR, "Imposible limpiar las ofertas HDV del sistema : " + describeException(e))
            logger.error("Management HDV cleanup failed.", e)
        }
    }

    @Throws(IOException::class)
    private fun handleStopRequest() {
        if (stopToken != null || !Files.isRegularFile(STOP_REQUEST)) return
        val token = Files.readString(STOP_REQUEST, StandardCharsets.UTF_8).trim()
        val fields = token.javaSplit("|")
        try {
            if (fields.size != 3) throw IllegalArgumentException("formato inválido")
            java.util.UUID.fromString(fields[0])
            if (fields[1].toLong() != ProcessHandle.current().pid())
                throw IllegalArgumentException("processus destinataire incorrect")
            if (fields[2].toLong() < System.currentTimeMillis())
                throw IllegalArgumentException("solicitud expirada")
        } catch (e: IllegalArgumentException) {
            writeStopMarker(STOP_ERROR, token, e.message)
            Files.deleteIfExists(STOP_REQUEST)
            return
        }
        // Publish the acknowledgement before consuming the request: a failed escribe is retryable.
        writeStopMarker(STOP_ACCEPTED, token, "Parada del juego aceptada.")
        stopToken = token
        pendingStop.set(true)
        Files.deleteIfExists(STOP_REQUEST)
        logger.info("Management requested a clean Game shutdown.")
    }

    /** Called only from the main Game loop; never races its ordinary update work. */
    fun performPendingStop() {
        if (saveWorkerRunning.get() || hdvWorkerRunning.get() || Config.INSTANCE.isSaving
                || !pendingStop.compareAndSet(true, false)) return
        try {
            Main.INSTANCE.stop("Stop requested by 04-Management")
        } catch (e: Exception) {
            try {
                writeStopMarker(STOP_ERROR, stopToken, "Fallo de la parada : " + describeException(e))
            } catch (markerError: IOException) {
                logger.error("No se puede escribir stop.error.", markerError)
            }
            logger.error("Apagado limpio del juego fallido; proceso no terminado forzosamente.", e)
        }
    }

    fun recordStopped() {
        if (stopToken == null) return
        try {
            writeStopMarker(STOP_DONE, stopToken, "Parada del juego terminada.")
        } catch (e: IOException) {
            throw IllegalStateException("Imposible confirmar la parada del juego.", e)
        }
    }

    @Throws(IOException::class)
    private fun writeStopMarker(path: Path, token: String?, message: String?) {
        val temporary = path.resolveSibling(path.fileName.toString() + ".tmp")
        Files.writeString(temporary, token + "\n" + DATE_FORMAT.format(LocalDateTime.now()) + " - " + message,
                StandardCharsets.UTF_8)
        Files.move(temporary, path, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE)
    }

    private fun describeException(exception: Exception?): String {
        if (exception == null)
            return "Error desconocido"

        val message = exception.message
        if (message == null || message.trim().isEmpty())
            return exception.javaClass.simpleName

        return exception.javaClass.simpleName + ": " + message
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
        private val SAVE_REQUEST: Path = CONTROL_DIR.resolve("save.request")
        private val SAVE_DONE: Path = CONTROL_DIR.resolve("save.done")
        private val SAVE_ERROR: Path = CONTROL_DIR.resolve("save.error")
        private val STOP_REQUEST: Path = CONTROL_DIR.resolve("stop.request")
        private val STOP_ACCEPTED: Path = CONTROL_DIR.resolve("stop.accepted")
        private val STOP_DONE: Path = CONTROL_DIR.resolve("stop.done")
        private val STOP_ERROR: Path = CONTROL_DIR.resolve("stop.error")
        private val HDV_STATUS_REQUEST: Path = CONTROL_DIR.resolve("hdv-status.request")
        private val HDV_STATUS_DONE: Path = CONTROL_DIR.resolve("hdv-status.done")
        private val HDV_STATUS_ERROR: Path = CONTROL_DIR.resolve("hdv-status.error")
        private val HDV_CLEAN_REQUEST: Path = CONTROL_DIR.resolve("hdv-clean.request")
        private val HDV_CLEAN_DONE: Path = CONTROL_DIR.resolve("hdv-clean.done")
        private val HDV_CLEAN_ERROR: Path = CONTROL_DIR.resolve("hdv-clean.error")
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

