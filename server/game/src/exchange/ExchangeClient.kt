package exchange

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import kernel.Config
import kernel.Main
import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.future.ConnectFuture
import org.apache.mina.core.service.IoConnector
import org.apache.mina.core.session.IoSession
import org.apache.mina.transport.socket.nio.NioSocketConnector
//import org.slf4j.Logger;
import org.slf4j.LoggerFactory

import java.net.InetSocketAddress
import java.util.concurrent.atomic.AtomicBoolean

private val log = LoggerFactory.getLogger("exchange.ExchangeClient")

class ExchangeClient private constructor() {

    private var ioSession: IoSession? = null
    private var connectFuture: ConnectFuture? = null
    private lateinit var ioConnector: IoConnector

    init {
        init()
    }

    fun setIoSession(ioSession: IoSession) {
        this.ioSession = ioSession
    }

    private fun init() {
        ioConnector = NioSocketConnector()
        ioConnector.handler = ExchangeHandler()
        Main.exchangeClient = this
        ioConnector.setConnectTimeoutMillis(1000)
    }

    fun start(): Boolean {
        if (!Config.INSTANCE.isRunning) return true
        try {
            connectFuture = ioConnector.connect(InetSocketAddress(Config.INSTANCE.exchangeIp, Config.INSTANCE.exchangePort))
        } catch (e: Exception) {
            //logger.error("No se encuentra el servidor de login : ", e);
            return false
        }

        try {
            Thread.sleep(1000)
        } catch (e: InterruptedException) {
            log.error("Error en start", e)
        }
        if (connectFuture == null) {
            logger.error("La variable connectFuture est null")
        }
        if (!connectFuture!!.isConnected) {
            logger.error("No se puede conectar al servidor de login")
            return false
        }

        logger.info("Exchange client connected on address : {},{}", Config.INSTANCE.exchangeIp, Config.INSTANCE.exchangePort)
        return true
    }

    fun stop() {
        if (ioSession != null)
            ioSession!!.closeNow()
        if (connectFuture != null)
            connectFuture!!.cancel()
        connectFuture = null
        // Upstream 1.14.8 (ExchangeClient.java:80): lo puede llamar el propio callback del exchange
        // tras un rechazo del registro; esperar a ese mismo hilo de E/S lo bloquearía.
        ioConnector.dispose(false)
        logger.info("El cliente de exchange se ha detenido.")
    }

    /**
     * Reconecta con el login. Java: `ExchangeClient.java:84-95`, que lo hacía en el mismo hilo
     * desde `sessionClosed`. Ese hilo es el procesador de E/S del conector que `stop()` destruye:
     * con MINA 2.2.8 el `dispose()` desde dentro deja el hilo `NioSocketConnector` girando en
     * `select()` al 100 % de CPU, y el bucle de reintentos bloqueaba además ese hilo. Ahora la
     * reconexión va en un hilo propio y nunca hay dos a la vez.
     */
    fun restart() {
        if (!Config.INSTANCE.isRunning) return
        if (!restarting.compareAndSet(false, true)) return
        val worker = Thread({
            try {
                stop()
                init()
                while (Config.INSTANCE.isRunning && !INSTANCE!!.start()) {
                    try {
                        Thread.sleep(5000)
                    } catch (interrupted: InterruptedException) {
                        Thread.currentThread().interrupt()
                        return@Thread
                    }
                }
            } finally {
                restarting.set(false)
            }
        }, "ExchangeClient-restart")
        worker.isDaemon = true
        worker.start()
    }

    fun send(packet: String) {
        if (ioSession != null && !ioSession!!.isClosing && ioSession!!.isConnected)
            ioSession!!.write(StringToIoBuffer(packet))
    }

    companion object {
        @JvmField
        var logger: Logger = LoggerFactory.getLogger(ExchangeClient::class.java) as Logger

        private val restarting = AtomicBoolean(false)

        @JvmField
        var INSTANCE: ExchangeClient? = ExchangeClient()

        private fun StringToIoBuffer(packet: String): IoBuffer {
            val ioBuffer = IoBuffer.allocate(30000)
            ioBuffer.put(packet.toByteArray())
            return ioBuffer.flip() as IoBuffer
        }
    }
}
