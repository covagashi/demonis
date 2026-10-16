package exchange

import org.apache.mina.core.buffer.IoBuffer
import org.apache.mina.core.service.IoHandlerAdapter
import org.apache.mina.core.session.IoSession

import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("exchange.ExchangeHandler")

class ExchangeHandler : IoHandlerAdapter() {

    @Throws(Exception::class)
    override fun sessionCreated(arg0: IoSession) {
        ExchangeClient.INSTANCE!!.setIoSession(arg0)
    }

    @Throws(Exception::class)
    override fun messageReceived(arg0: IoSession, arg1: Any) {
        val packet = ioBufferToString(arg1)
        ExchangeClient.logger.info(packet)
        ExchangePacketHandler.parser(packet)
    }

    @Throws(Exception::class)
    override fun messageSent(arg0: IoSession, arg1: Any) {
        ExchangeClient.logger.info(ioBufferToString(arg1))
    }

    @Throws(Exception::class)
    override fun sessionClosed(arg0: IoSession) {
        ExchangeClient.INSTANCE!!.restart()
    }

    @Throws(Exception::class)
    override fun exceptionCaught(arg0: IoSession, arg1: Throwable) {
        if (arg1 is java.io.IOException) log.warn("Exchange con el login: {}", arg1.toString())
        else log.error("Exchange con el login: excepción", arg1)
    }

    companion object {
        private fun ioBufferToString(o: Any): String {
            val ioBuffer = IoBuffer.allocate((o as IoBuffer).capacity())
            ioBuffer.put(o)
            ioBuffer.flip()

            try {
                return ioBuffer.getString(Charset.forName("UTF-8").newDecoder())
            } catch (e: CharacterCodingException) {
                log.error("Error en ioBufferToString", e)
            }
            return "undefined"
        }
    }
}
