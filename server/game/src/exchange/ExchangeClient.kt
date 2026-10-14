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
        logger.setLevel(Level.OFF)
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
            e.printStackTrace()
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
        ioConnector.dispose()
        logger.info("El cliente de exchange se ha detenido.")
    }

    fun restart() {
        if (Config.INSTANCE.isRunning) {
            stop()
            init()
            while (!INSTANCE!!.start()) {
                try {
                    Thread.sleep(5000)
                } catch (ignored: InterruptedException) {
                }
            }
        }
    }

    fun send(packet: String) {
        if (ioSession != null && !ioSession!!.isClosing && ioSession!!.isConnected)
            ioSession!!.write(StringToIoBuffer(packet))
    }

    companion object {
        @JvmField
        var logger: Logger = LoggerFactory.getLogger(ExchangeClient::class.java) as Logger

        @JvmField
        var INSTANCE: ExchangeClient? = ExchangeClient()

        private fun StringToIoBuffer(packet: String): IoBuffer {
            val ioBuffer = IoBuffer.allocate(30000)
            ioBuffer.put(packet.toByteArray())
            return ioBuffer.flip() as IoBuffer
        }
    }
}
